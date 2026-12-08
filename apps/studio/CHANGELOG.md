# @mofli/studio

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
