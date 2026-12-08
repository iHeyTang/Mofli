import { test, expect } from '@playwright/test';
test('studio exposes all four unified 2D base skins with compatible controls and activities', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:14517/reference.html');
  await expect(page.locator('#rig-select option')).toHaveCount(1);
  await expect(page.locator('#rig-select')).not.toContainText('实验');
  const skins = ['bloub-reference', 'mofli-dough', 'mofli-bean', 'mofli-stone'];
  await expect(page.locator('#skin-select option')).toHaveCount(skins.length);
  for (const skin of skins) {
    await page.locator('#skin-select').selectOption(skin);
    await expect(page.locator('#avatar svg')).toBeVisible();
  }
  await page.screenshot({path:'test-results/all-skins-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'test-results/all-skins-mobile.png',fullPage:true});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.locator('.choice-library')).toBeVisible();
  expect(errors).toEqual([]);
});
