# @mofli/studio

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
