import { createHmac } from "node:crypto";
import { test, expect, type Locator } from "@playwright/test";

async function contrast(locator: Locator) {
  return locator.evaluate((element) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const blend = (front: number[], back: number[]) => {
      const alpha = front[3] / 255;
      return front
        .slice(0, 3)
        .map((value, i) => value * alpha + back[i] * (1 - alpha))
        .concat(255);
    };
    const ancestors: Element[] = [];
    for (let node: Element | null = element; node; node = node.parentElement)
      ancestors.unshift(node);
    const background = ancestors.reduce(
      (color, node) =>
        blend(rgba(getComputedStyle(node).backgroundColor), color),
      [255, 255, 255, 255],
    );
    const foreground = blend(rgba(getComputedStyle(element).color), background);
    const luminance = (color: number[]) =>
      color
        .slice(0, 3)
        .map((value) => {
          const channel = value / 255;
          return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        })
        .reduce(
          (total, value, i) => total + value * [0.2126, 0.7152, 0.0722][i],
          0,
        );
    const a = luminance(foreground),
      b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`${colorScheme} system theme keeps booking and staff text readable`, async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme });
    const check = async () => {
      const controls = page.locator(
        'h1,h2,label,input:not([type="hidden"]),select,button:not(:disabled),a,p',
      );
      for (const element of await controls.all()) {
        if (!(await element.isVisible())) continue;
        if (
          !(await element.textContent()) &&
          !(await element.getAttribute("value")) &&
          !(await element.getAttribute("type"))
        )
          continue;
        const name = (
          (await element.textContent()) ||
          (await element.getAttribute("aria-label")) ||
          (await element.getAttribute("id")) ||
          "control"
        )
          .trim()
          .slice(0, 80);
        expect(await contrast(element), name).toBeGreaterThanOrEqual(4.5);
      }
    };
    await page.goto("/sign-in");
    await page.getByLabel("Username", { exact: true }).fill("admin");
    await check();
    const token = "test-token-admin";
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
        url: "http://127.0.0.1:4100",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.goto("/dashboard");
    await page
      .getByRole("button", { name: "Availability", exact: true })
      .click();
    await page.getByRole("combobox", { name: "Schedule for" }).click();
    await page.getByRole("option", { name: "James Second" }).click();
    await page.getByLabel("Sunday range 1 start", { exact: true }).waitFor();
    await check();
    await page.getByRole("button", { name: /^Tuesday,/ }).click();
    await check();
    await page.goto("/");
    await page
      .getByRole("heading", { name: "Schedule an interview" })
      .waitFor();
    await check();
  });
}
