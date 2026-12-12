import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

test("React Studio keeps the pet in view and edits a full composition", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator(".workspace")).toHaveAccessibleName("Mallow 宠物预览");
  await expect(page.locator("#avatar")).toBeInViewport();
  await page.getByRole("button", { name: "Pebble", exact: true }).click();
  await expect(page.locator(".workspace")).toHaveAccessibleName("Pebble 宠物预览");
  await page.getByRole("button", { name: "饰品", exact: true }).click();
  await page.check("#wear-hat");
  await page.check("#wear-bow");
  await page.locator("#hat-height input").focus();
  await page.keyboard.press("Home");
  for(let i=0;i<27;i++)await page.keyboard.press("ArrowRight");
  await page.getByRole("tab", { name: /状态/ }).click();
  await page.locator('[data-state="notify"]').click();
  await page.getByRole("tab", { name: /表情/ }).click();
  await page.getByRole("button", { name: "喜欢", exact: true }).click();
  const avatar = page.locator("#avatar svg");
  await expect(avatar).toHaveCount(1);
  await avatar.press("Enter");
  await page.getByRole("link", { name: "项目与导出" }).click();
  await expect(page).toHaveURL(/\/project$/);
  const download = page.waitForEvent("download");
  await page.click("#save-pet");
  await download;
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("mofli.pet.v1")!),
  );
  expect(saved.skin.id).toBe("mofli-stone");
  expect(saved.attachments).toHaveLength(2);
  expect(saved.attachments[0].parameters.hoverHeight).toBe(0.52);
  const svgDownload = page.waitForEvent("download");
  await page.click("#export");
  expect((await svgDownload).suggestedFilename()).toMatch(/\.svg$/);
  await page.getByRole("link", { name: "创作", exact: true }).click();
  await expect(page.locator(".workspace")).toHaveAccessibleName("Pebble 宠物预览");
  saved.skin.id = "my-custom-pet";
  saved.skin.name = "自定义宠物";
  await page
    .locator("#pet-file")
    .setInputFiles({
      name: "pet.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
  await expect(page.locator(".workspace")).toHaveAccessibleName("自定义宠物 宠物预览");
  await page
    .locator("#pet-file")
    .setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":99}'),
    });
  await expect(page.locator("#status")).toContainText("导入失败");
  await expect(page.locator(".workspace")).toHaveAccessibleName("自定义宠物 宠物预览");
  expect(errors).toEqual([]);
});

test("mobile Studio exposes panels without pushing the stage offscreen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#avatar")).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Pip", exact: true }).click();
  await expect(page.locator(".workspace")).toHaveAccessibleName("Pip 宠物预览");
  await page.getByRole("tab", { name: "属性", exact: true }).click();
  await expect(page.locator("#ink")).toBeVisible();
  await page.getByRole("tab", { name: "属性", exact: true }).click();
  await page.getByRole("link", { name: "项目与导出" }).click();
  await expect(page.locator("#save-pet")).toBeVisible();
});

test('CLI starts standalone Studio from an empty directory without an init step',async({page})=>{
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join,resolve}=await import('node:path');const {spawn}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'mofli-standalone-'));const child=spawn(process.execPath,[resolve('apps/studio/bin/mofli.mjs'),'--port','4189'],{cwd:dir,stdio:'pipe'});let logs='';child.stdout.on('data',x=>logs+=x);child.stderr.on('data',x=>logs+=x);
 try{await expect.poll(()=>logs,{timeout:20000}).toContain('127.0.0.1:4189');await page.goto('http://127.0.0.1:4189/');await expect(page.locator('#avatar svg')).toHaveCount(1);await expect(page.locator('#save-project')).toHaveCount(0);await page.getByRole('link',{name:'项目与导出'}).click();await page.reload();await expect(page.locator('#save-pet')).toBeVisible()}finally{const ended=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await ended;rmSync(dir,{recursive:true,force:true})}
});

test("each sequence links playback, thumbnails and seeking in both directions", async ({page}) => {
  const errors: string[]=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:14517/');
  await page.click('#cycle');
  await expect(page.locator('#cycle')).toHaveText('单项循环');
  await expect(page.locator('#expression-choices button[aria-pressed="true"]')).toHaveText('开心',{timeout:5000});
  await expect(page.locator('.transport .chip')).toHaveText('开心');
  await page.click('#play');
  await page.getByRole('button',{name:'喜欢',exact:true}).click();
  await expect(page.locator('.transport .chip')).toHaveText('喜欢');
  await expect(page.locator('#seek input')).toHaveValue('4.8');
  await page.locator('#seek input').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#expression-choices button[aria-pressed="true"]')).toHaveText('自然');
  await page.getByRole('tab',{name:/动作/}).click();
  await page.locator('[data-state="key-tap"]').click();
  await expect(page.locator('.transport .chip')).toHaveText('敲敲键盘');
  await page.locator('#seek input').focus();await page.keyboard.press('Home');
  await expect(page.locator('[data-state="idle"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('tab',{name:'基础形状'})).toHaveCount(0);
  await page.click('#cycle');
  await expect(page.locator('#cycle')).toHaveText('全序列');
  expect(errors).toEqual([]);
});

test('accessory library groups monochrome mounts, replaces variants, applies presets, floats toast without layout shift, and exports a multi-part pet',async({page})=>{
 await page.goto('http://127.0.0.1:14517/');
 const beforeWorkshop = (await page.locator('.workshop').boundingBox())!;
 const beforeStage = (await page.locator('#stage').boundingBox())!;
 await page.locator('[data-preset="dapper-cat"]').click();
 await expect(page.locator('#status')).toContainText('绅士猫');
 await expect(page.locator('[data-expression="-1"]')).toHaveAttribute('aria-pressed', 'true');
 await page.click('#shuffle-character');
 await expect(page.locator('[data-expression="-1"]')).toHaveAttribute('aria-pressed', 'true');
 await page.locator('[data-preset="cloud-boba"]').click();
 await expect(page.locator('#status')).toContainText('云朵奶茶');
 await expect(page.locator('[data-prop-state="shake"]')).toBeVisible();
 await page.locator('[data-preset="dapper-cat"]').click();
 await expect(page.locator('#status')).toContainText('绅士猫');
 const afterWorkshop = (await page.locator('.workshop').boundingBox())!;
 const afterStage = (await page.locator('#stage').boundingBox())!;
 expect(Math.abs(afterWorkshop.height - beforeWorkshop.height)).toBeLessThan(0.5);
 expect(Math.abs(afterStage.height - beforeStage.height)).toBeLessThan(0.5);
 await page.getByRole('button',{name:'饰品',exact:true}).click();
 await expect(page.locator('.attachment-item')).toHaveCount(76);
 await expect(page.locator('.attachment-group')).toHaveCount(11);
 await expect(page.getByRole('region',{name:'自定义眼型',exact:true}).locator('.attachment-item')).toHaveCount(6);
 await expect(page.getByRole('region',{name:'身体花纹',exact:true}).locator('.attachment-item')).toHaveCount(5);
 await expect(page.getByRole('region',{name:'互动道具',exact:true}).locator('.attachment-item')).toHaveCount(13);
 await expect(page.locator('.attachment-item input:checked')).toHaveCount(4);
 await expect(page.getByRole('region',{name:'耳饰',exact:true}).locator('.attachment-item')).toHaveCount(8);
 await expect(page.getByRole('region',{name:'眼部',exact:true}).locator('.attachment-item')).toHaveCount(7);
 await page.check('#wear-bunny-ears');
 await expect(page.locator('#wear-cat-ears')).not.toBeChecked();
 await expect(page.locator('#wear-bunny-ears')).toBeChecked();
 await page.check('#wear-square-glasses');
 await expect(page.locator('#wear-monocle')).not.toBeChecked();
 await expect(page.locator('#wear-square-glasses')).toBeChecked();
 await page.check('#wear-mustache');
 await page.check('#wear-beret');
 await expect(page.locator('#wear-hat')).not.toBeChecked();
 await expect(page.locator('#wear-beret')).toBeChecked();
 const svgDownload = page.waitForEvent('download');
 await page.click('#quick-export-svg');
 expect((await svgDownload).suggestedFilename()).toMatch(/\.svg$/);
 await page.click('#save-local');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('mofli.pet.v1')!));
 expect(saved.attachments).toHaveLength(5);
 expect(saved.attachments.map((a:{type:string})=>a.type)).toContain('bunny-ears');
 expect(saved.attachments.map((a:{type:string})=>a.type)).toContain('square-glasses');
 await page.locator('#pet-file').setInputFiles({name:'pet.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
 await expect(page.locator('#wear-bunny-ears')).toBeChecked();
 await expect(page.locator('#wear-square-glasses')).toBeChecked();
 await page.click('#shuffle-parts');
 await expect(page.locator('.attachment-item input:checked')).not.toHaveCount(0);
});

test('Grove starts Studio as a source resource project', async ({ page }) => {
  const { resolve } = await import('node:path');
  const { spawn } = await import('node:child_process');
  const root = resolve('packages/grove');
  const child = spawn(process.execPath, [resolve('apps/studio/bin/mofli.mjs'), '--port', '4193'], { cwd: root, stdio: 'pipe' });
  let logs = '';
  child.stdout.on('data', x => logs += x);
  child.stderr.on('data', x => logs += x);
  const exited = new Promise(resolve => child.once('exit', resolve));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await expect.poll(() => logs).toContain('127.0.0.1:4193');
    expect(logs).toContain(root);
    await page.goto('http://127.0.0.1:4193/');
    await expect(page.locator('#avatar svg')).toHaveCount(1);
    await expect(page.locator(".workspace")).toHaveAccessibleName("Mallow 宠物预览");
    await page.getByRole('button', { name: '饰品', exact: true }).click();
    await expect(page.locator('.attachment-item')).toHaveCount(76);
    await page.getByRole('link', { name: '项目与导出' }).click();
    await expect(page.locator('#save-project')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    child.kill('SIGTERM');
    await exited;
  }
});

test('preview background tracks the mouse without an SVG focus border', async ({ page }) => {
  await page.goto('http://127.0.0.1:14517/');
  const stage = page.locator('#stage'), svg = page.locator('#avatar svg');
  await expect(svg).toBeVisible();
  const area = (await stage.boundingBox())!, pet = (await svg.boundingBox())!;
  const left = area.x + 12, right = area.x + area.width - 12, y = area.y + area.height / 2;
  expect(left).toBeLessThan(pet.x);
  expect(right).toBeGreaterThan(pet.x + pet.width);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).find(url => /\/src\/model\.ts(?:\?|$)/.test(url))!;
    const { model } = await import(url);
    const handle = model.engine.handle.bind(model.engine);
    (window as any).previewEvents = [];
    model.engine.handle = (event: any, time: number) => {
      (window as any).previewEvents.push(event);
      return handle(event, time);
    };
  });
  await page.mouse.move(left, y);
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.filter((e: any) => e.type === 'look').at(-1)?.value.x)).toBeLessThan(-0.9);
  await page.mouse.move(right, y);
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.filter((e: any) => e.type === 'look').at(-1)?.value.x)).toBeGreaterThan(0.9);
  await page.mouse.click(right, y);
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.some((e: any) => e.type === 'tap'))).toBe(true);
  await expect(svg).toBeFocused();
  await expect(svg).toHaveCSS('outline-style', 'none');
  await page.mouse.move(5, 5);
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.at(-1))).toEqual({type:'hover', value:false});
  // Capture keeps delivering moves outside the canvas until the drag ends.
  await page.mouse.move(right, y);
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.at(-1))).toEqual({type:'hover', value:false});
  await page.mouse.move(right, y);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.at(-1))).toEqual({type:'hover', value:false});
  await page.screenshot({path:'test-results/preview-pointer-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  const mobileArea = (await stage.boundingBox())!;
  const touch = {pointerId:42, pointerType:'touch', button:0, clientX:mobileArea.x+30, clientY:mobileArea.y+30};
  await page.evaluate(() => { document.getElementById("stage")!.setPointerCapture = () => {}; });
  await stage.dispatchEvent('pointerdown', touch);
  await stage.dispatchEvent('pointermove', {...touch, clientX:touch.clientX+10});
  await stage.dispatchEvent('pointerup', {...touch, clientX:touch.clientX+10});
  await expect.poll(() => page.evaluate(() => (window as any).previewEvents.at(-1))).toEqual({type:'hover', value:false});
  await page.screenshot({path:'test-results/preview-pointer-mobile.png'});
});

test('mount debugging follows real frames and clears when disabled', async ({page}) => {
  await page.goto('http://127.0.0.1:14517/');
  await page.getByRole('button',{name:'挂载调试',exact:true}).click();
  const mounts = page.locator('#avatar [data-mount]');
  await expect(mounts).toHaveCount(17);
  await expect(page.locator('[data-mount="face.eyes/left"]')).toBeVisible();
  await expect(page.locator('[data-mount="head.eyes/left"]')).toBeVisible();
  await expect(page.locator('[data-mount="head.sides/left"]')).toBeVisible();
  await expect(page.locator('[data-mount="character.prop"]')).toBeVisible();
  const crown = page.locator('[data-mount="head.crown"] circle');
  const area=(await page.locator('#stage').boundingBox())!;
  await page.mouse.move(area.x+10,area.y+area.height/2);
  await page.waitForTimeout(300);
  const first=await crown.getAttribute('cx');
  await page.mouse.move(area.x+area.width-10,area.y+30);
  await expect.poll(()=>crown.getAttribute('cx')).not.toBe(first);
  await expect(page.locator('[data-mount="head.cheeks/left"] title').first()).toHaveText(/not a boundary/);
  await page.screenshot({path:'test-results/mount-debug-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'test-results/mount-debug-mobile.png'});
  await page.getByRole('button',{name:'挂载调试',exact:true}).click();
  await expect(mounts).toHaveCount(0);
});

for (const viewport of [{width:390,height:844},{width:360,height:667},{width:768,height:1024}]) {
  test(`mobile six tabs keep preview visible at ${viewport.width}px`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.goto('http://127.0.0.1:14517/');
    const tabs=page.getByRole('tablist',{name:'宠物编辑'});
    await expect(tabs.getByRole('tab')).toHaveCount(6);
    for (const name of ['角色','饰品','属性','表情','动作','状态']) {
      const tab=tabs.getByRole('tab',{name,exact:true});await tab.click();
      await expect(tab).toHaveAttribute('aria-selected','true');
      const editor=page.locator('.mobile-editor');
      const stage=await page.locator('.preview-frame').boundingBox();const panel=await editor.boundingBox();
      expect(panel!.y).toBeGreaterThanOrEqual(stage!.y+stage!.height);
      await editor.evaluate(el=>{el.scrollTop=el.scrollHeight});
      await expect(page.locator('#avatar')).toBeInViewport();await expect(tabs).toBeInViewport();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    await tabs.getByRole('tab',{name:'角色',exact:true}).click();
    await page.getByRole('button',{name:'Pip',exact:true}).click();
    await tabs.getByRole('tab',{name:'饰品',exact:true}).click();await page.check('#wear-hat');
    await tabs.getByRole('tab',{name:'表情',exact:true}).click();
    await page.getByRole('button',{name:'喜欢',exact:true}).click();
    await expect(page.getByRole('button',{name:'喜欢',exact:true})).toHaveAttribute('aria-pressed','true');
    await tabs.getByRole('tab',{name:'状态',exact:true}).click();await page.locator('[data-state="notify"]').click();
    await expect(page.locator('[data-state="notify"]')).toHaveAttribute('aria-pressed','true');
    await tabs.getByRole('tab',{name:'属性',exact:true}).click();
    await page.locator('[data-shape="1"]').first().click();
    await expect(page.locator('[data-shape="1"]').first()).toHaveAttribute('aria-pressed','true');
    await tabs.getByRole('tab',{name:'角色',exact:true}).click();
    await expect(page.locator(".workspace")).toHaveAccessibleName("Pip 宠物预览");
    await tabs.getByRole('tab',{name:'饰品',exact:true}).click();await expect(page.locator('#wear-hat')).toBeChecked();
    await tabs.getByRole('tab',{name:'饰品',exact:true}).focus();await page.keyboard.press('ArrowRight');
    await expect(tabs.getByRole('tab',{name:'属性',exact:true})).toBeFocused();
    await page.setViewportSize({width:1360,height:900});
    await expect(page.locator('.library-panel')).toBeVisible();await expect(page.locator('.inspector-panel')).toBeVisible();
    await expect(tabs).toHaveCount(0);await expect(page.locator(".workspace")).toHaveAccessibleName("Pip 宠物预览");
  });
}

 test("mobile safe areas protect the header and bottom tabs", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:14517/');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content',/viewport-fit=cover/);
  await expect(page.locator('.workspace-heading')).toHaveCount(0);
  // Desktop browsers report zero device insets; emulate a notched screen's layout inputs.
  await page.locator('.studio-shell').evaluate(el=>{
    (el as HTMLElement).style.setProperty('--studio-safe-top','59px');
    (el as HTMLElement).style.setProperty('--studio-safe-bottom','34px');
  });
  const header=await page.locator('.app-header').boundingBox();
  const tabs=await page.getByRole('tablist',{name:'宠物编辑'}).boundingBox();
  expect(header!.y).toBeGreaterThanOrEqual(59);
  expect(tabs!.y+tabs!.height).toBeLessThanOrEqual(844-34);
  await expect(page.locator('#avatar')).toBeInViewport();
  await page.getByRole('tab',{name:'饰品',exact:true}).click();
  await page.locator('.mobile-editor').evaluate(el=>{el.scrollTop=el.scrollHeight});
  await expect(page.getByRole('tab',{name:'动作',exact:true})).toBeInViewport();
 });

 test("right inspector sculpts base contour, temperament, eye style and face pose without losing edits", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#shape-select")).toContainText("棉团原形");
  const temperamentGroup = page.getByRole("group", { name: "性格节奏" });
  await expect(temperamentGroup.getByRole("button", { name: "柔和", exact: true })).toHaveAttribute("aria-pressed", "true");
  const beforeBody = await page.locator('#avatar svg path[id="paper-body"], #avatar svg mask path').first().getAttribute("d");

  // Switch contour to Pip Base (9) from the right inspector select
  await page.locator("#shape-select").click();
  await page.getByRole("option", { name: "豆豆原形", exact: true }).click();
  await expect(page.locator("#shape-select")).toContainText("豆豆原形");
  await expect.poll(() => page.locator("#avatar svg mask path").first().getAttribute("d")).not.toBe(beforeBody);

  // Switch temperament to 灵动 and eye style to 眼眶瞳孔 — contour selection must be preserved
  await temperamentGroup.getByRole("button", { name: "灵动", exact: true }).click();
  await expect(temperamentGroup.getByRole("button", { name: "灵动", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "眼睛样式" }).getByRole("button", { name: "眼眶瞳孔", exact: true }).click();
  await expect(page.locator("#shape-select")).toContainText("豆豆原形");

  // Adjust default face roll slider
  const rollSlider = page.locator("#face-pose-parameters").getByRole("slider", { name: "默认歪头" });
  await rollSlider.focus();
  await page.keyboard.press("End");
  await expect(rollSlider).toHaveValue("15");

  // Quick-select body color swatch updates body ink cleanly
  const swatches = page.getByRole("group", { name: "身体推荐配色" });
  await expect(swatches.getByRole("button")).toHaveCount(12);
  await swatches.getByRole("button", { name: "身体颜色：晴空蓝" }).click();
  await expect(page.locator("#ink")).toHaveValue("#4492d6");
  await expect(swatches.getByRole("button", { name: "身体颜色：晴空蓝" })).toHaveAttribute("aria-pressed", "true");

  // Material picker exposes all 8 curated materials and mounts the GPU surface canvas layer
  const materialGroup = page.getByRole("group", { name: "表面材质" });
  await expect(materialGroup.getByRole("button")).toHaveCount(8);
  await materialGroup.getByRole("button", { name: "毛茸茸", exact: true }).click();
  await expect(materialGroup.getByRole("button", { name: "毛茸茸", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#avatar svg [data-mofli-surface="fluffy"] canvas')).toHaveCount(1);

  // Save & verify exported PetConfig keeps all right-inspector edits
  await page.click("#save-local");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("mofli.pet.v1")!));
  expect(saved.rigConfig.shape).toBe(9);
  expect(saved.rigConfig.faceRoll).toBe(15);
  expect(saved.skin.colors.body).toBe("#4492d6");
  expect(saved.skin.variants.material).toBe("fluffy");
  expect(saved.skin.variants.temperament).toBe("spry");
  expect(saved.skin.variants.eyes).toBe("socket");

  // Reset restores starter defaults cleanly
  await page.getByRole("button", { name: "恢复皮肤默认" }).click();
  await expect(page.locator("#ink")).toHaveValue("#20231f");
  await expect(swatches.getByRole("button", { name: "身体颜色：经典黑" })).toHaveAttribute("aria-pressed", "true");
  await expect(materialGroup.getByRole("button", { name: "哑光", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#avatar svg [data-mofli-surface]")).toHaveCount(0);
  await expect(page.locator("#shape-select")).toContainText("棉团原形");
  await expect(temperamentGroup.getByRole("button", { name: "柔和", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rollSlider).toHaveValue("0");
  expect(errors).toEqual([]);
 });

 test("stackable pattern accessories, per-accessory accent colors, PNG/GIF exports, and share links round-trip cleanly", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("http://127.0.0.1:14517/");

  // Select fluffy material + stack belly pattern + soft blush + forehead crescent + red bow
  await page.getByRole("group", { name: "表面材质" }).getByRole("button", { name: "毛茸茸", exact: true }).click();
  await page.locator(".library-panel .segmented button", { hasText: "饰品" }).click();
  await page.check("#wear-belly-patch");
  await page.check("#wear-soft-blush");
  await page.check("#wear-forehead-crescent");
  await page.check("#wear-bow");

  const bellyColors = page.getByRole("group", { name: "肚皮配色" });
  await bellyColors.locator('button[data-accessory-color="#db6795"]').click();
  await expect(bellyColors.locator('button[data-accessory-color="#db6795"]')).toHaveAttribute("aria-pressed", "true");

  const bowColors = page.getByRole("group", { name: "领结配色" });
  await bowColors.locator('button[data-accessory-color="#d85c5c"]').click();
  await expect(bowColors.locator('button[data-accessory-color="#d85c5c"]')).toHaveAttribute("aria-pressed", "true");

  // Export transparent PNG and verify PNG header
  const [pngDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#quick-export-png"),
  ]);
  expect(pngDownload.suggestedFilename()).toMatch(/\.png$/);
  const pngPath = (await pngDownload.path())!;
  const pngBytes = readFileSync(pngPath);
  expect(pngBytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(pngBytes.readUInt32BE(16)).toBe(1024);

  // Export transparent looping GIF and verify GIF89a header + multi-frame structure
  const [gifDownload] = await Promise.all([
    page.waitForEvent("download", { timeout: 25000 }),
    page.click("#quick-export-gif"),
  ]);
  expect(gifDownload.suggestedFilename()).toMatch(/\.gif$/);
  const gifPath = (await gifDownload.path())!;
  const gifBytes = readFileSync(gifPath);
  expect(gifBytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
  expect(gifBytes.readUInt16LE(6)).toBe(384);

  // Copy share link and verify restoration of stacked pattern accessories & colors in a fresh tab
  await page.click("#quick-share-pet");
  await expect(page.locator("#status")).toHaveText("分享链接已复制");
  const shareUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(shareUrl).toContain("?pet=");

  const sharedPage = await context.newPage();
  await sharedPage.goto(shareUrl);
  await expect(sharedPage.locator("#status")).toHaveText("已载入分享的伙伴");
  await expect(sharedPage.getByRole("group", { name: "表面材质" }).getByRole("button", { name: "毛茸茸", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sharedPage.locator('#avatar svg [data-mofli-surface="fluffy"] canvas')).toHaveCount(1);
  await sharedPage.locator(".library-panel .segmented button", { hasText: "饰品" }).click();
  await expect(sharedPage.locator("#wear-belly-patch")).toBeChecked();
  await expect(sharedPage.locator("#wear-soft-blush")).toBeChecked();
  await expect(sharedPage.locator("#wear-forehead-crescent")).toBeChecked();
  await expect(sharedPage.locator("#wear-bow")).toBeChecked();
  await expect(sharedPage.getByRole("group", { name: "肚皮配色" }).locator('button[data-accessory-color="#db6795"]')).toHaveAttribute("aria-pressed", "true");
  await expect(sharedPage.getByRole("group", { name: "领结配色" }).locator('button[data-accessory-color="#d85c5c"]')).toHaveAttribute("aria-pressed", "true");
  await sharedPage.close();

  // Reset accessory back to follow-body color
  await bowColors.getByRole("button", { name: "随主体" }).click();
  await expect(bowColors.getByRole("button", { name: "随主体" })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
 });

 test("unified character library filters, AI CreatureBundle paste import with inline pure-JSON accessory, and Project AI protocol tools work end-to-end", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("http://127.0.0.1:14517/");

  // Unified library category filters switch cleanly
  const filterBar = page.getByRole("group", { name: "形象分类" });
  await filterBar.getByRole("button", { name: "素体", exact: true }).click();
  await expect(page.locator(".preset-list .preset-tile")).toHaveCount(4);
  await filterBar.getByRole("button", { name: "创意造型", exact: true }).click();
  await expect(page.locator(".preset-list .preset-tile")).toHaveCount(6);
  await filterBar.getByRole("button", { name: "全部", exact: true }).click();
  await expect(page.locator(".preset-list .preset-tile")).toHaveCount(28);

  // Paste an AI-authored CreatureBundle with a brand-new pear silhouette, 3D caramel marking, and inline pure-JSON crown berry
  const aiBundle = {
    version: 1,
    attachments: [
      {
        version: 1,
        id: "ai-pudding-berry",
        name: "Caramel Cherry",
        mount: "head.crown",
        slot: "head.overlay",
        scene: {
          version: 1,
          nodes: [
            {
              id: "cherry",
              geometry: { kind: "ellipse", cx: 0, cy: -0.14, rx: 0.14, ry: 0.14, z: 0.08 },
              attrs: { fill: "#e11d48", stroke: "ink", "stroke-width": 0.036 },
            },
          ],
        },
      },
    ],
    config: {
      version: 1,
      skin: {
        version: 1,
        id: "ai-caramel-pudding",
        name: "焦糖布丁",
        rig: "bloub-reference",
        colors: { body: "#f5c26b", paper: "#2b1d12" },
        variants: { material: "clay", hands: "paws" },
        design: {
          version: 1,
          motion: "mellow",
          shapeSpec: { base: "pear", flatBottom: 0.24 },
        },
      },
      rigConfig: { shape: -1, customFace: 1, faceRoll: 0 },
      pose: { state: 0 },
      attachments: [{ id: "ai-pudding-berry", type: "ai-pudding-berry", version: 1 }],
    },
  };

  await page.click("#open-ai-import");
  await page.fill("#open-ai-import-textarea", "```json\n" + JSON.stringify(aiBundle) + "\n```");
  await page.click("#open-ai-import-submit");
  await expect(page.locator(".workspace")).toHaveAccessibleName("焦糖布丁 宠物预览");
  await expect(page.locator("#status")).toContainText("自定义零件");
  await expect(page.locator("#shape-select")).toContainText("自定义轮廓");

  // The inline pure-JSON accessory appears dynamically in the accessories library & is checked
  await page.getByRole("button", { name: "饰品", exact: true }).click();
  await expect(page.locator("#wear-ai-pudding-berry")).toBeChecked();

  // Project page exposes AI authoring prompt, JSON schema, and self-contained CreatureBundle export
  await page.getByRole("link", { name: "项目与导出" }).click();
  await page.click("#copy-ai-prompt");
  const promptText = await page.evaluate(() => navigator.clipboard.readText());
  expect(promptText).toContain("MofliCreatureBundle");
  expect(promptText).toContain("ai-pudding-berry");

  await page.click("#copy-ai-schema");
  const schemaText = await page.evaluate(() => navigator.clipboard.readText());
  expect(JSON.parse(schemaText).title).toBe("MofliCreatureBundle");

  const [bundleDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#save-bundle"),
  ]);
  expect(bundleDownload.suggestedFilename()).toBe("ai-caramel-pudding.bundle.json");
  const exportedBundle = JSON.parse(readFileSync((await bundleDownload.path())!, "utf8"));
  expect(exportedBundle.attachments).toHaveLength(1);
  expect(exportedBundle.attachments[0].id).toBe("ai-pudding-berry");
  expect(errors).toEqual([]);
 });

test("Studio custom eyes (Sparkle clipPath, Cyber LED Visor moods, glasses stacking, and native eye restore) work end-to-end", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#avatar svg")).toBeVisible();

  const customEyesGroup = page.getByRole("group", { name: "自定义眼型" });
  await expect(customEyesGroup).toBeVisible();

  // Equip Sparkle Eyes — verify live <clipPath> rendered in SVG defs and native eye-0 removed from face-mask
  await customEyesGroup.locator('button[data-custom-eye="eyes-sparkle"]').click();
  await expect(customEyesGroup.locator('button[data-custom-eye="eyes-sparkle"]')).toHaveAttribute("aria-pressed", "true");
  const sparkleCheck = await page.evaluate(() => {
    const svg = document.querySelector("#avatar svg")!;
    const clips = Array.from(svg.querySelectorAll("defs clipPath"));
    const clippedPaths = Array.from(svg.querySelectorAll("path[clip-path]"));
    const faceMask = Array.from(svg.querySelectorAll("defs mask")).find((m) => m.id.includes("66-61-63-65-2d-6d-61-73-6b"));
    const maskChildren = faceMask ? faceMask.children.length : -1;
    return { clips: clips.length, clippedPaths: clippedPaths.length, maskChildren };
  });
  expect(sparkleCheck.clips).toBeGreaterThanOrEqual(2);
  expect(sparkleCheck.clippedPaths).toBeGreaterThanOrEqual(4);
  expect(sparkleCheck.maskChildren).toBe(1);

  // Stack round glasses alongside custom eyes without replacing them!
  await page.getByRole("button", { name: "饰品", exact: true }).click();
  await page.locator("#wear-round-glasses").check({ force: true });
  await expect(page.locator("#wear-round-glasses")).toBeChecked();
  await expect(customEyesGroup.locator('button[data-custom-eye="eyes-sparkle"]')).toHaveAttribute("aria-pressed", "true");

  // Switch to Cyber LED Visor and trigger Angry expression (> < red LEDs)
  await customEyesGroup.locator('button[data-custom-eye="eyes-visor"]').click();
  await expect(customEyesGroup.locator('button[data-custom-eye="eyes-visor"]')).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "生气", exact: true }).click();
  await page.waitForTimeout(220);
  const angryLedCount = await page.evaluate(() => {
    const svg = document.querySelector("#avatar svg")!;
    return svg.querySelectorAll('path[stroke="#fb7185"]').length;
  });
  expect(angryLedCount).toBeGreaterThanOrEqual(2);

  // Switch back to native 实心眼 — custom eye unwears automatically and native eyes restore
  await page.getByRole("group", { name: "眼睛样式" }).getByRole("button", { name: "实心眼", exact: true }).click();
  await expect(customEyesGroup.locator('button[data-custom-eye="eyes-visor"]')).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("group", { name: "眼睛样式" }).getByRole("button", { name: "实心眼", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("Studio body gradients, parametric GPU materials, OffscreenCanvas renderer, Sprite Sheet export, and AI Patch dialog work end-to-end", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#avatar svg")).toBeVisible();

  // 1. Create custom gradient, pick stops sequentially on the OKLCH color wheel, add/remove stops, then verify Sunset preset
  await page.locator('button[data-gradient="custom"]').click();
  const stopGroup = page.getByRole("group", { name: "自定义渐变色标" });
  await expect(stopGroup.locator("button[data-stop-index]")).toHaveCount(3);
  const wheel = page.locator('canvas[aria-label="渐变色环取色器"]');
  await expect(wheel).toBeVisible();
  const wheelBox = (await wheel.boundingBox())!;
  const beforeStop0 = await stopGroup.locator('button[data-stop-index="0"]').getAttribute("aria-label");
  await page.mouse.click(wheelBox.x + wheelBox.width * 0.28, wheelBox.y + wheelBox.height * 0.65);
  await expect(stopGroup.locator('button[data-stop-index="1"]')).toHaveAttribute("aria-pressed", "true");
  const afterStop0 = await stopGroup.locator('button[data-stop-index="0"]').getAttribute("aria-label");
  expect(afterStop0).not.toBe(beforeStop0);
  await page.mouse.click(wheelBox.x + wheelBox.width * 0.55, wheelBox.y + wheelBox.height * 0.24);
  await expect(stopGroup.locator('button[data-stop-index="2"]')).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "添加渐变色标" }).click();
  await expect(stopGroup.locator("button[data-stop-index]")).toHaveCount(4);
  await page.getByRole("button", { name: "删除色标 2" }).click({ force: true });
  await expect(stopGroup.locator("button[data-stop-index]")).toHaveCount(3);
  await page.locator('button[data-gradient="sunset"]').click();
  await expect(page.locator('button[data-gradient="sunset"]')).toHaveAttribute("aria-pressed", "true");
  const hasMatteGrad = await page.evaluate(() => {
    const svg = document.querySelector("#avatar svg")!;
    return svg.querySelectorAll("defs linearGradient").length >= 1;
  });
  expect(hasMatteGrad).toBe(true);

  // 2. Switch to fluffy WebGL2 material — verify gradient + fluff/detail/sheen/shading render cleanly in real WebGL2
  await page.getByRole("group", { name: "表面材质" }).getByRole("button", { name: "毛茸茸", exact: true }).click();
  await expect(page.locator('#avatar svg [data-mofli-surface="fluffy"] canvas')).toHaveCount(1);
  await expect(page.getByText("绒毛蓬松")).toBeVisible();

  // 3. Test DOM-free OffscreenCanvas Canvas2D renderer + renderSpriteSheet directly in real browser
  const root = process.cwd();
  const canvasCheck = await page.evaluate(async (r) => {
    const { PetEngine, validateSkin } = await import("/@fs" + r + "/packages/core/src/index.ts");
    const { createCanvasRenderer, renderSpriteSheet } = await import("/@fs" + r + "/packages/core/src/canvas.ts");
    const { bloubRig, doughSkin } = await import("/@fs" + r + "/packages/grove/src/index.ts");
    const skin = validateSkin(
      {
        ...doughSkin,
        id: "offscreen-demo",
        variants: { ...(doughSkin.variants ?? {}), material: "velvet", hands: "paws" },
        surface: {
          gradient: {
            kind: "linear",
            angle: 110,
            stops: [
              { offset: 0, color: "#ff9a76" },
              { offset: 1, color: "#8e4a8f" },
            ],
          },
          params: { sheen: 1.4, outlineWidth: 2 },
        },
      },
      bloubRig,
    );
    const engine = new PetEngine(bloubRig, skin, { pose: { state: 0 } });
    const off = new OffscreenCanvas(256, 256);
    const renderer = createCanvasRenderer(off);
    renderer.render(engine.sample(0.25));
    const ctx = off.getContext("2d")!;
    const centerPx = ctx.getImageData(128, 145, 1, 1).data;
    const cornerPx = ctx.getImageData(4, 4, 1, 1).data;
    const sheet = renderSpriteSheet([engine.sample(0), engine.sample(0.3), engine.sample(0.6), engine.sample(0.9)], {
      cellWidth: 128,
      columns: 2,
    });
    const blob = await renderer.toBlob("image/png");
    renderer.destroy();
    return {
      centerAlpha: centerPx[3],
      centerR: centerPx[0],
      cornerAlpha: cornerPx[3],
      sheetW: sheet.width,
      sheetH: sheet.height,
      blobSize: blob.size,
    };
  }, root);
  expect(canvasCheck.centerAlpha).toBeGreaterThan(200);
  expect(canvasCheck.centerR).toBeGreaterThan(100);
  expect(canvasCheck.cornerAlpha).toBe(0);
  expect(canvasCheck.sheetW).toBe(256);
  expect(canvasCheck.sheetH).toBe(256);
  expect(canvasCheck.blobSize).toBeGreaterThan(1000);

  // 4. Navigate to Project page, apply an AI incremental Patch, and test Canvas2D sprite sheet export button
  await page.getByRole("link", { name: "项目与导出" }).click();
  await expect(page.locator("#export-sprite-sheet")).toBeVisible();
  const [sheetDownload] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.locator("#export-sprite-sheet").click(),
  ]);
  expect(sheetDownload.suggestedFilename()).toMatch(/-spritesheet\.png$/);

  await page.locator("#project-ai-patch").click();
  await expect(page.locator(".ai-patch-summary")).toContainText("Body gradient:");
  await page.locator("#project-ai-patch-textarea").fill(
    JSON.stringify({
      version: 1,
      skin: {
        variants: { material: "velvet" },
        surface: { params: { outlineWidth: 2.5, outlineColor: "#2a1b2e" } },
      },
      attachments: { wear: [{ type: "round-glasses" }] },
    }),
  );
  await page.locator("#project-ai-patch-submit").click();
  await expect(page.locator("#avatar svg")).toBeVisible();
  await expect(
    page.getByRole("group", { name: "表面材质" }).getByRole("button", { name: "丝绒", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  // 5. Switch main Workshop live stage to Canvas2D and back to SVG
  await page.click("#toggle-render-mode");
  await expect(page.locator("#avatar canvas")).toHaveCount(1);
  await page.click("#toggle-render-mode");
  await expect(page.locator("#avatar svg")).toHaveCount(1);

  // 6. Export SpriteSheet Atlas JSON from Project page
  await page.getByRole("link", { name: "项目与导出" }).click();
  const [atlasDownload] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.locator("#export-sprite-atlas").click(),
  ]);
  expect(atlasDownload.suggestedFilename()).toMatch(/-atlas\.json$/);
  const atlasJson = JSON.parse(readFileSync((await atlasDownload.path())!, "utf8"));
  expect(atlasJson.version).toBe(1);
  expect(atlasJson.meta.app).toBe("mofli");
  expect(atlasJson.frames.length).toBeGreaterThanOrEqual(4);
  expect(atlasJson.frames[0].mounts["head.crown"]).toBeTruthy();

  // 7. Playground multi-track BehaviorMixer, SVG/Canvas toggle, custom.energy signal & snapshot/restore
  await page.getByRole("link", { name: "互动剧场" }).click();
  await expect(page.locator("#pg-layer-float")).toBeVisible();
  await page.click("#pg-layer-float");
  await page.click("#pg-layer-tilt");
  await expect(page.locator("#pg-layer-float")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#pg-layer-tilt")).toHaveAttribute("aria-pressed", "true");
  await page.click("#pg-wear-antenna");
  await page.locator("#pg-signal-energy").fill("0.92");
  await page.click("#pg-snapshot-save");
  await expect(page.locator("#pg-snapshot-restore")).toBeEnabled();
  await page.click("#pg-layers-toggle-all");
  await expect(page.locator("#pg-layer-float")).toHaveAttribute("aria-pressed", "false");
  await page.click("#pg-snapshot-restore");
  await expect(page.locator("#pg-layer-float")).toHaveAttribute("aria-pressed", "true");
  await page.click("#pg-renderer-canvas");
  await expect(page.locator("#pg-actor-a canvas")).toHaveCount(1);
  await page.click("#pg-renderer-svg");
  await expect(page.locator("#pg-actor-a svg")).toHaveCount(1);

  expect(errors).toEqual([]);
});
