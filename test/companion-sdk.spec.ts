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

    // Case 2: Mechanical keyboard (stage.desk -> underSvg) + floating keycap (stage.over-hands -> overSvg)
    const kbFrame = composeAttachments(
      engine.sample(1.12),
      [{ id: "kb", attachment: deskWorkstation }],
      1.12,
    );
    renderer.render(kbFrame);
    const kbCheck = {
      underVisible: underSvg?.style.display === "block",
      underHasKeyboard: (underSvg?.querySelectorAll("path,ellipse,line").length ?? 0) > 10,
      overHasFloatingKeycapOnly:
        (overSvg?.querySelectorAll("path").length ?? 0) >= 3 &&
        (overSvg?.querySelectorAll("path").length ?? 0) <= 6,
      overVisible: overSvg?.style.display === "block",
    };

    // Case 2b: Held foreground prop (prop-camera) sandwiched between worn bow (midSlot) and 3D fluffy paws (overlaySlot)
    const { bow } = await import("/@fs" + root + "/packages/grove/src/accessories/index.ts");
    const { propCamera } = await import("/@fs" + root + "/packages/grove/src/desk/index.ts");
    const camFrame = composeAttachments(
      engine.sample(1.12),
      [
        { id: "bow", attachment: bow },
        { id: "cam", attachment: propCamera },
      ],
      1.12,
    );
    renderer.render(camFrame);
    const midMirror = host.querySelector<HTMLCanvasElement>('canvas[data-mofli-surface-mirror="mid"]');
    const propSvg = host.querySelector<SVGSVGElement>('svg[data-mofli-surface-svg="prop"]');
    const camCheck = {
      midVisible: midMirror?.style.display === "block",
      propVisible: propSvg?.style.display === "block",
      propHasCamera: (propSvg?.querySelectorAll("path,ellipse,line").length ?? 0) >= 4,
      midZ: z(midMirror),
      propZ: z(propSvg),
      overlayZ: z(overlayMirror),
      overZ: z(overSvg),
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
      propHidden: propSvg?.style.display === "none",
      underHidden: underSvg?.style.display === "none",
      bodyHidden: bodyMirror?.style.display === "none",
      midHidden: midMirror?.style.display === "none",
      overlayHidden: overlayMirror?.style.display === "none",
      mainHasAllShapes: renderer.svg.querySelectorAll("path,ellipse,line").length >= 10,
    };

    renderer.destroy();
    const leftover = host.querySelectorAll("svg, canvas").length;
    wrapper.remove();
    return { laptopCheck, kbCheck, camCheck, matteCheck, leftover };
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

  expect(res.kbCheck.underVisible).toBe(true);
  expect(res.kbCheck.underHasKeyboard).toBe(true);
  expect(res.kbCheck.overHasFloatingKeycapOnly).toBe(true);
  expect(res.kbCheck.overVisible).toBe(true);

  expect(res.camCheck.midVisible).toBe(true);
  expect(res.camCheck.propVisible).toBe(true);
  expect(res.camCheck.propHasCamera).toBe(true);
  expect(res.camCheck.midZ).toBeLessThan(res.camCheck.propZ);
  expect(res.camCheck.propZ).toBeLessThan(res.camCheck.overlayZ);
  expect(res.camCheck.overlayZ).toBeLessThan(res.camCheck.overZ);

  expect(res.matteCheck.overHidden).toBe(true);
  expect(res.matteCheck.propHidden).toBe(true);
  expect(res.matteCheck.underHidden).toBe(true);
  expect(res.matteCheck.bodyHidden).toBe(true);
  expect(res.matteCheck.midHidden).toBe(true);
  expect(res.matteCheck.overlayHidden).toBe(true);
  expect(res.matteCheck.mainHasAllShapes).toBe(true);

  expect(res.leftover).toBe(0);
  expect(errors).toEqual([]);
});

test("PropState SDK API (createPet + <mofli-pet>) and Studio dynamic prop state switcher work end-to-end", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();

  const sdkResult = await page.evaluate(async (root) => {
    const coreSdk = await import(
      "/@fs" + root + "/packages/core/src/index.ts"
    );
    const browserSdk = await import(
      "/@fs" + root + "/packages/core/src/browser.ts"
    );
    const { grovePack, doughSkin } = await import(
      "/@fs" + root + "/packages/grove/src/index.ts"
    );

    const pawSkin = {
      ...doughSkin,
      variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
    };
    const registry = new coreSdk.PetRegistry().registerPacks(grovePack);
    const config = {
      version: 1,
      skin: pawSkin,
      rigConfig: pawSkin.rigConfig ?? {},
      pose: { state: 0 },
      attachments: [{ id: "desk", type: "desk-workstation", version: 1 }],
    };

    const host = document.createElement("div");
    host.style.cssText = "width:240px;height:240px;";
    document.body.append(host);

    const pet = browserSdk.createPet({
      container: host,
      registry,
      config,
    });

    const discoveredIds = pet.getPropStates().map((s: any) => s.id);
    await new Promise((r) => setTimeout(r, 80));
    const idlePathCount = host.querySelectorAll("svg path").length;

    pet.setPropState("slow");
    await new Promise((r) => setTimeout(r, 320));
    const slowState = pet.getPropState().state;

    pet.setPropState("rapid");
    await new Promise((r) => setTimeout(r, 420));
    const rapidSnap = pet.getPropState();
    const rapidState = rapidSnap.state;
    const rapidPhase = rapidSnap.phase;
    const rapidPathCount = host.querySelectorAll("svg path").length;

    pet.clearPropState();
    await new Promise((r) => setTimeout(r, 320));
    const clearedState = pet.getPropState().state;

    pet.destroy();
    host.remove();

    // Verify <mofli-pet> attribute + methods
    browserSdk.defineMofliElement("mofli-pet");
    const el = document.createElement("mofli-pet") as any;
    el.registry = registry;
    el.config = config;
    document.body.append(el);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const elDiscoveredIds = el.getPropStates().map((s: any) => s.id);
    el.setAttribute("prop-state", "rapid");
    await new Promise((r) => setTimeout(r, 120));
    const elRapidState = el.controller?.getPropState().state;
    el.clearPropState();
    el.remove();

    return {
      discoveredIds,
      idlePathCount,
      slowState,
      rapidState,
      rapidPhase,
      rapidPathCount,
      clearedState,
      elDiscoveredIds,
      elRapidState,
    };
  }, root);

  expect(sdkResult.discoveredIds).toEqual(["slow", "rapid", "browse"]);
  expect(sdkResult.elDiscoveredIds).toEqual(["slow", "rapid", "browse"]);
  expect(sdkResult.elRapidState).toBe("rapid");
  expect(sdkResult.slowState).toBe("slow");
  expect(sdkResult.rapidState).toBe("rapid");
  expect(sdkResult.rapidPhase).toBeGreaterThan(0.5);
  expect(sdkResult.rapidPathCount).toBeGreaterThanOrEqual(sdkResult.idlePathCount + 6);
  expect(sdkResult.clearedState).toBe("idle");

  // Studio UI dynamic prop state switcher
  await page.setViewportSize({ width: 1360, height: 880 });
  await page.goto("http://127.0.0.1:14517/");
  await expect(page.locator("#avatar svg")).toBeVisible();

  await page.getByRole("button", { name: "饰品" }).click();
  await page.locator("#wear-desk-workstation").check({ force: true });

  await expect(page.locator('[data-prop-state="idle"]')).toBeVisible();
  await expect(page.locator('[data-prop-state="slow"]')).toHaveText("低速敲击");
  await expect(page.locator('[data-prop-state="rapid"]')).toHaveText("高速连打");
  await expect(page.locator('[data-prop-state="browse"]')).toHaveText("滑鼠浏览");

  await page.locator('[data-prop-state="slow"]').click();
  await expect(page.locator('[data-prop-state="slow"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#prop-demo-toggle")).toHaveAttribute("aria-pressed", "false");

  await page.locator('[data-prop-state="rapid"]').click();
  await expect(page.locator('[data-prop-state="rapid"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-prop-state="slow"]')).toHaveAttribute("aria-pressed", "false");

  // Switching to Retro Camera updates the state switcher dynamically without hardcoding
  await page.locator("#wear-prop-camera").check({ force: true });
  await expect(page.locator('[data-prop-state="aim"]')).toHaveText("举机取景");
  await expect(page.locator('[data-prop-state="burst"]')).toHaveText("高速连拍");
  await expect(page.locator('[data-prop-state="rapid"]')).toHaveCount(0);

  await page.locator('[data-prop-state="burst"]').click();
  await expect(page.locator('[data-prop-state="burst"]')).toHaveAttribute("aria-pressed", "true");

  expect(errors).toEqual([]);
});

test("Runtime wardrobe swap, physics impulse, cues, prop hit-testing, sequences, markings, and multi-pet gaze work end-to-end", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();

  const res = await page.evaluate(async (root) => {
    const coreSdk = await import("/@fs" + root + "/packages/core/src/index.ts");
    const browserSdk = await import("/@fs" + root + "/packages/core/src/browser.ts");
    const { grovePack, doughSkin } = await import("/@fs" + root + "/packages/grove/src/index.ts");

    const registry = new coreSdk.PetRegistry().registerPacks(grovePack);
    const pawSkin = {
      ...doughSkin,
      variants: { ...(doughSkin.variants ?? {}), hands: "paws", material: "fluffy" },
    };

    const hostA = document.createElement("div");
    hostA.style.cssText = "position:fixed;left:40px;top:40px;width:220px;height:220px;";
    const hostB = document.createElement("div");
    hostB.style.cssText = "position:fixed;left:320px;top:40px;width:220px;height:220px;";
    document.body.append(hostA, hostB);

    const petA = browserSdk.createPet({
      container: hostA,
      registry,
      config: {
        version: 1,
        skin: pawSkin,
        rigConfig: pawSkin.rigConfig ?? {},
        pose: { state: 0 },
        attachments: [],
      },
    });
    const petB = browserSdk.createPet({
      container: hostB,
      registry,
      config: {
        version: 1,
        skin: doughSkin,
        rigConfig: doughSkin.rigConfig ?? {},
        pose: { state: 0 },
        attachments: [],
      },
    });

    const events: string[] = [];
    const unsubAtt = petA.on("attachments.change", (ev: any) =>
      events.push(`att:${ev.attachments.map((a: any) => a.type).join(",")}`),
    );
    const unsubSeq = petA.on("sequence.end", (ev: any) =>
      events.push(`seq:${ev.id}:${ev.completed}`),
    );
    const propTaps: string[] = [];
    petA.on("prop.tap", (ev: any) => propTaps.push(ev.type));

    // 1. Live runtime wardrobe swap (desk-workstation -> prop-muyu) without remounting
    petA.wear("desk-workstation", { style: "pop", duration: 0.2 });
    const deskStates = petA.getPropStates().map((s: any) => s.id);
    petA.wear("prop-muyu", { style: "drop", duration: 0.2 });
    const muyuStates = petA.getPropStates().map((s: any) => s.id);
    const liveConfigTypes = petA.exportConfig().attachments.map((a: any) => a.type);

    // 2. Physics impulse + motion inertia + vector cues
    petA.impulse({ x: 1.5, y: -1.4, spin: 1.2, squash: 1.0 });
    petA.feedMotion({ vx: 2.0, vy: -0.5 });
    petA.emitCue({ kind: "badge", text: "+10", duration: 1.2 });
    petA.emitCue({ kind: "sparkle", count: 3, duration: 1.2 });

    // 3. Skin.markings live painting on fluffy WebGL2 pet
    petA.addMarking({
      id: "cheek-mark",
      slot: "body.surface",
      color: "#db6795",
      opacity: 0.88,
      mode: "stroke",
      width: 0.09,
      points: [
        { x: -0.5, y: 0.12 },
        { x: -0.35, y: 0.16 },
      ],
    });
    const markingsCount = petA.getMarkings().length;

    // 4. Multi-pet coordinate bridge (petB looks directly at petA's eyes!)
    await new Promise((r) => setTimeout(r, 120));
    const eyesClient = petA.getMountClientPoint("head.eyes");
    const propClient = petA.getMountClientPoint("character.prop");
    if (eyesClient) {
      petB.lookAtClientPoint(eyesClient.x, eyesClient.y);
    }
    const svgExportLen = petA.toSvgString().length;

    // 5. Direct click on prop-muyu fires typed prop.tap event
    if (propClient) {
      const svgEl = hostA.querySelector("svg")!;
      svgEl.dispatchEvent(
        new PointerEvent("pointerdown", {
          pointerId: 7,
          button: 0,
          clientX: propClient.x,
          clientY: propClient.y,
          bubbles: true,
        }),
      );
      svgEl.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 7,
          button: 0,
          clientX: propClient.x,
          clientY: propClient.y,
          bubbles: true,
        }),
      );
    }

    // 6. Declarative SequencePlayer choreography
    const seqStarted = petA.playSequence({
      id: "demo-seq",
      interruptible: false,
      steps: [
        { type: "prop.state", state: "frenzy" },
        { type: "cue", cue: { kind: "star", count: 2 } },
        { type: "wait", duration: 0.18 },
        { type: "prop.state", state: "calm" },
      ],
    });
    await new Promise((r) => setTimeout(r, 320));
    const seqFinalPropState = petA.getPropState().state;

    unsubAtt();
    unsubSeq();
    petA.removeMarking("cheek-mark");
    const markingsAfterRemove = petA.getMarkings().length;

    petA.destroy();
    petB.destroy();
    hostA.remove();
    hostB.remove();

    return {
      deskStates,
      muyuStates,
      liveConfigTypes,
      markingsCount,
      markingsAfterRemove,
      eyesClientOk: Boolean(eyesClient && eyesClient.x > 40 && eyesClient.x < 260),
      propTaps,
      seqStarted,
      seqFinalPropState,
      events,
      svgExportLen,
    };
  }, root);

  expect(res.deskStates).toEqual(["slow", "rapid", "browse"]);
  expect(res.muyuStates).toEqual(["calm", "frenzy"]);
  expect(res.liveConfigTypes).toEqual(["prop-muyu"]);
  expect(res.markingsCount).toBe(1);
  expect(res.markingsAfterRemove).toBe(0);
  expect(res.eyesClientOk).toBe(true);
  expect(res.propTaps).toEqual(["prop-muyu"]);
  expect(res.seqStarted).toBe(true);
  expect(res.seqFinalPropState).toBe("calm");
  expect(res.events).toContain("att:desk-workstation");
  expect(res.events).toContain("att:prop-muyu");
  expect(res.events).toContain("seq:demo-seq:true");
  expect(res.svgExportLen).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});

test("Studio /playground previews dual-pet gaze, free drag physics, cues, wardrobe swaps, sequences, and 3D markings", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("http://127.0.0.1:14517/");
  // Verify Workshop bottom motion dock exposes the new Transient Effects tab and emits live vector cues!
  await page.getByRole("tab", { name: /瞬态特效/ }).click();
  await expect(page.locator('#cues [data-studio-cue="sparkle"]')).toBeVisible();
  const basePaths = await page.locator("#avatar svg path").count();
  await page.locator('#cues [data-studio-cue="sparkle"]').click();
  await page.locator('#cues [data-studio-cue="badge"]').click();
  await expect.poll(() => page.locator("#avatar svg path").count()).toBeGreaterThan(basePaths);

  await page.getByRole("link", { name: "互动剧场" }).click();
  await expect(page.locator("#playground-stage")).toBeVisible();
  await expect(page.locator("#pg-actor-a svg")).toBeVisible();
  await expect(page.locator("#pg-actor-b svg")).toBeVisible();
  await expect(page.locator("#pg-gaze-toggle")).toHaveCount(0);
  await expect(page.locator("[data-pg-cue]")).toHaveCount(0);
  await expect(page.locator("[data-pg-wear]")).toHaveCount(0);
  await expect(page.locator("#pg-mode-paint")).toHaveCount(0);

  // Drag Pet A across the stage and confirm its position moves smoothly
  const boxBefore = await page.locator("#pg-actor-a").boundingBox();
  expect(boxBefore).toBeTruthy();
  await page.mouse.move(boxBefore!.x + boxBefore!.width * 0.5, boxBefore!.y + boxBefore!.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(boxBefore!.x + boxBefore!.width * 0.5 + 80, boxBefore!.y + boxBefore!.height * 0.5 - 35, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  const boxAfter = await page.locator("#pg-actor-a").boundingBox();
  expect(Math.abs(boxAfter!.x - boxBefore!.x)).toBeGreaterThan(30);

  // Spawn additional buddies (multi-pet squad: 2 -> 4 -> 3), test wave hop & all-pet greet
  await expect(page.locator("#pg-crowd-count")).toContainText("2/6");
  await page.locator("#pg-add-buddy").click();
  await page.locator("#pg-add-buddy").click();
  await expect(page.locator("#pg-crowd-count")).toContainText("4/6");
  await expect(page.locator("#pg-actor-2 svg")).toBeVisible();
  await expect(page.locator("#pg-actor-3 svg")).toBeVisible();
  await page.locator("#pg-wave-hop").click();
  await page.locator("#pg-remove-buddy").click();
  await expect(page.locator("#pg-crowd-count")).toContainText("3/6");

  // Test directional hops actually displace the pet across the Playground stage, plus hop combo & autonomous free-hopping
  const beforeRightHop = await page.locator("#pg-actor-a").boundingBox();
  await page.locator("#pg-hop-right").click();
  await expect(page.locator("#pg-event-log")).toContainText("向右蹦跳");
  await page.waitForTimeout(760);
  const afterRightHop = await page.locator("#pg-actor-a").boundingBox();
  expect(afterRightHop!.x - beforeRightHop!.x).toBeGreaterThan(50);

  await page.locator("#pg-hop-left").click();
  await expect(page.locator("#pg-event-log")).toContainText("向左蹦跳");
  await page.waitForTimeout(760);
  const afterLeftHop = await page.locator("#pg-actor-a").boundingBox();
  expect(afterRightHop!.x - afterLeftHop!.x).toBeGreaterThan(50);

  await page.locator("#pg-hop-combo").click();
  await expect(page.locator("#pg-event-log")).toContainText("左蹦右跳连击");
  await page.locator("#pg-free-hop").click();
  await expect(page.locator("#pg-free-hop")).toHaveAttribute("aria-pressed", "true");
  const freeStart = await page.locator("#pg-actor-a").boundingBox();
  await page.waitForTimeout(540);
  const freeMid = await page.locator("#pg-actor-a").boundingBox();
  expect(Math.hypot(freeMid!.x - freeStart!.x, freeMid!.y - freeStart!.y)).toBeGreaterThan(25);
  await page.locator("#pg-free-hop").click();
  await expect(page.locator("#pg-free-hop")).toHaveAttribute("aria-pressed", "false");

  // Trigger all-pet greet and run celebrate sequence (which exercises runtime wear/unwear + cues)
  await page.locator("#pg-greet-duo").click();
  await page.locator("#pg-seq-celebrate").click();
  await expect(page.locator("#pg-event-log")).toContainText("playSequence");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(120);
  const mobileStage = await page.locator("#playground-stage").boundingBox();
  expect(mobileStage && mobileStage.height > 200).toBe(true);
  expect(errors).toEqual([]);
});

test("shared WebGL2 sub-viewport pool, low-power scheduling, offscreen auto-sleep, and React/WebComponent hot updates work end-to-end", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:14517/reference.html");
  const root = process.cwd();

  const report = await page.evaluate(async (r) => {
    const { PetRegistry, validateSkin } = await import(
      "/@fs" + r + "/packages/core/src/index.ts"
    );
    const {
      createPet,
      createReactPet,
      defineMofliElement,
      disposeSharedGlEngine,
      getSharedGlStats,
    } = await import("/@fs" + r + "/packages/core/src/browser.ts");
    const { bloubRig, doughSkin, grovePack } = await import(
      "/@fs" + r + "/packages/grove/src/index.ts"
    );

    // 1. Shared WebGL2 sub-viewport pool across 12 mixed-size GPU pets (fluffy / velvet / clay)
    disposeSharedGlEngine();
    const beforeStats = getSharedGlStats();
    const grid = document.createElement("div");
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;padding:8px";
    document.body.prepend(grid);

    const sizes = [96, 140, 210, 280];
    const mats = ["fluffy", "velvet", "clay"] as const;
    const poolPets: ReturnType<typeof createPet>[] = [];
    for (let i = 0; i < 12; i++) {
      const box = document.createElement("div");
      const sz = sizes[i % sizes.length]!;
      box.style.cssText = `width:${sz}px;height:${sz}px;flex:none`;
      grid.append(box);
      const skin = validateSkin(
        {
          ...doughSkin,
          id: `pool-pet-${i}`,
          colors: { body: i % 2 === 0 ? "#e0824a" : "#4492d6", paper: "#faf9f5" },
          variants: { ...(doughSkin.variants ?? {}), material: mats[i % mats.length]!, hands: "paws" },
        },
        bloubRig,
      );
      const p = createPet({
        container: box,
        rig: bloubRig,
        skin,
        maxFps: 30,
        pauseWhenOffscreen: false,
      });
      p.setPaused(true);
      poolPets.push(p);
    }

    const afterPoolStats = getSharedGlStats();
    const nonEmptyCanvases = Array.from(grid.querySelectorAll("canvas")).filter((c) => {
      const ctx = c.getContext("2d");
      if (!ctx || c.width === 0 || c.height === 0) return false;
      const px = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
      return px[3]! > 100;
    }).length;

    // Explicit disposal + clean lazy recreation
    disposeSharedGlEngine();
    const disposedStats = getSharedGlStats();
    poolPets[0]!.setMood("happy");
    const recreatedStats = getSharedGlStats();

    for (const p of poolPets) p.destroy();
    grid.remove();

    // 2. Low-power maxFps throttling + setPaused cancels rAF + IntersectionObserver offscreen sleep & wake
    const cappedHost = document.createElement("div");
    cappedHost.style.cssText = "width:140px;height:140px;position:fixed;top:8px;left:8px";
    document.body.append(cappedHost);
    const cappedPet = createPet({
      container: cappedHost,
      rig: bloubRig,
      skin: doughSkin,
      maxFps: 8,
      pauseWhenOffscreen: false,
    });
    const startFrames = cappedPet.getPerformanceState().renderedFrames;
    await new Promise((res) => setTimeout(res, 420));
    const afterCapFrames = cappedPet.getPerformanceState().renderedFrames - startFrames;
    cappedPet.setPaused(true);
    const runningWhenPaused = cappedPet.isRunning();
    const pausedMark = cappedPet.getPerformanceState().renderedFrames;
    await new Promise((res) => setTimeout(res, 160));
    const pausedDelta = cappedPet.getPerformanceState().renderedFrames - pausedMark;
    cappedPet.setPaused(false);
    const runningAfterResume = cappedPet.isRunning();
    cappedPet.destroy();
    cappedHost.remove();

    // Offscreen IntersectionObserver sleep -> scrollIntoView wake
    const spacer = document.createElement("div");
    spacer.style.cssText = "height:2600px;width:10px";
    const farHost = document.createElement("div");
    farHost.style.cssText = "width:140px;height:140px";
    document.body.append(spacer, farHost);
    const sleepEvents: { reason: string; running: boolean }[] = [];
    const farPet = createPet({
      container: farHost,
      rig: bloubRig,
      skin: doughSkin,
      pauseWhenOffscreen: true,
    });
    farPet.on("lifecycle.sleep", (ev) => sleepEvents.push(ev));
    await new Promise((res) => setTimeout(res, 180));
    const offscreenState = farPet.getPerformanceState();
    farHost.scrollIntoView({ behavior: "instant" });
    await new Promise((res) => setTimeout(res, 180));
    const awakeState = farPet.getPerformanceState();
    farPet.destroy();
    spacer.remove();
    farHost.remove();
    window.scrollTo(0, 0);

    // 3. Flicker-free hot updates on PetController, <mofli-pet>, and createReactPet (same SVG & controller!)
    const reg = new PetRegistry().registerPacks(grovePack);
    const cfgA = {
      version: 1,
      skin: { ...doughSkin, colors: { body: "#20231f", paper: "#faf9f5" } },
      rigConfig: {},
      pose: {},
      attachments: [],
    };
    const cfgB = {
      version: 1,
      skin: {
        ...doughSkin,
        colors: { body: "#4492d6", paper: "#faf9f5" },
        surface: {
          gradient: {
            kind: "linear" as const,
            angle: 72,
            stops: [
              { offset: 0, color: "#7cd7ca" },
              { offset: 1, color: "#4289c9" },
            ],
          },
        },
      },
      rigConfig: { bodyWidth: 1.15 },
      pose: {},
      attachments: [{ id: "g", type: "round-glasses", version: 1 }],
    };

    // 3a. <mofli-pet> hot config & power attributes
    defineMofliElement("mofli-pet-hot-test");
    const el = document.createElement("mofli-pet-hot-test") as any;
    el.style.cssText = "width:160px;height:160px;display:block";
    document.body.append(el);
    el.registry = reg;
    el.config = cfgA;
    const wcCtrlBefore = el.controller;
    const wcSvgBefore = el.shadowRoot!.querySelector("svg");
    el.config = cfgB;
    el.setAttribute("max-fps", "24");
    el.setAttribute("idle-doze", "12");
    const wcCtrlAfter = el.controller;
    const wcSvgAfter = el.shadowRoot!.querySelector("svg");
    const wcPerf = el.getPerformanceState();
    const wcHasGrad = el.shadowRoot!.querySelectorAll("defs linearGradient").length >= 1;
    el.remove();

    // 3b. createReactPet minimal hook runner verifying zero remount on skin/surface/config/maxFps changes
    const reactHost = document.createElement("div");
    reactHost.style.cssText = "width:180px;height:180px";
    document.body.append(reactHost);
    const refs: { current: unknown }[] = [];
    const effects: { deps?: readonly unknown[]; cleanup?: () => void }[] = [];
    let refCursor = 0;
    let effCursor = 0;
    const pendingEffects: (() => void)[] = [];
    const fakeReact = {
      createElement(_tag: string, props: Record<string, unknown> | null) {
        if (props?.ref && typeof props.ref === "object" && "current" in props.ref) {
          (props.ref as { current: unknown }).current = reactHost;
        }
        return null;
      },
      useRef<T>(init: T) {
        const i = refCursor++;
        if (!refs[i]) refs[i] = { current: init };
        return refs[i] as { current: T };
      },
      useEffect(fn: () => void | (() => void), deps?: readonly unknown[]) {
        const i = effCursor++;
        const prev = effects[i];
        const changed =
          !prev ||
          !deps ||
          !prev.deps ||
          deps.length !== prev.deps.length ||
          deps.some((d, idx) => !Object.is(d, prev.deps![idx]));
        if (changed) {
          pendingEffects.push(() => {
            prev?.cleanup?.();
            const cleanup = fn();
            effects[i] = { deps, cleanup: typeof cleanup === "function" ? cleanup : undefined };
          });
        }
      },
    };
    const MofliPet = createReactPet(fakeReact);
    let readyCount = 0;
    let lastReactCtrl: ReturnType<typeof createPet> | null = null;
    const renderReact = (p: any) => {
      refCursor = 0;
      effCursor = 0;
      pendingEffects.length = 0;
      MofliPet(p);
      while (pendingEffects.length) pendingEffects.shift()!();
    };
    renderReact({
      registry: reg,
      config: cfgA,
      maxFps: 30,
      pauseWhenOffscreen: false,
      onReady: (c: ReturnType<typeof createPet>) => {
        readyCount++;
        lastReactCtrl = c;
      },
    });
    const reactSvgBefore = reactHost.querySelector("svg");
    const reactCtrlBefore = lastReactCtrl;
    // Hot-update config (new gradient + glasses), surface, and maxFps in place
    renderReact({
      registry: reg,
      config: cfgB,
      maxFps: 20,
      pauseWhenOffscreen: false,
      onReady: (c: ReturnType<typeof createPet>) => {
        readyCount++;
        lastReactCtrl = c;
      },
    });
    const reactSvgAfter = reactHost.querySelector("svg");
    const reactCtrlAfter = lastReactCtrl;
    const reactMaxFps = lastReactCtrl?.getPerformanceState().maxFps ?? null;
    const reactHasGrad = reactHost.querySelectorAll("defs linearGradient").length >= 1;
    for (const e of effects) e.cleanup?.();
    reactHost.remove();

    return {
      beforeActive: beforeStats.active,
      poolContextDelta: afterPoolStats.contextCreations - beforeStats.contextCreations,
      poolDrawsDelta: afterPoolStats.draws - beforeStats.draws,
      poolResizesDelta: afterPoolStats.backbufferResizes - beforeStats.backbufferResizes,
      nonEmptyCanvases,
      disposedActive: disposedStats.active,
      recreatedActive: recreatedStats.active,
      afterCapFrames,
      runningWhenPaused,
      pausedDelta,
      runningAfterResume,
      offscreenRunning: offscreenState.running,
      offscreenFlag: offscreenState.offscreen,
      awakeRunning: awakeState.running,
      awakeOffscreen: awakeState.offscreen,
      sleepReasons: sleepEvents.map((e) => e.reason),
      wcSameCtrl: wcCtrlBefore !== null && wcCtrlBefore === wcCtrlAfter,
      wcSameSvg: wcSvgBefore !== null && wcSvgBefore === wcSvgAfter,
      wcMaxFps: wcPerf?.maxFps ?? null,
      wcHasGrad,
      reactReadyCount: readyCount,
      reactSameCtrl: reactCtrlBefore !== null && reactCtrlBefore === reactCtrlAfter,
      reactSameSvg: reactSvgBefore !== null && reactSvgBefore === reactSvgAfter,
      reactMaxFps,
      reactHasGrad,
    };
  }, root);

  expect(report.beforeActive).toBe(false);
  expect(report.poolContextDelta).toBe(1);
  expect(report.poolDrawsDelta).toBeGreaterThanOrEqual(12);
  expect(report.poolResizesDelta).toBe(0);
  expect(report.nonEmptyCanvases).toBeGreaterThanOrEqual(12);
  expect(report.disposedActive).toBe(false);
  expect(report.recreatedActive).toBe(true);

  expect(report.afterCapFrames).toBeGreaterThanOrEqual(1);
  expect(report.afterCapFrames).toBeLessThanOrEqual(7);
  expect(report.runningWhenPaused).toBe(false);
  expect(report.pausedDelta).toBe(0);
  expect(report.runningAfterResume).toBe(true);

  expect(report.offscreenRunning).toBe(false);
  expect(report.offscreenFlag).toBe(true);
  expect(report.awakeRunning).toBe(true);
  expect(report.awakeOffscreen).toBe(false);
  expect(report.sleepReasons).toContain("offscreen");
  expect(report.sleepReasons).toContain("active");

  expect(report.wcSameCtrl).toBe(true);
  expect(report.wcSameSvg).toBe(true);
  expect(report.wcMaxFps).toBe(24);
  expect(report.wcHasGrad).toBe(true);

  expect(report.reactReadyCount).toBe(1);
  expect(report.reactSameCtrl).toBe(true);
  expect(report.reactSameSvg).toBe(true);
  expect(report.reactMaxFps).toBe(20);
  expect(report.reactHasGrad).toBe(true);
  expect(errors).toEqual([]);
});

test("38. Pure-engine SDK upgrades: Canvas FrameRenderer, custom renderer, SVG attr diff cache, bone chain + gradients + custom signals, and OffscreenCanvas WebGL2", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://127.0.0.1:14517/reference.html");
  await page.waitForTimeout(200);
  const root = process.cwd();

  const report = await page.evaluate(async (r) => {
    const core = await import("/@fs" + r + "/packages/core/src/index.ts");
    const browser = await import("/@fs" + r + "/packages/core/src/browser.ts");
    const grove = await import("/@fs" + r + "/packages/grove/src/index.ts");

    // 1. Declarative flexible chain tail + linear/radial node gradients + dashed stroke + custom.energy mixColor
    const tailAtt = core.defineDeclarativeAttachment({
      version: 1,
      id: "e2e-chain-tail",
      mount: "head.crown",
      slot: "head.behind",
      hitArea: { x: 0, y: -0.35, radius: 0.45 },
      scene: {
        version: 1,
        nodes: [
          {
            id: "tail",
            geometry: {
              kind: "chain",
              root: [0.35, 0.25, -0.15],
              length: 1.15,
              segments: 6,
              width: [0.19, 0.055],
              angle: -0.45,
              curl: 0.16,
              waveAmp: 0.22,
              waveFreq: 2.8,
              follow: 1.1,
              cap: "round",
            },
            gradient: {
              kind: "linear",
              angle: 35,
              stops: [
                { offset: 0, color: "#fb923c" },
                { offset: 0.72, color: "#f97316" },
                { offset: 1, color: "#fff7ed" },
              ],
            },
            attrs: {
              fill: "#f97316",
              stroke: "ink",
              "stroke-width": 0.038,
              "stroke-linejoin": "round",
            },
          },
          {
            id: "orb",
            geometry: { kind: "ellipse", cx: 0, cy: -0.35, rx: 0.2, ry: 0.2, z: 0.1 },
            attrs: {
              fill: "#3b82f6",
              stroke: "#ffffff",
              "stroke-width": 0.035,
              "stroke-dasharray": [0.09, 0.05],
              "stroke-dashoffset": 0.02,
            },
          },
        ],
        channels: [
          {
            path: ["nodes", 1, "attrs", "fill"],
            value: {
              mixColor: {
                from: "#3b82f6",
                to: "#ef4444",
                t: { op: "smoothstep", args: [0.1, 0.9, { signal: "custom.energy" }] },
              },
            },
          },
        ],
      },
    });

    // 2. Mount side-by-side SVG vs Canvas2D pets using createPet({ renderer: "svg" | "canvas" })
    const stage = document.createElement("div");
    stage.style.cssText = "position:fixed;top:12px;left:12px;display:flex;gap:16px;z-index:99999;background:#f9f8f4;padding:12px;border-radius:14px;";
    const svgBox = document.createElement("div");
    svgBox.style.cssText = "width:220px;height:220px;";
    const canvasBox = document.createElement("div");
    canvasBox.style.cssText = "width:220px;height:220px;";
    stage.append(svgBox, canvasBox);
    document.body.append(stage);

    const svgPet = browser.createPet({
      container: svgBox,
      renderer: "svg",
      rig: grove.bloubRig,
      skin: grove.doughSkin,
      attachments: [{ id: "t1", attachment: tailAtt }],
      reducedMotion: true,
    });
    const canvasPet = browser.createPet({
      container: canvasBox,
      renderer: "canvas",
      rig: grove.bloubRig,
      skin: grove.doughSkin,
      attachments: [{ id: "t1", attachment: tailAtt }],
      reducedMotion: true,
    });

    svgPet.setPaused(true);
    canvasPet.setPaused(true);
    svgPet.setSignal("energy", 0.95);
    canvasPet.setSignal("energy", 0.95);

    const svgOrbFill = svgBox.querySelector("path[stroke-dasharray]")?.getAttribute("fill") ?? "";
    const svgHasGrad = svgBox.querySelectorAll("defs linearGradient").length >= 1;
    const canvasEl = canvasBox.querySelector("canvas") as HTMLCanvasElement | null;
    const canvasDataUrl = canvasPet.toDataURL("image/png");
    let canvasNonZero = 0;
    if (canvasEl) {
      const ctx = canvasEl.getContext("2d");
      const data = ctx?.getImageData(0, 0, canvasEl.width, canvasEl.height).data;
      if (data) {
        for (let i = 3; i < data.length; i += 16) {
          if (data[i]! > 20) canvasNonZero++;
        }
      }
    }

    // Verify mount client point parity between SVG and Canvas2D renderers
    const svgCrown = svgPet.getMountClientPoint("head.crown");
    const canvasCrown = canvasPet.getMountClientPoint("head.crown");
    const svgRect = svgBox.getBoundingClientRect();
    const canvasRect = canvasBox.getBoundingClientRect();
    const mountDx =
      svgCrown && canvasCrown
        ? Math.abs((svgCrown.x - svgRect.left) - (canvasCrown.x - canvasRect.left))
        : 999;
    const mountDy =
      svgCrown && canvasCrown
        ? Math.abs((svgCrown.y - svgRect.top) - (canvasCrown.y - canvasRect.top))
        : 999;

    // Verify interactive regional tap + attachment tap on Canvas2D renderer
    const canvasTapRegions: string[] = [];
    let canvasAttTapped = "";
    canvasPet.on("tap", (ev: { region: string }) => {
      canvasTapRegions.push(ev.region);
    });
    canvasPet.on("attachment.tap", (ev: { id: string }) => {
      canvasAttTapped = ev.id;
    });
    if (canvasEl && canvasCrown) {
      const cx = canvasRect.left + canvasRect.width * 0.5;
      const cy = canvasRect.top + canvasRect.height * 0.5;
      canvasEl.dispatchEvent(new PointerEvent("pointerdown", { clientX: cx, clientY: cy, button: 0, pointerId: 1, bubbles: true }));
      canvasEl.dispatchEvent(new PointerEvent("pointerup", { clientX: cx, clientY: cy, button: 0, pointerId: 1, bubbles: true }));

      // Tap right on the crown orb attachment
      const ax = canvasCrown.x;
      const ay = canvasCrown.y - 24;
      canvasEl.dispatchEvent(new PointerEvent("pointerdown", { clientX: ax, clientY: ay, button: 0, pointerId: 2, bubbles: true }));
      canvasEl.dispatchEvent(new PointerEvent("pointerup", { clientX: ax, clientY: ay, button: 0, pointerId: 2, bubbles: true }));
    }

    // Verify snapshot / restore on live browser controller
    canvasPet.setSignal("charge", 0.42);
    const snap = canvasPet.snapshot();
    canvasPet.setSignal("charge", 0.99);
    canvasPet.restore(snap);
    const restoredCharge = canvasPet.getSignal("charge");

    // 3. Custom FrameRenderer factory plugin test
    const customBox = document.createElement("div");
    customBox.style.cssText = "width:100px;height:100px;";
    document.body.append(customBox);
    let customRenderedCount = 0;
    const customPet = browser.createPet({
      container: customBox,
      rig: grove.bloubRig,
      skin: grove.doughSkin,
      renderer: (host: HTMLElement) => {
        const div = document.createElement("div");
        host.append(div);
        return {
          kind: "custom-mock",
          element: div,
          render() {
            customRenderedCount++;
          },
          hitTest: () => ({ region: "body", point: { x: 0, y: 0 } }),
          hitTestAttachment: () => null,
          getMountClientPoint: () => null,
          destroy() {
            div.remove();
          },
        };
      },
    });
    const customKind = customPet.getRenderer();
    customPet.destroy();
    customBox.remove();

    // 4. SVG attribute diff cache: rendering identical Frame twice performs 0 setAttribute calls on shape nodes
    const diffHost = document.createElement("div");
    diffHost.style.cssText = "width:200px;height:200px;";
    document.body.append(diffHost);
    const diffRenderer = browser.createSvgRenderer(diffHost, { surfaceMode: "none" });
    const diffEng = new core.PetEngine(grove.bloubRig, grove.doughSkin);
    const staticFrame = diffEng.sample(0.5, true);
    diffRenderer.render(staticFrame);
    let secondPassShapeAttrWrites = 0;
    const origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (k: string, v: string) {
      if (this.parentElement?.tagName.toLowerCase() === "g" && diffHost.contains(this)) {
        secondPassShapeAttrWrites++;
      }
      return origSetAttr.call(this, k, v);
    };
    try {
      diffRenderer.render(staticFrame);
    } finally {
      Element.prototype.setAttribute = origSetAttr;
    }
    diffRenderer.destroy();
    diffHost.remove();

    // 5. OffscreenCanvas WebGL2 path via setGlCanvasFactory + renderSurfaceToOffscreen
    const fluffySkin = core.validateSkin(
      {
        ...grove.doughSkin,
        variants: { ...(grove.doughSkin.variants ?? {}), material: "fluffy" },
      },
      grove.bloubRig,
    );
    const surfEng = new core.PetEngine(grove.bloubRig, fluffySkin);
    const surfFrame = surfEng.sample(0.2, true);
    let offscreenNonZero = 0;
    let offscreenBackend = "none";
    if (typeof OffscreenCanvas === "function" && surfFrame.surface) {
      browser.setGlCanvasFactory((w: number, h: number) => new OffscreenCanvas(w, h));
      try {
        const off = browser.renderSurfaceToOffscreen(
          surfFrame.surface,
          surfFrame.viewBox ?? surfFrame.bounds,
          256,
          256,
        );
        offscreenBackend = browser.getSharedGlStats().backend;
        if (off) {
          const octx = off.getContext("2d");
          const data = octx?.getImageData(0, 0, off.width, off.height).data;
          if (data) {
            for (let i = 3; i < data.length; i += 16) {
              if (data[i]! > 20) offscreenNonZero++;
            }
          }
        }
      } finally {
        browser.setGlCanvasFactory(null);
      }
    }

    const svgKind = svgPet.getRenderer();
    const canvasKind = canvasPet.getRenderer();
    svgPet.destroy();
    canvasPet.destroy();
    stage.remove();

    return {
      svgKind,
      canvasKind,
      customKind,
      customRenderedCount,
      svgOrbFill,
      svgHasGrad,
      canvasNonZero,
      canvasHasPng: canvasDataUrl.startsWith("data:image/png;base64,"),
      mountDx,
      mountDy,
      canvasTapRegions,
      canvasAttTapped,
      restoredCharge,
      secondPassShapeAttrWrites,
      offscreenBackend,
      offscreenNonZero,
    };
  }, root);

  expect(report.svgKind).toBe("svg");
  expect(report.canvasKind).toBe("canvas");
  expect(report.customKind).toBe("custom-mock");
  expect(report.customRenderedCount).toBeGreaterThanOrEqual(1);
  expect(report.svgOrbFill).toBe("#ef4444");
  expect(report.svgHasGrad).toBe(true);
  expect(report.canvasNonZero).toBeGreaterThan(200);
  expect(report.canvasHasPng).toBe(true);
  expect(report.mountDx).toBeLessThan(3);
  expect(report.mountDy).toBeLessThan(3);
  expect(report.canvasTapRegions.length).toBeGreaterThanOrEqual(2);
  expect(report.canvasTapRegions[0]).not.toBe("outside");
  expect(report.canvasAttTapped).toBe("t1");
  expect(report.restoredCharge).toBe(0.42);
  expect(report.secondPassShapeAttrWrites).toBe(0);
  expect(report.offscreenBackend).toBe("custom");
  expect(report.offscreenNonZero).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});
