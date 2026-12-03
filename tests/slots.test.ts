import { describe, expect, it } from "vitest";
import { computeDaySlots, isOpenSlot, overlaps, type SlotInput } from "@/lib/slots";
import { addDays, dateKeyInTz, isDateKey, startOfWeek, weekdayOf, zonedInstant } from "@/lib/time";

const TZ = "America/New_York";
// Monday 2027-03-01, 09:00–12:00 working hours
const base = (over: Partial<SlotInput> = {}): SlotInput => ({
  dateKey: "2027-03-01",
  timezone: TZ,
  hours: [{ weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 }],
  durationMinutes: 60,
  bufferMinutes: 0,
  stepMinutes: 30,
  minNoticeMinutes: 0,
  maxDaysAhead: 60,
  now: new Date("2027-02-20T12:00:00Z"),
  busy: [],
  ...over,
});
const times = (input: SlotInput, state?: string) =>
  computeDaySlots(input)
    .slots.filter((s) => !state || s.state === state)
    .map((s) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(s.start));

describe("time helpers", () => {
  it("validates date keys", () => {
    expect(isDateKey("2027-02-28")).toBe(true);
    expect(isDateKey("2027-02-29")).toBe(false);
    expect(isDateKey("27-2-1")).toBe(false);
  });
  it("converts local wall time to the right instant, including DST", () => {
    expect(zonedInstant("2027-01-15", 9 * 60, TZ).toISOString()).toBe("2027-01-15T14:00:00.000Z"); // EST
    expect(zonedInstant("2027-07-15", 9 * 60, TZ).toISOString()).toBe("2027-07-15T13:00:00.000Z"); // EDT
  });
  it("does calendar maths on date keys", () => {
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(weekdayOf("2027-03-01")).toBe(1);
    expect(startOfWeek("2027-03-07")).toBe("2027-03-01");
    expect(dateKeyInTz(new Date("2027-03-02T03:00:00Z"), TZ)).toBe("2027-03-01");
  });
});

describe("computeDaySlots", () => {
  it("only offers starts where the whole service fits in working hours", () => {
    expect(times(base())).toEqual(["09:00", "09:30", "10:00", "10:30", "11:00"]);
  });

  it("supports split days (lunch break)", () => {
    const input = base({ hours: [{ weekday: 1, startMinute: 540, endMinute: 600 }, { weekday: 1, startMinute: 660, endMinute: 720 }] });
    expect(times(input)).toEqual(["09:00", "11:00"]);
  });

  it("marks slots that overlap an appointment as taken, including the buffer", () => {
    const busy = [{ start: zonedInstant("2027-03-01", 600, TZ), end: zonedInstant("2027-03-01", 660, TZ) }]; // 10–11
    expect(times(base({ busy }), "open")).toEqual(["09:00", "11:00"]);
    // With a 15-minute buffer, 09:00 (blocks until 10:15) now collides with 10:00.
    expect(times(base({ busy, bufferMinutes: 15 }), "open")).toEqual(["11:00"]);
  });

  it("treats ranges as half-open: back-to-back is allowed", () => {
    expect(overlaps({ start: new Date(0), end: new Date(10) }, { start: new Date(10), end: new Date(20) })).toBe(false);
    expect(overlaps({ start: new Date(0), end: new Date(11) }, { start: new Date(10), end: new Date(20) })).toBe(true);
  });

  it("hides times inside the minimum notice window", () => {
    const now = zonedInstant("2027-03-01", 8 * 60, TZ); // 08:00 local
    expect(times(base({ now, minNoticeMinutes: 120 }), "open")).toEqual(["10:00", "10:30", "11:00"]);
    expect(times(base({ now, minNoticeMinutes: 120 }), "past")).toEqual(["09:00", "09:30"]);
  });

  it("reports closed days and days outside the booking window", () => {
    expect(computeDaySlots(base({ dateKey: "2027-03-02" })).status).toBe("closed");
    expect(computeDaySlots(base({ dateKey: "2027-02-19" })).status).toBe("before_today");
    expect(computeDaySlots(base({ maxDaysAhead: 5 })).status).toBe("too_far");
  });

  it("keeps wall-clock hours across the spring DST change", () => {
    // 2027-03-14 is the US spring-forward Sunday; open it for the test.
    const input = base({ dateKey: "2027-03-14", hours: [{ weekday: 0, startMinute: 540, endMinute: 660 }] });
    expect(times(input)).toEqual(["09:00", "09:30", "10:00"]);
    expect(computeDaySlots(input).slots[0].start.toISOString()).toBe("2027-03-14T13:00:00.000Z");
  });

  it("isOpenSlot accepts only exact open starts", () => {
    const day = computeDaySlots(base());
    expect(isOpenSlot(day, zonedInstant("2027-03-01", 540, TZ))).toBe(true);
    expect(isOpenSlot(day, zonedInstant("2027-03-01", 545, TZ))).toBe(false);
  });
});
