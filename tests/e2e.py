"""
Browser tests for Slotwise (Playwright + axe-core).

  npm run build && npm start            # in one terminal (port 3000)
  pip install playwright && playwright install chromium
  python3 tests/e2e.py http://localhost:3000

Covers: page basics, accessibility (axe), responsive overflow, the full client journey
(register → book → reschedule → cancel → notifications) and the admin journey.
Run against a local/test database: it creates accounts and bookings.
"""
import asyncio, json, re, sys, time
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
AXE = (Path(__file__).parent.parent / "node_modules/axe-core/axe.min.js").read_text()
results, failures = [], []
UID = str(int(time.time()))


def check(name, ok, detail=""):
    results.append(name)
    if not ok:
        failures.append(f"{name}: {detail}")
        print("FAIL", name, detail)


async def axe(page, label):
    await page.add_script_tag(content=AXE)
    r = await page.evaluate("async () => (await axe.run(document, {resultTypes: ['violations']})).violations.map(v => ({id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes[0].target}))")
    check(f"axe {label}", not r, json.dumps(r)[:600])


async def no_overflow(page, label):
    w = await page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    check(f"no horizontal overflow {label}", w <= 0, f"{w}px")


async def basics(page, path, status=200):
    resp = await page.goto(BASE + path)
    check(f"status {path}", resp.status == status, str(resp.status))
    h1 = await page.locator("h1").count()
    check(f"one h1 {path}", h1 == 1, str(h1))
    check(f"title {path}", bool(await page.title()))


async def first_open_slot(page):
    slot = page.locator("fieldset button[aria-pressed]").first
    for _ in range(4):
        try:
            await slot.wait_for(timeout=4000)
            return slot
        except Exception:
            await page.get_by_role("button", name="Next week").click()
    raise RuntimeError("no open slot found")


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        errors = []

        def watch(page):
            page.on("console", lambda m: errors.append(f"{page.url} {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(f"{page.url} {e}"))

        # ---------- public pages ----------
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900})
        page = await ctx.new_page(); watch(page)
        for path in ["/", "/book", "/login", "/register"]:
            await basics(page, path)
            await page.wait_for_timeout(600)
            await axe(page, path)
        resp = await page.goto(BASE + "/no-such-page")
        check("404 status", resp.status == 404, str(resp.status))
        resp = await page.goto(BASE + "/dashboard")
        check("signed-out /dashboard goes to login", "/login?next=%2Fdashboard" in page.url, page.url)
        resp = await page.goto(BASE + "/admin")
        check("signed-out /admin goes to login", "/login" in page.url, page.url)

        await page.goto(BASE + "/")
        await page.keyboard.press("Tab")
        check("skip link is first focus", (await page.evaluate("document.activeElement.textContent")).strip() == "Skip to content")

        for w in [375, 768, 1024, 1440]:
            await page.set_viewport_size({"width": w, "height": 900})
            for path in ["/", "/book", "/register"]:
                await page.goto(BASE + path); await page.wait_for_timeout(400)
                await no_overflow(page, f"{path} @{w}")
        await page.set_viewport_size({"width": 1440, "height": 900})

        # hero widget → booking page keeps the chosen time
        await page.goto(BASE + "/")
        # Use the last day this week with open times, so the booking isn't inside the 2-hour notice window later.
        await page.get_by_role("button", name=re.compile(r"\d+ open")).last.click()
        slot = await first_open_slot(page)
        chosen = await slot.inner_text()
        await slot.click()
        check("hero slot selected", await slot.get_attribute("aria-pressed") == "true")
        await page.get_by_role("button", name="Continue with this time").click()
        await page.wait_for_url(re.compile(r"/book\?service="))
        check("hero hands the time to /book", "start=" in page.url, page.url)
        await page.get_by_role("button", name="Continue to create account").click()
        await page.wait_for_url(re.compile(r"/register\?next="))
        check("signed-out booking asks to register", True)

        # ---------- client journey ----------
        # validation
        await page.get_by_role("button", name="Create account").last.click()
        check("register shows client-side errors", await page.locator(".field-error").count() >= 3)
        await axe(page, "/register with errors")
        await page.get_by_label("Full name").fill("Ellis Test")
        await page.get_by_label("Email").fill(f"ellis-{UID}@example.com")
        await page.get_by_label("Password").fill("bookings2027")
        await page.get_by_role("button", name="Create account").last.click()
        await page.wait_for_url(re.compile(r"/book\?service=.*start="))
        check("register returns to the chosen time", True)
        await page.wait_for_timeout(1200)
        picked = page.locator("fieldset button[aria-pressed=true]")
        check("chosen time still selected after sign-up", await picked.count() == 1)
        await page.get_by_label("Anything we should know?").fill("Prefers morning sessions.")
        await page.get_by_role("button", name="Book appointment").click()
        await expect(page.get_by_role("heading", name="You're booked")).to_be_visible()
        check("booking confirmed in UI", True)
        await axe(page, "booking success")

        await page.get_by_role("link", name="View my appointments").click()
        await page.wait_for_url("**/dashboard")
        await page.get_by_role("heading", name="My appointments").wait_for()
        cards = page.locator("article")
        check("dashboard lists the booking", await cards.count() >= 1)
        check("dashboard shows note", await page.get_by_text("Prefers morning sessions.").count() == 1)
        await axe(page, "/dashboard")

        # bell
        bell = page.get_by_role("button", name=re.compile(r"Notifications, \d+ unread"))
        await expect(bell).to_be_visible(timeout=6000)
        await bell.click()
        await expect(page.locator("#notif-panel").get_by_text("Booking confirmed")).to_be_visible()
        check("bell shows booking notification", True)
        await page.get_by_role("button", name="Mark all as read").click()
        await expect(page.get_by_role("button", name="Notifications", exact=True)).to_be_visible()
        check("mark all read clears badge", True)
        await page.keyboard.press("Escape")

        # reschedule
        await page.get_by_role("button", name="Reschedule").first.click()
        dialog = page.get_by_role("dialog")
        await expect(dialog).to_be_visible()
        try:
            await expect(dialog.get_by_text("Current time")).to_be_visible(timeout=6000)
        except Exception:
            await page.screenshot(path="/tmp/e2e-fail.png")
            raise
        check("reschedule marks current time", True)
        await axe(page, "reschedule dialog")
        await dialog.get_by_role("button", name=re.compile(r"\d+ open")).last.click()
        new_slot = dialog.locator("fieldset button[aria-pressed]").first
        await new_slot.wait_for()
        await new_slot.click()
        await dialog.get_by_role("button", name=re.compile(r"^Move to")).click()
        await expect(page.get_by_role("status").filter(has_text="Moved to")).to_be_visible()
        check("reschedule succeeds", True)

        # cancel
        await page.get_by_role("button", name="Cancel", exact=True).first.click()
        await page.get_by_label("Reason").fill("Testing cancel")
        await page.get_by_role("button", name="Cancel appointment").click()
        await expect(page.get_by_text("Cancelled by you: Testing cancel")).to_be_visible()
        check("cancel moves booking to history", True)

        await page.goto(BASE + "/notifications")
        txt = await page.locator("main").inner_text()
        check("notifications page lists all three events", all(s in txt for s in ["Booking confirmed", "Appointment rescheduled", "Appointment cancelled"]), txt[:300])
        await axe(page, "/notifications")

        # customer can't open admin
        await page.goto(BASE + "/admin")
        check("client is sent away from /admin", page.url.endswith("/dashboard"), page.url)

        # mobile menu
        m = await browser.new_context(viewport={"width": 375, "height": 800}, is_mobile=True)
        await m.add_cookies(await ctx.cookies())
        mp = await m.new_page(); watch(mp)
        await mp.goto(BASE + "/dashboard")
        await no_overflow(mp, "/dashboard @375")
        await mp.get_by_role("button", name="Open menu").click()
        await mp.locator("#mobile-nav").get_by_role("link", name="Book").click()
        await mp.wait_for_url("**/book")
        check("mobile menu navigates", True)
        await m.close()

        # sign out
        await page.goto(BASE + "/dashboard")
        await page.get_by_role("button", name="Sign out").click()
        await page.wait_for_url(BASE + "/")
        await page.goto(BASE + "/dashboard")
        check("signed out", "/login" in page.url)
        await ctx.close()

        # ---------- admin journey ----------
        actx = await browser.new_context(viewport={"width": 1440, "height": 900})
        a = await actx.new_page(); watch(a)
        await a.goto(BASE + "/login")
        await a.get_by_role("button", name="Try as the studio admin (Maya)").click()
        await a.wait_for_url("**/admin")
        check("demo admin sign-in", True)
        for path in ["/admin", "/admin/calendar", "/admin/appointments", "/admin/services", "/admin/availability", "/admin/notifications"]:
            await basics(a, path)
            await axe(a, path)
            for w in [375, 1024]:
                await a.set_viewport_size({"width": w, "height": 900})
                await no_overflow(a, f"{path} @{w}")
            await a.set_viewport_size({"width": 1440, "height": 900})

        await a.goto(BASE + "/admin")
        today_tile = await a.locator("dl dd").first.inner_text()
        check("today tile is a number", today_tile.strip().isdigit(), today_tile)

        # calendar event dialog
        await a.goto(BASE + "/admin/calendar?week=" + time.strftime("%Y-%m-%d", time.gmtime(time.time() + 7 * 86400)))
        ev = a.get_by_role("region", name="Week calendar").get_by_role("button").first
        await ev.click()
        await expect(a.get_by_role("dialog")).to_be_visible()
        check("calendar event opens details", await a.get_by_role("dialog").get_by_role("link").count() >= 1)
        await axe(a, "calendar dialog")
        await a.keyboard.press("Escape")

        # appointments search + filter
        await a.goto(BASE + "/admin/appointments?scope=all")
        await a.get_by_label("Search").fill(f"ellis-{UID}")
        await a.get_by_label("Status").select_option("cancelled")
        await a.get_by_role("button", name="Apply").click()
        await a.wait_for_url(re.compile("status=cancelled"))
        rows = a.get_by_role("list", name="Appointments").locator("> li")
        check("search + status filter finds the cancelled test booking", await rows.count() == 1, str(await rows.count()))

        # services: add
        await a.goto(BASE + "/admin/services")
        await a.get_by_role("button", name="Add service").click()
        d = a.get_by_role("dialog")
        await d.get_by_label("Name").fill("")
        await d.get_by_role("button", name="Add service").click()
        await expect(d.locator(".field-error")).to_have_count(1)
        check("service form shows server validation", True)
        await d.get_by_label("Name").fill(f"Pilates intro {UID}")
        await d.get_by_role("button", name="Add service").click()
        await expect(a.get_by_role("heading", name=f"Pilates intro {UID}")).to_be_visible()
        check("service added", True)

        # availability: hours button state, time off add/remove
        await a.goto(BASE + "/admin/availability")
        save = a.get_by_role("button", name="Save opening hours")
        check("save hours disabled until a change", await save.is_disabled())
        far = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 300 * 86400))
        await a.get_by_label("Date").fill(far)
        await a.get_by_label("Reason").fill(f"E2E {UID}")
        await a.get_by_role("button", name="Add time off").click()
        await expect(a.get_by_text(f"E2E {UID}")).to_be_visible()
        check("time off added", True)
        item = a.locator("li", has_text=f"E2E {UID}")
        await item.get_by_role("button", name="Remove").click()
        await expect(a.get_by_text(f"E2E {UID}")).to_have_count(0)
        check("time off removed", True)

        # admin notifications include the test client's activity
        await a.goto(BASE + "/admin/notifications")
        check("admin notified of client cancellation", await a.get_by_text("Ellis Test cancelled").count() >= 1)
        await actx.close()

        # Expected: the 404 page itself, and the 422 from the deliberate invalid service form test.
        errors = [e for e in errors if "no-such-page" not in e and "status of 422" not in e]
        check("no console errors", not errors, "\n".join(errors[:10]))
        await browser.close()

    print(f"\n{len(results) - len(failures)}/{len(results)} checks passed")
    sys.exit(1 if failures else 0)


asyncio.run(main())
