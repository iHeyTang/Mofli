import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
test("geometry presets and appearance controls remain independent", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:14517/reference.html");
  await expect(page.locator("#skin-select option")).toHaveText([
    "Bloub",
    "Mallow",
    "Pip",
    "Pebble",
  ]);
  await page.getByRole("slider", { name: "体宽", exact: true }).fill("1.2");
  await expect(
    page.getByRole("slider", { name: "体宽", exact: true }),
  ).toHaveValue("1.2");
  await page.locator('[data-shape="6"]').click();
  await page.locator('[data-state="wide"]').click();
  await page.locator("#ink").fill("#3b93f0");
  await expect(page.locator("#state-code")).toHaveText("WIDE");
  await expect(
    page.getByRole("slider", { name: "体宽", exact: true }),
  ).toHaveValue("1.2");
  const downloading = page.waitForEvent("download");
  await page.locator("#save-skin").click();
  const file = await downloading;
  const saved = JSON.parse(await readFile((await file.path())!, "utf8"));
  expect(saved.rigConfig.bodyWidth).toBe(1.2);
  expect(saved.rigConfig.shape).toBe(6);
  expect(saved.colors.body).toBe("#3b93f0");
  expect(saved.pose).toBeUndefined();
  await page.selectOption("#skin-select", "mofli-dough");
  await expect(page.locator('[data-shape="8"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#state-code")).toHaveText("WIDE");
  await expect(
    page.getByRole("slider", { name: "体宽", exact: true }),
  ).toHaveValue("1");
  await page.screenshot({
    path: "test-results/character-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "test-results/character-mobile.png",
    fullPage: true,
  });
});
