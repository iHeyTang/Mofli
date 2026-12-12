import {
  defineDeclarativeAttachment,
  type Attachment,
  type DeclarativeAttachmentData,
} from "@mofli/core";

/**
 * Pure-JSON custom eyes showcase pack built on Mofli's `face.eyes` protocol.
 * Zero executable code: demonstrates clipTo sclera masking, curtain blinking (`autoBlink: "clip"`),
 * uniform directional speculars (`mirrorX: false`), cozy handmade plush buttons,
 * plump starry eyes, contoured OLED cyber visor, and expressive multi-mood kaomoji line eyes.
 */

export const eyesSparkleData: DeclarativeAttachmentData = {
  version: 1,
  id: "eyes-sparkle",
  name: "Sparkle Eyes",
  mount: "face.eyes",
  slot: "face.eyes",
  defaultColor: "#6ca6ff",
  replacesEyes: true,
  eyeRig: {
    autoBlink: "clip",
    autoScale: true,
    autoTilt: true,
    pupilRange: [0.036, 0.028],
  },
  parameters: {
    size: { min: 0.72, max: 1.35, default: 1 },
  },
  scaleParameter: "size",
  scene: {
    version: 1,
    nodes: [
      // Plump Kirby / Chiikawa kawaii vertical jellybean eye (NO white sclera ring, NO harsh mascara lash!)
      {
        id: "sclera",
        member: "both",
        role: "open",
        geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.148, ry: 0.194 },
        gradient: {
          kind: "linear",
          angle: 90,
          stops: [
            { offset: 0, color: "#191c2e" },
            { offset: 0.56, color: "#222742" },
            { offset: 1, color: "accent" },
          ],
        },
        attrs: {
          fill: "#1b1f33",
          stroke: "paper",
          "stroke-width": 0.017,
        },
      },
      // Soft glowing lower jewel pool (customizable via accent color — moves gently with gaze!)
      {
        id: "iris",
        member: "both",
        role: "pupil",
        clipTo: "sclera",
        geometry: { kind: "ellipse", cx: 0, cy: 0.086, rx: 0.128, ry: 0.112 },
        gradient: {
          kind: "radial",
          center: [0.5, 0.62],
          radius: 0.68,
          stops: [
            { offset: 0, color: "#ffffff", opacity: 0.36 },
            { offset: 0.45, color: "accent", opacity: 0.92 },
            { offset: 1, color: "accent", opacity: 0 },
          ],
        },
        attrs: { fill: "accent", opacity: 0.9 },
      },
      // Delicate translucent watery bounce crescent at the bottom edge
      {
        id: "iris-glow",
        member: "both",
        role: "pupil",
        clipTo: "sclera",
        geometry: {
          kind: "path",
          d: "M -0.092 0.108 C -0.048 0.172 0.048 0.172 0.092 0.108 C 0.04 0.142 -0.04 0.142 -0.092 0.108 Z",
        },
        attrs: { fill: "#ffffff", opacity: 0.72 },
      },
      // Big juicy top-left glossy pearl catchlight (uniform top-left light via mirrorX: false)
      {
        id: "shine-main",
        member: "both",
        mirrorX: false,
        role: "pupil",
        clipTo: "sclera",
        geometry: { kind: "ellipse", cx: -0.044, cy: -0.068, rx: 0.046, ry: 0.06 },
        attrs: { fill: "#ffffff" },
      },
      // Sweet tiny secondary pinprick pearl on the left rim
      {
        id: "shine-dot",
        member: "both",
        mirrorX: false,
        role: "pupil",
        clipTo: "sclera",
        geometry: { kind: "ellipse", cx: -0.066, cy: 0.016, rx: 0.016, ry: 0.016 },
        attrs: { fill: "#ffffff", opacity: 0.9 },
      },
      // Crisp cute 4-point twinkling star in lower-right (true "starlight" charm!)
      {
        id: "shine-star",
        member: "both",
        mirrorX: false,
        role: "pupil",
        clipTo: "sclera",
        geometry: {
          kind: "path",
          d: "M 0.046 0.032 Q 0.056 0.06 0.084 0.07 Q 0.056 0.08 0.046 0.108 Q 0.036 0.08 0.008 0.07 Q 0.036 0.06 0.046 0.032 Z",
        },
        attrs: { fill: "#ffffff", opacity: 0.96 },
      },
      {
        id: "closed-lid",
        member: "both",
        role: "closed",
        geometry: {
          kind: "path",
          d: "M -0.14 -0.005 Q 0 0.09 0.14 -0.002",
        },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.046,
          "stroke-linecap": "round",
        },
      },
      {
        id: "smile-arc",
        member: "both",
        role: "smile",
        geometry: {
          kind: "path",
          d: "M -0.145 0.048 Q 0 -0.112 0.145 0.048",
        },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.05,
          "stroke-linecap": "round",
        },
      },
      {
        id: "heart-eye",
        member: "both",
        role: "heart",
        geometry: {
          kind: "path",
          d: "M 0 0.152 C -0.172 0.048 -0.202 -0.108 -0.095 -0.156 C -0.02 -0.19 0 -0.1 0 -0.076 C 0 -0.1 0.02 -0.19 0.095 -0.156 C 0.202 -0.108 0.172 0.048 0 0.152 Z",
        },
        attrs: {
          fill: "#fb7185",
          stroke: "#ffffff",
          "stroke-width": 0.016,
          "stroke-linejoin": "round",
        },
      },
      {
        id: "heart-shine",
        member: "both",
        mirrorX: false,
        role: "heart",
        geometry: { kind: "ellipse", cx: -0.064, cy: -0.07, rx: 0.03, ry: 0.024 },
        attrs: { fill: "#ffffff", opacity: 0.92 },
      },
    ],
  },
};

export const eyesCatData: DeclarativeAttachmentData = {
  version: 1,
  id: "eyes-cat",
  name: "Cat Slit Eyes",
  mount: "face.eyes",
  slot: "face.eyes",
  defaultColor: "#f7c244",
  replacesEyes: true,
  eyeRig: {
    autoBlink: "clip",
    autoScale: true,
    autoTilt: true,
    pupilRange: [0.046, 0.03],
  },
  parameters: {
    size: { min: 0.72, max: 1.35, default: 1 },
  },
  scaleParameter: "size",
  scene: {
    version: 1,
    nodes: [
      // Plump, soft baby-kitten oval orb (gentle, curious & adorable — ZERO harsh eyeliner or stray ticks!)
      {
        id: "socket",
        member: "both",
        role: "open",
        geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.154, ry: 0.178 },
        gradient: {
          kind: "linear",
          angle: 90,
          stops: [
            { offset: 0, color: "#d99220" },
            { offset: 0.42, color: "accent" },
            { offset: 1, color: "#fff5cc" },
          ],
        },
        attrs: {
          fill: "accent",
          stroke: "paper",
          "stroke-width": 0.014,
        },
      },
      // Whisper-soft upper depth tint so the kitten orb reads like a warm glass marble
      {
        id: "amber-depth",
        member: "both",
        role: "open",
        clipTo: "socket",
        geometry: { kind: "ellipse", cx: 0, cy: -0.125, rx: 0.19, ry: 0.105 },
        attrs: { fill: "#5c2d0c", opacity: 0.2 },
      },
      // Soft creamy lower bounce-light arc
      {
        id: "amber-glow",
        member: "both",
        role: "open",
        clipTo: "socket",
        geometry: {
          kind: "path",
          d: "M -0.108 0.072 C -0.048 0.156 0.048 0.156 0.108 0.072 C 0.048 0.116 -0.048 0.116 -0.108 0.072 Z",
        },
        attrs: { fill: "#fffef5", opacity: 0.78 },
      },
      // Plump, gently-tapered baby-kitten vertical pupil (distinctly feline yet soft & sweet!)
      {
        id: "slit",
        member: "both",
        role: "pupil",
        clipTo: "socket",
        geometry: {
          kind: "path",
          d: "M 0 -0.132 C 0.078 -0.078 0.078 0.078 0 0.132 C -0.078 0.078 -0.078 -0.078 0 -0.132 Z",
        },
        attrs: { fill: "#1a1b24" },
      },
      // Big juicy round top-left pearl catchlight overlapping pupil edge
      {
        id: "glint",
        member: "both",
        mirrorX: false,
        role: "pupil",
        clipTo: "socket",
        geometry: { kind: "ellipse", cx: -0.046, cy: -0.056, rx: 0.044, ry: 0.05 },
        attrs: { fill: "#ffffff" },
      },
      // Cute tiny lower-right companion sparkle pearl
      {
        id: "glint-sub",
        member: "both",
        mirrorX: false,
        role: "pupil",
        clipTo: "socket",
        geometry: { kind: "ellipse", cx: 0.05, cy: 0.062, rx: 0.02, ry: 0.02 },
        attrs: { fill: "#ffffff", opacity: 0.94 },
      },
      {
        id: "cat-closed",
        member: "both",
        role: "closed",
        geometry: { kind: "path", d: "M -0.15 -0.005 Q 0 0.082 0.15 -0.002" },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.044,
          "stroke-linecap": "round",
        },
      },
      {
        id: "cat-smile",
        member: "both",
        role: "smile",
        geometry: { kind: "path", d: "M -0.152 0.048 Q 0 -0.114 0.152 0.048" },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.048,
          "stroke-linecap": "round",
        },
      },
      {
        id: "cat-heart",
        member: "both",
        role: "heart",
        geometry: {
          kind: "path",
          d: "M 0 0.152 C -0.172 0.048 -0.202 -0.108 -0.095 -0.156 C -0.02 -0.19 0 -0.1 0 -0.076 C 0 -0.1 0.02 -0.19 0.095 -0.156 C 0.202 -0.108 0.172 0.048 0 0.152 Z",
        },
        attrs: {
          fill: "#fb7185",
          stroke: "#ffffff",
          "stroke-width": 0.016,
          "stroke-linejoin": "round",
        },
      },
      {
        id: "cat-heart-shine",
        member: "both",
        mirrorX: false,
        role: "heart",
        geometry: { kind: "ellipse", cx: -0.064, cy: -0.07, rx: 0.03, ry: 0.024 },
        attrs: { fill: "#ffffff", opacity: 0.92 },
      },
    ],
  },
};

export const eyesButtonData: DeclarativeAttachmentData = {
  version: 1,
  id: "eyes-button",
  name: "Plush Button Eyes",
  mount: "face.eyes",
  slot: "face.eyes",
  defaultColor: "paper",
  replacesEyes: true,
  eyeRig: {
    autoBlink: "squash",
    autoScale: true,
    autoTilt: false,
  },
  parameters: {
    size: { min: 0.72, max: 1.35, default: 1 },
  },
  scaleParameter: "size",
  scene: {
    version: 1,
    nodes: [
      // Generous, plump handmade craft button silhouette (preserves `disc` + `accent` contract)
      {
        id: "disc",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.186, ry: 0.186 },
        attrs: {
          fill: "accent",
          stroke: "body",
          "stroke-width": 0.018,
        },
      },
      // Recessed molded inner dish giving authentic raised craft-button lip depth
      {
        id: "dish",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: 0, cy: 0.004, rx: 0.132, ry: 0.132 },
        attrs: {
          fill: "body",
          opacity: 0.13,
        },
      },
      // Crisp fine beveled inner rim groove
      {
        id: "rim",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.134, ry: 0.134 },
        attrs: {
          fill: "none",
          stroke: "body",
          "stroke-width": 0.014,
          opacity: 0.36,
        },
      },
      // 4 crisp, cleanly spaced buttonholes (unmistakably a cozy handmade sewing button!)
      {
        id: "hole-tl",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: -0.052, cy: -0.048, rx: 0.025, ry: 0.025 },
        attrs: { fill: "body", opacity: 0.92 },
      },
      {
        id: "hole-tr",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: 0.052, cy: -0.048, rx: 0.025, ry: 0.025 },
        attrs: { fill: "body", opacity: 0.92 },
      },
      {
        id: "hole-bl",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: -0.052, cy: 0.048, rx: 0.025, ry: 0.025 },
        attrs: { fill: "body", opacity: 0.92 },
      },
      {
        id: "hole-br",
        member: "both",
        role: "always",
        geometry: { kind: "ellipse", cx: 0.052, cy: 0.048, rx: 0.025, ry: 0.025 },
        attrs: { fill: "body", opacity: 0.92 },
      },
      // Two fine, straight, tidy parallel thread stitches (slim enough that all 4 round eyelets shine clearly!)
      {
        id: "stitch-1",
        member: "both",
        role: "always",
        geometry: {
          kind: "polyline",
          points: [
            [-0.052, -0.048, 0],
            [0.052, -0.048, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "body",
          "stroke-width": 0.015,
          "stroke-linecap": "round",
          opacity: 0.85,
        },
      },
      {
        id: "stitch-2",
        member: "both",
        role: "always",
        geometry: {
          kind: "polyline",
          points: [
            [-0.052, 0.048, 0],
            [0.052, 0.048, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "body",
          "stroke-width": 0.015,
          "stroke-linecap": "round",
          opacity: 0.85,
        },
      },
      // Soft glossy resin sheen arc along the upper-left beveled rim
      {
        id: "glint",
        member: "both",
        mirrorX: false,
        role: "always",
        geometry: {
          kind: "path",
          d: "M -0.14 -0.072 Q -0.114 -0.135 -0.048 -0.15",
        },
        attrs: {
          fill: "none",
          stroke: "#ffffff",
          "stroke-width": 0.024,
          "stroke-linecap": "round",
          opacity: 0.56,
        },
      },
    ],
  },
};

export const eyesStarData: DeclarativeAttachmentData = {
  version: 1,
  id: "eyes-star",
  name: "Starlight Eyes",
  mount: "face.eyes",
  slot: "face.eyes",
  defaultColor: "#f7b529",
  replacesEyes: true,
  eyeRig: {
    autoBlink: "squash",
    autoScale: true,
    autoTilt: true,
  },
  parameters: {
    size: { min: 0.72, max: 1.35, default: 1 },
  },
  scaleParameter: "size",
  scene: {
    version: 1,
    variables: {
      twinkle: {
        op: "clamp",
        args: [
          {
            op: "add",
            args: [
              0.74,
              {
                op: "mul",
                args: [
                  0.24,
                  { op: "sin", args: [{ op: "mul", args: [{ time: true }, 4.2] }] },
                ],
              },
              { op: "mul", args: [{ signal: "audio.level" }, 0.24] },
            ],
          },
          0.35,
          1,
        ],
      },
      pulse: {
        op: "add",
        args: [
          1,
          {
            op: "mul",
            args: [
              0.075,
              { op: "sin", args: [{ op: "mul", args: [{ time: true }, 3.4] }] },
            ],
          },
          { op: "mul", args: [{ signal: "audio.level" }, 0.14] },
        ],
      },
    },
    nodes: [
      // Plump, soft-pointed kawaii 4-point candy star (clean crisp tips + chubby waist + caramel-ink enamel contour!)
      {
        id: "star-outer",
        member: "both",
        role: "open",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M 0 -0.214 C 0.018 -0.214 0.052 -0.078 0.07 -0.064 C 0.088 -0.05 0.194 -0.016 0.194 0 C 0.194 0.016 0.088 0.05 0.07 0.064 C 0.052 0.078 0.018 0.214 0 0.214 C -0.018 0.214 -0.052 0.078 -0.07 0.064 C -0.088 0.05 -0.194 0.016 -0.194 0 C -0.194 -0.016 -0.088 -0.05 -0.07 -0.064 C -0.052 -0.078 -0.018 -0.214 0 -0.214 Z",
        },
        attrs: {
          fill: "accent",
          stroke: "#2d2116",
          "stroke-width": 0.019,
          "stroke-linejoin": "round",
        },
      },
      // Warm luminous inner star heart (keeps rich golden glow without hollowing the star)
      {
        id: "star-core",
        member: "both",
        role: "open",
        geometry: {
          kind: "path",
          d: "M 0 -0.095 C 0.01 -0.095 0.025 -0.034 0.034 -0.027 C 0.042 -0.021 0.088 -0.008 0.088 0 C 0.088 0.008 0.042 0.021 0.034 0.027 C 0.025 0.034 0.01 0.095 0 0.095 C -0.01 0.095 -0.025 0.034 -0.034 0.027 C -0.042 0.021 -0.088 0.008 -0.088 0 C -0.088 -0.008 -0.042 -0.021 -0.034 -0.027 C -0.025 -0.034 -0.01 -0.095 0 -0.095 Z",
        },
        attrs: { fill: "#fffbeb", opacity: 0.9 },
      },
      // Glossy top-left gem pearl highlight
      {
        id: "star-glint",
        member: "both",
        mirrorX: false,
        role: "open",
        geometry: { kind: "ellipse", cx: -0.04, cy: -0.046, rx: 0.025, ry: 0.025 },
        attrs: { fill: "#ffffff", opacity: 0.96 },
      },
      // Orbiting companion mini-star sparkle with clean breathing space (pulsed by `twinkle`)
      {
        id: "twinkle-dot",
        member: "both",
        mirrorX: false,
        role: "open",
        geometry: {
          kind: "path",
          d: "M 0.178 -0.205 Q 0.186 -0.17 0.214 -0.163 Q 0.186 -0.156 0.178 -0.121 Q 0.17 -0.156 0.142 -0.163 Q 0.17 -0.17 0.178 -0.205 Z",
        },
        attrs: {
          fill: "accent",
          stroke: "#2d2116",
          "stroke-width": 0.01,
          "stroke-linejoin": "round",
          opacity: 0.9,
        },
      },
      // Tiny opposite-corner sparkle bead
      {
        id: "twinkle-bead",
        member: "both",
        mirrorX: false,
        role: "open",
        geometry: { kind: "ellipse", cx: -0.155, cy: 0.145, rx: 0.022, ry: 0.022 },
        attrs: {
          fill: "accent",
          stroke: "#2d2116",
          "stroke-width": 0.009,
          opacity: 0.85,
        },
      },
      {
        id: "star-smile",
        member: "both",
        role: "smile",
        geometry: { kind: "path", d: "M -0.155 0.048 Q 0 -0.118 0.155 0.048" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.05,
          "stroke-linecap": "round",
        },
      },
      {
        id: "star-closed",
        member: "both",
        role: "closed",
        geometry: { kind: "path", d: "M -0.145 -0.005 Q 0 0.075 0.145 -0.005" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.044,
          "stroke-linecap": "round",
        },
      },
      {
        id: "star-heart",
        member: "both",
        role: "heart",
        geometry: {
          kind: "path",
          d: "M 0 0.155 C -0.175 0.05 -0.205 -0.108 -0.098 -0.158 C -0.022 -0.192 0 -0.102 0 -0.078 C 0 -0.102 0.022 -0.192 0.098 -0.158 C 0.205 -0.108 0.175 0.05 0 0.155 Z",
        },
        attrs: {
          fill: "#fb7185",
          stroke: "#2d2116",
          "stroke-width": 0.016,
          "stroke-linejoin": "round",
        },
      },
      {
        id: "star-heart-spark",
        member: "both",
        mirrorX: false,
        role: "heart",
        geometry: {
          kind: "path",
          d: "M -0.065 -0.098 Q -0.058 -0.07 -0.036 -0.064 Q -0.058 -0.058 -0.065 -0.03 Q -0.072 -0.058 -0.094 -0.064 Q -0.072 -0.07 -0.065 -0.098 Z",
        },
        attrs: { fill: "#ffffff", opacity: 0.95 },
      },
    ],
    channels: [
      { path: ["nodes", 0, "localTransform", 0], value: { variable: "pulse" } },
      { path: ["nodes", 0, "localTransform", 3], value: { variable: "pulse" } },
      { path: ["nodes", 3, "attrs", "opacity"], value: { variable: "twinkle" } },
      { path: ["nodes", 4, "attrs", "opacity"], value: { variable: "twinkle" } },
    ],
  },
};

export const eyesVisorData: DeclarativeAttachmentData = {
  version: 1,
  id: "eyes-visor",
  name: "Cyber LED Visor",
  mount: "face.eyes",
  slot: "face.eyes",
  defaultColor: "#38d9ff",
  replacesEyes: true,
  eyeRig: {
    autoBlink: "none",
    autoScale: false,
    autoTilt: false,
  },
  parameters: {
    size: { min: 0.78, max: 1.25, default: 1 },
  },
  scaleParameter: "size",
  scene: {
    version: 1,
    variables: {
      blinkY: {
        op: "clamp",
        args: [{ signal: "eye.open" }, 0.12, 1.25],
      },
      gazeX: {
        op: "mul",
        args: [{ signal: "eye.lookX" }, 0.06],
      },
      gazeY: {
        op: "mul",
        args: [{ signal: "eye.lookY" }, 0.032],
      },
      scanY: {
        op: "mul",
        args: [{ op: "sin", args: [{ op: "mul", args: [{ time: true }, 2.0] }] }, 0.145],
      },
      eqScale: {
        op: "clamp",
        args: [
          {
            op: "add",
            args: [
              0.25,
              { op: "mul", args: [{ signal: "audio.level" }, 1.1] },
              { op: "mul", args: [{ signal: "input.typing" }, 0.85] },
              {
                op: "mul",
                args: [
                  0.14,
                  { op: "abs", args: [{ op: "sin", args: [{ op: "mul", args: [{ time: true }, 5.5] }] }] },
                ],
              },
            ],
          },
          0.2,
          1.35,
        ],
      },
    },
    nodes: [
      // 0: Sleek, wide ergonomic EVE / Astro-Bot contoured goggle-visor housing
      {
        id: "bezel",
        curveZ: -0.32,
        geometry: {
          kind: "path",
          d: "M -0.36 -0.22 C -0.14 -0.238 0.14 -0.238 0.36 -0.22 C 0.56 -0.205 0.615 -0.105 0.615 0.005 C 0.615 0.125 0.545 0.212 0.34 0.216 C 0.14 0.22 0.08 0.192 0 0.192 C -0.08 0.192 -0.14 0.22 -0.34 0.216 C -0.545 0.212 -0.615 0.125 -0.615 0.005 C -0.615 -0.105 -0.56 -0.205 -0.36 -0.22 Z",
        },
        attrs: {
          fill: "#161d2d",
          stroke: "#5b6b82",
          "stroke-width": 0.019,
        },
      },
      // 1: Glossy midnight OLED screen inset (clipTo target)
      {
        id: "screen",
        curveZ: -0.32,
        geometry: {
          kind: "path",
          d: "M -0.34 -0.185 C -0.13 -0.2 0.13 -0.2 0.34 -0.185 C 0.515 -0.172 0.57 -0.088 0.57 0.005 C 0.57 0.105 0.505 0.178 0.325 0.182 C 0.13 0.185 0.075 0.162 0 0.162 C -0.075 0.162 -0.13 0.185 -0.325 0.182 C -0.505 0.178 -0.57 0.105 -0.57 0.005 C -0.57 -0.088 -0.515 -0.172 -0.34 -0.185 Z",
        },
        attrs: { fill: "#070b14" },
      },
      // 2: Animated soft OLED scan shimmer
      {
        id: "scanline",
        curveZ: -0.32,
        clipTo: "screen",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "rect", x: -0.6, y: -0.018, width: 1.2, height: 0.036 },
        attrs: { fill: "accent", opacity: 0.08 },
      },
      // 3: Clean curved diagonal glass reflection sweep
      {
        id: "glare",
        curveZ: -0.32,
        clipTo: "screen",
        geometry: {
          kind: "polygon",
          points: [
            [-0.5, -0.21, 0],
            [-0.24, -0.21, 0],
            [-0.38, 0.21, 0],
            [-0.59, 0.21, 0],
          ],
        },
        attrs: { fill: "#ffffff", opacity: 0.085 },
      },
      // 4: Fine secondary specular glass streak
      {
        id: "glare-thin",
        curveZ: -0.32,
        clipTo: "screen",
        geometry: {
          kind: "polygon",
          points: [
            [-0.17, -0.21, 0],
            [-0.1, -0.21, 0],
            [-0.24, 0.21, 0],
            [-0.31, 0.21, 0],
          ],
        },
        attrs: { fill: "#ffffff", opacity: 0.05 },
      },
      // 5: Ambient glow halo behind left OLED eye
      {
        id: "led-glow-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["neutral", "focused", "suspicious", "bored"],
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "rect", x: -0.355, y: -0.132, width: 0.21, height: 0.248, rx: 0.105 },
        attrs: { fill: "accent", opacity: 0.22 },
      },
      // 6: Ambient glow halo behind right OLED eye
      {
        id: "led-glow-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["neutral", "focused", "suspicious", "bored"],
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "rect", x: 0.145, y: -0.132, width: 0.21, height: 0.248, rx: 0.105 },
        attrs: { fill: "accent", opacity: 0.22 },
      },
      // 7: Plump glowing left OLED pill eye (blink + gaze tracked!)
      {
        id: "led-left",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["neutral", "focused", "suspicious", "bored"],
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "rect", x: -0.322, y: -0.102, width: 0.144, height: 0.192, rx: 0.072 },
        attrs: { fill: "accent" },
      },
      // 8: Plump glowing right OLED pill eye
      {
        id: "led-right",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["neutral", "focused", "suspicious", "bored"],
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "rect", x: 0.178, y: -0.102, width: 0.144, height: 0.192, rx: 0.072 },
        attrs: { fill: "accent" },
      },
      // 9: Luminous inner highlight on left OLED eye
      {
        id: "led-hi-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["neutral", "focused", "suspicious", "bored"],
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: -0.275, cy: -0.048, rx: 0.026, ry: 0.032 },
        attrs: { fill: "#ffffff", opacity: 0.6 },
      },
      // 10: Luminous inner highlight on right OLED eye
      {
        id: "led-hi-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["neutral", "focused", "suspicious", "bored"],
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: 0.225, cy: -0.048, rx: 0.026, ry: 0.032 },
        attrs: { fill: "#ffffff", opacity: 0.6 },
      },
      // 11-14: Happy LED ^ ^ with soft OLED bloom halo
      {
        id: "led-happy-glow-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["happy"],
        geometry: { kind: "path", d: "M -0.365 0.038 Q -0.25 -0.125 -0.135 0.038" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.105, "stroke-linecap": "round", opacity: 0.2 },
      },
      {
        id: "led-happy-glow-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["happy"],
        geometry: { kind: "path", d: "M 0.135 0.038 Q 0.25 -0.125 0.365 0.038" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.105, "stroke-linecap": "round", opacity: 0.2 },
      },
      {
        id: "led-happy-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["happy"],
        geometry: { kind: "path", d: "M -0.365 0.038 Q -0.25 -0.125 -0.135 0.038" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.052, "stroke-linecap": "round" },
      },
      {
        id: "led-happy-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["happy"],
        geometry: { kind: "path", d: "M 0.135 0.038 Q 0.25 -0.125 0.365 0.038" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.052, "stroke-linecap": "round" },
      },
      // 15-18: Angry LED > < with soft coral OLED bloom (preserves stroke="#fb7185" & led-angry-l/r IDs)
      {
        id: "led-angry-glow-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["angry"],
        geometry: {
          kind: "polyline",
          points: [
            [-0.345, -0.082, 0],
            [-0.165, 0, 0],
            [-0.345, 0.082, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "#fb7185",
          "stroke-width": 0.1,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          opacity: 0.22,
        },
      },
      {
        id: "led-angry-glow-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["angry"],
        geometry: {
          kind: "polyline",
          points: [
            [0.345, -0.082, 0],
            [0.165, 0, 0],
            [0.345, 0.082, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "#fb7185",
          "stroke-width": 0.1,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          opacity: 0.22,
        },
      },
      {
        id: "led-angry-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["angry"],
        geometry: {
          kind: "polyline",
          points: [
            [-0.345, -0.082, 0],
            [-0.165, 0, 0],
            [-0.345, 0.082, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "#fb7185",
          "stroke-width": 0.05,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
      },
      {
        id: "led-angry-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["angry"],
        geometry: {
          kind: "polyline",
          points: [
            [0.345, -0.082, 0],
            [0.165, 0, 0],
            [0.345, 0.082, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "#fb7185",
          "stroke-width": 0.05,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
      },
      // 19-20: Sad / Shy LED u u
      {
        id: "led-sad-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["sad", "shy"],
        geometry: { kind: "path", d: "M -0.35 -0.032 Q -0.25 0.095 -0.15 -0.032" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.048, "stroke-linecap": "round" },
      },
      {
        id: "led-sad-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["sad", "shy"],
        geometry: { kind: "path", d: "M 0.15 -0.032 Q 0.25 0.095 0.35 -0.032" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.048, "stroke-linecap": "round" },
      },
      // 21-22: Surprised LED O O
      {
        id: "led-surp-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["surprised"],
        geometry: { kind: "ellipse", cx: -0.25, cy: -0.005, rx: 0.092, ry: 0.105 },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.046 },
      },
      {
        id: "led-surp-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["surprised"],
        geometry: { kind: "ellipse", cx: 0.25, cy: -0.005, rx: 0.092, ry: 0.105 },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.046 },
      },
      // 23-26: Love LED ♥ ♥ with soft pink OLED bloom halo
      {
        id: "led-love-glow-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["love"],
        geometry: { kind: "ellipse", cx: -0.25, cy: -0.008, rx: 0.135, ry: 0.125 },
        attrs: { fill: "#fb7185", opacity: 0.22 },
      },
      {
        id: "led-love-glow-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["love"],
        geometry: { kind: "ellipse", cx: 0.25, cy: -0.008, rx: 0.135, ry: 0.125 },
        attrs: { fill: "#fb7185", opacity: 0.22 },
      },
      {
        id: "led-love-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["love"],
        geometry: {
          kind: "path",
          d: "M -0.25 0.108 C -0.375 0.025 -0.388 -0.092 -0.304 -0.116 C -0.256 -0.128 -0.25 -0.068 -0.25 -0.056 C -0.25 -0.068 -0.244 -0.128 -0.196 -0.116 C -0.112 -0.092 -0.125 0.025 -0.25 0.108 Z",
        },
        attrs: { fill: "#fb7185" },
      },
      {
        id: "led-love-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["love"],
        geometry: {
          kind: "path",
          d: "M 0.25 0.108 C 0.125 0.025 0.112 -0.092 0.196 -0.116 C 0.244 -0.128 0.25 -0.068 0.25 -0.056 C 0.25 -0.068 0.256 -0.128 0.304 -0.116 C 0.388 -0.092 0.375 0.025 0.25 0.108 Z",
        },
        attrs: { fill: "#fb7185" },
      },
      // 27-28: Sleepy LED soft relaxed crescents
      {
        id: "led-sleep-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["sleepy"],
        geometry: { kind: "path", d: "M -0.35 -0.015 Q -0.25 0.062 -0.15 -0.015" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.044, "stroke-linecap": "round", opacity: 0.78 },
      },
      {
        id: "led-sleep-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["sleepy"],
        geometry: { kind: "path", d: "M 0.15 -0.015 Q 0.25 0.062 0.35 -0.015" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.044, "stroke-linecap": "round", opacity: 0.78 },
      },
      // 29-30: Wink asymmetric LEDs
      {
        id: "led-wink-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["wink"],
        geometry: {
          kind: "polyline",
          points: [
            [-0.34, -0.072, 0],
            [-0.175, 0, 0],
            [-0.34, 0.072, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.048,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
      },
      {
        id: "led-wink-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["wink"],
        geometry: { kind: "rect", x: 0.178, y: -0.098, width: 0.144, height: 0.186, rx: 0.072 },
        attrs: { fill: "accent" },
      },
      // 31-32: Confused asymmetric LEDs
      {
        id: "led-conf-l",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["confused"],
        geometry: { kind: "ellipse", cx: -0.25, cy: -0.005, rx: 0.088, ry: 0.1 },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.044 },
      },
      {
        id: "led-conf-r",
        curveZ: -0.32,
        clipTo: "screen",
        moods: ["confused"],
        geometry: { kind: "rect", x: 0.16, y: -0.022, width: 0.18, height: 0.044, rx: 0.022 },
        attrs: { fill: "accent" },
      },
      // 33: Ultra-sleek subtle hairline audio/typing activity strip tucked cleanly along lower rim
      {
        id: "eq-bar",
        curveZ: -0.32,
        clipTo: "screen",
        localTransform: [1, 0, 0, 1, 0, 0.138],
        geometry: { kind: "rect", x: -0.085, y: -0.009, width: 0.17, height: 0.018, rx: 0.009 },
        attrs: { fill: "accent", opacity: 0.36 },
      },
      // 34: Sleek metallic top-edge rim sheen on bezel
      {
        id: "bezel-highlight",
        curveZ: -0.32,
        geometry: {
          kind: "path",
          d: "M -0.44 -0.195 C -0.18 -0.228 0.18 -0.228 0.44 -0.195",
        },
        attrs: {
          fill: "none",
          stroke: "#e2e8f0",
          "stroke-width": 0.013,
          "stroke-linecap": "round",
          opacity: 0.42,
        },
      },
    ],
    channels: [
      { path: ["nodes", 2, "localTransform", 5], value: { variable: "scanY" } },
      { path: ["nodes", 5, "localTransform", 3], value: { variable: "blinkY" } },
      { path: ["nodes", 5, "localTransform", 4], value: { variable: "gazeX" } },
      { path: ["nodes", 5, "localTransform", 5], value: { variable: "gazeY" } },
      { path: ["nodes", 6, "localTransform", 3], value: { variable: "blinkY" } },
      { path: ["nodes", 6, "localTransform", 4], value: { variable: "gazeX" } },
      { path: ["nodes", 6, "localTransform", 5], value: { variable: "gazeY" } },
      { path: ["nodes", 7, "localTransform", 3], value: { variable: "blinkY" } },
      { path: ["nodes", 7, "localTransform", 4], value: { variable: "gazeX" } },
      { path: ["nodes", 7, "localTransform", 5], value: { variable: "gazeY" } },
      { path: ["nodes", 8, "localTransform", 3], value: { variable: "blinkY" } },
      { path: ["nodes", 8, "localTransform", 4], value: { variable: "gazeX" } },
      { path: ["nodes", 8, "localTransform", 5], value: { variable: "gazeY" } },
      { path: ["nodes", 9, "localTransform", 3], value: { variable: "blinkY" } },
      { path: ["nodes", 9, "localTransform", 4], value: { variable: "gazeX" } },
      { path: ["nodes", 9, "localTransform", 5], value: { variable: "gazeY" } },
      { path: ["nodes", 10, "localTransform", 3], value: { variable: "blinkY" } },
      { path: ["nodes", 10, "localTransform", 4], value: { variable: "gazeX" } },
      { path: ["nodes", 10, "localTransform", 5], value: { variable: "gazeY" } },
      { path: ["nodes", 33, "localTransform", 0], value: { variable: "eqScale" } },
    ],
  },
};

export const eyesKaomojiData: DeclarativeAttachmentData = {
  version: 1,
  id: "eyes-kaomoji",
  name: "Kaomoji Line Eyes",
  mount: "face.eyes",
  slot: "face.eyes",
  defaultColor: "paper",
  replacesEyes: true,
  eyeRig: {
    autoBlink: "squash",
    autoScale: true,
    autoTilt: false,
    pupilRange: [0.048, 0.036],
  },
  parameters: {
    size: { min: 0.72, max: 1.35, default: 1 },
  },
  scaleParameter: "size",
  scene: {
    version: 1,
    nodes: [
      // Neutral: iconic gentle kawaii kaomoji line arc ( ◠  ◠ ) — pure clean stroke, zero derpy dot!
      {
        id: "neutral-arc",
        member: "both",
        role: "pupil",
        moods: ["neutral"],
        geometry: { kind: "path", d: "M -0.126 0.028 Q 0 -0.092 0.126 0.028" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.052,
          "stroke-linecap": "round",
        },
      },
      // Focused: authentic determined kaomoji bead + crisp brows ( •̀  •́ ), pure solid dot with zero inner hole
      {
        id: "dot",
        member: "both",
        role: "pupil",
        moods: ["focused"],
        geometry: { kind: "ellipse", cx: 0, cy: 0.024, rx: 0.082, ry: 0.088 },
        attrs: { fill: "accent" },
      },
      {
        id: "brow-focused",
        member: "both",
        moods: ["focused"],
        geometry: { kind: "path", d: "M -0.1 -0.158 Q 0 -0.132 0.095 -0.102" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.038,
          "stroke-linecap": "round",
        },
      },
      // Suspicious: classic half-lidded ( ¬ ¬ )
      {
        id: "susp-lid",
        member: "both",
        moods: ["suspicious"],
        geometry: { kind: "path", d: "M -0.142 -0.038 L 0.142 -0.038" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.044,
          "stroke-linecap": "round",
        },
      },
      {
        id: "susp-pupil",
        member: "both",
        role: "pupil",
        moods: ["suspicious"],
        geometry: { kind: "ellipse", cx: 0.015, cy: 0.032, rx: 0.058, ry: 0.058 },
        attrs: { fill: "accent" },
      },
      // Happy: warm plump joyful ^ ^
      {
        id: "happy",
        member: "both",
        moods: ["happy"],
        geometry: { kind: "path", d: "M -0.152 0.048 Q 0 -0.126 0.152 0.048" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.052,
          "stroke-linecap": "round",
        },
      },
      // Angry: crisp expressive > < (mirrorX mirrors > into < on right eye)
      {
        id: "angry",
        member: "both",
        moods: ["angry"],
        geometry: {
          kind: "polyline",
          points: [
            [-0.132, -0.092, 0],
            [0.108, 0.004, 0],
            [-0.132, 0.098, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.05,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
      },
      // Sad: expressive comic T T with gently curved brow bar and cute droplet
      {
        id: "sad-bar",
        member: "both",
        moods: ["sad"],
        geometry: { kind: "path", d: "M -0.142 -0.048 Q 0 -0.072 0.142 -0.048" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.048,
          "stroke-linecap": "round",
        },
      },
      {
        id: "sad-tear",
        member: "both",
        moods: ["sad"],
        geometry: {
          kind: "polyline",
          points: [
            [0, -0.046, 0],
            [0, 0.112, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.044,
          "stroke-linecap": "round",
        },
      },
      {
        id: "sad-drop",
        member: "both",
        moods: ["sad"],
        geometry: { kind: "ellipse", cx: 0, cy: 0.172, rx: 0.025, ry: 0.03 },
        attrs: { fill: "accent", opacity: 0.85 },
      },
      // Surprised: clean hollow O O kaomoji with soft raised brows ( °  ° )
      {
        id: "surprised-brow",
        member: "both",
        moods: ["surprised"],
        geometry: { kind: "path", d: "M -0.072 -0.188 Q 0 -0.222 0.072 -0.188" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.032,
          "stroke-linecap": "round",
        },
      },
      {
        id: "surprised",
        member: "both",
        moods: ["surprised"],
        geometry: { kind: "ellipse", cx: 0, cy: 0.008, rx: 0.108, ry: 0.122 },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.048,
        },
      },
      // Love: plump, soft hand-drawn hearts
      {
        id: "love",
        member: "both",
        moods: ["love"],
        geometry: {
          kind: "path",
          d: "M 0 0.148 C -0.168 0.045 -0.192 -0.105 -0.092 -0.148 C -0.018 -0.178 0 -0.095 0 -0.072 C 0 -0.095 0.018 -0.178 0.092 -0.148 C 0.192 -0.105 0.168 0.045 0 0.148 Z",
        },
        attrs: { fill: "accent" },
      },
      // Sleepy: cozy gentle downward smile crescents ◡ ◡
      {
        id: "sleepy",
        member: "both",
        moods: ["sleepy"],
        geometry: { kind: "path", d: "M -0.142 -0.018 Q 0 0.092 0.142 -0.018" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.048,
          "stroke-linecap": "round",
        },
      },
      // Bored: classic deadpan horizontal — — with tiny under-pupil peek
      {
        id: "bored-bar",
        member: "both",
        moods: ["bored"],
        geometry: { kind: "path", d: "M -0.142 -0.015 L 0.142 -0.015" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.046,
          "stroke-linecap": "round",
        },
      },
      {
        id: "bored-dot",
        member: "both",
        role: "pupil",
        moods: ["bored"],
        geometry: { kind: "ellipse", cx: 0, cy: 0.032, rx: 0.042, ry: 0.032 },
        attrs: { fill: "accent" },
      },
      // Shy: sweet curved u u with soft tilted brows
      {
        id: "shy-brow",
        member: "both",
        moods: ["shy"],
        geometry: { kind: "path", d: "M -0.095 -0.132 Q -0.01 -0.168 0.085 -0.175" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.032,
          "stroke-linecap": "round",
          opacity: 0.85,
        },
      },
      {
        id: "shy",
        member: "both",
        moods: ["shy"],
        geometry: { kind: "path", d: "M -0.132 -0.022 Q 0 0.105 0.132 -0.022" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.046,
          "stroke-linecap": "round",
        },
      },
      // Confused: playful asymmetric O + —
      {
        id: "conf-l",
        member: "left",
        moods: ["confused"],
        geometry: { kind: "ellipse", cx: 0, cy: 0.005, rx: 0.108, ry: 0.122 },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.046 },
      },
      {
        id: "conf-r",
        member: "right",
        moods: ["confused"],
        geometry: { kind: "path", d: "M -0.13 0.012 L 0.13 0.012" },
        attrs: { fill: "none", stroke: "accent", "stroke-width": 0.048, "stroke-linecap": "round" },
      },
      // Wink: playful > + clean kawaii arc ◠
      {
        id: "wink-l",
        member: "left",
        moods: ["wink"],
        geometry: {
          kind: "polyline",
          points: [
            [-0.125, -0.085, 0],
            [0.105, 0.005, 0],
            [-0.125, 0.092, 0],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.05,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
      },
      {
        id: "wink-r",
        member: "right",
        role: "pupil",
        moods: ["wink"],
        geometry: { kind: "path", d: "M -0.122 0.028 Q 0 -0.088 0.122 0.028" },
        attrs: {
          fill: "none",
          stroke: "accent",
          "stroke-width": 0.052,
          "stroke-linecap": "round",
        },
      },
    ],
  },
};

export const customEyesData: readonly DeclarativeAttachmentData[] = [
  eyesSparkleData,
  eyesCatData,
  eyesButtonData,
  eyesStarData,
  eyesVisorData,
  eyesKaomojiData,
];

export const eyesSparkle: Attachment = defineDeclarativeAttachment(eyesSparkleData);
export const eyesCat: Attachment = defineDeclarativeAttachment(eyesCatData);
export const eyesButton: Attachment = defineDeclarativeAttachment(eyesButtonData);
export const eyesStar: Attachment = defineDeclarativeAttachment(eyesStarData);
export const eyesVisor: Attachment = defineDeclarativeAttachment(eyesVisorData);
export const eyesKaomoji: Attachment = defineDeclarativeAttachment(eyesKaomojiData);

export const customEyes: readonly {
  readonly name: string;
  readonly attachment: Attachment;
}[] = [
  { name: "Sparkle Eyes", attachment: eyesSparkle },
  { name: "Cat Slit Eyes", attachment: eyesCat },
  { name: "Plush Button Eyes", attachment: eyesButton },
  { name: "Starlight Eyes", attachment: eyesStar },
  { name: "Cyber LED Visor", attachment: eyesVisor },
  { name: "Kaomoji Line Eyes", attachment: eyesKaomoji },
];
