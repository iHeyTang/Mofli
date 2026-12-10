import { test, expect } from '@playwright/test';
test('companion actions play in reference and Studio on desktop and mobile', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:14517/reference.html');
  await expect(page.locator('#states button')).toHaveCount(66);
  for (const action of ['boot-pulse', 'ponder-tilt', 'work-pump', 'attention-bob', 'victory-hop', 'sorry-bow']) {
    await page.locator(`[data-state="${action}"]`).click();
    await expect(page.locator('#state-code')).toHaveText(action.toUpperCase());
    await expect(page.locator('#avatar svg')).toBeVisible();
  }
  await page.locator('[data-state="boot-pulse"]').click();
  await page.screenshot({ path: 'test-results/companion-bloub-reference-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/companion-bloub-reference-mobile.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('http://127.0.0.1:14517/');
  await expect(page.locator('.dimension-switch')).toHaveCount(0);
  await page.getByRole('tab', { name: /动作/ }).click();
  await expect(page.locator('[data-state]')).toHaveCount(12);
  for (const action of ['boot-pulse', 'orbit-warmup']) {
    await page.locator(`[data-state="${action}"]`).click();
    await expect(page.locator('#avatar svg')).toBeVisible();
  }
  await page.getByRole('tab', { name: /状态/ }).click();
  await expect(page.locator('#statuses [data-status]')).toHaveCount(13);
  for (const status of ['work-pump', 'victory-hop', 'speaking']) {
    await page.locator(`#statuses [data-status="${status}"]`).click();
    await expect(page.locator('#avatar svg')).toBeVisible();
  }
  await page.screenshot({ path: 'test-results/companion-studio-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/companion-studio-mobile.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
