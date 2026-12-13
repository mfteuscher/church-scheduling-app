import { expect, type Page } from "@playwright/test";

export async function pickTime(page: Page, label: string, time: string) {
  const [hour, minute] = time.split(":");
  const h = Number(hour);
  await page.getByLabel(label, { exact: true }).click();
  const dialog = page.getByRole("dialog");
  for (const [name, value] of [
    ["Hour", String(h % 12 || 12).padStart(2, "0")],
    ["Minute", minute],
    ["Period", h < 12 ? "AM" : "PM"],
  ]) {
    const group = dialog.getByRole("radiogroup", { name });
    if (name === "Minute")
      await expect(group.getByRole("radio")).toHaveText([
        "00",
        "05",
        "10",
        "15",
        "20",
        "25",
        "30",
        "35",
        "40",
        "45",
        "50",
        "55",
      ]);
    await group.getByRole("radio", { name: value, exact: true }).click();
  }
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
}
