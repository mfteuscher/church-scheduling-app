import { createHmac } from "node:crypto";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
const origin = "http://127.0.0.1:4100";
async function login(context: BrowserContext, user = "admin") {
  const token = `test-token-${user}`;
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
async function watchForAdoptionPage(page: Page) {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (
        /Choose interviews to adopt|No interviews to inherit|Complete the handoff\?/.test(
          document.body?.textContent || "",
        )
      )
        sessionStorage.setItem("saw-adoption-page", "yes");
    }).observe(document, { subtree: true, childList: true });
  });
}

test("returning to a saved draft with no interviews completes onboarding without showing adoption", async ({
  page,
  context,
}) => {
  await login(context, "resuming");
  await watchForAdoptionPage(page);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "My interviews" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("saw-adoption-page")),
  ).toBeNull();
  const snapshot = await (await page.request.get("/api/staff")).json();
  expect(snapshot.staff.role).toBe("presidency");
  const member = snapshot.members.find(
    (m: { id: string }) => m.id === snapshot.staff.memberId,
  );
  expect(member).toMatchObject({
    active: true,
    duration: 20,
    email: "resuming@example.com",
  });
  expect(
    snapshot.availability.filter(
      (w: { memberId: string }) => w.memberId === member.id,
    ),
  ).toMatchObject([{ weekday: 1, startMinute: 480, endMinute: 540 }]);
  const repeated = await page.request.post("/api/onboarding/saved-onboarding", {
    headers: { origin },
    data: { action: "completeIfEmpty", payload: {} },
  });
  expect(await repeated.json()).toEqual({ completed: true });
});

test("saving availability skips empty adoption and activates the position immediately", async ({
  page,
  context,
}) => {
  await login(context);
  const invitation = await page.request.patch("/api/staff", {
    headers: { origin },
    data: {
      resource: "invite",
      payload: { position: 0, email: "no-adoption@example.com" },
    },
  });
  expect(invitation.ok()).toBe(true);
  const { token } = await invitation.json();
  await context.clearCookies();
  await login(context, "new-onboarding");
  await watchForAdoptionPage(page);
  await page.goto(`/invite/${token}`);
  await page
    .getByRole("button", { name: "Accept invitation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add time range", exact: true })
    .click();
  await page.getByLabel("Monday range 1 start", { exact: true }).fill("18:00");
  await page.getByLabel("Monday range 1 end", { exact: true }).fill("20:00");
  expect((await page.request.get("/api/staff")).status()).toBe(401);
  await page
    .getByRole("button", { name: "Complete onboarding", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "My interviews" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("saw-adoption-page")),
  ).toBeNull();
  const snapshot = await (await page.request.get("/api/staff")).json();
  expect(snapshot.staff.role).toBe("presidency");
  expect(
    snapshot.availability.filter(
      (w: { memberId: string }) => w.memberId === snapshot.staff.memberId,
    ),
  ).toMatchObject([{ weekday: 1, startMinute: 1080, endMinute: 1200 }]);
  expect(snapshot.notices).toHaveLength(0);
  expect(
    snapshot.members.find(
      (m: { email: string }) => m.email === "resuming@example.com",
    ).active,
  ).toBe(false);
});
