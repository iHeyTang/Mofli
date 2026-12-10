import { test, expect } from "@playwright/test";

test("<mofli-pet> Web Component and createFloatingPet work in a live browser", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();
  const result = await page.evaluate(async (root) => {
    const browserSdk = await import(
      "/@fs" + root + "/packages/core/src/browser.ts"
    );
    const { bloubRig } = await import(
      "/@fs" + root + "/packages/grove/src/rigs/bloub/index.ts"
    );
    const { doughSkin } = await import(
      "/@fs" + root + "/packages/grove/src/skins/mofli-dough/index.ts"
    );
    const pawSkin = {
      ...doughSkin,
      variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
    };

    // 1. Web Component <mofli-pet>
    browserSdk.defineMofliElement("mofli-pet");
    // Idempotent second call must not throw
    browserSdk.defineMofliElement("mofli-pet");

    const el = document.createElement("mofli-pet") as any;
    el.rig = bloubRig;
    el.skin = pawSkin;
    document.body.append(el);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const hasSvg = Boolean(el.shadowRoot?.querySelector("svg"));
    el.setAgentState("thinking", "Thinking...");
    const bubbleText = el.shadowRoot?.querySelector(".bubble")?.textContent ?? "";
    const bubbleVisible = Boolean(
      el.shadowRoot?.querySelector(".bubble")?.classList.contains("visible"),
    );
    el.setAgentState("idle");
    const bubbleCleared = !el.shadowRoot
      ?.querySelector(".bubble")
      ?.classList.contains("visible");
    el.remove();

    // 2. Floating draggable widget + streaming speech bubble
    const widget = browserSdk.createFloatingPet({
      rig: bloubRig,
      skin: pawSkin,
      size: 120,
      position: "bottom-right",
    });
    widget.streamText("Hello ");
    widget.streamText("Mofli!");
    const deadline = performance.now() + 900;
    while (
      (widget.element.querySelector(".mofli-widget-bubble")?.textContent ?? "") !==
        "Hello Mofli!" &&
      performance.now() < deadline
    ) {
      await new Promise((r) => setTimeout(r, 40));
    }
    const widgetHasSvg = Boolean(widget.element.shadowRoot?.querySelector("svg"));
    const streamedText =
      widget.element.shadowRoot?.querySelector(".bubble")?.textContent ?? "";
    widget.setPosition(40, 40);
    const movedLeft = widget.element.style.left;
    widget.finishStream("success", { keepBubbleMs: 0 });
    widget.destroy();
    const widgetRemoved = !document.body.contains(widget.element);

    return {
      hasSvg,
      bubbleText,
      bubbleVisible,
      bubbleCleared,
      widgetHasSvg,
      streamedText,
      movedLeft,
      widgetRemoved,
    };
  }, root);

  expect(result).toEqual({
    hasSvg: true,
    bubbleText: "Thinking...",
    bubbleVisible: true,
    bubbleCleared: true,
    widgetHasSvg: true,
    streamedText: "Hello Mofli!",
    movedLeft: "40px",
    widgetRemoved: true,
  });
});

test("Studio toggles independent paws hands mount, tests materials/actions, and triggers companion controls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1360, height: 880 });
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#avatar svg")).toBeVisible();

  const beforePaths = await page.locator("#avatar svg path").count();

  // Enable independent 团团手 mount on the unified rig
  await page.locator('[data-hands="paws"]').click();
  await expect(page.locator('[data-hands="paws"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("团团手大小")).toBeVisible();
  const afterPaths = await page.locator("#avatar svg path").count();
  expect(afterPaths).toBeGreaterThanOrEqual(beforePaths + 4);

  // Wear an accessory and clear accessories -> 团团手 stays enabled independently!
  await page.getByRole("button", { name: "饰品" }).click();
  await page.locator("#wear-beret").check({ force: true });
  await page.locator("#clear-parts").click();
  await expect(page.locator('[data-hands="paws"]')).toHaveAttribute("aria-pressed", "true");

  // Right inspector stays clean without a duplicate companion section; status lives in the Status tab
  await expect(page.locator("#companion-demo")).toHaveCount(0);
  await page.getByRole("tab", { name: /状态/ }).click();
  await page.locator('[data-status="speaking"]').click();
  await expect(page.locator('[data-status="speaking"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#avatar svg rect[fill="#24b463"]')).toHaveCount(5);

  // Clicking the active status again returns cleanly to idle
  await page.locator('[data-status="speaking"]').click();
  await expect(page.locator('[data-status="speaking"]')).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('#avatar svg rect[fill="#24b463"]')).toHaveCount(0);

  // Switch to fluffy material with 团团手 active and verify WebGL2 surface mounts cleanly
  await page.getByRole("button", { name: "毛茸茸", exact: true }).click();
  await expect(page.locator("#avatar [data-mofli-surface='fluffy']")).toBeVisible();

  // Turn 团团手 back off -> pawSize slider hides cleanly
  await page.locator('[data-hands="none"]').click();
  await expect(page.getByText("团团手大小")).toBeHidden();

  // Check mobile viewport has no horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("Studio mounts multi-theme desk keyboard/mouse props and drives live typing + privacy cover-eyes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1360, height: 880 });
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#avatar svg")).toBeVisible();

  // Equip interactive props directly under 互动道具 (character.prop): auto-enables 团团手 + prop demo bar!
  await expect(page.locator(".prop-stage-bar")).toHaveCount(0);
  await page.getByRole("button", { name: "毛茸茸", exact: true }).click();
  await page.getByRole("button", { name: "饰品", exact: true }).click();

  // Mechanical Desk: auto-enables paws + demo + shows type/mouse actions
  await page.locator("#wear-desk-workstation").check({ force: true });
  await expect(page.locator("#wear-desk-workstation")).toBeChecked();
  await expect(page.locator('[data-hands="paws"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".prop-stage-bar")).toBeVisible();
  await expect(page.locator("#prop-demo-toggle")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-prop-action="type"]')).toBeVisible();
  await expect(page.locator('[data-prop-action="mouse"]')).toBeVisible();
  await page.locator('[data-prop-action="mouse"]').click();
  await expect(page.locator("#avatar svg path[fill='#f9f9f6']")).not.toHaveCount(0);

  // Mini Laptop: switches stage actions to laptop typing
  await page.locator("#wear-desk-laptop").check({ force: true });
  await expect(page.locator("#wear-desk-workstation")).not.toBeChecked();
  await expect(page.locator('[data-prop-action="type"]')).toBeVisible();
  await expect(page.locator('[data-prop-action="mouse"]')).toHaveCount(0);
  await expect(page.locator("#avatar svg line[stroke='#20231f']")).not.toHaveCount(0);

  // Acoustic Guitar: switches stage actions to strum / chord and triggers sound-hole wave
  await page.locator("#wear-prop-guitar").check({ force: true });
  await expect(page.locator("#wear-desk-laptop")).not.toBeChecked();
  await expect(page.locator('[data-prop-action="strum"]')).toBeVisible();
  await expect(page.locator('[data-prop-action="chord"]')).toBeVisible();
  await page.locator('[data-prop-action="strum"]').click();
  await expect(page.locator("#avatar svg ellipse[fill='#20231f']")).not.toHaveCount(0);

  // Drawing Tablet: switches stage actions to draw / shortcut
  await page.locator("#wear-desk-tablet").check({ force: true });
  await expect(page.locator("#wear-prop-guitar")).not.toBeChecked();
  await expect(page.locator('[data-prop-action="draw"]')).toBeVisible();
  await expect(page.locator('[data-prop-action="shortcut"]')).toBeVisible();
  await page.locator('[data-prop-action="draw"]').click();

  // Open Status tab -> turning on real keyboard/mouse linkage yields auto-demo cleanly
  await page.getByRole("tab", { name: /状态/ }).click();
  await page.locator("#desk-input-toggle").click();
  await expect(page.locator("#desk-input-toggle")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#prop-demo-toggle")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#stage-desk-input-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("KeyA");
  await page.keyboard.press("Enter");

  await page.locator("#privacy-shield-toggle").click();
  await expect(page.locator("#privacy-shield-toggle")).toHaveAttribute("aria-pressed", "true");
  // Tablet shows minimal ink privacy dot on light paper canvas when shielded
  await expect(page.locator("#avatar svg ellipse[fill='#20231f'][opacity='0.9']")).toHaveCount(1);

  await page.locator("#privacy-shield-toggle").click();
  await expect(page.locator("#privacy-shield-toggle")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#desk-input-toggle").click();
  await expect(page.locator("#desk-input-toggle")).toHaveAttribute("aria-pressed", "false");

  // Unchecking prop hides the contextual stage bar cleanly
  await page.locator("#wear-desk-tablet").uncheck({ force: true });
  await expect(page.locator(".prop-stage-bar")).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("bindDomActivity password privacy and createSvgRenderer webkitMirror work in browser", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();

  const result = await page.evaluate(async (root) => {
    const { PetEngine, composeAttachments } = await import(
      "/@fs" + root + "/packages/core/src/index.ts"
    );
    const { createSvgRenderer, bindDomActivity } = await import(
      "/@fs" + root + "/packages/core/src/browser.ts"
    );
    const { bloubRig, doughSkin, deskStudio } = await import(
      "/@fs" + root + "/packages/grove/src/index.ts"
    );

    const host = document.createElement("div");
    host.style.cssText = "width:280px;height:280px;position:relative";
    document.body.append(host);

    const pwd = document.createElement("input");
    pwd.type = "password";
    document.body.append(pwd);

    const skin = {
      ...doughSkin,
      variants: { ...(doughSkin.variants ?? {}), material: "fluffy", hands: "paws" },
    };
    const engine = new PetEngine(bloubRig, skin, { pose: { state: 0 } });
    const renderer = createSvgRenderer(host, {
      surfaceMode: "canvas",
      webkitMirror: true,
    });

    let now = 0.2;
    const binder = bindDomActivity(engine, {
      getTime: () => (now += 0.05),
      passwordPrivacy: true,
    });

    // Focus password input -> privacy activates automatically
    pwd.focus();
    const afterFocus = engine.sample(now + 0.4);
    const privacyOn = Boolean(afterFocus.input?.privacyActive);

    // Render with WebKit mirror enabled -> sibling mirror canvases mount & foreignObject hides
    const frame = composeAttachments(
      afterFocus,
      [{ id: "desk", attachment: deskStudio }],
      now + 0.4,
    );
    renderer.render(frame);
    const mirrorCount = host.querySelectorAll("canvas[data-mofli-surface-mirror]").length;
    const bodyFo = renderer.svg.querySelector<SVGForeignObjectElement>("[data-mofli-surface]");
    const foHidden = bodyFo?.style.display === "none";

    // Blur password input -> privacy releases
    pwd.blur();
    await new Promise((r) => setTimeout(r, 20));
    const afterBlur = engine.sample(now + 1.0);
    const privacyOff = !afterBlur.input?.privacyActive;

    binder.destroy();
    renderer.destroy();
    const mirrorsAfterDestroy = host.querySelectorAll("canvas[data-mofli-surface-mirror]").length;
    host.remove();
    pwd.remove();
    return { privacyOn, privacyOff, mirrorCount, foHidden, mirrorsAfterDestroy };
  }, root);

  expect(result.privacyOn).toBe(true);
  expect(result.privacyOff).toBe(true);
  expect(result.mirrorCount).toBeGreaterThanOrEqual(1);
  expect(result.foHidden).toBe(true);
  expect(result.mirrorsAfterDestroy).toBe(0);
  expect(errors).toEqual([]);
});

test("createSvgRenderer webkitMirror aligns with SVG screen geometry under ancestor/host CSS transform scale, border, padding, and global canvas resets", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();

  const cases = await page.evaluate(async (root) => {
    const { PetEngine, composeAttachments } = await import(
      "/@fs" + root + "/packages/core/src/index.ts"
    );
    const { createSvgRenderer } = await import(
      "/@fs" + root + "/packages/core/src/browser.ts"
    );
    const { bloubRig, doughSkin, parts } = await import(
      "/@fs" + root + "/packages/grove/src/index.ts"
    );
    const catEars = parts.find(
      (p: { attachment: { id: string } }) => p.attachment.id === "cat-ears",
    )!.attachment;

    // Inject Tailwind-style global canvas reset to verify mirror canvas is immune to max-width clamping
    const style = document.createElement("style");
    style.textContent = "canvas { max-width: 100%; height: auto; }";
    document.head.append(style);

    const skin = {
      ...doughSkin,
      variants: { ...(doughSkin.variants ?? {}), material: "fluffy", hands: "paws" },
    };
    const engine = new PetEngine(bloubRig, skin, { pose: { state: 0 } });
    const frame = composeAttachments(
      engine.sample(0.5),
      [{ id: "ears", attachment: catEars }],
      0.5,
    );

    const scenarios = [
      {
        name: "ancestor-scale-0.6",
        wrapperCss: "position:fixed;left:40px;top:40px;transform:scale(0.6);transform-origin:top left;",
        hostCss: "width:280px;height:280px;position:relative;",
      },
      {
        name: "host-scale-1.35-border-padding-nonsquare",
        wrapperCss: "position:fixed;left:40px;top:40px;",
        hostCss:
          "width:360px;height:240px;padding:16px;border:6px solid #000;box-sizing:content-box;position:relative;transform:scale(1.35);transform-origin:top left;",
      },
      {
        name: "ancestor-nonuniform-scale",
        wrapperCss: "position:fixed;left:60px;top:60px;transform:scale(0.7, 1.15);transform-origin:top left;",
        hostCss: "width:300px;height:300px;position:relative;",
      },
    ];

    const results: {
      name: string;
      mirrorCount: number;
      maxErrorPx: number;
      details: Record<string, number>;
    }[] = [];

    for (const sc of scenarios) {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = sc.wrapperCss;
      const host = document.createElement("div");
      host.style.cssText = sc.hostCss;
      wrapper.append(host);
      document.body.append(wrapper);

      const renderer = createSvgRenderer(host, {
        surfaceMode: "canvas",
        webkitMirror: true,
      });
      renderer.svg.style.width = "100%";
      renderer.svg.style.height = "100%";
      renderer.svg.style.display = "block";
      renderer.render(frame);

      const ctm = renderer.svg.getScreenCTM()!;
      const bodyFo = renderer.svg.querySelector<SVGForeignObjectElement>("[data-mofli-surface]")!;
      const bodyMirror = host.querySelector<HTMLCanvasElement>('canvas[data-mofli-surface-mirror="body"]')!;
      const x = Number(bodyFo.getAttribute("x"));
      const y = Number(bodyFo.getAttribute("y"));
      const w = Number(bodyFo.getAttribute("width"));
      const h = Number(bodyFo.getAttribute("height"));
      const p0 = new DOMPoint(x, y).matrixTransform(ctm);
      const p1 = new DOMPoint(x + w, y + h).matrixTransform(ctm);
      const mr = bodyMirror.getBoundingClientRect();

      const dl = Math.abs(mr.left - p0.x);
      const dt = Math.abs(mr.top - p0.y);
      const dw = Math.abs(mr.width - (p1.x - p0.x));
      const dh = Math.abs(mr.height - (p1.y - p0.y));
      results.push({
        name: sc.name,
        mirrorCount: host.querySelectorAll("canvas[data-mofli-surface-mirror]").length,
        maxErrorPx: Math.max(dl, dt, dw, dh),
        details: { dl, dt, dw, dh, mrW: mr.width, expW: p1.x - p0.x },
      });

      renderer.destroy();
      wrapper.remove();
    }

    style.remove();
    return results;
  }, root);

  for (const r of cases) {
    expect(r.mirrorCount, `${r.name} mounts mirror canvas`).toBeGreaterThanOrEqual(1);
    expect(r.maxErrorPx, `${r.name} sub-pixel alignment (${JSON.stringify(r.details)})`).toBeLessThan(1.0);
  }
  expect(errors).toEqual([]);
});

test("createSvgRenderer webkitMirror preserves full 6-layer z-order for over-hands laptop/keycaps, under-hands keyboard, and behind-body accessories", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();

  const res = await page.evaluate(async (root) => {
    const { PetEngine, composeAttachments } = await import(
      "/@fs" + root + "/packages/core/src/index.ts"
    );
    const { createSvgRenderer } = await import(
      "/@fs" + root + "/packages/core/src/browser.ts"
    );
    const { bloubRig, doughSkin, deskLaptop, deskWorkstation, parts } = await import(
      "/@fs" + root + "/packages/grove/src/index.ts"
    );
    const angelWings = parts.find(
      (p: { attachment: { id: string } }) => p.attachment.id === "angel-wings",
    )!.attachment;

    const wrapper = document.createElement("div");
    wrapper.style.cssText =
      "position:fixed;left:40px;top:40px;transform:scale(0.6);transform-origin:top left;";
    const host = document.createElement("div");
    host.style.cssText = "width:300px;height:300px;position:relative;";
    wrapper.append(host);
    document.body.append(wrapper);

    const fluffySkin = {
      ...doughSkin,
      variants: { ...(doughSkin.variants ?? {}), material: "fluffy", hands: "paws" },
    };
    const engine = new PetEngine(bloubRig, fluffySkin, { pose: { state: 0 } });
    engine.handle(
      { type: "input.key", hand: "right", pos: { x: 0.3, y: 0 }, label: "A", pressed: true },
      1.0,
    );
    const renderer = createSvgRenderer(host, {
      surfaceMode: "canvas",
      webkitMirror: true,
    });
    renderer.svg.style.cssText += ";width:100%;height:100%;display:block;";

    const flatBehindHalo = {
      id: "flat-behind-halo",
      mount: "head.crown",
      slot: "head.behind",
      parameters: {},
      sample: () => [
        {
          id: "bh-ring",
          kind: "ellipse" as const,
          surface: "none" as const,
          attrs: {
            cx: 0,
            cy: 0,
            rx: 0.4,
            ry: 0.2,
            fill: "none",
            stroke: "#222222",
            "stroke-width": 0.05,
          },
        },
      ],
    };

    // Case 1: Fluffy + paws + flat behind halo (underSvg z=0) + angel-wings (behind mirror z=1) + body (z=2) + main svg (z=3) + paws (overlay mirror z=4) + mini laptop & keycap (overSvg z=5)
    const laptopFrame = composeAttachments(
      engine.sample(1.12),
      [
        { id: "halo", attachment: flatBehindHalo },
        { id: "wings", attachment: angelWings },
        { id: "lp", attachment: deskLaptop },
      ],
      1.12,
    );
    renderer.render(laptopFrame);

    const underSvg = host.querySelector<SVGSVGElement>('svg[data-mofli-surface-svg="under"]');
    const overSvg = host.querySelector<SVGSVGElement>('svg[data-mofli-surface-svg="over"]');
    const behindMirror = host.querySelector<HTMLCanvasElement>('canvas[data-mofli-surface-mirror="behind"]');
    const bodyMirror = host.querySelector<HTMLCanvasElement>('canvas[data-mofli-surface-mirror="body"]');
    const overlayMirror = host.querySelector<HTMLCanvasElement>('canvas[data-mofli-surface-mirror="overlay"]');

    const z = (el: Element | null) => (el ? Number(getComputedStyle(el).zIndex) : -1);
    const mainRect = renderer.svg.getBoundingClientRect();
    const overRect = overSvg?.getBoundingClientRect();
    const underRect = underSvg?.getBoundingClientRect();
    const rectDiff = (a: DOMRect, b: DOMRect | undefined) =>
      b
        ? Math.max(
            Math.abs(a.left - b.left),
            Math.abs(a.top - b.top),
            Math.abs(a.width - b.width),
            Math.abs(a.height - b.height),
          )
        : 999;

    const laptopCheck = {
      underZ: z(underSvg),
      behindZ: z(behindMirror),
      bodyZ: z(bodyMirror),
      mainZ: z(renderer.svg),
      overlayZ: z(overlayMirror),
      overZ: z(overSvg),
      underHasHalo: Boolean(underSvg?.querySelector("ellipse")),
      behindVisible: behindMirror?.style.display === "block",
      overHasLaptopAndKeycap: (overSvg?.querySelectorAll("path,ellipse,line").length ?? 0) >= 6,
      overAlignErr: rectDiff(mainRect, overRect),
      underAlignErr: rectDiff(mainRect, underRect),
      hostIsolation: getComputedStyle(host).isolation,
    };

    // Case 2: Mechanical keyboard (stage.under-hands) + floating keycap (stage.over-hands)
    const kbFrame = composeAttachments(
      engine.sample(1.12),
      [{ id: "kb", attachment: deskWorkstation }],
      1.12,
    );
    renderer.render(kbFrame);
    const kbCheck = {
      underHidden: underSvg?.style.display === "none",
      mainHasKeyboard: renderer.svg.querySelectorAll("path,ellipse,line").length > 10,
      overHasFloatingKeycapOnly:
        (overSvg?.querySelectorAll("path").length ?? 0) >= 3 &&
        (overSvg?.querySelectorAll("path").length ?? 0) <= 6,
      overVisible: overSvg?.style.display === "block",
    };

    // Case 3: Switching back to matte collapses all mirrors & extra SVG layers back to main svg
    const matteEngine = new PetEngine(
      bloubRig,
      { ...doughSkin, variants: { ...(doughSkin.variants ?? {}), material: "matte", hands: "paws" } },
      { pose: { state: 0 } },
    );
    matteEngine.handle(
      { type: "input.key", hand: "right", pos: { x: 0.3, y: 0 }, label: "A", pressed: true },
      1.0,
    );
    renderer.render(
      composeAttachments(matteEngine.sample(1.12), [{ id: "lp", attachment: deskLaptop }], 1.12),
    );
    const matteCheck = {
      overHidden: overSvg?.style.display === "none",
      underHidden: underSvg?.style.display === "none",
      bodyHidden: bodyMirror?.style.display === "none",
      overlayHidden: overlayMirror?.style.display === "none",
      mainHasAllShapes: renderer.svg.querySelectorAll("path,ellipse,line").length >= 10,
    };

    renderer.destroy();
    const leftover = host.querySelectorAll("svg, canvas").length;
    wrapper.remove();
    return { laptopCheck, kbCheck, matteCheck, leftover };
  }, root);

  expect(res.laptopCheck.hostIsolation).toBe("isolate");
  expect(res.laptopCheck.underZ).toBeLessThan(res.laptopCheck.behindZ);
  expect(res.laptopCheck.behindZ).toBeLessThan(res.laptopCheck.bodyZ);
  expect(res.laptopCheck.bodyZ).toBeLessThan(res.laptopCheck.mainZ);
  expect(res.laptopCheck.mainZ).toBeLessThan(res.laptopCheck.overlayZ);
  expect(res.laptopCheck.overlayZ).toBeLessThan(res.laptopCheck.overZ);
  expect(res.laptopCheck.underHasHalo).toBe(true);
  expect(res.laptopCheck.behindVisible).toBe(true);
  expect(res.laptopCheck.overHasLaptopAndKeycap).toBe(true);
  expect(res.laptopCheck.overAlignErr).toBeLessThan(0.5);
  expect(res.laptopCheck.underAlignErr).toBeLessThan(0.5);

  expect(res.kbCheck.underHidden).toBe(true);
  expect(res.kbCheck.mainHasKeyboard).toBe(true);
  expect(res.kbCheck.overHasFloatingKeycapOnly).toBe(true);
  expect(res.kbCheck.overVisible).toBe(true);

  expect(res.matteCheck.overHidden).toBe(true);
  expect(res.matteCheck.underHidden).toBe(true);
  expect(res.matteCheck.bodyHidden).toBe(true);
  expect(res.matteCheck.overlayHidden).toBe(true);
  expect(res.matteCheck.mainHasAllShapes).toBe(true);

  expect(res.leftover).toBe(0);
  expect(errors).toEqual([]);
});
