/**
 * End-to-end API tests against a running Slotwise server.
 *   SLOTWISE_URL=http://localhost:3100 npx vitest run tests/api.test.ts
 * Uses the demo accounts (DEMO_MODE=true) and creates its own test clients.
 * Run against a local/test database only: it creates bookings and changes settings (and restores them).
 */
import { beforeAll, describe, expect, it } from "vitest";

const BASE = process.env.SLOTWISE_URL;
const run = BASE ? describe : describe.skip;
const uid = Date.now().toString(36);

class Client {
  cookie = "";
  constructor(public headers: Record<string, string> = {}) {}
  async req(method: string, path: string, body?: unknown) {
    const res = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...this.headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) {
      const m = /sw_session=([^;]*)/.exec(set);
      if (m) this.cookie = m[1] ? `sw_session=${m[1]}` : "";
    }
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  }
  get = (p: string) => this.req("GET", p);
  post = (p: string, b?: unknown) => this.req("POST", p, b ?? {});
  patch = (p: string, b: unknown) => this.req("PATCH", p, b);
  put = (p: string, b: unknown) => this.req("PUT", p, b);
  del = (p: string) => this.req("DELETE", p);
}

async function newCustomer(tag: string) {
  const c = new Client();
  const r = await c.post("/api/auth/register", { name: `Test ${tag}`, email: `t-${tag}-${uid}@example.com`, password: "testpass123" });
  expect(r.status).toBe(201);
  return c;
}

type Svc = { id: string; name: string; durationMinutes: number };
let services: Svc[] = [];
let tz = "";

async function openSlots(c: Client, serviceId: string, want: number, skipDays = 1) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const from = new Date(today + "T12:00:00Z");
  from.setUTCDate(from.getUTCDate() + skipDays);
  const out: string[] = [];
  for (let w = 0; w < 8 && out.length < want; w++) {
    const start = new Date(from.getTime() + w * 7 * 86_400_000).toISOString().slice(0, 10);
    const s = await c.get(`/api/availability/summary?serviceId=${serviceId}&from=${start}&days=7`);
    for (const d of s.json.days) {
      if (d.open === 0 || out.length >= want) continue;
      const a = await c.get(`/api/availability?serviceId=${serviceId}&date=${d.date}`);
      // One slot per day, so the returned slots never overlap each other.
      const first = a.json.slots.find((x: { state: string }) => x.state === "open");
      if (first) out.push(first.start);
    }
  }
  return out.slice(0, want);
}

run("Slotwise API", () => {
  const anon = new Client();
  const admin = new Client();

  beforeAll(async () => {
    const r = await anon.get("/api/services");
    services = r.json.services;
    tz = r.json.business.timezone;
    expect((await admin.post("/api/auth/demo", { role: "admin" })).status).toBe(200);
  });

  describe("auth", () => {
    it("validates registration on the server", async () => {
      const r = await new Client().post("/api/auth/register", { name: "A", email: "nope", password: "short" });
      expect(r.status).toBe(422);
      expect(Object.keys(r.json.error.fields).sort()).toEqual(["email", "name", "password"]);
    });

    it("registers, rejects duplicate emails (case-insensitive) and signs in", async () => {
      const c = new Client();
      const email = `dup-${uid}@example.com`;
      expect((await c.post("/api/auth/register", { name: "Dup Test", email, password: "testpass123" })).status).toBe(201);
      expect((await c.get("/api/me")).json.user.email).toBe(email);
      const again = await new Client().post("/api/auth/register", { name: "Dup Test", email: email.toUpperCase(), password: "testpass123" });
      expect(again.status).toBe(409);
      const bad = await new Client().post("/api/auth/login", { email, password: "wrongpass1" });
      expect(bad.status).toBe(401);
      const good = new Client();
      expect((await good.post("/api/auth/login", { email, password: "testpass123" })).status).toBe(200);
      expect((await good.post("/api/auth/logout")).status).toBe(200);
      expect((await good.get("/api/me")).json.user).toBeNull();
    });

    it("locks an email after 5 failed sign-ins", async () => {
      const email = `lock-${uid}@example.com`;
      await new Client().post("/api/auth/register", { name: "Lock Test", email, password: "testpass123" });
      for (let i = 0; i < 5; i++) expect((await new Client().post("/api/auth/login", { email, password: "badpass99" })).status).toBe(401);
      expect((await new Client().post("/api/auth/login", { email, password: "testpass123" })).status).toBe(429);
    });

    it("enforces roles", async () => {
      expect((await anon.get("/api/bookings")).status).toBe(401);
      const c = await newCustomer("role");
      expect((await c.get("/api/admin/stats")).status).toBe(403);
      expect((await c.post("/api/admin/services", { name: "Hack", durationMinutes: 30, bufferMinutes: 0, priceCents: 0 })).status).toBe(403);
      expect((await admin.get("/api/admin/stats")).status).toBe(200);
    });

    it("blocks cross-site writes", async () => {
      const evil = new Client({ origin: "https://evil.example" });
      evil.cookie = admin.cookie;
      expect((await evil.post("/api/admin/services", { name: "X", durationMinutes: 30, bufferMinutes: 0, priceCents: 0 })).status).toBe(403);
    });

    it("protects the demo reset endpoint", async () => {
      expect((await anon.get("/api/cron/reset-demo")).status).toBe(401);
    });
  });

  describe("booking", () => {
    it("books an open slot, refuses a taken one and a made-up time", async () => {
      const a = await newCustomer("a");
      const b = await newCustomer("b");
      const svc = services[2];
      const [slot] = await openSlots(a, svc.id, 1);
      const ok = await a.post("/api/bookings", { serviceId: svc.id, startsAt: slot, notes: "hello" });
      expect(ok.status).toBe(201);
      const taken = await b.post("/api/bookings", { serviceId: svc.id, startsAt: slot });
      expect(taken.status).toBe(409);
      expect(taken.json.error.code).toBe("slot_taken");
      const odd = new Date(new Date(slot).getTime() + 7 * 60_000).toISOString();
      expect((await b.post("/api/bookings", { serviceId: svc.id, startsAt: odd })).status).toBe(422);
      expect((await a.get("/api/bookings")).json.appointments.some((x: { id: string }) => x.id === ok.json.appointment.id)).toBe(true);
    });

    it("lets exactly one of 12 simultaneous requests win the same slot", async () => {
      const svc = services[0];
      const clients = await Promise.all(Array.from({ length: 12 }, (_, i) => newCustomer(`race${i}`)));
      const [slot] = await openSlots(clients[0], svc.id, 1, 3);
      const results = await Promise.all(clients.map((c) => c.post("/api/bookings", { serviceId: svc.id, startsAt: slot })));
      const codes = results.map((r) => r.status).sort();
      expect(codes.filter((s) => s === 201)).toHaveLength(1);
      expect(codes.filter((s) => s === 409)).toHaveLength(11);
    });

    it("reschedules and cancels; other clients can't touch it", async () => {
      const a = await newCustomer("rs");
      const b = await newCustomer("rs2");
      const svc = services[1];
      const [s1, s2] = await openSlots(a, svc.id, 2, 4);
      const made = await a.post("/api/bookings", { serviceId: svc.id, startsAt: s1 });
      const id = made.json.appointment.id;
      expect((await b.patch(`/api/bookings/${id}`, { action: "cancel" })).status).toBe(404);
      expect((await b.get(`/api/bookings/${id}`)).status).toBe(404);
      const moved = await a.patch(`/api/bookings/${id}`, { action: "reschedule", startsAt: s2 });
      expect(moved.status).toBe(200);
      expect(new Date(moved.json.appointment.startsAt).toISOString()).toBe(s2);
      // The old time is free again.
      expect((await b.post("/api/bookings", { serviceId: svc.id, startsAt: s1 })).status).toBe(201);
      expect((await a.patch(`/api/bookings/${id}`, { action: "status", status: "completed" })).status).toBe(403);
      expect((await a.patch(`/api/bookings/${id}`, { action: "cancel", reason: "test" })).status).toBe(200);
      expect((await a.patch(`/api/bookings/${id}`, { action: "cancel" })).status).toBe(409);
      expect((await a.patch(`/api/bookings/${id}`, { action: "reschedule", startsAt: s1 })).status).toBe(409);

      const notes = await a.get("/api/notifications");
      const kinds = notes.json.items.map((n: { kind: string }) => n.kind);
      expect(kinds).toEqual(expect.arrayContaining(["booking_confirmed", "booking_rescheduled", "booking_cancelled"]));
      expect(notes.json.unread).toBeGreaterThanOrEqual(3);
      expect((await a.patch("/api/notifications", { all: true })).status).toBe(200);
      expect((await a.get("/api/notifications")).json.unread).toBe(0);
      const adminNotes = await admin.get("/api/notifications");
      expect(adminNotes.json.items.some((n: { kind: string }) => n.kind === "admin_cancelled")).toBe(true);
    });

    it("limits how many upcoming bookings one client can hold", async () => {
      const c = await newCustomer("limit");
      const svc = services[4];
      const slots = await openSlots(c, svc.id, 6, 10);
      for (let i = 0; i < 5; i++) expect((await c.post("/api/bookings", { serviceId: svc.id, startsAt: slots[i] })).status).toBe(201);
      const sixth = await c.post("/api/bookings", { serviceId: svc.id, startsAt: slots[5] });
      expect(sixth.status).toBe(409);
      expect(sixth.json.error.code).toBe("booking_limit");
    });

    it("rejects admin bookings and malformed input", async () => {
      expect((await admin.post("/api/bookings", { serviceId: services[0].id, startsAt: new Date().toISOString() })).status).toBe(403);
      const c = await newCustomer("bad");
      expect((await c.post("/api/bookings", { serviceId: "nope", startsAt: "tomorrow" })).status).toBe(422);
      expect((await c.get("/api/availability?serviceId=x&date=2027-02-30")).status).toBe(422);
    });
  });

  describe("admin", () => {
    it("creates, validates and hides services", async () => {
      expect((await admin.post("/api/admin/services", { name: "", durationMinutes: 5, bufferMinutes: 0, priceCents: 0 })).status).toBe(422);
      const made = await admin.post("/api/admin/services", { name: `Test service ${uid}`, description: "", durationMinutes: 40, bufferMinutes: 5, priceCents: 5000, color: "plum" });
      expect(made.status).toBe(201);
      const id = made.json.service.id;
      expect((await anon.get("/api/services")).json.services.some((s: Svc) => s.id === id)).toBe(true);
      expect((await admin.patch(`/api/admin/services/${id}`, { isActive: false })).status).toBe(200);
      expect((await anon.get("/api/services")).json.services.some((s: Svc) => s.id === id)).toBe(false);
    });

    it("edits weekly hours and rejects overlapping ranges", async () => {
      const before = (await admin.get("/api/admin/hours")).json.hours as { weekday: number; startMinute: number; endMinute: number }[];
      const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const toDays = (rows: typeof before) =>
        [0, 1, 2, 3, 4, 5, 6].map((wd) => ({ weekday: wd, intervals: rows.filter((r) => r.weekday === wd).map((r) => ({ start: hh(r.startMinute), end: hh(r.endMinute) })) }));
      const bad = toDays(before);
      bad[1].intervals = [{ start: "09:00", end: "12:00" }, { start: "11:00", end: "13:00" }];
      expect((await admin.put("/api/admin/hours", { days: bad })).status).toBe(422);
      expect((await admin.put("/api/admin/hours", { days: toDays(before) })).status).toBe(200);
      expect((await admin.get("/api/admin/hours")).json.hours).toHaveLength(before.length);
    });

    it("validates and saves booking rules", async () => {
      const { settings } = (await admin.get("/api/admin/settings")).json;
      expect((await admin.put("/api/admin/settings", { ...settings, slotStepMinutes: 7 })).status).toBe(422);
      const body = { slotStepMinutes: settings.slotStepMinutes, minNoticeMinutes: settings.minNoticeMinutes, maxDaysAhead: settings.maxDaysAhead, maxActiveBookings: settings.maxActiveBookings };
      expect((await admin.put("/api/admin/settings", body)).status).toBe(200);
    });

    it("blocks time off over bookings and frees time when removed", async () => {
      const c = await newCustomer("off");
      const svc = services[2];
      const [slot] = await openSlots(c, svc.id, 1, 20);
      const date = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(slot));
      expect((await c.post("/api/bookings", { serviceId: svc.id, startsAt: slot })).status).toBe(201);
      expect((await admin.post("/api/admin/time-off", { date, allDay: true, reason: "test" })).status).toBe(409);
      // A day with no bookings in the far future (book window is 60 days by default; time off can be anywhere).
      const far = new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 10);
      const off = await admin.post("/api/admin/time-off", { date: far, allDay: false, start: "10:00", end: "11:00", reason: "test" });
      expect(off.status).toBe(201);
      expect((await admin.del(`/api/admin/time-off/${off.json.timeOff.id}`)).status).toBe(200);
      expect((await admin.post("/api/admin/time-off", { date: far, allDay: false, start: "11:00", end: "10:00" })).status).toBe(422);
    });

    it("reschedules and cancels for a client and notifies them", async () => {
      const c = await newCustomer("adm");
      const svc = services[0];
      const [s1, s2] = await openSlots(c, svc.id, 2, 6);
      const id = (await c.post("/api/bookings", { serviceId: svc.id, startsAt: s1 })).json.appointment.id;
      expect((await admin.patch(`/api/bookings/${id}`, { action: "status", status: "completed" })).status).toBe(422); // not started yet
      expect((await admin.patch(`/api/bookings/${id}`, { action: "reschedule", startsAt: s2 })).status).toBe(200);
      expect((await admin.patch(`/api/bookings/${id}`, { action: "cancel", reason: "Therapist ill" })).status).toBe(200);
      const items = (await c.get("/api/notifications")).json.items.map((n: { title: string }) => n.title);
      expect(items).toEqual(expect.arrayContaining(["Appointment moved by the studio", "Appointment cancelled by the studio"]));
      const list = await admin.get("/api/admin/appointments?scope=all&q=" + encodeURIComponent(`t-adm-${uid}`));
      expect(list.json.appointments[0].status).toBe("cancelled");
    });

    it("records outcomes for past appointments", async () => {
      const past = await admin.get("/api/admin/appointments?scope=past&status=completed");
      const a = past.json.appointments[0];
      expect((await admin.patch(`/api/bookings/${a.id}`, { action: "status", status: "no_show" })).status).toBe(200);
      expect((await admin.patch(`/api/bookings/${a.id}`, { action: "status", status: "completed" })).status).toBe(200);
    });
  });
});
