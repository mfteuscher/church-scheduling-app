import { pickTime } from "./time-picker";
import { createHmac } from "node:crypto";
import { test, expect, type BrowserContext } from "@playwright/test";
const origin = "http://127.0.0.1:4100";
async function login(context: BrowserContext, role = "admin") {
  const token = `test-token-${role}`;
  const signature = createHmac(
    "sha256",
    "e2e-only-secret-that-is-at-least-32-characters",
  )
    .update(token)
    .digest("base64");
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: encodeURIComponent(`${token}.${signature}`),
      url: origin,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}
test("anonymous booking, calendar export, admin conflict, rescheduling, and cancellation", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Schedule an interview" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /minutes$/ }).first(),
  ).toBeVisible();
  await expect(page.locator(".booking-calendar th")).toHaveText([
    "Su",
    "Mo",
    "Tu",
    "We",
    "Th",
    "Fr",
    "Sa",
  ]);
  await page.screenshot({
    path: "test-results/booking-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: /minutes$/ })
    .first()
    .click();
  await page.getByLabel("First name", { exact: true }).fill("Ada");
  await page.getByLabel("Last name", { exact: true }).fill("Lovelace");
  await page.getByRole("button", { name: "Confirm interview" }).click();
  await expect(
    page.getByRole("heading", { name: "Your interview is confirmed" }),
  ).toBeVisible();
  const reservation = new URL(page.url()).pathname;
  const calendar = await page.request.get(
    `/api${reservation.replace("/reservation/", "/reservations/")}/calendar`,
  );
  expect(calendar.ok()).toBeTruthy();
  expect((await calendar.text()).replace(/\r\n /g, "")).toContain(reservation);
  const first = await page.request.get("/api/availability");
  expect(JSON.stringify(await first.json())).not.toContain("Lovelace");
  await login(context);
  await page.goto("/dashboard");
  await expect(page.getByText("Administrator", { exact: true })).toBeVisible();
  await expect(page.getByText("Ada Lovelace", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  const before = await (await page.request.get("/api/staff")).json();
  const interview = before.interviews.find(
    (i: { lastName: string }) => i.lastName === "Lovelace",
  );
  expect(interview.memberId).toBe("m1");
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver",
  }).format(interview.start);
  const blocked = await page.request.patch("/api/staff", {
    headers: { origin },
    data: {
      resource: "schedule",
      payload: {
        memberId: "m1",
        duration: 10,
        windows: before.availability.filter(
          (a: { memberId: string }) => a.memberId === "m1",
        ),
        dates: [date],
      },
    },
  });
  expect(blocked.ok()).toBeTruthy();
  await page.reload();
  await expect(
    page.getByText("Needs attention", { exact: true }),
  ).toBeVisible();
  await context.clearCookies();
  await page.goto(reservation);
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /minutes$/ }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /minutes$/ })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Reschedule interview", exact: true })
    .click();
  await expect(
    page.getByText("Update your calendar", { exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(reservation);
  await page
    .getByRole("button", { name: "Cancel interview", exact: true })
    .click();
  await page.getByRole("button", { name: "Yes, cancel interview" }).click();
  await expect(
    page.getByRole("heading", { name: "Interview canceled" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("anonymous and unapproved users cannot access staff data or mutations", async ({
  page,
  context,
}) => {
  expect((await page.request.get("/api/staff")).status()).toBe(401);
  expect(
    (
      await page.request.patch("/api/staff", {
        headers: { origin },
        data: { resource: "schedule", payload: {} },
      })
    ).status(),
  ).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/sign-in/);
  await login(context, "stranger");
  expect((await page.request.get("/api/staff")).status()).toBe(401);
});
test("presidency lands on personal interviews and cannot edit the roster", async ({
  page,
  context,
}) => {
  await login(context, "presidency");
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "My interviews" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Presidency", exact: true }),
  ).toHaveCount(0);
  expect(
    (
      await page.request.patch("/api/staff", {
        headers: { origin },
        data: {
          resource: "invite",
          payload: { position: 0, email: "changed@example.com" },
        },
      })
    ).status(),
  ).toBe(403);
});
test("mobile booking stays usable without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /minutes$/ }).first(),
  ).toBeVisible();
  const member = page.getByRole("combobox", { name: "Meet with" });
  await expect(member).toHaveText("Any available member");
  await member.click();
  await page.getByRole("option", { name: /James Second/ }).click();
  await expect(member).toContainText("James Second");
  await member.press("Enter");
  await page.getByRole("option", { name: "Any available member" }).click();
  await expect(member).toHaveText("Any available member");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/booking-mobile.png",
    fullPage: true,
  });
});
test("admin can edit availability and the roster through the dashboard forms", async ({
  page,
  context,
}) => {
  await login(context);
  await page.goto("/dashboard");
  const scope = page.getByRole("combobox", { name: "Show interviews for" });
  await expect(scope).toHaveText("All presidency members");
  await scope.click();
  await page.getByRole("option", { name: "Peter Third" }).click();
  await expect(scope).toHaveText("Peter Third");
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  await page.getByRole("combobox", { name: "Schedule for" }).click();
  await page.getByRole("option", { name: "Peter Third" }).click();
  await page.getByLabel("Interview length (minutes)").fill("20");
  await page
    .getByRole("button", { name: "Save availability", exact: true })
    .click();
  await expect(
    page.getByText("Availability saved.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Presidency", exact: true }).click();
  const card = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText("2nd Counselor", { exact: true }) });
  await card.getByLabel("Incoming member’s email").fill("pending@example.com");
  await card.getByRole("button", { name: "Invite replacement" }).click();
  await expect(page.getByLabel("Invitation link")).toBeVisible();
  await expect(
    card.getByText("Invitation pending", { exact: true }),
  ).toBeVisible();
  const result = await (await page.request.get("/api/staff")).json();
  expect(
    result.members.find((m: { id: string }) => m.id === "m3"),
  ).toMatchObject({ duration: 20, active: true });
});
test("username/password login and password changes work without Google or public signup", async ({
  page,
  context,
}) => {
  await page.goto("/sign-in");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toHaveCount(0);
  await page.getByLabel("Username", { exact: true }).fill("passwordadmin");
  await page
    .getByLabel("Password", { exact: true })
    .fill("test-password-only-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByText("Administrator", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByLabel("Current password").fill("test-password-only-123");
  await page
    .getByLabel("New password", { exact: true })
    .fill("updated-test-password-456");
  await page
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await expect(
    page.getByText("Password changed.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.goto("/sign-in");
  await page.getByLabel("Username", { exact: true }).fill("passwordadmin");
  await page
    .getByLabel("Password", { exact: true })
    .fill("updated-test-password-456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  const reset = await page.request.post("/api/auth/change-password", {
    headers: { origin },
    data: {
      currentPassword: "updated-test-password-456",
      newPassword: "test-password-only-123",
      revokeOtherSessions: true,
    },
  });
  expect(reset.ok()).toBe(true);
  await context.clearCookies();
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name: "Intruder",
      email: "intruder@example.com",
      username: "intruder",
      password: "unapproved-password-123",
    },
  });
  expect(signup.ok()).toBe(false);
});

test("invitation onboarding transfers only selected interviews and shows cancellation texting notes", async ({
  page,
  context,
}) => {
  await login(context);
  await page.goto("/dashboard");
  const data = await (
    await page.request.get("/api/availability?memberId=m3")
  ).json();
  const tokens: string[] = [];
  for (const [index, name] of [
    "Adopt Interview",
    "Cancel Interview",
  ].entries()) {
    const slot = data.slots[index];
    const booking = await page.request.post("/api/bookings", {
      headers: { origin },
      data: {
        firstName: name.split(" ")[0],
        lastName: "Handoff",
        memberId: "m3",
        start: slot.start,
        end: slot.end,
      },
    });
    expect(booking.ok()).toBe(true);
    tokens.push((await booking.json()).token);
  }
  const invitation = await page.request.patch("/api/staff", {
    headers: { origin },
    data: {
      resource: "invite",
      payload: { position: 2, email: "incoming@example.com" },
    },
  });
  expect(invitation.ok()).toBe(true);
  const { token } = await invitation.json();
  await context.clearCookies();
  await page.goto(`/invite/${token}`);
  await page.getByLabel("Your name").fill("Incoming Member");
  await page.getByLabel("Username", { exact: true }).fill("incoming");
  await page
    .getByLabel("Password", { exact: true })
    .fill("incoming-test-password-123");
  await page
    .getByRole("button", { name: "Create account and continue" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Set up as 2nd Counselor" }),
  ).toBeVisible();
  expect((await page.request.get("/api/staff")).status()).toBe(401);
  // An empty weekly schedule is allowed; adopted interviews are explicit one-off commitments.
  await page
    .getByRole("button", { name: "Save and review interviews" })
    .click();
  await expect(page.getByText("Adopt Handoff", { exact: true })).toBeVisible();
  await page.getByLabel("Adopt Handoff", { exact: false }).check();
  await page.getByRole("button", { name: "Review handoff" }).click();
  await page.getByRole("button", { name: "Complete onboarding" }).click();
  await expect(
    page.getByRole("heading", { name: "My interviews" }),
  ).toBeVisible();
  await expect(
    page.getByText("Text these people: their interviews were canceled", {
      exact: true,
    }),
  ).toBeVisible();
  const snapshot = await (await page.request.get("/api/staff")).json();
  const old = snapshot.members.find((m: { id: string }) => m.id === "m3");
  expect(old.active).toBe(false);
  const adopted = snapshot.interviews.find(
    (i: { firstName: string }) => i.firstName === "Adopt",
  );
  const canceled = snapshot.interviews.find(
    (i: { firstName: string }) => i.firstName === "Cancel",
  );
  expect(adopted.conflict).toBe(false);
  expect(adopted.status).toBe("confirmed");
  expect(canceled.status).toBe("canceled");
  expect(snapshot.notices).toHaveLength(1);
  await page.getByRole("button", { name: "Marked as texted" }).click();
  await expect(
    page.getByText("Text these people: their interviews were canceled", {
      exact: true,
    }),
  ).toHaveCount(0);
  await page.goto(`/reservation/${tokens[1]}`);
  await expect(
    page.getByRole("heading", { name: "Interview canceled" }),
  ).toBeVisible();
});
test("grouped schedule editor saves multiple ranges per day and validates collapsed days", async ({
  page,
  context,
}) => {
  await login(context);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  await page.getByRole("combobox", { name: "Schedule for" }).click();
  await page.getByRole("option", { name: "James Second" }).click();
  await page.getByRole("button", { name: /^Monday,/ }).click();
  const before = await (await page.request.get("/api/staff")).json();
  await pickTime(page, "Monday range 1 start", "08:00");
  await pickTime(page, "Monday range 1 end", "09:00");
  await page
    .getByRole("region", { name: /^Monday,/ })
    .getByRole("button", { name: "Add time range", exact: true })
    .click();
  await pickTime(page, "Monday range 2 start", "18:00");
  await pickTime(page, "Monday range 2 end", "20:00");
  await page.getByRole("button", { name: /^Tuesday,/ }).click();
  await page
    .getByRole("button", { name: "Remove Tuesday range 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save availability", exact: true })
    .click();
  await expect(
    page.getByText("Availability saved.", { exact: true }),
  ).toBeVisible();
  const saved = await (await page.request.get("/api/staff")).json();
  expect(
    saved.availability
      .filter(
        (a: { memberId: string; weekday: number }) =>
          a.memberId === "m2" && a.weekday === 1,
      )
      .map((a: { startMinute: number; endMinute: number }) => [
        a.startMinute,
        a.endMinute,
      ]),
  ).toEqual([
    [480, 540],
    [1080, 1200],
  ]);
  expect(
    saved.availability.filter(
      (a: { memberId: string; weekday: number }) =>
        a.memberId === "m2" && a.weekday === 2,
    ),
  ).toHaveLength(0);
  expect(saved.exceptions).toEqual(before.exceptions);
  await page.reload();
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  await page.getByRole("combobox", { name: "Schedule for" }).click();
  await page.getByRole("option", { name: "James Second" }).click();
  await page.getByRole("button", { name: /^Monday,/ }).click();
  await expect(
    page.getByLabel("Monday range 2 end", { exact: true }),
  ).toHaveText("08:00 PM");
  await page
    .getByRole("region", { name: /^Monday,/ })
    .getByRole("button", { name: "Add time range", exact: true })
    .click();
  await page.getByRole("button", { name: /^Wednesday,/ }).click();
  await page
    .getByRole("button", { name: "Save availability", exact: true })
    .click();
  await expect(
    page.getByText("Enter a start and end time for every Monday range.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Monday range 3 start", { exact: true }),
  ).toBeVisible();
  await pickTime(page, "Monday range 3 start", "18:30");
  await pickTime(page, "Monday range 3 end", "19:30");
  await page
    .getByRole("button", { name: "Save availability", exact: true })
    .click();
  await expect(
    page.getByText(
      "Monday time ranges overlap. Adjust or remove an overlapping range.",
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove Monday range 3", exact: true })
    .click();
  const timeField = page.getByLabel("Monday range 1 start", { exact: true });
  const clock = timeField.locator("svg");
  await page.setViewportSize({ width: 359, height: 844 });
  await expect(clock).toBeHidden();
  await page.setViewportSize({ width: 360, height: 844 });
  await expect(clock).toBeVisible();
  await expect(clock).toHaveCSS("width", "16px");
  expect(
    await timeField.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await pickTime(page, "Monday range 1 start", "00:05");
  await expect(
    page.getByLabel("Monday range 1 start", { exact: true }),
  ).toHaveText("12:05 AM");
  const memberBox = (await page.getByLabel("Schedule for").boundingBox())!;
  const saveButton = page.getByRole("button", {
    name: "Save availability",
    exact: true,
  });
  await expect(saveButton.locator("svg")).toBeVisible();
  await expect(saveButton.getByText("availability", { exact: true })).toHaveCSS(
    "position",
    "absolute",
  );
  const saveBox = (await saveButton.boundingBox())!;
  expect(saveBox.x).toBeGreaterThan(memberBox.x + memberBox.width);
  expect(saveBox.y).toBeCloseTo(memberBox.y, 0);
  expect(saveBox.height).toBe(memberBox.height);
  const startBox = (await page
    .getByLabel("Monday range 1 start", { exact: true })
    .boundingBox())!;
  const endBox = (await page
    .getByLabel("Monday range 1 end", { exact: true })
    .boundingBox())!;
  const dateBox = (await page
    .getByLabel("Unavailable date", { exact: true })
    .boundingBox())!;
  const addBox = (await page
    .getByRole("button", { name: "Add", exact: true })
    .boundingBox())!;
  const cardBox = await page.evaluate(() => {
    const card = document
      .querySelector('[aria-label="Monday range 1 start"]')
      ?.closest("[data-slot=card]");
    const rect = card!.getBoundingClientRect();
    return { left: rect.left, right: rect.right };
  });
  const removeBox = (await page
    .getByRole("button", { name: "Remove Monday range 1", exact: true })
    .boundingBox())!;
  expect(removeBox.x).toBeGreaterThan(endBox.x + endBox.width);
  expect(removeBox.y).toBeCloseTo(endBox.y, 0);
  expect(startBox.width).toBeGreaterThan(100);
  expect(endBox.x).toBeGreaterThan(startBox.x + startBox.width + 4);
  expect(startBox.x).toBeGreaterThanOrEqual(cardBox.left + 8);
  expect(endBox.x + endBox.width).toBeLessThanOrEqual(cardBox.right - 8);
  expect(dateBox.x + dateBox.width).toBeLessThan(addBox.x);
  expect(Math.abs(dateBox.height - addBox.height)).toBeLessThanOrEqual(1);
  expect(
    Math.abs(dateBox.y + dateBox.height - (addBox.y + addBox.height)),
  ).toBeLessThanOrEqual(1);
});

test("date picker selects days off with the keyboard and persists them", async ({
  page,
  context,
}) => {
  await login(context);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  await page.getByRole("combobox", { name: "Schedule for" }).click();
  await page.getByRole("option", { name: "James Second" }).click();
  const picker = page.getByLabel("Unavailable date", { exact: true });
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  const today = await page.evaluate(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(
      new Date(),
    ),
  );
  const nextDay = new Date(`${today}T12:00:00`);
  nextDay.setDate(nextDay.getDate() + 1);
  const selected = new Intl.DateTimeFormat("en-CA").format(nextDay);
  const selectedLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(nextDay);
  await picker.focus();
  await page.keyboard.press("Enter");
  const popup = page.getByRole("dialog", { name: "Unavailable date calendar" });
  await expect(popup).toBeVisible();
  await expect(
    popup.getByRole("gridcell", { selected: false }).first(),
  ).toBeVisible();
  await expect(page.locator('[role="gridcell"]:focus')).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(popup).not.toBeVisible();
  await expect(picker).toBeFocused();
  await expect(picker).not.toContainText("Pick a date");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(picker).toContainText("Pick a date");
  await page
    .getByRole("button", { name: "Save availability", exact: true })
    .click();
  await expect(
    page.getByText("Availability saved.", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Availability", exact: true }).click();
  await page.getByRole("combobox", { name: "Schedule for" }).click();
  await page.getByRole("option", { name: "James Second" }).click();
  const saved = await (await page.request.get("/api/staff")).json();
  expect(saved.exceptions).toContainEqual(
    expect.objectContaining({ memberId: "m2", date: selected }),
  );
  await picker.click();
  await expect(popup).toBeVisible();
  if (
    !(await popup
      .getByRole("gridcell", { name: selectedLabel, exact: true })
      .count())
  )
    await popup
      .getByRole("button", { name: "Next month", exact: true })
      .click();
  await expect(
    popup.getByRole("gridcell", { name: selectedLabel, exact: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
});
