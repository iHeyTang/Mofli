import { test, expect } from "@playwright/test";

test("motion dock stays fixed across collections and remembers manual resizing", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:14517/");
  const dock = page.locator(".motion-dock-resizable");
  const height = () => dock.evaluate((el) => el.getBoundingClientRect().height);
  const initial = await height();
  const preview = page.locator(".preview-frame");
  const initialPreview = await preview.boundingBox();
  for (const name of ["动作", "表情"]) {
    await dock.getByRole("tab", { name: new RegExp(name) }).click();
    expect(await height()).toBe(initial);
    expect(await preview.boundingBox()).toEqual(initialPreview);
    const labels = await dock.locator(".motion-tile span").allTextContents();
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((label) => /[\u4e00-\u9fff]/.test(label))).toBe(true);
  }
  const handle = dock.getByRole("separator");
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 80, {
    steps: 8,
  });
  await page.mouse.up();
  expect(await height()).toBe(initial + 80);
  await handle.focus();
  await page.keyboard.press("ArrowDown");
  expect(await height()).toBe(initial + 56);
  await page.reload();
  expect(await height()).toBe(initial + 56);
  await dock.getByRole("tab", { name: /动作/ }).click();
  // Curated 24 actions partition cleanly into 标志(12) / 肢体(8) / 特效(4) without changing dock height
  const filters = dock.getByRole("group", { name: "动作场景筛选" });
  await expect(dock.locator("[data-state]")).toHaveCount(24);
  for (const hidden of ["wink", "wide", "egg", "hexagon"]) {
    await expect(dock.locator(`[data-state="${hidden}"]`)).toHaveCount(0);
  }
  await filters.getByRole("button", { name: "标志", exact: true }).click();
  await expect(dock.locator("[data-state]")).toHaveCount(12);
  await expect(dock.locator('[data-state="doze-nod"]')).toHaveText("睡觉打盹");
  await expect(dock.locator('[data-state="victory-hop"]')).toHaveText("任务完成");
  await filters.getByRole("button", { name: "肢体", exact: true }).click();
  await expect(dock.locator("[data-state]")).toHaveCount(8);
  await filters.getByRole("button", { name: "特效", exact: true }).click();
  await expect(dock.locator("[data-state]")).toHaveCount(4);
  await expect(dock.locator('[data-state="orbit-warmup"]')).toHaveText("光环旋转");
  await expect(dock.locator('[data-state="joy-twirl"]')).toHaveText("流光彩带");
  await expect(dock.locator('[data-state="boot-pulse"]')).toHaveText("星光绽放");
  await expect(dock.locator('[data-state="dream-float"]')).toHaveText("彗星拖尾");
  await filters.getByRole("button", { name: "全部", exact: true }).click();
  await expect(dock.locator("[data-state]")).toHaveCount(24);
  expect(await height()).toBe(initial + 56);
  // Wearing cat ears during notify must keep the blue notification dot above all accessory shapes in SVG DOM order
  await page.getByRole("button", { name: "饰品", exact: true }).click();
  await page.check("#wear-cat-ears");
  await dock.locator('[data-state="notify"]').click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll("#avatar svg > g > *"));
        const lastPath = nodes.findLastIndex((el) => el.tagName.toLowerCase() === "path");
        const notif = nodes.findIndex((el) => el.getAttribute("fill") === "#2496e8");
        return lastPath >= 0 && notif > lastPath;
      }),
    )
    .toBe(true);
  await page.screenshot({ path: "test-results/motion-dock-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobile-tab-state").click();
  await expect(
    page.locator(".mobile-editor .motion-tile").first(),
  ).toBeVisible();
  await expect(
    page.locator(".mobile-editor").getByRole("group", { name: "动作场景筛选" }),
  ).toBeVisible();
  await expect(
    page.getByRole("separator", { name: "调整动作面板高度" }),
  ).toHaveCount(0);
  await page.screenshot({ path: "test-results/motion-dock-mobile.png" });
});

test("unified 2D rig exposes curated Chinese expressions and composes actions with expressions across tabs", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:14517/");
  const dock = page.locator(".motion-dock-resizable");
  await expect(dock.getByRole("tab", { name: "基础形状" })).toHaveCount(0);
  await expect(dock.locator("[data-expression]")).toHaveCount(12);
  for (const name of ["表情", "动作"]) {
    await dock.getByRole("tab", { name: new RegExp(name) }).click();
    const labels = await dock.locator(".motion-tile span").allTextContents();
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((label) => /[\u4e00-\u9fff]/.test(label))).toBe(true);
  }
  // Switching tabs never resets active expression or companion action
  await dock.getByRole("tab", { name: /表情/ }).click();
  await dock.getByRole("button", { name: "喜欢", exact: true }).click();
  await dock.getByRole("tab", { name: /动作/ }).click();
  await dock.locator('[data-state="victory-hop"]').click();
  await expect(dock.locator('[data-state="victory-hop"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await dock.getByRole("tab", { name: /表情/ }).click();
  await expect(
    dock.getByRole("button", { name: "喜欢", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const combo = dock.locator(".dock-combo-pill");
  await expect(combo).toContainText("任务完成");
  await combo.click();
  await expect(combo).toHaveCount(0);
  await expect(
    dock.getByRole("button", { name: "喜欢", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
