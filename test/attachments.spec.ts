import {test,expect} from '@playwright/test';
test('studio wears and removes independent attachments without changing subject scale',async({page})=>{
 await page.goto('http://127.0.0.1:14517/reference.html');
 for(const skin of ['bloub-reference','mofli-dough']){
  await page.selectOption('#skin-select',skin);
  const svg=page.locator('#avatar svg');
  const bareViewBox=await svg.getAttribute('viewBox');
  const basePaths=await page.locator('#avatar svg > g path').count();
  await page.check('#wear-hat');await page.check('#wear-bow');
  expect(await svg.getAttribute('viewBox')).toBe(bareViewBox);
  expect(await page.locator('#avatar svg > g path').count()).toBeGreaterThan(basePaths+5);
  await page.uncheck('#wear-hat');await page.uncheck('#wear-bow');
  await expect(page.locator('#avatar svg > g path')).toHaveCount(basePaths);
  expect(await svg.getAttribute('viewBox')).toBe(bareViewBox);
 }
});
