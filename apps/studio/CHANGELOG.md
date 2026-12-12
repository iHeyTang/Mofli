# @mofli/studio

## 0.6.0

### Minor Changes

- Add custom declarative eyes, active locomotion embodiment, multi-color body gradients & parametric surface materials, DOM-free Canvas2D/OffscreenCanvas rendering, AI incremental patch protocol, multi-track BehaviorMixer, flexible bone chains, custom signals, and engine snapshot/restore:

  - **@mofli/core**:
    - Add custom eyes architecture (`face.eyes` mount/slot, `replacesEyes`, `eyeRig` with `autoBlink: "clip" | "squash" | "fade" | "none"`, `clipTo`, `moods`, `mirrorX`, `FaceTelemetry`, `variants.eyes = "none"`) and preserve all attachment-scoped resources (including `linearGradient`/`radialGradient` paints) during `WardrobeController` exit transitions.
    - Add active locomotion embodiment (`setLocomotion`, `hop`) with crouch anticipation, airborne stretch/lean, gaze lead, paw tuck, and landing squash.
    - Add multi-color `Skin.surface` gradients (`linear`/`radial`, multi-stop) and parametric GPU material controls (`fluff`, `detail`, `sheen`, `shading`, `outlineWidth`, `outlineColor`) plus OffscreenCanvas WebGL2 fallback.
    - Add DOM-free `@mofli/core/canvas` renderer (`createCanvasRenderer`, `renderSpriteSheet` with Sprite Atlas metadata), unified pluggable `FrameRenderer` (`createPet({ renderer: "svg" | "canvas" | FrameRenderer })`, `createCanvasFrameRenderer`, DOM-free `hitTestFrame` / `hitTestFrameAttachment` / `getFrameMountPoint`), and SVG `WeakMap` attribute diff caching.
    - Add AI incremental patch protocol (`describeCreature`, `applyBundlePatch`, `buildAiPatchPrompt`, `MOFLI_JSON_SCHEMAS.bundlePatch`), custom runtime signals (`setSignal`/`clearSignals`/`getSignals`, `custom.<name>`, `lerp`/`smoothstep`/`step`, linear-RGB `mixColor`), multi-segment flexible bone `chain` (`solveBoneChainRibbon`) + node-level gradients / `fill-rule` / `stroke-dasharray` / `stroke-dashoffset`, multi-track blended `BehaviorMixer` (`playLayer`/`stopLayer`/`setLayerWeight`/`getLayers`, cubic-bezier easings, `loop`/`pingpong`, `fadeIn`/`fadeOut`, `override`/`additive`), deterministic `sampleTimeline()`, and full `PetEngine.snapshot()` / `restore()`.
  - **@mofli/grove**:
    - Expose generic overlay motion channels (`lift`, `sway`, `tilt`, `squash`) on `bloubRig` for multi-track `BehaviorMixer` blending.
    - Ship 6 pure-JSON declarative custom eye packs (`eyes-sparkle`, `eyes-cat`, `eyes-button`, `eyes-star`, `eyes-visor`, `eyes-kaomoji`) and 3 flexible bone-chain / signal accessories (`kitsune-tail`, `flowing-ribbon`, `signal-antenna`), bringing Grove to 76 total attachments.
    - Support multi-color matte SVG and WebGL2 GPU body gradients + parametric material shading on `bloubRig` and `paws-mount`.
  - **@mofli/studio**:
    - Add custom eyes picker, OKLCH color-wheel sequential gradient editor, parametric surface material sliders, live `SVG / Canvas` renderer switcher in Workshop and Playground, AI incremental Patch dialog, and Sprite Sheet + Atlas JSON export on `/project`.
    - Upgrade `/playground` with multi-track `BehaviorMixer` interactive lab, active hopping demos, `custom.energy` signal slider with one-click flexible chain accessories, and live engine `snapshot()` / `restore()`.

### Patch Changes

- Updated dependencies
  - @mofli/core@0.6.0
  - @mofli/grove@0.6.0

## 0.5.0

### Minor Changes

- Add pure-JSON AI authoring protocol, dynamic prop state machine, transient vector cues, N-pet soft-body crowd linkage, choreography, declarative silhouettes, and unified Studio library:

  - **@mofli/core**: Add 3-pillar pure-JSON authoring protocol (`DeclarativeAttachmentData`, `validateDeclarativeAttachment`, `defineDeclarativeAttachment`, `CreatureBundle`, atomic `PetRegistry.resolveBundle`, `SCENE_SIGNAL_NAMES`, `MOFLI_JSON_SCHEMAS`, `sanitizeSurfaceMarkings`, `sanitizeDeclarativeAttachment`, `sanitizeCreatureBundle`, `buildAiAuthoringPrompt`), 3D face-masked `Skin.markings`, dynamic prop state machine (`PropStateTracker`, `resolvePropStates`, `setPropState` / `clearPropState`, `Frame.attachmentHits`), 2D drag physics (`DragPhysics2D`) with multi-contact polar squish (`setContacts`), N-pet crowd linkage (`stepPetGroup`, `layoutPetGroup`, autonomous idle glancing, pairwise `eyeContacts`), 9 kawaii flat-sticker vector transient cues (`cues.ts`), animated wardrobe transitions (`WardrobeController`), and action choreography (`SequencePlayer`).
  - **@mofli/grove**: Add declarative contour synthesis (`BloubContourSpec`, 10 `BLOUB_CONTOUR_BASES`, `compileBloubContour`, `validateBloubContourSpec`) on the unified Bloub rig; ship 3 pure-JSON declarative attachments (`star-halo`, `prop-boba`, `prop-magic-wand` with rigid 2D pivot swing and coupled paw lift); add 6 curated declarative silhouette presets (`cloud-boba`, `onigiri`, `cozy-toast`, `little-ghost`, `cat-mochi`, `plush-star`) for 24 total presets and 67 total attachments; add English-only dynamic `states` and `hitArea` across all 11 desk props; smooth petting/cozy eyelid blending and level default head posture while preserving upstream Bloub skin parity.
  - **@mofli/studio**: Unify the left character panel into a single「形象库」with category filter pills (`全部 / 素体 / 创意造型 / 风格穿搭`), add silhouette picker and fenced/raw AI `CreatureBundle` JSON import modal, expose 6 declarative silhouettes in desktop and mobile inspectors, add「AI 纯 JSON 创作协议」card on `/project` (copy prompt/schema, export `.bundle.json`, paste-to-load), add 9 transient cues to the motion dock, and add the `/playground` multi-pet crowd & choreography sandbox.

### Patch Changes

- Updated dependencies
  - @mofli/core@0.5.0
  - @mofli/grove@0.5.0

## 0.4.2

### Patch Changes

- Preserve exact 6-layer SVG/canvas z-order in Safari / macOS WKWebView `webkitMirror` mode:

  - **@mofli/core**: Split native SVG shapes around the WebKit mirror `<canvas>` layers (`underSvg z=0 < behind z=1 < body z=2 < main svg z=3 < overlay z=4 < overSvg z=5`, isolated with `isolation: isolate`) using the same untransformed container CSS geometry. Keeps `stage.over-hands` elements (mini laptop screen lid, floating keycaps, mallet/`+1`/ripples, flash stars, turning pages, steam, sound waves, and status cues) cleanly above 3D textured paws, keeps `stage.under-hands` props (mechanical keyboard, guitar, etc.) below paws, and keeps non-shadable behind-body accessories behind the GPU body.
  - **@mofli/grove** & **@mofli/studio**: Synchronize release version with `@mofli/core@0.4.2`.

- Updated dependencies
  - @mofli/core@0.4.2
  - @mofli/grove@0.4.2

## 0.4.1

### Patch Changes

- Fix Safari / macOS WKWebView surface mirror alignment under CSS transforms and global canvas styles:

  - **@mofli/core**: Convert `syncWebKitMirrors` measurements from screen-space `getBoundingClientRect()` back into the host container's untransformed local padding-box CSS pixels (`hostRect / offsetWidth` & `offsetHeight`, subtracting `clientLeft` / `clientTop`), preventing double-scaled offset misalignment whenever the host or any ancestor applies `transform: scale(...)` or CSS `zoom`. Isolate mirror `<canvas>` sizing from global `canvas { max-width: 100%; height: auto }` resets, and preserve crisp first-frame canvas resolution during scale-in animations.
  - **@mofli/grove** & **@mofli/studio**: Synchronize release version with `@mofli/core@0.4.1`.

- Updated dependencies
  - @mofli/core@0.4.1
  - @mofli/grove@0.4.1

## 0.4.0

### Minor Changes

- Add companion physics, 3D-projected paws mount, interactive stage props, developer SDK primitives, and curated color-and-material character presets:

  - **@mofli/core**: Add 2nd-order spring physics (`Spring1D`, `Spring2D`, `SecondaryMotionSolver`), petting gesture recognition, idle-doze companion life rhythm, AI Agent adapter (`createAgentAdapter`, `agentStateProfile`), Web Audio reactivity, `<mofli-pet>` Web Component, React component factory, floating bubble widget (`createFloatingPet`), input/activity protocol (`InputActivityTracker`, `HandPoseGuide` with `coupledLift`, `createDomActivityBridge`, `classifyKeyboardCode`, privacy cover-eyes shield), per-accessory accent colors, stable slot layering, and WebGL2 surface-material rendering with Fresnel rim sheen for mounted paws.
  - **@mofli/grove**: Add toggleable 3D-projected paws mount (`hands: "paws"`) on the unified Bloub rig; add `@mofli/grove/desk` with 11 reactive stage props (`desk-workstation`, `desk-laptop`, `desk-tablet`, `prop-guitar`, `prop-gamepad`, `prop-synth`, `prop-book`, `prop-mug`, `prop-mic`, `prop-muyu`, `prop-camera`) featuring floating keycaps, concurrent accelerating animations under rapid keyboard/mouse input, coupled paw-and-prop lift, and audio/privacy reactions; expand accessories to 53 items with stackable `body.surface` coat patterns and refined `forehead-crescent`; upgrade all 18 character presets and seeded randomizer with curated body colors and materials.
  - **@mofli/studio**: Add interactive stage prop demo/action controls and live keyboard/mouse takeover, organize the dock into Expression / Action / Status tabs, add per-accessory accent color picking, paws mount toggle, color-and-material character preset thumbnails, PNG / animated GIF export, and shareable URLs.

### Patch Changes

- Updated dependencies
  - @mofli/core@0.4.0
  - @mofli/grove@0.4.0

## 0.3.0

### Minor Changes

- Focus Mofli on pure 2D interactive pets and add WebGL2 tactile surface materials:

  - **@mofli/core**: Remove legacy 3D/spatial pipeline; add declarative `Frame.surface` material protocol, typed SVG `<pattern>` support, smooth frame interpolation, and a single-context WebGL2 2D SDF shader renderer supporting 7 tactile materials (`fluffy`, `felt`, `velvet`, `clay`, `vinyl`, `ceramic`, `paper`) with orthonormal head-basis projection, seamless smooth-SDF ear/horn merging, coordinated accessory shading, and baked SVG export.
  - **@mofli/grove**: Ship 46 monochrome 2D accessories across 8 semantic mounts, 11 action cues and 4 looping Studio FX actions, 8 body material variants (`matte` + 7 tactile shaders), and neutral natural pose preservation for randomizer and monochrome presets.
  - **@mofli/studio**: Refresh Studio into a pure monochrome editorial workshop with 12 calibrated quick-select body color swatches, a 4×2 surface material selector, and baked GPU material SVG export.

### Patch Changes

- Updated dependencies
  - @mofli/core@0.3.0
  - @mofli/grove@0.3.0
