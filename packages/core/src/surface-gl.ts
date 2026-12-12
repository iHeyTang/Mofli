import type { Shape, SurfaceGradient, SurfaceMaterial, SurfaceMaterialKind } from "./index.js";
import { resolveSurfaceParams } from "./surface-style.js";

const MAX_CONTOUR = 64;
const MAX_PART_VERTS = 32;
const MAX_PARTS = 2;
const DEFAULT_SIZE = 768;
const MASK_SIZE = 512;

const KIND_INDEX: Record<SurfaceMaterialKind, number> = {
  fluffy: 0,
  felt: 1,
  velvet: 2,
  clay: 3,
  vinyl: 4,
  ceramic: 5,
  paper: 6,
};

export interface Box2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

const VERTEX_SHADER = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Shared noise, head-local projection, and color-calibrated material shading functions
const COMMON_GLSL = `
const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float periodicNoise1(float s, float period, float seed) {
  float x = fract(s) * period;
  float i0 = floor(x);
  float i1 = mod(i0 + 1.0, period);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash12(vec2(i0, seed)), hash12(vec2(i1, seed)), u);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), u.x),
      mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x),
      u.y
    ),
    mix(
      mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x),
      mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x),
      u.y
    ),
    u.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise3(p);
    p = p * 2.04 + vec3(13.7, 29.3, 41.1);
    a *= 0.5;
  }
  return v;
}

float softCells(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g) * 0.72 + 0.14;
      vec2 r = g + o - f;
      float d = dot(r, r);
      md = min(md, d);
    }
  }
  return sqrt(md);
}

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}

// --- Material procedural surface fields (shared by body & accessories) ---
float plushHeight(vec3 pLocal) {
  vec2 uv = pLocal.xy;
  vec2 warp = vec2(
    fbm3(pLocal * 4.0 + vec3(1.4, 2.7, 0.5)) - 0.5,
    fbm3(pLocal * 4.0 + vec3(8.3, 5.1, 3.2)) - 0.5
  ) * 0.25;
  vec2 flow = normalize(vec2(uv.x * 0.50, 0.86 + uv.y * 0.22));
  mat2 align = mat2(flow.y, -flow.x, flow.x, flow.y);
  vec2 combed = align * (uv + warp);

  float clump = 1.0 - softCells(combed * vec2(13.5, 9.0));
  clump = smoothstep(0.06, 0.82, clump);
  float strands = fbm2(combed * vec2(36.0, 10.0) + vec2(0.0, clump * 1.5));
  float micro = vnoise2(combed * vec2(115.0, 28.0) + vec2(strands * 2.4, 0.0));
  float hairRidge = 1.0 - abs(micro * 2.0 - 1.0);
  return clump * 0.44 + strands * 0.34 + hairRidge * 0.22;
}

vec2 feltSurface(vec3 pLocal) {
  vec2 uv = pLocal.xy;
  vec2 w = vec2(
    fbm3(pLocal * 5.2 + vec3(2.1, 4.3, 1.7)) - 0.5,
    fbm3(pLocal * 5.2 + vec3(7.4, 1.2, 5.9)) - 0.5
  ) * 0.14;
  vec2 u = uv + w;

  mat2 r1 = mat2( 0.94,  0.34, -0.34,  0.94);
  mat2 r2 = mat2(-0.42,  0.91, -0.91, -0.42);
  mat2 r3 = mat2( 0.68, -0.73,  0.73,  0.68);
  mat2 r4 = mat2(-0.88, -0.47,  0.47, -0.88);

  float n1 = 1.0 - abs(vnoise2((r1 * u) * vec2(115.0, 18.0) + vec2(3.1, 7.4)) * 2.0 - 1.0);
  float n2 = 1.0 - abs(vnoise2((r2 * u) * vec2(96.0, 15.0) + vec2(11.7, 2.9)) * 2.0 - 1.0);
  float n3 = 1.0 - abs(vnoise2((r3 * u) * vec2(132.0, 21.0) + vec2(21.3, 15.8)) * 2.0 - 1.0);
  float n4 = 1.0 - abs(vnoise2((r4 * u) * vec2(82.0, 13.0) + vec2(31.5, 9.2)) * 2.0 - 1.0);

  float threads = max(max(pow(n1, 4.2), pow(n2, 4.2)), max(pow(n3, 4.5), pow(n4, 4.0)));
  float clouds = fbm3(pLocal * 9.0);
  float fineGrain = vnoise3(pLocal * 68.0);
  float pokes = smoothstep(0.14, 0.42, softCells(uv * 28.0));

  float height = clouds * 0.34 + fineGrain * 0.24 + threads * 0.30 + pokes * 0.12;
  return vec2(height, threads);
}

// Short-pile velvet / suede nap field: returns vec2(napHeight, brushVariation)
vec2 velvetSurface(vec3 pLocal) {
  vec2 uv = pLocal.xy;
  // Broad directional suede brush sweeps (the subtle darker/lighter nap patches when stroked)
  float brush = fbm3(pLocal * 3.4 + vec3(2.3, 5.1, 1.9));
  float angle = (brush - 0.5) * 1.4;
  float ca = cos(angle), sa = sin(angle);
  vec2 rotUv = mat2(ca, -sa, sa, ca) * uv;
  // Dense ultra-fine micro-pile fibers (much shorter and silkier than plush)
  float nap1 = vnoise2(rotUv * vec2(155.0, 42.0) + vec2(4.2, 8.7));
  float nap2 = vnoise2(rotUv * vec2(85.0, 26.0) + vec2(19.1, 3.3));
  float fine = vnoise3(pLocal * 110.0);
  float height = nap1 * 0.42 + nap2 * 0.34 + fine * 0.24;
  return vec2(height, brush);
}

// Hand-sculpted matte polymer/paper clay: returns vec2(sculptHeight, fineGrain)
vec2 claySurface(vec3 pLocal) {
  // Broad, gentle hand-pinched thumb undulations
  float thumb = fbm3(pLocal * 3.8 + vec3(1.1, 4.7, 2.8));
  // Whisper-subtle handmade sculptural contour ridges (barely perceptible, never busy)
  float ridgePhase = fbm3(pLocal * 5.2 + vec3(9.4, 2.1, 6.3)) * 12.0;
  float toolMark = (sin(ridgePhase) * 0.5 + 0.5) * 0.22;
  // Dry fine matte clay grain
  float grain = vnoise3(pLocal * 78.0);
  float pores = smoothstep(0.10, 0.34, softCells(pLocal.xy * 34.0));
  return vec2(thumb * 0.58 + toolMark + grain * 0.14 + pores * 0.06, grain);
}

// Japanese stoneware bisque ceramic / speckled limestone: returns vec3(mineralHeight, darkSpeck, lightSpeck)
vec3 ceramicSurface(vec3 pLocal) {
  // Subtle wheel-thrown horizontal mineral strata + dry bisque sandstone grain
  float wheel = sin(pLocal.y * 28.0 + fbm3(pLocal * 4.5) * 3.0) * 0.5 + 0.5;
  float coarse = fbm3(pLocal * 14.0 + vec3(3.1, 7.2, 1.4));
  float sand = vnoise3(pLocal * 82.0);
  float fine = vnoise3(pLocal * 165.0);
  float height = coarse * 0.34 + sand * 0.36 + fine * 0.22 + wheel * 0.08;

  // Sparse natural iron-oxide & feldspar mineral speckles baked into clay body
  vec2 spUv = pLocal.xy * 26.0;
  vec2 spCell = floor(spUv);
  vec2 spF = fract(spUv);
  vec2 jitter = hash22(spCell + vec2(17.0, 5.0)) * 0.68 + 0.16;
  float dSpeck = length(spF - jitter);
  float rSpeck = 0.07 + 0.11 * hash12(spCell + vec2(3.0, 29.0));
  float kindRoll = hash12(spCell + vec2(41.0, 11.0));
  float dotMask = 1.0 - smoothstep(rSpeck * 0.45, rSpeck, dSpeck);
  float darkSpeck = dotMask * step(0.84, kindRoll);
  float lightSpeck = dotMask * step(kindRoll, 0.14);

  // Secondary micro mineral flecks
  vec2 spUv2 = pLocal.xy * 48.0 + vec2(13.7, 29.1);
  vec2 sc2 = floor(spUv2);
  float d2 = length(fract(spUv2) - (hash22(sc2 + vec2(9.0, 14.0)) * 0.66 + 0.17));
  float m2 = 1.0 - smoothstep(0.05, 0.14, d2);
  float roll2 = hash12(sc2 + vec2(71.0, 3.0));
  darkSpeck = max(darkSpeck, m2 * step(0.88, roll2) * 0.72);
  lightSpeck = max(lightSpeck, m2 * step(roll2, 0.10) * 0.72);

  return vec3(height, darkSpeck, lightSpeck);
}

// Fine 300gsm cotton paper / Risograph printmaking: returns vec2(paperTooth, inkMottle)
vec2 paperPrintSurface(vec3 pLocal) {
  vec2 uv = pLocal.xy;
  // Cross-woven laid cotton paper tooth
  float weaveX = vnoise2(uv * vec2(140.0, 24.0) + vec2(5.1, 2.3));
  float weaveY = vnoise2(uv * vec2(26.0, 140.0) + vec2(11.4, 8.9));
  float pulp = vnoise2(uv * 190.0 + vec2(23.1, 17.6));
  float tooth = weaveX * 0.34 + weaveY * 0.34 + pulp * 0.32;
  // Soft Risograph soy-ink roller density variation
  float mottle = fbm2(uv * 11.0 + vec2(4.7, 9.2)) * 0.55 + vnoise2(uv * 52.0) * 0.45;
  return vec2(tooth, mottle);
}

// --- Energy-conserving, color-faithful material lighting (shared by body & accessories) ---
// Mid-face average luminance stays locked to baseLin so body color never shifts/bleaches!
vec3 evalSurfaceGradientLinear(
  int gKind,
  int gCount,
  vec3 gColors[4],
  vec4 gOffsets,
  vec4 gGeom,
  vec2 gCoord,
  vec3 fallbackLin
) {
  if (gKind == 0 || gCount < 2) return fallbackLin;
  float t = 0.0;
  if (gKind == 1) {
    t = clamp(dot(gCoord, gGeom.xy) * 0.5 + 0.5, 0.0, 1.0);
  } else {
    t = clamp(length(gCoord - gGeom.xy) / max(0.15, gGeom.z), 0.0, 1.0);
  }
  vec3 c0 = srgbToLinear(gColors[0]);
  vec3 c1 = srgbToLinear(gColors[1]);
  vec3 c2 = srgbToLinear(gColors[2]);
  vec3 c3 = srgbToLinear(gColors[3]);
  float o0 = gOffsets.x;
  float o1 = gOffsets.y;
  float o2 = gOffsets.z;
  float o3 = gOffsets.w;
  if (t <= o0) return c0;
  if (t <= o1 || gCount == 2) {
    return mix(c0, c1, clamp((t - o0) / max(1e-4, o1 - o0), 0.0, 1.0));
  }
  if (t <= o2 || gCount == 3) {
    return mix(c1, c2, clamp((t - o1) / max(1e-4, o2 - o1), 0.0, 1.0));
  }
  return mix(c2, c3, clamp((t - o2) / max(1e-4, o3 - o2), 0.0, 1.0));
}

vec3 applyShadingScale(vec3 baseLin, vec3 lit, float shadingScale) {
  if (shadingScale < 0.999) return mix(baseLin, lit, clamp(shadingScale, 0.0, 1.0));
  if (shadingScale > 1.001) {
    vec3 ratio = lit / max(baseLin, vec3(0.004));
    return baseLin * pow(max(ratio, vec3(0.01)), vec3(shadingScale));
  }
  return lit;
}

vec3 shadeMaterialLinear(
  int kind,
  vec3 N,
  vec3 P_local,
  vec2 q,
  float depth,
  vec3 baseLin,
  vec3 paperLin,
  float detailWeight,
  float sheenScale,
  float shadingScale
) {
  vec3 V = vec3(0.0, 0.0, 1.0);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float luma = dot(baseLin, vec3(0.2126, 0.7152, 0.0722));
  float darkGuard = smoothstep(0.015, 0.22, luma);

  if (kind == 0) {
    // FLUFFY: Plush teddy fur — energy-conserving around baseLin
    float eps = 0.007;
    float h0 = plushHeight(P_local);
    float hx = plushHeight(normalize(P_local + vec3(eps, 0.0, 0.0)));
    float hy = plushHeight(normalize(P_local + vec3(0.0, eps, 0.0)));
    vec3 bump = vec3((h0 - hx) * 20.0, (h0 - hy) * 20.0, 0.0);
    vec3 Nf = normalize(N + bump * (0.44 * detailWeight));

    vec3 L = normalize(vec3(-0.38, -0.58, 0.72));
    float wrapDiff = clamp((dot(Nf, L) + 0.68) / 1.68, 0.0, 1.0);
    float broadDiff = clamp((dot(N, L) + 0.62) / 1.62, 0.0, 1.0);

    vec3 deepShadow = pow(max(baseLin, vec3(0.0015)), vec3(1.18)) * 0.56;
    vec3 lit = applyShadingScale(baseLin, mix(deepShadow, baseLin * 1.04, wrapDiff * 0.72 + broadDiff * 0.28), shadingScale);

    // Symmetric tuft modulation (mean ~1.00 so perceived hue/brightness stay faithful)
    lit *= mix(1.0, mix(0.84, 1.14, h0), detailWeight);

    // Edge-concentrated velvet grazing sheen (zero white washout on center face)
    float fresnel = pow(1.0 - NdotV, 2.75);
    float microSheen = pow(1.0 - clamp(dot(Nf, V), 0.0, 1.0), 2.3) * (0.45 + 0.55 * h0) * detailWeight;
    vec3 sheenColor = mix(baseLin * 1.50 + vec3(0.016), vec3(0.96, 0.94, 0.91), mix(0.07, 0.20, darkGuard));
    lit += sheenColor * (fresnel * 0.24 + microSheen * 0.07) * sheenScale;

    float bounce = smoothstep(0.28, 0.96, N.y) * fresnel;
    lit += mix(baseLin, paperLin, 0.30) * bounce * mix(0.03, 0.09, darkGuard) * sheenScale;
    return lit;
  }

  if (kind == 1) {
    // FELT: Needle-felted handmade wool — balanced melange fibers, faithful hex color
    float eps = 0.005;
    vec2 f0 = feltSurface(P_local);
    vec2 fx = feltSurface(normalize(P_local + vec3(eps, 0.0, 0.0)));
    vec2 fy = feltSurface(normalize(P_local + vec3(0.0, eps, 0.0)));
    vec3 Nf = normalize(N + vec3((f0.x - fx.x) * 22.0, (f0.x - fy.x) * 22.0, 0.0) * (0.40 * detailWeight));

    vec3 L = normalize(vec3(-0.36, -0.56, 0.74));
    float wrapDiff = clamp((dot(Nf, L) + 0.76) / 1.76, 0.0, 1.0);
    float broadDiff = clamp((dot(N, L) + 0.68) / 1.68, 0.0, 1.0);

    float melange = fbm3(P_local * 14.0 + vec3(4.2));
    float speck = vnoise3(P_local * 62.0);
    float woolVar = mix(0.86, 1.14, melange * 0.58 + speck * 0.42);
    vec3 woolBase = baseLin * mix(1.0, woolVar, detailWeight);

    vec3 fiberTint = mix(baseLin * 1.48 + vec3(0.016), vec3(0.95, 0.93, 0.89), mix(0.08, 0.22, darkGuard));
    woolBase = mix(woolBase, fiberTint, f0.y * 0.16 * detailWeight);

    vec3 deepShadow = pow(max(woolBase, vec3(0.0015)), vec3(1.16)) * 0.60;
    vec3 col = applyShadingScale(woolBase, mix(deepShadow, woolBase * 1.03, wrapDiff * 0.68 + broadDiff * 0.32), shadingScale);
    col *= mix(1.0, mix(0.89, 1.09, f0.x), detailWeight);

    float rim = pow(1.0 - NdotV, 2.8);
    col += mix(baseLin * 1.15 + vec3(0.016), vec3(0.90, 0.88, 0.85), mix(0.07, 0.18, darkGuard)) * rim * 0.17 * sheenScale;
    col += mix(baseLin, paperLin, 0.35) * smoothstep(0.28, 0.96, N.y) * mix(0.02, 0.07, darkGuard) * sheenScale;
    return col;
  }

  if (kind == 2) {
    // VELVET: Short-pile luxury velvet / Alcantara suede — tailored silhouette, deep core, silky grazing sheen
    float eps = 0.005;
    vec2 v0 = velvetSurface(P_local);
    vec2 vx = velvetSurface(normalize(P_local + vec3(eps, 0.0, 0.0)));
    vec2 vy = velvetSurface(normalize(P_local + vec3(0.0, eps, 0.0)));
    vec3 Nv = normalize(N + vec3((v0.x - vx.x) * 14.0, (v0.x - vy.x) * 14.0, 0.0) * (0.28 * detailWeight));

    vec3 L = normalize(vec3(-0.40, -0.58, 0.71));
    float wrapDiff = clamp((dot(Nv, L) + 0.58) / 1.58, 0.0, 1.0);
    float broadDiff = clamp((dot(N, L) + 0.54) / 1.54, 0.0, 1.0);

    // Real velvet absorbs straight-on light deeply and blooms silkily along curved grazing angles
    float napTone = mix(0.88, 1.10, v0.y * 0.65 + v0.x * 0.35);
    vec3 deepCore = pow(max(baseLin, vec3(0.0015)), vec3(1.20)) * 0.52;
    vec3 lit = applyShadingScale(baseLin, mix(deepCore, baseLin * 0.96, wrapDiff * 0.65 + broadDiff * 0.35), shadingScale);
    lit *= mix(1.0, napTone, detailWeight);

    // Signature Charlie velvet bloom (broad, luminous, color-rich grazing shimmer)
    float graze = pow(1.0 - clamp(dot(Nv, V), 0.0, 1.0), 1.95);
    float directionalSheen = graze * (0.55 + 0.45 * clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0));
    vec3 sheenTint = mix(baseLin * 1.95 + vec3(0.032), vec3(0.97, 0.95, 0.93), mix(0.14, 0.30, darkGuard));
    lit += sheenTint * directionalSheen * 0.34 * sheenScale;

    // Subtle soft secondary micro-nap shimmer
    float microRim = pow(1.0 - NdotV, 3.4);
    lit += mix(baseLin * 1.3 + vec3(0.018), paperLin, 0.25) * microRim * 0.14 * sheenScale;
    return lit;
  }

  if (kind == 3) {
    // CLAY: Stop-motion handmade matte polymer / paper clay — warm organic undulations, zero oiliness
    float eps = 0.008;
    vec2 c0 = claySurface(P_local);
    vec2 cx = claySurface(normalize(P_local + vec3(eps, 0.0, 0.0)));
    vec2 cy = claySurface(normalize(P_local + vec3(0.0, eps, 0.0)));
    vec3 Nc = normalize(N + vec3((c0.x - cx.x) * 16.0, (c0.x - cy.x) * 16.0, 0.0) * (0.36 * detailWeight));

    vec3 L = normalize(vec3(-0.42, -0.60, 0.68));
    vec3 H = normalize(L + V);
    float diff = clamp((dot(Nc, L) + 0.58) / 1.58, 0.0, 1.0);
    float broad = clamp((dot(N, L) + 0.52) / 1.52, 0.0, 1.0);

    // Warm, rich matte clay shadows (like studio-lit stop-motion clay animation)
    vec3 warmShadow = pow(max(baseLin, vec3(0.0015)), vec3(1.18)) * vec3(0.60, 0.56, 0.53);
    vec3 col = applyShadingScale(baseLin, mix(warmShadow, baseLin * 1.07, diff * 0.68 + broad * 0.32), shadingScale);

    // Subtle dry clay mineral variation + tiny warm skin-soft waxiness (very wide, NEVER glossy!)
    col *= mix(1.0, mix(0.95, 1.05, c0.y), detailWeight);
    float softWax = pow(clamp(dot(Nc, H), 0.0, 1.0), 7.5) * 0.065;
    col += mix(baseLin * 1.25 + vec3(0.015), vec3(0.98, 0.96, 0.93), 0.28) * softWax * sheenScale;

    // Warm tabletop bounce light + gentle clay rim lift
    float rim = pow(1.0 - NdotV, 2.9);
    col += mix(baseLin * 1.20 + vec3(0.016), paperLin, 0.32) * rim * 0.14 * sheenScale;
    col += mix(baseLin, paperLin, 0.38) * smoothstep(0.25, 0.95, N.y) * mix(0.04, 0.11, darkGuard) * sheenScale;
    return col;
  }

  if (kind == 4) {
    // VINYL: Designer toy soft-touch matte vinyl / liquid silicone — ultra-smooth micro-frosted studio softbox
    vec3 microN = vec3(
      vnoise3(P_local * 135.0 + vec3(1.2, 3.4, 5.6)) - 0.5,
      vnoise3(P_local * 135.0 + vec3(8.7, 2.1, 4.3)) - 0.5,
      0.0
    );
    vec3 Nv = normalize(N + microN * (0.055 * detailWeight));

    vec3 L = normalize(vec3(-0.42, -0.64, 0.64));
    vec3 H = normalize(L + V);
    float diff = clamp((dot(Nv, L) + 0.50) / 1.50, 0.0, 1.0);

    // Clean industrial soft-touch shading — rich sculptural gradient, zero noisy texture
    vec3 deepShadow = pow(max(baseLin, vec3(0.0015)), vec3(1.18)) * 0.54;
    vec3 col = applyShadingScale(baseLin, mix(deepShadow, baseLin * 1.05, diff), shadingScale);

    // Broad, refined beadblasted satin softbox reflection (smooth & modern, ZERO harsh white blob!)
    float satinSpec = pow(clamp(dot(Nv, H), 0.0, 1.0), 12.0) * 0.15;
    vec3 satinTint = mix(baseLin * 1.45 + vec3(0.030), vec3(0.97, 0.98, 1.0), mix(0.24, 0.42, darkGuard));
    col += satinTint * satinSpec * sheenScale;

    // Clean architectural studio rim light (cool top-left edge + warm subtle floor bounce)
    float fresnel = pow(1.0 - NdotV, 3.1);
    float topRim = smoothstep(0.35, -0.85, N.y) * 0.65 + 0.35;
    vec3 rimTint = mix(baseLin * 1.35 + vec3(0.036), vec3(0.92, 0.95, 0.99), mix(0.24, 0.45, darkGuard));
    col += rimTint * fresnel * 0.26 * topRim * sheenScale;
    col += mix(baseLin, paperLin, 0.42) * smoothstep(0.30, 0.96, N.y) * fresnel * mix(0.08, 0.18, darkGuard) * sheenScale;
    return col;
  }

  if (kind == 5) {
    // CERAMIC: Japanese matte bisque stoneware / speckled plaster — dry mineral grain + kiln speckles
    float eps = 0.0045;
    vec3 s0 = ceramicSurface(P_local);
    vec3 sx = ceramicSurface(normalize(P_local + vec3(eps, 0.0, 0.0)));
    vec3 sy = ceramicSurface(normalize(P_local + vec3(0.0, eps, 0.0)));
    vec3 Ns = normalize(N + vec3((s0.x - sx.x) * 18.0, (s0.x - sy.x) * 18.0, 0.0) * (0.34 * detailWeight));

    // Oren-Nayar-like chalky matte gallery skylight (dry & powdery, zero gloss)
    vec3 L = normalize(vec3(-0.36, -0.58, 0.73));
    float wrapDiff = clamp((dot(Ns, L) + 0.72) / 1.72, 0.0, 1.0);
    float broad = clamp((dot(N, L) + 0.64) / 1.64, 0.0, 1.0);

    vec3 stoneBase = baseLin * mix(1.0, mix(0.91, 1.09, s0.x), detailWeight);
    // Natural kiln-fired iron & feldspar mineral speckles
    vec3 darkMineral = pow(max(baseLin, vec3(0.001)), vec3(1.30)) * 0.28;
    vec3 lightMineral = mix(baseLin * 1.55 + vec3(0.08), vec3(0.93, 0.91, 0.87), mix(0.32, 0.52, darkGuard));
    stoneBase = mix(stoneBase, darkMineral, s0.y * 0.62 * detailWeight);
    stoneBase = mix(stoneBase, lightMineral, s0.z * 0.46 * detailWeight);

    vec3 coolShadow = pow(max(stoneBase, vec3(0.0015)), vec3(1.16)) * vec3(0.58, 0.59, 0.61);
    vec3 col = applyShadingScale(stoneBase, mix(coolShadow, stoneBase * 1.04, wrapDiff * 0.66 + broad * 0.34), shadingScale);

    // Subtle dry chalky limestone rim haze
    float rim = pow(1.0 - NdotV, 3.0);
    col += mix(baseLin * 1.15 + vec3(0.022), vec3(0.92, 0.91, 0.88), mix(0.14, 0.28, darkGuard)) * rim * 0.16 * sheenScale;
    col += mix(baseLin, paperLin, 0.42) * smoothstep(0.28, 0.96, N.y) * mix(0.03, 0.09, darkGuard) * sheenScale;
    return col;
  }

  // PAPER (kind == 6): Fine 300gsm cotton paper / Risograph editorial printmaking (flat 2D print craft!)
  vec2 pp = paperPrintSurface(P_local);
  // Subtle Risograph soy-ink grain + cotton paper fiber showing gently through ink valleys
  float inkDensity = mix(0.88, 1.08, pp.y * 0.55 + pp.x * 0.45);
  // Characteristic printmaker's subtle edge ink-pooling (ink collects faintly richer near outer 4px rim)
  float edgePool = 1.0 - 0.08 * shadingScale * smoothstep(0.22, 0.0, depth);
  // Whisper-soft top-to-bottom natural print wash (keeps 2D graphic elegance, NOT 3D sphere shading!)
  float wash = mix(1.0 + 0.03 * shadingScale, 1.0 - 0.04 * shadingScale, clamp(q.y * 0.45 + 0.5, 0.0, 1.0));
  vec3 printed = baseLin * mix(1.0, inkDensity, detailWeight) * edgePool * wash;

  // Delicate cotton-paper fiber highlights peeking faintly through the ink
  float paperPeek = smoothstep(0.68, 0.96, pp.x) * 0.075 * detailWeight * sheenScale;
  vec3 peekColor = mix(baseLin * 1.35 + vec3(0.03), paperLin, mix(0.22, 0.55, darkGuard));
  printed = mix(printed, peekColor, paperPeek);
  return printed;
}
`;

const BODY_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec4 uViewBox;
uniform int uCount;
uniform vec2 uContour[64];
uniform float uArcLen[64];
uniform float uPerimeter;
uniform vec4 uBounds;
uniform vec2 uCenter;
uniform vec2 uRadii;
uniform vec3 uRight;
uniform vec3 uDown;
uniform vec3 uForward;
uniform vec3 uColor;
uniform vec3 uPaper;
uniform float uAlpha;
uniform int uKind;
uniform int uHasDecal;
uniform sampler2D uDecalTex;
uniform int uEyeCount;
uniform vec4 uEyes[2];
uniform vec2 uEyeAlpha;
uniform int uHasShadow;
uniform vec4 uShadowBox;
uniform sampler2D uShadowTex;
uniform int uPartCount;
uniform ivec2 uPartLen;
uniform vec2 uPart0[32];
uniform vec2 uPart1[32];
uniform float uPartArc0[32];
uniform float uPartArc1[32];
uniform vec2 uPartPerim;
uniform vec4 uPartBounds[2];
uniform int uGradKind;
uniform int uGradCount;
uniform vec3 uGradColors[4];
uniform vec4 uGradOffsets;
uniform vec4 uGradGeom;
uniform vec4 uSurfParams;

${COMMON_GLSL}

struct PolyHit {
  float dist;
  vec2 outDir;
  float sNorm;
  float perim;
};

PolyHit evalPolygon(vec2 p) {
  float d2 = 1e20;
  float sgn = 1.0;
  vec2 bestClosest = uContour[0];
  vec2 bestSegN = vec2(0.0, -1.0);
  float bestArc = 0.0;

  int n = uCount;
  for (int i = 0; i < 64; i++) {
    if (i >= n) break;
    int j = (i + 1 == n) ? 0 : i + 1;
    vec2 a = uContour[i];
    vec2 b = uContour[j];
    vec2 e = b - a;
    vec2 w = p - a;
    float ee = max(dot(e, e), 1e-6);
    float h = clamp(dot(w, e) / ee, 0.0, 1.0);
    vec2 closest = a + e * h;
    vec2 diff = p - closest;
    float c2 = dot(diff, diff);
    if (c2 < d2) {
      d2 = c2;
      bestClosest = closest;
      float segLen = sqrt(ee);
      bestSegN = vec2(e.y, -e.x) / segLen;
      bestArc = uArcLen[i] + segLen * h;
    }
    bvec3 cond = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
    if (all(cond) || all(not(cond))) sgn = -sgn;
  }

  float dist = sgn * sqrt(d2);
  vec2 diff = p - bestClosest;
  float dl = length(diff);
  vec2 outDir = (dl > 0.05) ? (diff / dl) * sgn : bestSegN;
  if (dot(outDir, bestClosest - uCenter) < -0.5) outDir = -outDir;
  float perim = max(uPerimeter, 1.0);
  return PolyHit(dist, outDir, fract(bestArc / perim), perim);
}

PolyHit evalPart(vec2 p, int idx) {
  int n = (idx == 0) ? uPartLen.x : uPartLen.y;
  float perim = max((idx == 0) ? uPartPerim.x : uPartPerim.y, 1.0);
  vec4 pb = uPartBounds[idx];
  vec2 pCenter = 0.5 * (pb.xy + pb.zw);
  float d2 = 1e20;
  float sgn = 1.0;
  vec2 bestClosest = (idx == 0) ? uPart0[0] : uPart1[0];
  vec2 bestSegN = vec2(0.0, -1.0);
  float bestArc = 0.0;

  for (int i = 0; i < 32; i++) {
    if (i >= n) break;
    int j = (i + 1 == n) ? 0 : i + 1;
    vec2 a = (idx == 0) ? uPart0[i] : uPart1[i];
    vec2 b = (idx == 0) ? uPart0[j] : uPart1[j];
    vec2 e = b - a;
    vec2 w = p - a;
    float ee = max(dot(e, e), 1e-6);
    float h = clamp(dot(w, e) / ee, 0.0, 1.0);
    vec2 closest = a + e * h;
    vec2 diff = p - closest;
    float c2 = dot(diff, diff);
    if (c2 < d2) {
      d2 = c2;
      bestClosest = closest;
      float segLen = sqrt(ee);
      bestSegN = vec2(e.y, -e.x) / segLen;
      float arcBase = (idx == 0) ? uPartArc0[i] : uPartArc1[i];
      bestArc = arcBase + segLen * h;
    }
    bvec3 cond = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
    if (all(cond) || all(not(cond))) sgn = -sgn;
  }

  float dist = sgn * sqrt(d2);
  vec2 diff = p - bestClosest;
  float dl = length(diff);
  vec2 outDir = (dl > 0.05) ? (diff / dl) * sgn : bestSegN;
  if (dot(outDir, bestClosest - pCenter) < -0.5) outDir = -outDir;
  return PolyHit(dist, outDir, fract(bestArc / perim), perim);
}

float eyeSocketAO(vec2 p, float strength, float spread) {
  float ao = 1.0;
  for (int i = 0; i < 2; i++) {
    if (i >= uEyeCount) break;
    float a = (i == 0) ? uEyeAlpha.x : uEyeAlpha.y;
    if (a < 0.02) continue;
    vec4 e = uEyes[i];
    vec2 d = (p - e.xy) / max(e.zw + vec2(spread), vec2(2.0));
    float r = length(d);
    float ring = exp(-r * r * 2.2) * (1.0 - smoothstep(1.35, 2.2, r));
    ao *= 1.0 - strength * a * ring;
  }
  return clamp(ao, 0.55, 1.0);
}

// Soft contact shadow cast onto the body by foreground accessories
float accessoryContactShadow(vec2 p) {
  if (uHasShadow == 0) return 1.0;
  // Key light comes from top-left (-x, -y); look up-left from p to see if an accessory blocks light
  vec2 sp = p + vec2(-2.6, -4.0);
  vec2 suv = vec2(
    (sp.x - uShadowBox.x) / max(uShadowBox.z, 1.0),
    1.0 - (sp.y - uShadowBox.y) / max(uShadowBox.w, 1.0)
  );
  if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) return 1.0;
  float tightOcc = textureLod(uShadowTex, suv, 1.6).a;
  float softOcc = textureLod(uShadowTex, suv, 2.8).a;
  return 1.0 - clamp(tightOcc * 0.28 + softOcc * 0.18, 0.0, 0.44);
}

void main() {
  vec2 p = vec2(
    uViewBox.x + vUv.x * uViewBox.z,
    uViewBox.y + (1.0 - vUv.y) * uViewBox.w
  );

  float detailScale = uSurfParams.x;
  float fluffScale = uSurfParams.y;
  float sheenScale = uSurfParams.z;
  float shadingScale = uSurfParams.w;

  float margin = (uKind == 0) ? (4.5 + 11.5 * fluffScale) : (uKind == 1 ? (3.5 + 5.5 * fluffScale) : 4.5);
  bool nearBody =
    p.x >= uBounds.x - margin &&
    p.x <= uBounds.z + margin &&
    p.y >= uBounds.y - margin &&
    p.y <= uBounds.w + margin;
  bool nearP0 =
    uPartCount >= 1 &&
    p.x >= uPartBounds[0].x - margin &&
    p.x <= uPartBounds[0].z + margin &&
    p.y >= uPartBounds[0].y - margin &&
    p.y <= uPartBounds[0].w + margin;
  bool nearP1 =
    uPartCount >= 2 &&
    p.x >= uPartBounds[1].x - margin &&
    p.x <= uPartBounds[1].z + margin &&
    p.y >= uPartBounds[1].y - margin &&
    p.y <= uPartBounds[1].w + margin;

  if (!nearBody && !nearP0 && !nearP1) discard;

  PolyHit hit = evalPolygon(p);
  float partInfluence = 0.0;
  float dPartBest = 1e6;

  // Smooth polynomial union of seamless organic body parts (cat/bear/bunny/fox/floppy ears, horns)
  // Eliminates ear-base seams AND behind/overlay z-order popping completely!
  float kUnion = (uKind == 6) ? 2.2 : 6.2;
  for (int idx = 0; idx < 2; idx++) {
    if (idx >= uPartCount) break;
    if ((idx == 0 && !nearP0) || (idx == 1 && !nearP1)) continue;
    PolyHit ph = evalPart(p, idx);
    dPartBest = min(dPartBest, ph.dist);
    float h = clamp(0.5 + 0.5 * (ph.dist - hit.dist) / kUnion, 0.0, 1.0);
    float dUnion = mix(ph.dist, hit.dist, h) - kUnion * h * (1.0 - h);
    vec2 outUnion = normalize(mix(ph.outDir, hit.outDir, h) + vec2(1e-5, 0.0));
    float sUnion = (ph.dist < hit.dist) ? ph.sNorm : hit.sNorm;
    float perimUnion = (ph.dist < hit.dist) ? ph.perim : hit.perim;
    hit = PolyHit(dUnion, outUnion, sUnion, perimUnion);
    partInfluence = max(partInfluence, 1.0 - h);
  }

  if (hit.dist > margin) discard;

  vec2 q = (p - uCenter) / max(uRadii, vec2(1.0));
  float minR = min(uRadii.x, uRadii.y);
  // Ears are slimmer than the skull, so their 3D pillow rounds faster from the rim
  float normDepthScale = mix(minR * 0.90, 22.0, partInfluence);
  float depth = clamp(-hit.dist / max(normDepthScale, 4.0), 0.0, 1.0);

  float wRim = smoothstep(0.58, 0.0, depth);
  vec2 headDir = clamp(q * 0.84, vec2(-0.88), vec2(0.88));
  vec2 nXY = mix(headDir * (1.0 - 0.55 * partInfluence), hit.outDir * 0.92, wRim);
  float nLen2 = min(0.95, dot(nXY, nXY));
  vec3 N = normalize(vec3(nXY, sqrt(max(0.05, 1.0 - nLen2))));

  // Soft-compressed radial coords so ears extending past |q|>1 never saturate or stretch speckles/textures
  float qMag = length(q);
  vec2 qs = q * (0.82 / (1.0 + 0.28 * max(0.0, qMag - 0.85)));
  float qsLen2 = min(0.88, dot(qs, qs));
  vec3 P3 = normalize(vec3(qs.x, qs.y, sqrt(max(0.12, 1.0 - qsLen2))));
  vec3 P_local = vec3(dot(P3, uRight), dot(P3, uDown), dot(P3, uForward));

  vec2 gradCoord = mix(q, P_local.xy * 1.12, 0.42);
  vec3 baseLin = evalSurfaceGradientLinear(
    uGradKind,
    uGradCount,
    uGradColors,
    uGradOffsets,
    uGradGeom,
    gradCoord,
    srgbToLinear(uColor)
  );
  if (uHasDecal != 0) {
    // Organic fiber-edge displacement on plush/felt so surface decal attachments dye straight into the tufts
    vec2 furJitter = vec2(0.0);
    if (uKind == 0) {
      furJitter = vec2(
        fbm3(P_local * 9.0 + vec3(1.3, 4.1, 2.7)) - 0.5,
        fbm3(P_local * 9.0 + vec3(6.8, 2.4, 8.1)) - 0.5
      ) * 0.011;
    } else if (uKind == 1) {
      furJitter = vec2(
        fbm3(P_local * 11.0 + vec3(2.5, 6.2, 1.9)) - 0.5,
        fbm3(P_local * 11.0 + vec3(7.1, 3.8, 5.4)) - 0.5
      ) * 0.007;
    }
    vec2 duv = clamp(vUv + furJitter, vec2(0.001), vec2(0.999));
    vec4 d0 = textureLod(uDecalTex, duv, 0.0);
    vec4 dW = textureLod(uDecalTex, duv, 1.5);
    float a0 = d0.a;
    if (a0 > 0.004) {
      vec3 colW = (dW.a > 0.004) ? clamp(dW.rgb / dW.a, 0.0, 1.0) : uColor;
      vec3 col0 = (a0 > 0.04) ? clamp(d0.rgb / a0, 0.0, 1.0) : colW;
      vec3 decalSrgb = mix(colW, col0, smoothstep(0.05, 0.28, a0));
      float bodyOnly = 1.0 - smoothstep(0.15, 0.55, partInfluence);
      float decalWeight = a0 * mix(bodyOnly, 1.0, smoothstep(0.75, 0.96, a0) * smoothstep(0.35, 0.85, qMag));
      baseLin = mix(baseLin, srgbToLinear(decalSrgb), clamp(decalWeight, 0.0, 1.0));
    }
  }
  vec3 paperLin = srgbToLinear(uPaper);
  float luma = dot(baseLin, vec3(0.2126, 0.7152, 0.0722));
  float darkGuard = smoothstep(0.015, 0.22, luma);

  // Match physical fur/fuzz wavelength on smaller ear contours identically to the body perimeter
  float perim = hit.perim;
  float billowFreq = max(6.0, floor(perim / 27.0 + 0.5));
  float lockFreq = max(14.0, floor(perim / 8.3 + 0.5));
  float wispFreq1 = max(36.0, floor(perim / 3.1 + 0.5));
  float wispFreq2 = max(56.0, floor(perim / 1.9 + 0.5));

  float alpha = 0.0;
  float isHalo = 0.0;

  if (uKind == 0) {
    float bottomSoft = 1.0 - 0.35 * smoothstep(0.55, 0.96, hit.outDir.y);
    // Keep ear fur plump and soft (slightly tidier than big skull billows so ear silhouettes stay cute & recognizable)
    float earScale = mix(1.0, 0.78, partInfluence);
    float furLenScale = fluffScale * bottomSoft * earScale;
    float macroBillow = (periodicNoise1(hit.sNorm, billowFreq, 1.3) - 0.46) * 2.5 * furLenScale;
    float gravShift = hit.outDir.x * max(hit.dist, 0.0) * (1.2 / perim);
    float sCurved = hit.sNorm - gravShift;
    float lockNoise = periodicNoise1(sCurved, lockFreq, 7.9);
    float lockWave = pow(sin((sCurved * lockFreq + lockNoise * 0.65) * TAU) * 0.5 + 0.5, 0.85);
    float lockLen = (1.8 + 3.8 * lockNoise * lockWave) * furLenScale;

    float w1 = periodicNoise1(sCurved + (1.3 / perim) * sin(hit.dist * 0.42), wispFreq1, 19.4);
    float w2 = periodicNoise1(sCurved - (1.1 / perim) * hit.dist, wispFreq2, 41.7);
    float strandSharp = smoothstep(0.32, 0.78, w1 * 0.60 + w2 * 0.52);
    float wispLen = (2.6 + 6.0 * pow(w1, 1.35) + 2.0 * w2) * furLenScale;

    float dCore = hit.dist - macroBillow;
    float coreAlpha = 1.0 - smoothstep(-0.7, 1.35, dCore);
    float clumpAlpha = (1.0 - smoothstep(0.0, max(0.8, lockLen), dCore)) * 0.94 * clamp(fluffScale * 1.4, 0.0, 1.0);
    float wispTaper = 1.0 - smoothstep(0.4, max(0.9, wispLen), dCore);
    float wispAlpha = pow(wispTaper, 1.35) * strandSharp * 0.86 * clamp(fluffScale * 1.4, 0.0, 1.0);
    alpha = clamp(max(coreAlpha, max(clumpAlpha, wispAlpha)), 0.0, 1.0);
    isHalo = smoothstep(-2.0, 4.2, dCore) * clamp(fluffScale, 0.0, 1.0);
  } else if (uKind == 1) {
    float handBump = (periodicNoise1(hit.sNorm, max(8.0, floor(perim / 21.0 + 0.5)), 3.7) - 0.5) * 1.4 * mix(0.4, 1.0, clamp(fluffScale, 0.0, 2.0));
    float fuzz1 = periodicNoise1(hit.sNorm + hit.dist * (0.7 / perim), max(40.0, floor(perim / 2.7 + 0.5)), 11.2);
    float fuzz2 = periodicNoise1(hit.sNorm - hit.dist * (1.2 / perim), max(60.0, floor(perim / 1.7 + 0.5)), 29.8);
    float strayMask = smoothstep(0.56, 0.92, fuzz1 * 0.55 + fuzz2 * 0.55);
    float dCore = hit.dist - handBump;
    float coreAlpha = 1.0 - smoothstep(-0.6, 1.0, dCore);
    float haloAlpha = (1.0 - smoothstep(0.1, max(0.6, (1.8 + fuzz1 * 2.8) * fluffScale), dCore)) * strayMask * 0.68 * clamp(fluffScale * 1.4, 0.0, 1.0);
    alpha = clamp(max(coreAlpha, haloAlpha), 0.0, 1.0);
    isHalo = smoothstep(-0.8, 2.5, dCore) * clamp(fluffScale, 0.0, 1.0);
  } else if (uKind == 2) {
    // VELVET: Clean, tailored velvety micro-soft silhouette
    float aa = max(0.65, fwidth(hit.dist)) * 1.35;
    alpha = 1.0 - smoothstep(-aa, aa, hit.dist);
  } else if (uKind == 3) {
    // CLAY: Subtle organic hand-pinched contour
    float pinch = (periodicNoise1(hit.sNorm, max(8.0, floor(perim / 34.0 + 0.5)), 5.1) - 0.5) * 0.95;
    float dCore = hit.dist - pinch;
    float aa = max(0.58, fwidth(dCore));
    alpha = 1.0 - smoothstep(-aa, aa, dCore);
  } else if (uKind == 4) {
    // VINYL: Precision-molded razor-clean edge
    float aa = max(0.55, fwidth(hit.dist));
    alpha = 1.0 - smoothstep(-aa, aa, hit.dist);
  } else if (uKind == 5) {
    // CERAMIC: Subtle kiln-fired mineral micro-grain edge
    float grainEdge = (periodicNoise1(hit.sNorm, max(24.0, floor(perim / 9.5 + 0.5)), 9.4) - 0.5) * 0.72;
    float dCore = hit.dist - grainEdge;
    float aa = max(0.58, fwidth(dCore));
    alpha = 1.0 - smoothstep(-aa, aa, dCore);
  } else {
    // PAPER (kind == 6): Cotton paper ink-tooth deckle edge
    float deckle = (periodicNoise1(hit.sNorm, max(48.0, floor(perim / 4.2 + 0.5)), 17.3) - 0.5) * 1.15;
    float dCore = hit.dist - deckle;
    float aa = max(0.62, fwidth(dCore)) * 1.15;
    alpha = 1.0 - smoothstep(-aa, aa, dCore);
  }

  if (alpha < 0.004) discard;

  vec3 col = shadeMaterialLinear(uKind, N, P_local, q, depth, baseLin, paperLin, detailScale, sheenScale, shadingScale);

  // Subtle rim halo tint on wispy outer fur/wool tips
  if (isHalo > 0.001) {
    float rimBacklit = smoothstep(0.65, -0.55, hit.outDir.y) * 0.65 + 0.35;
    vec3 haloGlow = mix(baseLin * 1.45 + vec3(0.012), vec3(0.96, 0.94, 0.91), mix(0.06, 0.16, darkGuard));
    col = mix(col, col * 0.84 + haloGlow * 0.24 * rimBacklit, isHalo * 0.55);
  }

  // Keep 2D Risograph print flat (zero 3D socket shadow or drop shadow)
  if (uKind != 6) {
    float aoStr = (uKind == 4) ? 0.12 : ((uKind == 3 || uKind == 5) ? 0.15 : 0.20);
    float aoSpr = (uKind == 4) ? 3.5 : 4.8;
    col *= eyeSocketAO(p, aoStr, aoSpr);
    col *= accessoryContactShadow(p);
  }

  vec3 srgb = linearToSrgb(col);
  float finalAlpha = alpha * uAlpha;
  fragColor = vec4(srgb * finalAlpha, finalAlpha);
}
`;

// Accessory material shader: shades ink-filled/stroked accessories in the EXACT same material & color
const ACC_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec4 uBox;
uniform vec2 uCenter;
uniform vec2 uRadii;
uniform vec3 uRight;
uniform vec3 uDown;
uniform vec3 uForward;
uniform vec3 uColor;
uniform vec3 uPaper;
uniform float uAlpha;
uniform int uKind;
uniform sampler2D uAccTex;
uniform int uHasColorTex;
uniform sampler2D uAccColorTex;
uniform float uTexSize;
uniform int uGradKind;
uniform int uGradCount;
uniform vec3 uGradColors[4];
uniform vec4 uGradOffsets;
uniform vec4 uGradGeom;
uniform vec4 uSurfParams;

${COMMON_GLSL}

void main() {
  vec2 p = vec2(
    uBox.x + vUv.x * uBox.z,
    uBox.y + (1.0 - vUv.y) * uBox.w
  );

  // Quick early reject outside padded accessory coverage
  vec4 wide = textureLod(uAccTex, vUv, 3.0);
  if (wide.a < 0.003) discard;

  vec4 sharp = textureLod(uAccTex, vUv, 0.0);
  vec4 mid = textureLod(uAccTex, vUv, 2.0);
  float paperNear = textureLod(uAccTex, vUv, 2.1).g;

  // Estimate screen-space outward normal from premultiplied ink coverage gradient
  float s1 = 3.2 / uTexSize;
  float s2 = 8.5 / uTexSize;
  vec2 g1 = vec2(
    textureLod(uAccTex, vUv + vec2(s1, 0.0), 1.8).r - textureLod(uAccTex, vUv - vec2(s1, 0.0), 1.8).r,
    textureLod(uAccTex, vUv + vec2(0.0, s1), 1.8).r - textureLod(uAccTex, vUv - vec2(0.0, s1), 1.8).r
  );
  vec2 g2 = vec2(
    textureLod(uAccTex, vUv + vec2(s2, 0.0), 3.0).r - textureLod(uAccTex, vUv - vec2(s2, 0.0), 3.0).r,
    textureLod(uAccTex, vUv + vec2(0.0, s2), 3.0).r - textureLod(uAccTex, vUv - vec2(0.0, s2), 3.0).r
  );
  // Screen-space (+x right, +y down) outward vector
  vec2 outRaw = vec2(-(g1.x * 0.58 + g2.x * 0.42), (g1.y * 0.58 + g2.y * 0.42));
  float outLen = length(outRaw);
  vec2 outDir = (outLen > 0.01) ? (outRaw / outLen) : vec2(0.0, -1.0);

  // Distinguish plump solid parts (ears, beanie, scarf body, bow) from thin wireframe strokes (glasses, whiskers)
  float solidness = smoothstep(0.16, 0.62, max(mid.b, wide.b * 1.15));

  // Head-local 3D coordinates so texture scale & head rotation match body seamlessly!
  vec2 q = (p - uCenter) / max(uRadii, vec2(1.0));
  vec3 P3 = normalize(vec3(q * 0.86, max(0.32, sqrt(max(0.10, 1.0 - min(0.88, dot(q * 0.86, q * 0.86)))))));
  vec3 P_local = vec3(dot(P3, uRight), dot(P3, uDown), dot(P3, uForward));

  // Plump 3D pillow normal for solid accessories, flatter for crisp thin strokes
  float edgeTilt = clamp(outLen * 2.4, 0.0, 0.86) * mix(0.25, 0.92, solidness);
  vec2 nXY = outDir * edgeTilt + clamp(q * 0.28, -0.35, 0.35);
  float nLen2 = min(0.92, dot(nXY, nXY));
  vec3 N = normalize(vec3(nXY, sqrt(max(0.08, 1.0 - nLen2))));

  // Organic body-part fuzzy fur/wool rim (e.g. bear/cat/bunny/fox ears and tactile paws with no white border halo)
  float detailScale = uSurfParams.x;
  float fluffScale = uSurfParams.y;
  float sheenScale = uSurfParams.z;
  float shadingScale = uSurfParams.w;
  float haloAlpha = 0.0;
  float isFurRim = 0.0;
  if ((uKind == 0 || uKind == 1) && fluffScale > 0.05 && sharp.a < 0.98 && wide.b > 0.04 && paperNear < 0.05) {
    // Approximate outward distance in pixels from mid-level solid coverage
    float estDist = (0.52 - mid.b) * (uBox.z / 38.0);
    if (estDist > -1.5 && estDist < 4.0 + 6.5 * fluffScale) {
      // Anisotropic wispy hair strands aligned along local outward direction
      vec2 tang = vec2(-outDir.y, outDir.x);
      vec2 hairUv = vec2(dot(p, tang), dot(p, outDir));
      float h1 = vnoise2(vec2(hairUv.x * 0.42, hairUv.y * 0.08) + vec2(3.7, 9.1));
      float h2 = vnoise2(vec2(hairUv.x * 0.85, hairUv.y * 0.14) + vec2(14.2, 2.8));
      float reach = ((uKind == 0) ? (2.6 + 4.8 * h1 + 1.8 * h2) : (1.5 + 2.6 * h1)) * fluffScale;
      float taper = 1.0 - smoothstep(-0.4, max(0.8, reach), estDist);
      float strand = smoothstep(0.26, 0.78, h1 * 0.58 + h2 * 0.50);
      haloAlpha = pow(taper, 1.2) * strand * ((uKind == 0) ? 0.92 : 0.72) * smoothstep(0.04, 0.24, wide.b) * clamp(fluffScale * 1.3, 0.0, 1.0);
      isFurRim = smoothstep(0.0, 2.8, estDist);
    }
  }

  float totalAlpha = max(sharp.a, haloAlpha);
  if (totalAlpha < 0.004) discard;

  vec3 baseLin = evalSurfaceGradientLinear(
    uGradKind,
    uGradCount,
    uGradColors,
    uGradOffsets,
    uGradGeom,
    mix(q, P_local.xy * 1.12, 0.42),
    srgbToLinear(uColor)
  );
  if (uHasColorTex != 0) {
    vec4 c0 = textureLod(uAccColorTex, vUv, 0.0);
    vec4 cW = textureLod(uAccColorTex, vUv, 2.5);
    if (cW.a > 0.004 || c0.a > 0.004) {
      vec3 colW = (cW.a > 0.004) ? clamp(cW.rgb / cW.a, 0.0, 1.0) : uColor;
      vec3 col0 = (c0.a > 0.04) ? clamp(c0.rgb / c0.a, 0.0, 1.0) : colW;
      vec3 customSrgb = mix(colW, col0, smoothstep(0.05, 0.28, c0.a));
      baseLin = mix(baseLin, srgbToLinear(customSrgb), clamp(max(c0.a, cW.a), 0.0, 1.0));
    }
  }
  vec3 paperLin = srgbToLinear(uPaper);

  // Depth estimate for glossy translucency inside solid accessories
  float depth = clamp(wide.b * 1.15, 0.0, 1.0);
  float detailWeight = mix(0.32, 0.96, solidness) * detailScale;
  vec3 inkLit = shadeMaterialLinear(uKind, N, P_local, q * 0.65, depth, baseLin, paperLin, detailWeight, sheenScale, shadingScale);

  // Physically-motivated 3D Fresnel rim + top-key sheen so un-haloed plush/sculpted parts (paws, ears)
  // read clearly even on near-black coats (#20231f) without harsh flat cartoon outlines.
  if (paperNear < 0.05 && solidness > 0.22 && uKind != 6) {
    float lumaAcc = dot(baseLin, vec3(0.2126, 0.7152, 0.0722));
    float darkGuardAcc = smoothstep(0.015, 0.22, lumaAcc);
    float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 1.65) * smoothstep(0.18, 0.65, solidness);
    float topFacing = smoothstep(0.65, -0.85, outDir.y);
    float bottomShade = smoothstep(-0.1, 0.85, outDir.y) * edgeTilt;
    // Soft directional rim sheen (additive on dark coats so linear near-zero black still catches real studio light)
    float rimStrength = mix(0.115, 0.055, darkGuardAcc) * (0.48 + 0.52 * topFacing);
    vec3 rimTint = mix(vec3(0.92, 0.93, 0.91), mix(baseLin * 1.45, vec3(1.0), 0.45), darkGuardAcc);
    float fiberMod = 0.72 + 0.28 * vnoise2(p * 0.26 + vec2(4.1, 7.3));
    inkLit += rimTint * fresnel * rimStrength * fiberMod;
    // Gentle dome lift at paw center + bottom crevice shade for unmistakable 3D volume
    inkLit += mix(vec3(0.008), baseLin * 0.06, darkGuardAcc) * smoothstep(0.45, 0.95, N.z);
    inkLit *= 1.0 - bottomShade * mix(0.22, 0.16, darkGuardAcc);
  }

  if (isFurRim > 0.001) {
    float luma = dot(baseLin, vec3(0.2126, 0.7152, 0.0722));
    float darkGuard = smoothstep(0.015, 0.22, luma);
    vec3 haloGlow = mix(baseLin * 1.42 + vec3(0.012), vec3(0.96, 0.94, 0.91), mix(0.06, 0.16, darkGuard));
    inkLit = mix(inkLit, inkLit * 0.85 + haloGlow * 0.22, isFurRim * 0.50);
  }

  // Blend crisp paper details/halos (sharp.g) cleanly with shaded ink material (sharp.r + haloAlpha)
  float inkCov = max(sharp.r, haloAlpha);
  float paperCov = sharp.g;
  float sumCov = max(inkCov + paperCov, 1e-4);
  float paperMix = clamp(paperCov / sumCov, 0.0, 1.0);

  // Keep paper halos & stripes crisp and clean (tiny soft lighting blend only inside details)
  vec3 finalLin = mix(inkLit, paperLin, paperMix);
  vec3 srgb = linearToSrgb(finalLin);
  float outA = clamp(totalAlpha * uAlpha, 0.0, 1.0);
  fragColor = vec4(srgb * outA, outA);
}
`;

interface BodyUniforms {
  viewBox: WebGLUniformLocation | null;
  count: WebGLUniformLocation | null;
  contour: WebGLUniformLocation | null;
  arcLen: WebGLUniformLocation | null;
  perimeter: WebGLUniformLocation | null;
  bounds: WebGLUniformLocation | null;
  center: WebGLUniformLocation | null;
  radii: WebGLUniformLocation | null;
  right: WebGLUniformLocation | null;
  down: WebGLUniformLocation | null;
  forward: WebGLUniformLocation | null;
  color: WebGLUniformLocation | null;
  paper: WebGLUniformLocation | null;
  alpha: WebGLUniformLocation | null;
  kind: WebGLUniformLocation | null;
  hasDecal: WebGLUniformLocation | null;
  decalTex: WebGLUniformLocation | null;
  eyeCount: WebGLUniformLocation | null;
  eyes: WebGLUniformLocation | null;
  eyeAlpha: WebGLUniformLocation | null;
  hasShadow: WebGLUniformLocation | null;
  shadowBox: WebGLUniformLocation | null;
  shadowTex: WebGLUniformLocation | null;
  partCount: WebGLUniformLocation | null;
  partLen: WebGLUniformLocation | null;
  part0: WebGLUniformLocation | null;
  part1: WebGLUniformLocation | null;
  partArc0: WebGLUniformLocation | null;
  partArc1: WebGLUniformLocation | null;
  partPerim: WebGLUniformLocation | null;
  partBounds: WebGLUniformLocation | null;
  gradKind: WebGLUniformLocation | null;
  gradCount: WebGLUniformLocation | null;
  gradColors: WebGLUniformLocation | null;
  gradOffsets: WebGLUniformLocation | null;
  gradGeom: WebGLUniformLocation | null;
  surfParams: WebGLUniformLocation | null;
}

interface AccUniforms {
  box: WebGLUniformLocation | null;
  center: WebGLUniformLocation | null;
  radii: WebGLUniformLocation | null;
  right: WebGLUniformLocation | null;
  down: WebGLUniformLocation | null;
  forward: WebGLUniformLocation | null;
  color: WebGLUniformLocation | null;
  paper: WebGLUniformLocation | null;
  alpha: WebGLUniformLocation | null;
  kind: WebGLUniformLocation | null;
  accTex: WebGLUniformLocation | null;
  hasColorTex: WebGLUniformLocation | null;
  accColorTex: WebGLUniformLocation | null;
  texSize: WebGLUniformLocation | null;
  gradKind: WebGLUniformLocation | null;
  gradCount: WebGLUniformLocation | null;
  gradColors: WebGLUniformLocation | null;
  gradOffsets: WebGLUniformLocation | null;
  gradGeom: WebGLUniformLocation | null;
  surfParams: WebGLUniformLocation | null;
}

export type GlSurfaceCanvas = HTMLCanvasElement | OffscreenCanvas;
export type GlCanvas2DContext =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;
export type GlCanvasFactory = (
  width: number,
  height: number,
) => GlSurfaceCanvas | null;

interface GlEngine {
  canvas: GlSurfaceCanvas;
  backend: "dom" | "offscreen" | "custom";
  gl: WebGL2RenderingContext;
  vao: WebGLVertexArrayObject;
  bodyProgram: WebGLProgram;
  accProgram: WebGLProgram;
  bu: BodyUniforms;
  au: AccUniforms;
  maskCanvas: GlSurfaceCanvas;
  maskCtx: GlCanvas2DContext;
  colorCanvas: GlSurfaceCanvas;
  colorCtx: GlCanvas2DContext;
  accTex: WebGLTexture;
  accColorTex: WebGLTexture;
  contourBuf: Float32Array;
  arcLenBuf: Float32Array;
  partBufs: [Float32Array, Float32Array];
  partArcBufs: [Float32Array, Float32Array];
  partBoundsBuf: Float32Array;
  eyesBuf: Float32Array;
  gradColorsBuf: Float32Array;
  lastMask?: {
    shapes: readonly Shape[];
    box: Box2D;
    ink: string;
    paper: string;
    hasCustomColor: boolean;
  };
}

export interface SharedGlStats {
  active: boolean;
  backend: "dom" | "offscreen" | "custom" | "none";
  contextCreations: number;
  draws: number;
  backbufferResizes: number;
  canvasWidth: number;
  canvasHeight: number;
}

let sharedEngine: GlEngine | null | undefined;
let customGlCanvasFactory: GlCanvasFactory | null = null;
let glContextCreations = 0;
let glDrawCount = 0;
let glBackbufferResizes = 0;
let exportScratchCanvas: HTMLCanvasElement | null = null;
let exportScratchCtx: CanvasRenderingContext2D | null = null;
const cachedTargetCtx = new WeakMap<GlSurfaceCanvas, GlCanvas2DContext>();

/**
 * Override canvas allocation for the shared WebGL2 surface engine (e.g. force OffscreenCanvas
 * in a Web Worker or inject a headless canvas implementation). Pass null to restore auto-detection.
 */
export function setGlCanvasFactory(factory: GlCanvasFactory | null): void {
  if (customGlCanvasFactory !== factory) {
    customGlCanvasFactory = factory;
    disposeSharedGlEngine();
  }
}

function allocateGlCanvas(
  width: number,
  height: number,
): { canvas: GlSurfaceCanvas; backend: "dom" | "offscreen" | "custom" } | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (customGlCanvasFactory) {
    const c = customGlCanvasFactory(w, h);
    if (!c) return null;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    return { canvas: c, backend: "custom" };
  }
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return { canvas: c, backend: "dom" };
  }
  if (typeof OffscreenCanvas === "function") {
    return { canvas: new OffscreenCanvas(w, h), backend: "offscreen" };
  }
  return null;
}

function getTarget2dCtx(target: GlSurfaceCanvas): GlCanvas2DContext | null {
  const existing = cachedTargetCtx.get(target);
  if (existing) return existing;
  const ctx = target.getContext("2d") as GlCanvas2DContext | null;
  if (ctx) cachedTargetCtx.set(target, ctx);
  return ctx;
}

/**
 * Grow-only high-water-mark backbuffer sizing so mixed-size pets, thumbnails, and accessories
 * share a single WebGL2 context via sub-viewport rendering with zero per-draw reallocation.
 */
function ensureSharedBackbuffer(
  engine: GlEngine,
  w: number,
  h: number,
): void {
  const curW = engine.canvas.width;
  const curH = engine.canvas.height;
  if (w <= curW && h <= curH) return;
  const nextW = Math.min(1024, Math.max(curW, w));
  const nextH = Math.min(1024, Math.max(curH, h));
  if (nextW !== curW || nextH !== curH) {
    engine.canvas.width = nextW;
    engine.canvas.height = nextH;
    glBackbufferResizes++;
  }
}

/** Explicitly dispose the shared WebGL2 context and GPU resources (recreated lazily on next draw). */
export function disposeSharedGlEngine(): void {
  const engine = sharedEngine;
  sharedEngine = undefined;
  exportScratchCanvas = null;
  exportScratchCtx = null;
  if (!engine) return;
  const { gl } = engine;
  try {
    if (!gl.isContextLost()) {
      gl.deleteProgram(engine.bodyProgram);
      gl.deleteProgram(engine.accProgram);
      gl.deleteVertexArray(engine.vao);
      gl.deleteTexture(engine.accTex);
      gl.deleteTexture(engine.accColorTex);
    }
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
  } catch {
    // ignore cleanup errors on torn-down WebGL contexts
  }
}

/** Return runtime diagnostics for Mofli's shared WebGL2 surface pool. */
export function getSharedGlStats(): SharedGlStats {
  const active = Boolean(sharedEngine && !sharedEngine.gl.isContextLost());
  return {
    active,
    backend: active ? sharedEngine!.backend : "none",
    contextCreations: glContextCreations,
    draws: glDrawCount,
    backbufferResizes: glBackbufferResizes,
    canvasWidth: active ? sharedEngine!.canvas.width : 0,
    canvasHeight: active ? sharedEngine!.canvas.height : 0,
  };
}

function compile(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to allocate WebGL2 shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "Unknown GLSL compile error";
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSource);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function getSharedEngine(): GlEngine | null {
  if (sharedEngine !== undefined) {
    if (sharedEngine && sharedEngine.gl.isContextLost()) {
      sharedEngine = undefined;
    } else {
      return sharedEngine;
    }
  }
  const allocated = allocateGlCanvas(DEFAULT_SIZE, DEFAULT_SIZE);
  if (!allocated) {
    sharedEngine = null;
    return null;
  }
  try {
    const { canvas, backend } = allocated;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) {
      sharedEngine = null;
      return null;
    }
    glContextCreations++;
    if (typeof canvas.addEventListener === "function") {
      canvas.addEventListener(
        "webglcontextlost",
        (e) => {
          e.preventDefault();
          sharedEngine = undefined;
        },
        { once: true },
      );
    }

    const bodyProgram = linkProgram(gl, VERTEX_SHADER, BODY_FRAGMENT_SHADER);
    const accProgram = linkProgram(gl, VERTEX_SHADER, ACC_FRAGMENT_SHADER);
    const vao = gl.createVertexArray();
    const accTex = gl.createTexture();
    const accColorTex = gl.createTexture();
    const maskAlloc = allocateGlCanvas(MASK_SIZE, MASK_SIZE);
    const colorAlloc = allocateGlCanvas(MASK_SIZE, MASK_SIZE);
    const maskCanvas = maskAlloc?.canvas ?? null;
    const colorCanvas = colorAlloc?.canvas ?? null;
    const maskCtx = (maskCanvas?.getContext("2d") as GlCanvas2DContext | null) ?? null;
    const colorCtx = (colorCanvas?.getContext("2d") as GlCanvas2DContext | null) ?? null;

    if (
      !bodyProgram ||
      !accProgram ||
      !vao ||
      !accTex ||
      !accColorTex ||
      !maskCanvas ||
      !colorCanvas ||
      !maskCtx ||
      !colorCtx
    ) {
      if (bodyProgram) gl.deleteProgram(bodyProgram);
      if (accProgram) gl.deleteProgram(accProgram);
      if (vao) gl.deleteVertexArray(vao);
      if (accTex) gl.deleteTexture(accTex);
      if (accColorTex) gl.deleteTexture(accColorTex);
      sharedEngine = null;
      return null;
    }

    for (const tex of [accTex, accColorTex]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);

    sharedEngine = {
      canvas,
      backend,
      gl,
      vao,
      bodyProgram,
      accProgram,
      bu: {
        viewBox: gl.getUniformLocation(bodyProgram, "uViewBox"),
        count: gl.getUniformLocation(bodyProgram, "uCount"),
        contour: gl.getUniformLocation(bodyProgram, "uContour"),
        arcLen: gl.getUniformLocation(bodyProgram, "uArcLen"),
        perimeter: gl.getUniformLocation(bodyProgram, "uPerimeter"),
        bounds: gl.getUniformLocation(bodyProgram, "uBounds"),
        center: gl.getUniformLocation(bodyProgram, "uCenter"),
        radii: gl.getUniformLocation(bodyProgram, "uRadii"),
        right: gl.getUniformLocation(bodyProgram, "uRight"),
        down: gl.getUniformLocation(bodyProgram, "uDown"),
        forward: gl.getUniformLocation(bodyProgram, "uForward"),
        color: gl.getUniformLocation(bodyProgram, "uColor"),
        paper: gl.getUniformLocation(bodyProgram, "uPaper"),
        alpha: gl.getUniformLocation(bodyProgram, "uAlpha"),
        kind: gl.getUniformLocation(bodyProgram, "uKind"),
        hasDecal: gl.getUniformLocation(bodyProgram, "uHasDecal"),
        decalTex: gl.getUniformLocation(bodyProgram, "uDecalTex"),
        eyeCount: gl.getUniformLocation(bodyProgram, "uEyeCount"),
        eyes: gl.getUniformLocation(bodyProgram, "uEyes"),
        eyeAlpha: gl.getUniformLocation(bodyProgram, "uEyeAlpha"),
        hasShadow: gl.getUniformLocation(bodyProgram, "uHasShadow"),
        shadowBox: gl.getUniformLocation(bodyProgram, "uShadowBox"),
        shadowTex: gl.getUniformLocation(bodyProgram, "uShadowTex"),
        partCount: gl.getUniformLocation(bodyProgram, "uPartCount"),
        partLen: gl.getUniformLocation(bodyProgram, "uPartLen"),
        part0: gl.getUniformLocation(bodyProgram, "uPart0"),
        part1: gl.getUniformLocation(bodyProgram, "uPart1"),
        partArc0: gl.getUniformLocation(bodyProgram, "uPartArc0"),
        partArc1: gl.getUniformLocation(bodyProgram, "uPartArc1"),
        partPerim: gl.getUniformLocation(bodyProgram, "uPartPerim"),
        partBounds: gl.getUniformLocation(bodyProgram, "uPartBounds"),
        gradKind: gl.getUniformLocation(bodyProgram, "uGradKind"),
        gradCount: gl.getUniformLocation(bodyProgram, "uGradCount"),
        gradColors: gl.getUniformLocation(bodyProgram, "uGradColors"),
        gradOffsets: gl.getUniformLocation(bodyProgram, "uGradOffsets"),
        gradGeom: gl.getUniformLocation(bodyProgram, "uGradGeom"),
        surfParams: gl.getUniformLocation(bodyProgram, "uSurfParams"),
      },
      au: {
        box: gl.getUniformLocation(accProgram, "uBox"),
        center: gl.getUniformLocation(accProgram, "uCenter"),
        radii: gl.getUniformLocation(accProgram, "uRadii"),
        right: gl.getUniformLocation(accProgram, "uRight"),
        down: gl.getUniformLocation(accProgram, "uDown"),
        forward: gl.getUniformLocation(accProgram, "uForward"),
        color: gl.getUniformLocation(accProgram, "uColor"),
        paper: gl.getUniformLocation(accProgram, "uPaper"),
        alpha: gl.getUniformLocation(accProgram, "uAlpha"),
        kind: gl.getUniformLocation(accProgram, "uKind"),
        accTex: gl.getUniformLocation(accProgram, "uAccTex"),
        hasColorTex: gl.getUniformLocation(accProgram, "uHasColorTex"),
        accColorTex: gl.getUniformLocation(accProgram, "uAccColorTex"),
        texSize: gl.getUniformLocation(accProgram, "uTexSize"),
        gradKind: gl.getUniformLocation(accProgram, "uGradKind"),
        gradCount: gl.getUniformLocation(accProgram, "uGradCount"),
        gradColors: gl.getUniformLocation(accProgram, "uGradColors"),
        gradOffsets: gl.getUniformLocation(accProgram, "uGradOffsets"),
        gradGeom: gl.getUniformLocation(accProgram, "uGradGeom"),
        surfParams: gl.getUniformLocation(accProgram, "uSurfParams"),
      },
      maskCanvas,
      maskCtx,
      colorCanvas,
      colorCtx,
      accTex,
      accColorTex,
      contourBuf: new Float32Array(MAX_CONTOUR * 2),
      arcLenBuf: new Float32Array(MAX_CONTOUR),
      partBufs: [
        new Float32Array(MAX_PART_VERTS * 2),
        new Float32Array(MAX_PART_VERTS * 2),
      ],
      partArcBufs: [
        new Float32Array(MAX_PART_VERTS),
        new Float32Array(MAX_PART_VERTS),
      ],
      partBoundsBuf: new Float32Array(MAX_PARTS * 4),
      eyesBuf: new Float32Array(8),
      gradColorsBuf: new Float32Array(12),
    };
    return sharedEngine;
  } catch {
    sharedEngine = null;
    return null;
  }
}

function uploadSurfaceStyleUniforms(
  gl: WebGL2RenderingContext,
  u: {
    gradKind: WebGLUniformLocation | null;
    gradCount: WebGLUniformLocation | null;
    gradColors: WebGLUniformLocation | null;
    gradOffsets: WebGLUniformLocation | null;
    gradGeom: WebGLUniformLocation | null;
    surfParams: WebGLUniformLocation | null;
  },
  buf: Float32Array,
  surface: SurfaceMaterial,
) {
  const sp = resolveSurfaceParams(surface.params);
  gl.uniform4f(u.surfParams, sp.detail, sp.fluff, sp.sheen, sp.shading);
  const g: SurfaceGradient | undefined = surface.gradient;
  if (!g || g.stops.length < 2) {
    gl.uniform1i(u.gradKind, 0);
    gl.uniform1i(u.gradCount, 0);
    return;
  }
  const count = Math.min(4, g.stops.length);
  const offs = [0, 1, 1, 1];
  for (let i = 0; i < 4; i++) {
    const st = g.stops[Math.min(i, count - 1)]!;
    const [r, gr, b] = parseHexRgb(st.color);
    buf[i * 3] = r;
    buf[i * 3 + 1] = gr;
    buf[i * 3 + 2] = b;
    offs[i] = st.offset;
  }
  gl.uniform1i(u.gradKind, g.kind === "radial" ? 2 : 1);
  gl.uniform1i(u.gradCount, count);
  gl.uniform3fv(u.gradColors, buf);
  gl.uniform4f(u.gradOffsets, offs[0]!, offs[1]!, offs[2]!, offs[3]!);
  if (g.kind === "radial") {
    const cx = g.center?.x ?? 0;
    const cy = g.center?.y ?? -0.1;
    const rad = g.radius ?? 1.05;
    gl.uniform4f(u.gradGeom, cx, cy, rad, 0);
  } else {
    const rad = ((g.angle ?? 90) * Math.PI) / 180;
    gl.uniform4f(u.gradGeom, Math.cos(rad), Math.sin(rad), 0, 0);
  }
}

function parseHexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function normHex(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

const PATH_NUM_RE = /-?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g;

function transformPt(
  x: number,
  y: number,
  m?: readonly number[],
): { x: number; y: number } {
  if (!m) return { x, y };
  return {
    x: m[0]! * x + m[2]! * y + m[4]!,
    y: m[1]! * x + m[3]! * y + m[5]!,
  };
}

/** Sample a closed SVG path (with cubic/quad Bezier subdivision) into <= maxVerts polygon vertices. */
export function extractPartPolygon(
  shape: Shape,
  maxVerts = MAX_PART_VERTS,
): { x: number; y: number }[] {
  if (shape.kind !== "path") return [];
  const d = String(shape.attrs.d ?? "");
  if (!/[Zz]\s*$/.test(d.trim())) return [];
  const cmds = d.match(/[A-Za-z][^A-Za-z]*/g);
  if (!cmds) return [];

  // Choose curve subdivision density inversely with total segment count so both
  // coarse paths (4 curves like devil-horns) and dense sculpt paths (~24 curves) stay silky smooth
  const segCount = cmds.length;
  const sub = segCount <= 8 ? 5 : segCount <= 16 ? 3 : 2;
  const m = shape.transform;
  const raw: { x: number; y: number }[] = [];
  let cx = 0,
    cy = 0,
    sx = 0,
    sy = 0;

  const push = (x: number, y: number) => raw.push(transformPt(x, y, m));

  for (const token of cmds) {
    const cmd = token[0]!;
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    const nums = token.slice(1).match(PATH_NUM_RE)?.map(Number) ?? [];

    if (upper === "M" && nums.length >= 2) {
      cx = rel ? cx + nums[0]! : nums[0]!;
      cy = rel ? cy + nums[1]! : nums[1]!;
      sx = cx;
      sy = cy;
      push(cx, cy);
      for (let i = 2; i + 1 < nums.length; i += 2) {
        cx = rel ? cx + nums[i]! : nums[i]!;
        cy = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        push(cx, cy);
      }
    } else if (upper === "L") {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        cx = rel ? cx + nums[i]! : nums[i]!;
        cy = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        push(cx, cy);
      }
    } else if (upper === "H") {
      for (const v of nums) {
        cx = rel ? cx + v : v;
        push(cx, cy);
      }
    } else if (upper === "V") {
      for (const v of nums) {
        cy = rel ? cy + v : v;
        push(cx, cy);
      }
    } else if (upper === "C") {
      for (let i = 0; i + 5 < nums.length; i += 6) {
        const x1 = rel ? cx + nums[i]! : nums[i]!;
        const y1 = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        const x2 = rel ? cx + nums[i + 2]! : nums[i + 2]!;
        const y2 = rel ? cy + nums[i + 3]! : nums[i + 3]!;
        const x3 = rel ? cx + nums[i + 4]! : nums[i + 4]!;
        const y3 = rel ? cy + nums[i + 5]! : nums[i + 5]!;
        for (let s = 1; s <= sub; s++) {
          const t = s / sub,
            u = 1 - t;
          push(
            u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
            u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
          );
        }
        cx = x3;
        cy = y3;
      }
    } else if (upper === "Q") {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        const x1 = rel ? cx + nums[i]! : nums[i]!;
        const y1 = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        const x2 = rel ? cx + nums[i + 2]! : nums[i + 2]!;
        const y2 = rel ? cy + nums[i + 3]! : nums[i + 3]!;
        for (let s = 1; s <= sub; s++) {
          const t = s / sub,
            u = 1 - t;
          push(
            u * u * cx + 2 * u * t * x1 + t * t * x2,
            u * u * cy + 2 * u * t * y1 + t * t * y2,
          );
        }
        cx = x2;
        cy = y2;
      }
    } else if (upper === "Z") {
      cx = sx;
      cy = sy;
    }
  }

  // Deduplicate adjacent identical points
  const clean: { x: number; y: number }[] = [];
  for (const pt of raw) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.25) {
      clean.push(pt);
    }
  }
  if (
    clean.length > 3 &&
    Math.hypot(
      clean[0]!.x - clean[clean.length - 1]!.x,
      clean[0]!.y - clean[clean.length - 1]!.y,
    ) < 0.25
  ) {
    clean.pop();
  }
  if (clean.length < 3) return [];
  if (clean.length <= maxVerts) return clean;

  // Resample evenly by arc length to maxVerts so curves stay uniform
  const cum = [0];
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i]!,
      b = clean[(i + 1) % clean.length]!;
    cum.push(cum[i]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cum[clean.length]!;
  if (total < 1e-3) return [];
  const out: { x: number; y: number }[] = [];
  let seg = 0;
  for (let k = 0; k < maxVerts; k++) {
    const target = (k / maxVerts) * total;
    while (seg + 1 < clean.length && cum[seg + 1]! < target) seg++;
    const a = clean[seg]!,
      b = clean[(seg + 1) % clean.length]!;
    const span = Math.max(1e-6, cum[seg + 1]! - cum[seg]!);
    const t = (target - cum[seg]!) / span;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

function shapeRect(pts: readonly { x: number; y: number }[]) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Identify solid ink organic body-extension parts (e.g. cat/bear/bunny/fox/floppy ears, horns)
 * that should merge seamlessly into the body SDF with zero behind/overlay popping.
 */
export function selectSeamlessBodyParts(
  allShapes: readonly Shape[],
  surface: SurfaceMaterial,
): Shape[] {
  const inkL = surface.color.toLowerCase();
  const paperL = surface.paper.toLowerCase();

  // Collect bounding boxes of paper border halos (stroke=paper, fill=none)
  const haloRects: { minX: number; minY: number; maxX: number; maxY: number }[] = [];
  for (const s of allShapes) {
    if (!s.id.startsWith("attachment-") && !s.id.startsWith("limb-")) continue;
    const fill = normHex(s.attrs.fill ?? "none");
    const stroke = normHex(s.attrs.stroke ?? "none");
    if (stroke !== paperL || (fill !== "none" && fill !== "transparent" && fill !== ""))
      continue;
    const pts = extractPartPolygon(s, 16);
    if (pts.length >= 3) {
      const r = shapeRect(pts);
      const pad = Number(s.attrs["stroke-width"] ?? 2);
      haloRects.push({
        minX: r.minX - pad,
        minY: r.minY - pad,
        maxX: r.maxX + pad,
        maxY: r.maxY + pad,
      });
    }
  }

  const merged: Shape[] = [];
  for (const s of allShapes) {
    if (merged.length >= MAX_PARTS) break;
    if (s.id.endsWith("-paw")) continue;
    if (!isShadableAccessoryShape(s, surface.color, surface.paper)) continue;
    if (s.kind !== "path" || s.id.endsWith("-bg")) continue;
    const fill = normHex(s.attrs.fill ?? "none");
    const stroke = normHex(s.attrs.stroke ?? "none");
    if (fill !== inkL || (stroke && stroke !== "none" && stroke !== "transparent"))
      continue;
    if (Number(s.attrs.opacity ?? 1) < 0.85) continue;

    const pts = extractPartPolygon(s, 24);
    if (pts.length < 4) continue;

    // Must be anchored into the body (at least one vertex inside or on the head silhouette)
    const anchored = pts.some((p) => {
      const dx = (p.x - surface.center.x) / Math.max(10, surface.radii.x);
      const dy = (p.y - surface.center.y) / Math.max(10, surface.radii.y);
      return dx * dx + dy * dy <= 1.02;
    });
    if (!anchored) continue;

    // Must NOT be wrapped by a white separation halo (scarf, beanie, hat, headphones, bow, etc.)
    const r = shapeRect(pts);
    const area = Math.max(1, (r.maxX - r.minX) * (r.maxY - r.minY));
    const hasBorderHalo = haloRects.some((h) => {
      const ix = Math.max(0, Math.min(r.maxX, h.maxX) - Math.max(r.minX, h.minX));
      const iy = Math.max(0, Math.min(r.maxY, h.maxY) - Math.max(r.minY, h.minY));
      return (ix * iy) / area > 0.72;
    });
    if (hasBorderHalo) continue;

    merged.push(s);
  }
  return merged;
}

const HEX6_RE = /^#[0-9a-f]{6}$/;

/** Check whether an attachment shape uses hex colors (ink, paper, or accent) and can be GPU-shaded. */
export function isShadableAccessoryShape(
  shape: Shape,
  ink: string,
  paper: string,
): boolean {
  if (
    shape.surface === "none" ||
    (!shape.id.startsWith("attachment-") && !shape.id.startsWith("limb-")) ||
    shape.mask ||
    shape.clipPath ||
    shape.paint
  )
    return false;
  const inkL = ink.toLowerCase();
  const paperL = paper.toLowerCase();
  const fill = normHex(shape.attrs.fill ?? "black");
  const stroke = normHex(shape.attrs.stroke ?? "none");
  const validColor = (c: string) =>
    !c ||
    c === "none" ||
    c === "transparent" ||
    c === inkL ||
    c === paperL ||
    HEX6_RE.test(c);
  return validColor(fill) && validColor(stroke);
}

/** Rasterize accessory shapes into premultiplied R=ink, G=paper, B=solidFill mask texture (+ optional custom color map). */
function uploadAccessoryMask(
  engine: GlEngine,
  shapes: readonly Shape[],
  box: Box2D,
  ink: string,
  paper: string,
  needColor = false,
): { ok: boolean; hasCustomColor: boolean } {
  if (!shapes.length) return { ok: false, hasCustomColor: false };
  const {
    maskCtx: ctx,
    maskCanvas,
    colorCtx,
    colorCanvas,
    gl,
    accTex,
    accColorTex,
  } = engine;
  const inkL = ink.toLowerCase();
  const paperL = paper.toLowerCase();

  let hasCustomColor = false;
  if (needColor) {
    for (const shape of shapes) {
      const fillVal = normHex(shape.attrs.fill ?? "black");
      const strokeVal = normHex(shape.attrs.stroke ?? "none");
      if (
        (HEX6_RE.test(fillVal) && fillVal !== inkL && fillVal !== paperL) ||
        (HEX6_RE.test(strokeVal) && strokeVal !== inkL && strokeVal !== paperL)
      ) {
        hasCustomColor = true;
        break;
      }
    }
  }

  // Reuse accTex uploaded milliseconds ago for the identical shapes/box (e.g. body shadow -> paws overlay pass)
  const cached = engine.lastMask;
  if (
    cached &&
    cached.shapes === shapes &&
    cached.ink === inkL &&
    cached.paper === paperL &&
    cached.box.x === box.x &&
    cached.box.y === box.y &&
    cached.box.width === box.width &&
    cached.box.height === box.height &&
    (!hasCustomColor || cached.hasCustomColor)
  ) {
    return { ok: true, hasCustomColor };
  }

  const size = MASK_SIZE;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const sx = size / Math.max(1e-3, box.width);
  const sy = size / Math.max(1e-3, box.height);
  if (hasCustomColor) {
    colorCtx.setTransform(1, 0, 0, 1, 0, 0);
    colorCtx.clearRect(0, 0, size, size);
  }

  for (const shape of shapes) {
    const opacity = Number(shape.attrs.opacity ?? 1);
    if (!Number.isFinite(opacity) || opacity <= 0.002) continue;

    const fillVal = normHex(shape.attrs.fill ?? "black");
    const strokeVal = normHex(shape.attrs.stroke ?? "none");
    const isPaperFill = fillVal === paperL;
    const isInkFill = !isPaperFill && (fillVal === inkL || HEX6_RE.test(fillVal));
    const isPaperStroke = strokeVal === paperL;
    const isInkStroke =
      !isPaperStroke && (strokeVal === inkL || HEX6_RE.test(strokeVal));
    const doFill = isInkFill || isPaperFill;
    const doStroke = isInkStroke || isPaperStroke;
    if (!doFill && !doStroke) continue;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.setTransform(sx, 0, 0, sy, -box.x * sx, -box.y * sy);
    if (shape.transform) {
      const [a, b, c, d, e, f] = shape.transform;
      ctx.transform(a, b, c, d, e, f);
    }

    if (hasCustomColor && (isInkFill || isInkStroke)) {
      colorCtx.save();
      colorCtx.globalAlpha = Math.max(0, Math.min(1, opacity));
      colorCtx.setTransform(sx, 0, 0, sy, -box.x * sx, -box.y * sy);
      if (shape.transform) {
        const [a, b, c, d, e, f] = shape.transform;
        colorCtx.transform(a, b, c, d, e, f);
      }
    }

    const drawGeom = (apply: (p?: Path2D) => void) => {
      if (shape.kind === "path") {
        const d = String(shape.attrs.d ?? "");
        if (!d) return;
        apply(new Path2D(d));
      } else if (shape.kind === "ellipse") {
        const cx = Number(shape.attrs.cx ?? 0);
        const cy = Number(shape.attrs.cy ?? 0);
        const rx = Math.abs(Number(shape.attrs.rx ?? 0));
        const ry = Math.abs(Number(shape.attrs.ry ?? 0));
        if (rx <= 0 || ry <= 0) return;
        const p = new Path2D();
        p.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        apply(p);
      } else if (shape.kind === "rect") {
        const x = Number(shape.attrs.x ?? 0);
        const y = Number(shape.attrs.y ?? 0);
        const w = Number(shape.attrs.width ?? 0);
        const h = Number(shape.attrs.height ?? 0);
        if (w <= 0 || h <= 0) return;
        const p = new Path2D();
        p.rect(x, y, w, h);
        apply(p);
      } else if (shape.kind === "line") {
        const p = new Path2D();
        p.moveTo(Number(shape.attrs.x1 ?? 0), Number(shape.attrs.y1 ?? 0));
        p.lineTo(Number(shape.attrs.x2 ?? 0), Number(shape.attrs.y2 ?? 0));
        apply(p);
      }
    };

    drawGeom((path) => {
      if (!path) return;
      if (doFill) {
        // Ink solid fill -> R=1, G=0, B=1; Paper fill -> R=0, G=1, B=0
        ctx.fillStyle = isInkFill ? "#ff00ff" : "#00ff00";
        ctx.fill(path);
        if (hasCustomColor && isInkFill) {
          colorCtx.fillStyle = fillVal;
          colorCtx.fill(path);
        }
      }
      if (doStroke) {
        const sw = Number(shape.attrs["stroke-width"] ?? 1);
        if (sw > 0) {
          ctx.lineWidth = sw;
          ctx.lineCap =
            (shape.attrs["stroke-linecap"] as CanvasLineCap) || "butt";
          ctx.lineJoin =
            (shape.attrs["stroke-linejoin"] as CanvasLineJoin) || "miter";
          // Ink stroke -> R=1, G=0, B=0 (crisp stroke); Paper stroke -> R=0, G=1, B=0
          ctx.strokeStyle = isInkStroke ? "#ff0000" : "#00ff00";
          ctx.stroke(path);
          if (hasCustomColor && isInkStroke) {
            colorCtx.lineWidth = sw;
            colorCtx.lineCap =
              (shape.attrs["stroke-linecap"] as CanvasLineCap) || "butt";
            colorCtx.lineJoin =
              (shape.attrs["stroke-linejoin"] as CanvasLineJoin) || "miter";
            colorCtx.strokeStyle = strokeVal;
            colorCtx.stroke(path);
          }
        }
      }
    });
    ctx.restore();
    if (hasCustomColor && (isInkFill || isInkStroke)) {
      colorCtx.restore();
    }
  }

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, accTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    maskCanvas,
  );
  gl.generateMipmap(gl.TEXTURE_2D);

  if (hasCustomColor) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, accColorTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      colorCanvas,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  engine.lastMask = {
    shapes,
    box,
    ink: inkL,
    paper: paperL,
    hasCustomColor,
  };
  return { ok: true, hasCustomColor };
}

/** Rasterize body-surface decal attachment shapes onto accColorTex (TEXTURE1) in bodyBox coordinates. */
function uploadSurfaceDecals(
  engine: GlEngine,
  shapes: readonly Shape[],
  box: Box2D,
): boolean {
  if (!shapes.length) return false;
  const { colorCtx: ctx, colorCanvas, gl, accColorTex } = engine;
  const size = MASK_SIZE;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const sx = size / Math.max(1e-3, box.width);
  const sy = size / Math.max(1e-3, box.height);
  let drew = false;

  for (const shape of shapes) {
    const opacity = Number(shape.attrs.opacity ?? 1);
    if (!Number.isFinite(opacity) || opacity <= 0.002) continue;

    const fillVal = normHex(shape.attrs.fill ?? "none");
    const strokeVal = normHex(shape.attrs.stroke ?? "none");
    const doFill = HEX6_RE.test(fillVal);
    const doStroke = HEX6_RE.test(strokeVal);
    if (!doFill && !doStroke) continue;

    let path: Path2D | null = null;
    if (shape.kind === "path") {
      const d = String(shape.attrs.d ?? "");
      if (d) path = new Path2D(d);
    } else if (shape.kind === "ellipse") {
      const cx = Number(shape.attrs.cx ?? 0);
      const cy = Number(shape.attrs.cy ?? 0);
      const rx = Math.abs(Number(shape.attrs.rx ?? 0));
      const ry = Math.abs(Number(shape.attrs.ry ?? 0));
      if (rx > 0 && ry > 0) {
        path = new Path2D();
        path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      }
    } else if (shape.kind === "rect") {
      const x = Number(shape.attrs.x ?? 0);
      const y = Number(shape.attrs.y ?? 0);
      const w = Number(shape.attrs.width ?? 0);
      const h = Number(shape.attrs.height ?? 0);
      if (w > 0 && h > 0) {
        path = new Path2D();
        path.rect(x, y, w, h);
      }
    } else if (shape.kind === "line") {
      path = new Path2D();
      path.moveTo(Number(shape.attrs.x1 ?? 0), Number(shape.attrs.y1 ?? 0));
      path.lineTo(Number(shape.attrs.x2 ?? 0), Number(shape.attrs.y2 ?? 0));
    }
    if (!path) continue;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.setTransform(sx, 0, 0, sy, -box.x * sx, -box.y * sy);
    if (shape.transform) {
      const [a, b, c, d, e, f] = shape.transform;
      ctx.transform(a, b, c, d, e, f);
    }
    if (doFill) {
      ctx.fillStyle = fillVal;
      ctx.fill(path);
      drew = true;
    }
    if (doStroke) {
      const sw = Number(shape.attrs["stroke-width"] ?? 1);
      if (sw > 0) {
        ctx.lineWidth = sw;
        ctx.lineCap =
          (shape.attrs["stroke-linecap"] as CanvasLineCap) || "butt";
        ctx.lineJoin =
          (shape.attrs["stroke-linejoin"] as CanvasLineJoin) || "miter";
        ctx.strokeStyle = strokeVal;
        ctx.stroke(path);
        drew = true;
      }
    }
    ctx.restore();
  }

  if (!drew) return false;
  if (engine.lastMask?.hasCustomColor) engine.lastMask = undefined;
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, accColorTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    colorCanvas,
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  return true;
}

function drawBodyShared(
  surface: SurfaceMaterial,
  viewBox: Box2D,
  pixelWidth: number,
  pixelHeight: number,
  mergedParts?: readonly Shape[],
  shadowShapes?: readonly Shape[],
  shadowBox?: Box2D,
  decalShapes?: readonly Shape[],
): { engine: GlEngine; w: number; h: number } | null {
  const engine = getSharedEngine();
  if (!engine || surface.contour.length < 3 || surface.alpha <= 0.002)
    return null;

  const {
    gl,
    canvas,
    bu: u,
    contourBuf,
    arcLenBuf,
    partBufs,
    partArcBufs,
    partBoundsBuf,
    eyesBuf,
  } = engine;
  const w = Math.max(64, Math.min(1024, Math.round(pixelWidth)));
  const h = Math.max(64, Math.min(1024, Math.round(pixelHeight)));
  ensureSharedBackbuffer(engine, w, h);

  const hasShadow =
    Boolean(shadowShapes?.length && shadowBox) &&
    uploadAccessoryMask(
      engine,
      shadowShapes!,
      shadowBox!,
      surface.color,
      surface.paper,
      false,
    ).ok;

  const hasDecal =
    Boolean(decalShapes?.length) &&
    uploadSurfaceDecals(engine, decalShapes!, viewBox);

  // Pack up to 2 seamless organic body parts (ears/horns)
  let partCount = 0;
  const partLens: [number, number] = [0, 0];
  const partPerims: [number, number] = [1, 1];
  for (const partShape of mergedParts ?? []) {
    if (partCount >= MAX_PARTS) break;
    const pts = extractPartPolygon(partShape, MAX_PART_VERTS);
    if (pts.length < 3) continue;
    const pBuf = partBufs[partCount]!;
    const aBuf = partArcBufs[partCount]!;
    let pMinX = Infinity,
      pMinY = Infinity,
      pMaxX = -Infinity,
      pMaxY = -Infinity;
    let pPerim = 0;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i]!;
      pBuf[i * 2] = pt.x;
      pBuf[i * 2 + 1] = pt.y;
      if (pt.x < pMinX) pMinX = pt.x;
      if (pt.y < pMinY) pMinY = pt.y;
      if (pt.x > pMaxX) pMaxX = pt.x;
      if (pt.y > pMaxY) pMaxY = pt.y;
    }
    for (let i = 0; i < pts.length; i++) {
      aBuf[i] = pPerim;
      const j = (i + 1) % pts.length;
      pPerim += Math.hypot(
        pBuf[j * 2]! - pBuf[i * 2]!,
        pBuf[j * 2 + 1]! - pBuf[i * 2 + 1]!,
      );
    }
    partLens[partCount] = pts.length;
    partPerims[partCount] = Math.max(1, pPerim);
    partBoundsBuf[partCount * 4] = pMinX;
    partBoundsBuf[partCount * 4 + 1] = pMinY;
    partBoundsBuf[partCount * 4 + 2] = pMaxX;
    partBoundsBuf[partCount * 4 + 3] = pMaxY;
    partCount++;
  }

  const n = Math.min(MAX_CONTOUR, surface.contour.length);
  const stride = surface.contour.length / n;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let perimeter = 0;

  for (let i = 0; i < n; i++) {
    const pt = surface.contour[Math.floor(i * stride)]!;
    contourBuf[i * 2] = pt.x;
    contourBuf[i * 2 + 1] = pt.y;
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  for (let i = 0; i < n; i++) {
    arcLenBuf[i] = perimeter;
    const j = (i + 1) % n;
    const dx = contourBuf[j * 2]! - contourBuf[i * 2]!;
    const dy = contourBuf[j * 2 + 1]! - contourBuf[i * 2 + 1]!;
    perimeter += Math.hypot(dx, dy);
  }

  const eyeCount = Math.min(2, surface.eyes.length);
  let ea0 = 0,
    ea1 = 0;
  for (let i = 0; i < eyeCount; i++) {
    const e = surface.eyes[i]!;
    eyesBuf[i * 4] = e.x;
    eyesBuf[i * 4 + 1] = e.y;
    eyesBuf[i * 4 + 2] = e.rx;
    eyesBuf[i * 4 + 3] = e.ry;
    if (i === 0) ea0 = e.alpha;
    else ea1 = e.alpha;
  }

  const [cr, cg, cb] = parseHexRgb(surface.color);
  const [pr, pg, pb] = parseHexRgb(surface.paper);

  const vy = canvas.height - h;
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, vy, w, h);
  gl.viewport(0, vy, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(engine.bodyProgram);
  gl.bindVertexArray(engine.vao);

  gl.uniform4f(u.viewBox, viewBox.x, viewBox.y, viewBox.width, viewBox.height);
  gl.uniform1i(u.count, n);
  gl.uniform2fv(u.contour, contourBuf);
  gl.uniform1fv(u.arcLen, arcLenBuf);
  gl.uniform1f(u.perimeter, Math.max(1, perimeter));
  gl.uniform4f(u.bounds, minX, minY, maxX, maxY);
  gl.uniform2f(u.center, surface.center.x, surface.center.y);
  gl.uniform2f(u.radii, surface.radii.x, surface.radii.y);
  gl.uniform3f(
    u.right,
    surface.basis.right[0],
    surface.basis.right[1],
    surface.basis.right[2],
  );
  gl.uniform3f(
    u.down,
    surface.basis.down[0],
    surface.basis.down[1],
    surface.basis.down[2],
  );
  gl.uniform3f(
    u.forward,
    surface.basis.forward[0],
    surface.basis.forward[1],
    surface.basis.forward[2],
  );
  gl.uniform3f(u.color, cr, cg, cb);
  gl.uniform3f(u.paper, pr, pg, pb);
  gl.uniform1f(u.alpha, surface.alpha);
  gl.uniform1i(u.kind, KIND_INDEX[surface.kind] ?? 0);
  gl.uniform1i(u.hasDecal, hasDecal ? 1 : 0);
  if (hasDecal) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, engine.accColorTex);
    gl.uniform1i(u.decalTex, 1);
  }
  gl.uniform1i(u.eyeCount, eyeCount);
  gl.uniform4fv(u.eyes, eyesBuf);
  gl.uniform2f(u.eyeAlpha, ea0, ea1);
  gl.uniform1i(u.hasShadow, hasShadow ? 1 : 0);
  if (hasShadow && shadowBox) {
    gl.uniform4f(
      u.shadowBox,
      shadowBox.x,
      shadowBox.y,
      shadowBox.width,
      shadowBox.height,
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, engine.accTex);
    gl.uniform1i(u.shadowTex, 0);
  }
  gl.uniform1i(u.partCount, partCount);
  if (partCount > 0) {
    gl.uniform2i(u.partLen, partLens[0], partLens[1]);
    gl.uniform2fv(u.part0, partBufs[0]);
    gl.uniform1fv(u.partArc0, partArcBufs[0]);
    if (partCount > 1) {
      gl.uniform2fv(u.part1, partBufs[1]);
      gl.uniform1fv(u.partArc1, partArcBufs[1]);
    }
    gl.uniform2f(u.partPerim, partPerims[0], partPerims[1]);
    gl.uniform4fv(u.partBounds, partBoundsBuf);
  }
  uploadSurfaceStyleUniforms(gl, u, engine.gradColorsBuf, surface);

  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.SCISSOR_TEST);
  gl.bindVertexArray(null);
  glDrawCount++;
  return { engine, w, h };
}

function drawAccessoriesShared(
  surface: SurfaceMaterial,
  shapes: readonly Shape[],
  box: Box2D,
  pixelWidth: number,
  pixelHeight: number,
): { engine: GlEngine; w: number; h: number } | null {
  const engine = getSharedEngine();
  if (!engine || !shapes.length || surface.alpha <= 0.002) return null;

  const { gl, canvas, au: u } = engine;
  const w = Math.max(64, Math.min(1024, Math.round(pixelWidth)));
  const h = Math.max(64, Math.min(1024, Math.round(pixelHeight)));
  ensureSharedBackbuffer(engine, w, h);

  const uploaded = uploadAccessoryMask(
    engine,
    shapes,
    box,
    surface.color,
    surface.paper,
    true,
  );
  if (!uploaded.ok) return null;

  const [cr, cg, cb] = parseHexRgb(surface.color);
  const [pr, pg, pb] = parseHexRgb(surface.paper);

  const vy = canvas.height - h;
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, vy, w, h);
  gl.viewport(0, vy, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(engine.accProgram);
  gl.bindVertexArray(engine.vao);

  gl.uniform4f(u.box, box.x, box.y, box.width, box.height);
  gl.uniform2f(u.center, surface.center.x, surface.center.y);
  gl.uniform2f(u.radii, surface.radii.x, surface.radii.y);
  gl.uniform3f(
    u.right,
    surface.basis.right[0],
    surface.basis.right[1],
    surface.basis.right[2],
  );
  gl.uniform3f(
    u.down,
    surface.basis.down[0],
    surface.basis.down[1],
    surface.basis.down[2],
  );
  gl.uniform3f(
    u.forward,
    surface.basis.forward[0],
    surface.basis.forward[1],
    surface.basis.forward[2],
  );
  gl.uniform3f(u.color, cr, cg, cb);
  gl.uniform3f(u.paper, pr, pg, pb);
  gl.uniform1f(u.alpha, surface.alpha);
  gl.uniform1i(u.kind, KIND_INDEX[surface.kind] ?? 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, engine.accTex);
  gl.uniform1i(u.accTex, 0);
  gl.uniform1i(u.hasColorTex, uploaded.hasCustomColor ? 1 : 0);
  if (uploaded.hasCustomColor) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, engine.accColorTex);
    gl.uniform1i(u.accColorTex, 1);
  }
  gl.uniform1f(u.texSize, MASK_SIZE);
  uploadSurfaceStyleUniforms(gl, u, engine.gradColorsBuf, surface);

  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.SCISSOR_TEST);
  gl.bindVertexArray(null);
  glDrawCount++;
  return { engine, w, h };
}

function exportSubRegionToDataUrl(
  engine: GlEngine,
  w: number,
  h: number,
): string | null {
  try {
    if (
      engine.canvas.width === w &&
      engine.canvas.height === h &&
      "toDataURL" in engine.canvas &&
      typeof engine.canvas.toDataURL === "function"
    ) {
      return engine.canvas.toDataURL("image/png");
    }
    if (!exportScratchCanvas && typeof document !== "undefined") {
      exportScratchCanvas = document.createElement("canvas");
      exportScratchCtx = exportScratchCanvas.getContext("2d");
    }
    if (!exportScratchCanvas || !exportScratchCtx) return null;
    if (exportScratchCanvas.width !== w || exportScratchCanvas.height !== h) {
      exportScratchCanvas.width = w;
      exportScratchCanvas.height = h;
    }
    exportScratchCtx.clearRect(0, 0, w, h);
    exportScratchCtx.drawImage(engine.canvas, 0, 0, w, h, 0, 0, w, h);
    return exportScratchCanvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/** Render a declarative body SurfaceMaterial onto a target 2D HTMLCanvasElement or OffscreenCanvas via the shared WebGL2 pool. */
export function renderSurfaceToCanvas(
  target: GlSurfaceCanvas,
  surface: SurfaceMaterial,
  viewBox: Box2D,
  mergedParts?: readonly Shape[],
  shadowShapes?: readonly Shape[],
  shadowBox?: Box2D,
  decalShapes?: readonly Shape[],
): boolean {
  const res = drawBodyShared(
    surface,
    viewBox,
    target.width,
    target.height,
    mergedParts,
    shadowShapes,
    shadowBox,
    decalShapes,
  );
  if (!res) return false;
  const ctx = getTarget2dCtx(target);
  if (!ctx) return false;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(
    res.engine.canvas,
    0,
    0,
    res.w,
    res.h,
    0,
    0,
    target.width,
    target.height,
  );
  return true;
}

/** Render accessory shapes in the matching GPU material shader onto a target 2D HTMLCanvasElement or OffscreenCanvas. */
export function renderAccessoriesToCanvas(
  target: GlSurfaceCanvas,
  surface: SurfaceMaterial,
  shapes: readonly Shape[],
  box: Box2D,
): boolean {
  const res = drawAccessoriesShared(
    surface,
    shapes,
    box,
    target.width,
    target.height,
  );
  if (!res) return false;
  const ctx = getTarget2dCtx(target);
  if (!ctx) return false;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(
    res.engine.canvas,
    0,
    0,
    res.w,
    res.h,
    0,
    0,
    target.width,
    target.height,
  );
  return true;
}

/** Render a declarative body SurfaceMaterial into a newly allocated OffscreenCanvas (works in DOM-free Web Workers). */
export function renderSurfaceToOffscreen(
  surface: SurfaceMaterial,
  viewBox: Box2D,
  width = 512,
  height = 512,
  mergedParts?: readonly Shape[],
  shadowShapes?: readonly Shape[],
  shadowBox?: Box2D,
  decalShapes?: readonly Shape[],
): OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== "function") return null;
  const target = new OffscreenCanvas(
    Math.max(64, Math.min(1024, Math.round(width))),
    Math.max(64, Math.min(1024, Math.round(height))),
  );
  const ok = renderSurfaceToCanvas(
    target,
    surface,
    viewBox,
    mergedParts,
    shadowShapes,
    shadowBox,
    decalShapes,
  );
  return ok ? target : null;
}

/** Render a crisp standalone PNG data URL of the GPU body surface (for static SVG export). */
export function renderSurfaceToDataUrl(
  surface: SurfaceMaterial,
  viewBox: Box2D,
  size = 896,
  mergedParts?: readonly Shape[],
  shadowShapes?: readonly Shape[],
  shadowBox?: Box2D,
  decalShapes?: readonly Shape[],
): string | null {
  const aspect = viewBox.width / Math.max(1e-3, viewBox.height);
  const w = aspect >= 1 ? size : Math.round(size * aspect);
  const h = aspect >= 1 ? Math.round(size / aspect) : size;
  const res = drawBodyShared(
    surface,
    viewBox,
    w,
    h,
    mergedParts,
    shadowShapes,
    shadowBox,
    decalShapes,
  );
  if (!res) return null;
  return exportSubRegionToDataUrl(res.engine, res.w, res.h);
}

/** Render a crisp standalone PNG data URL of GPU-shaded accessories (for static SVG export). */
export function renderAccessoriesToDataUrl(
  surface: SurfaceMaterial,
  shapes: readonly Shape[],
  box: Box2D,
  size = 896,
): string | null {
  const aspect = box.width / Math.max(1e-3, box.height);
  const w = aspect >= 1 ? size : Math.round(size * aspect);
  const h = aspect >= 1 ? Math.round(size / aspect) : size;
  const res = drawAccessoriesShared(surface, shapes, box, w, h);
  if (!res) return null;
  return exportSubRegionToDataUrl(res.engine, res.w, res.h);
}
