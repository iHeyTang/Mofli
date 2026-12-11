import {
  defineDeclarativeAttachment,
  type Attachment,
  type DeclarativeAttachmentData,
} from "@mofli/core";

/**
 * Pure-JSON declarative accessories and interactive props authored through the
 * zero-eval `DeclarativeAttachmentData` protocol.
 */

export const starHaloData: DeclarativeAttachmentData = {
  version: 1,
  id: "star-halo",
  name: "Star Halo",
  mount: "head.crown",
  slot: "head.overlay",
  parameters: {
    size: { min: 0.7, max: 1.35, default: 1 },
    hoverHeight: { min: 0.08, max: 0.5, default: 0.28 },
  },
  scaleParameter: "size",
  liftParameter: "hoverHeight",
  scene: {
    version: 1,
    nodes: [
      {
        id: "ring-back-rim",
        slot: "head.behind",
        geometry: {
          kind: "ellipse",
          cx: 0,
          cy: -0.06,
          rx: 0.41,
          ry: 0.22,
          z: 0.05,
          plane: "xz",
          tiltX: 0.52,
          arc: "back",
        },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.072,
          "stroke-linecap": "round",
        },
        motion: { kind: "bounce", amplitude: 0.032, frequency: 1.9 },
      },
      {
        id: "ring-back",
        slot: "head.behind",
        geometry: {
          kind: "ellipse",
          cx: 0,
          cy: -0.06,
          rx: 0.41,
          ry: 0.22,
          z: 0.05,
          plane: "xz",
          tiltX: 0.52,
          arc: "back",
        },
        attrs: {
          fill: "none",
          stroke: "surface-gold",
          "stroke-width": 0.038,
          "stroke-linecap": "round",
        },
        motion: { kind: "bounce", amplitude: 0.032, frequency: 1.9 },
      },
      {
        id: "ring-front-rim",
        geometry: {
          kind: "ellipse",
          cx: 0,
          cy: -0.06,
          rx: 0.41,
          ry: 0.22,
          z: 0.05,
          plane: "xz",
          tiltX: 0.52,
          arc: "front",
        },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.072,
          "stroke-linecap": "round",
        },
        motion: { kind: "bounce", amplitude: 0.032, frequency: 1.9 },
      },
      {
        id: "ring-front",
        geometry: {
          kind: "ellipse",
          cx: 0,
          cy: -0.06,
          rx: 0.41,
          ry: 0.22,
          z: 0.05,
          plane: "xz",
          tiltX: 0.52,
          arc: "front",
        },
        attrs: {
          fill: "none",
          stroke: "#f4b942",
          "stroke-width": 0.038,
          "stroke-linecap": "round",
        },
        motion: { kind: "bounce", amplitude: 0.032, frequency: 1.9 },
      },
      {
        id: "halo-star",
        z: 0.24,
        geometry: {
          kind: "path",
          d: "M 0 -0.25 Q 0.025 -0.145 0.115 -0.115 Q 0.025 -0.085 0 0.02 Q -0.025 -0.085 -0.115 -0.115 Q -0.025 -0.145 0 -0.25 Z",
        },
        attrs: {
          fill: "#fde68a",
          stroke: "ink",
          "stroke-width": 0.028,
          "stroke-linejoin": "round",
        },
        motion: { kind: "bounce", amplitude: 0.045, frequency: 1.9, phase: 0.25 },
      },
    ],
  },
};

export const propBobaData: DeclarativeAttachmentData = {
  version: 1,
  id: "prop-boba",
  name: "Bubble Tea",
  mount: "character.prop",
  slot: "stage.under-hands",
  parameters: {
    size: { min: 0.75, max: 1.25, default: 1 },
  },
  scaleParameter: "size",
  hitArea: { x: 0, y: 0.02, width: 0.76, height: 0.76 },
  handGuide: {
    mount: "character.prop",
    restStrength: 0.92,
    coupledLift: true,
    leftRest: { rest: { x: -0.39, y: 0.07 }, tilt: 0.22 },
    rightRest: { rest: { x: 0.39, y: 0.07 }, tilt: -0.22 },
    leftKey: {
      rest: { x: -0.39, y: -0.06 },
      span: { x: 0.03, y: 0.04 },
      pressOffset: { x: 0.01, y: -0.03 },
      tilt: 0.26,
    },
    rightKey: {
      rest: { x: 0.39, y: -0.06 },
      span: { x: 0.03, y: 0.04 },
      pressOffset: { x: -0.01, y: -0.03 },
      tilt: -0.26,
    },
    rightPointer: {
      rest: { x: 0.39, y: -0.08 },
      span: { x: 0.02, y: 0.03 },
      pressOffset: { x: -0.01, y: -0.03 },
      tilt: -0.24,
    },
  },
  states: [
    {
      id: "sip",
      label: "Sip Boba",
      description: "Cozy slow sip through the boba straw",
      defaultIntensity: 0.85,
      defaultTempo: 1.0,
      handGuide: { coupledLift: true },
      petReaction: {
        headPitch: 0.16,
        headSway: 0.12,
        bodyBounce: 0.14,
        rhythmHz: 1.0,
        faceCue: "cozy",
        handDrive: 0.65,
        handPattern: "hold",
      },
    },
    {
      id: "shake",
      label: "Shake Boba",
      description: "Bounce and shake the tapioca pearls lively",
      defaultIntensity: 1.0,
      defaultTempo: 1.6,
      handGuide: { coupledLift: false },
      petReaction: {
        headSway: 0.56,
        bodyBounce: 0.48,
        rhythmHz: 2.7,
        faceCue: "excited",
        handDrive: 0.85,
        handPattern: "alternate",
      },
    },
  ],
  scene: {
    version: 1,
    variables: {
      shakeWave: {
        op: "mul",
        args: [
          {
            op: "sin",
            args: [
              {
                op: "add",
                args: [
                  { op: "mul", args: [{ signal: "prop.phase" }, 6.283] },
                  { op: "mul", args: [{ time: true }, 7.4] },
                ],
              },
            ],
          },
          {
            op: "add",
            args: [
              { op: "mul", args: [{ propState: "shake" }, 0.048] },
              { op: "mul", args: [{ signal: "input.typing" }, 0.036] },
            ],
          },
        ],
      },
      sipLift: {
        op: "mul",
        args: [
          {
            op: "clamp",
            args: [
              {
                op: "add",
                args: [
                  { propState: "sip" },
                  { op: "mul", args: [{ signal: "input.pointer" }, 0.7] },
                ],
              },
              0,
              1,
            ],
          },
          -0.11,
        ],
      },
      pearlHop: {
        op: "abs",
        args: [{ variable: "shakeWave" }],
      },
      cupBob: {
        op: "add",
        args: [
          { variable: "sipLift" },
          { op: "mul", args: [{ variable: "pearlHop" }, -0.35] },
        ],
      },
    },
    nodes: [
      {
        id: "cup-shadow",
        geometry: { kind: "ellipse", cx: 0, cy: 0.285, rx: 0.25, ry: 0.042, z: -0.02 },
        attrs: { fill: "ink", opacity: 0.12 },
      },
      {
        id: "boba-straw",
        z: 0.02,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "roundedPolygon",
          points: [
            [0.012, -0.46, 0.015],
            [0.106, -0.442, 0.015],
            [0.056, -0.15, 0.01],
            [-0.036, -0.15, 0.01],
          ],
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.034 },
      },
      {
        id: "straw-stripe-1",
        z: 0.03,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "polyline",
          points: [
            [0.008, -0.37, 0.03],
            [0.088, -0.39, 0.03],
          ],
        },
        attrs: { fill: "none", stroke: "ink", "stroke-width": 0.026, opacity: 0.24 },
      },
      {
        id: "straw-stripe-2",
        z: 0.03,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "polyline",
          points: [
            [-0.006, -0.295, 0.03],
            [0.072, -0.315, 0.03],
          ],
        },
        attrs: { fill: "none", stroke: "ink", "stroke-width": 0.026, opacity: 0.24 },
      },
      {
        id: "cup-dome",
        z: 0.04,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M -0.26 -0.135 C -0.245 -0.345 0.245 -0.345 0.26 -0.135 Z",
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.034, opacity: 0.92 },
      },
      {
        id: "cup-body",
        z: 0.05,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M -0.265 -0.135 L 0.265 -0.135 C 0.245 0.03 0.215 0.165 0.18 0.23 C 0.145 0.265 -0.145 0.265 -0.18 0.23 C -0.215 0.165 -0.245 0.03 -0.265 -0.135 Z",
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.038 },
      },
      {
        id: "tea-fill",
        z: 0.06,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M -0.228 -0.025 C -0.08 0.012 0.08 -0.052 0.228 -0.025 C 0.208 0.11 0.182 0.192 0.155 0.224 C 0.12 0.248 -0.12 0.248 -0.155 0.224 C -0.182 0.192 -0.208 0.11 -0.228 -0.025 Z",
        },
        attrs: { fill: "ink", opacity: 0.16 },
      },
      {
        id: "pearl-1",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: -0.118, cy: 0.178, rx: 0.038, ry: 0.036, z: 0.075 },
        attrs: { fill: "ink", opacity: 0.88 },
      },
      {
        id: "pearl-2",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: -0.038, cy: 0.198, rx: 0.038, ry: 0.036, z: 0.075 },
        attrs: { fill: "ink", opacity: 0.92 },
      },
      {
        id: "pearl-3",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: 0.044, cy: 0.196, rx: 0.038, ry: 0.036, z: 0.075 },
        attrs: { fill: "ink", opacity: 0.88 },
      },
      {
        id: "pearl-4",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: 0.122, cy: 0.175, rx: 0.037, ry: 0.035, z: 0.075 },
        attrs: { fill: "ink", opacity: 0.86 },
      },
      {
        id: "pearl-5",
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: { kind: "ellipse", cx: 0.0, cy: 0.128, rx: 0.036, ry: 0.034, z: 0.075 },
        attrs: { fill: "ink", opacity: 0.82 },
      },
      {
        id: "cup-rim",
        z: 0.08,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "rect",
          x: -0.295,
          y: -0.17,
          width: 0.59,
          height: 0.068,
          rx: 0.034,
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.036 },
      },
      {
        id: "dome-glint",
        z: 0.085,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M -0.165 -0.22 Q -0.095 -0.278 -0.015 -0.285",
        },
        attrs: {
          fill: "none",
          stroke: "ink",
          "stroke-width": 0.022,
          "stroke-linecap": "round",
          opacity: 0.18,
        },
      },
      {
        id: "cup-glint",
        z: 0.085,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M -0.185 -0.045 Q -0.172 0.06 -0.15 0.145",
        },
        attrs: {
          fill: "none",
          stroke: "paper",
          "stroke-width": 0.026,
          "stroke-linecap": "round",
          opacity: 0.9,
        },
      },
    ],
    channels: [
      { path: ["nodes", 1, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 2, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 3, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 4, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 5, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 6, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 7, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 8, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 9, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 10, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 11, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 12, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 13, "localTransform", 5], value: { variable: "cupBob" } },
      { path: ["nodes", 14, "localTransform", 5], value: { variable: "cupBob" } },
      {
        path: ["nodes", 7, "geometry", "cx"],
        value: { op: "add", args: [-0.118, { variable: "shakeWave" }] },
      },
      {
        path: ["nodes", 7, "geometry", "cy"],
        value: { op: "sub", args: [0.178, { variable: "pearlHop" }] },
      },
      {
        path: ["nodes", 9, "geometry", "cx"],
        value: { op: "sub", args: [0.044, { variable: "shakeWave" }] },
      },
      {
        path: ["nodes", 9, "geometry", "cy"],
        value: { op: "sub", args: [0.196, { op: "mul", args: [{ variable: "pearlHop" }, 1.25] }] },
      },
      {
        path: ["nodes", 11, "geometry", "cy"],
        value: { op: "sub", args: [0.128, { op: "mul", args: [{ variable: "pearlHop" }, 1.8] }] },
      },
    ],
  },
};

export const propMagicWandData: DeclarativeAttachmentData = {
  version: 1,
  id: "prop-magic-wand",
  name: "Magic Wand",
  mount: "character.prop",
  slot: "stage.under-hands",
  parameters: {
    size: { min: 0.75, max: 1.25, default: 1 },
  },
  scaleParameter: "size",
  hitArea: { x: 0.34, y: -0.02, width: 0.96, height: 0.84 },
  handGuide: {
    mount: "character.prop",
    restStrength: 0.9,
    leftRest: { rest: { x: -0.36, y: 0.12 }, tilt: 0.16 },
    rightRest: { rest: { x: 0.16, y: 0.11 }, tilt: -0.34 },
    rightKey: {
      rest: { x: 0.2, y: 0.04 },
      span: { x: 0.11, y: 0.09 },
      pressOffset: { x: 0.04, y: -0.08 },
      tilt: -0.4,
    },
    rightPointer: {
      rest: { x: 0.21, y: 0.03 },
      span: { x: 0.14, y: 0.11 },
      tilt: -0.42,
    },
  },
  states: [
    {
      id: "swish",
      label: "Gentle Swish",
      description: "Soft rhythmic magic wand wave",
      defaultIntensity: 0.75,
      defaultTempo: 1.0,
      petReaction: {
        headSway: 0.42,
        bodyBounce: 0.22,
        rhythmHz: 1.35,
        faceCue: "cozy",
        handDrive: 0.58,
        handPattern: "glide",
      },
    },
    {
      id: "cast",
      label: "Cast Spell",
      description: "Radiant starburst cast with pulsing sparkles",
      defaultIntensity: 1.0,
      defaultTempo: 1.55,
      petReaction: {
        headPitch: -0.14,
        headSway: 0.56,
        bodyBounce: 0.55,
        rhythmHz: 2.6,
        faceCue: "excited",
        handDrive: 0.9,
        handPattern: "strum",
      },
    },
  ],
  scene: {
    version: 1,
    variables: {
      activeWave: {
        op: "clamp",
        args: [
          {
            op: "add",
            args: [
              { propState: "cast" },
              { op: "mul", args: [{ propState: "swish" }, 0.8] },
              { op: "mul", args: [{ signal: "input.typing" }, 0.95] },
              { op: "mul", args: [{ signal: "input.pointer" }, 0.9] },
            ],
          },
          0,
          1.15,
        ],
      },
      castPower: {
        op: "clamp",
        args: [
          {
            op: "add",
            args: [
              { propState: "cast" },
              { op: "mul", args: [{ propState: "swish" }, 0.5] },
              { op: "mul", args: [{ signal: "input.typing" }, 0.85] },
              { op: "mul", args: [{ signal: "input.pointer" }, 0.65] },
            ],
          },
          0,
          1.2,
        ],
      },
      phaseAng: {
        op: "add",
        args: [
          { op: "mul", args: [{ signal: "prop.phase" }, 6.28318] },
          {
            op: "mul",
            args: [
              { op: "sub", args: [1, { signal: "prop.active" }] },
              { op: "mul", args: [{ time: true }, 4.2] },
            ],
          },
        ],
      },
      theta: {
        op: "sub",
        args: [
          {
            op: "mul",
            args: [
              { op: "sin", args: [{ variable: "phaseAng" }] },
              { op: "add", args: [0.055, { op: "mul", args: [{ variable: "activeWave" }, 0.36] }] },
            ],
          },
          { op: "mul", args: [{ propState: "cast" }, 0.14] },
        ],
      },
      liftY: {
        op: "sub",
        args: [
          {
            op: "mul",
            args: [
              { op: "cos", args: [{ variable: "phaseAng" }] },
              { op: "mul", args: [{ variable: "activeWave" }, -0.055] },
            ],
          },
          { op: "mul", args: [{ propState: "cast" }, 0.075] },
        ],
      },
      cosT: { op: "cos", args: [{ variable: "theta" }] },
      sinT: { op: "sin", args: [{ variable: "theta" }] },
      negSinT: { op: "sub", args: [0, { variable: "sinT" }] },
      tx: {
        op: "add",
        args: [
          { op: "mul", args: [0.16, { op: "sub", args: [1, { variable: "cosT" }] }] },
          { op: "mul", args: [0.11, { variable: "sinT" }] },
        ],
      },
      ty: {
        op: "add",
        args: [
          {
            op: "sub",
            args: [
              { op: "mul", args: [0.11, { op: "sub", args: [1, { variable: "cosT" }] }] },
              { op: "mul", args: [0.16, { variable: "sinT" }] },
            ],
          },
          { variable: "liftY" },
        ],
      },
      starX: {
        op: "add",
        args: [
          { variable: "tx" },
          { op: "mul", args: [0.56, { variable: "cosT" }] },
          { op: "mul", args: [0.22, { variable: "sinT" }] },
        ],
      },
      starY: {
        op: "add",
        args: [
          { variable: "ty" },
          { op: "mul", args: [0.56, { variable: "sinT" }] },
          { op: "mul", args: [-0.22, { variable: "cosT" }] },
        ],
      },
      pommelX: {
        op: "add",
        args: [
          { variable: "tx" },
          { op: "mul", args: [-0.06, { variable: "cosT" }] },
          { op: "mul", args: [-0.27, { variable: "sinT" }] },
        ],
      },
      pommelY: {
        op: "add",
        args: [
          { variable: "ty" },
          { op: "mul", args: [-0.06, { variable: "sinT" }] },
          { op: "mul", args: [0.27, { variable: "cosT" }] },
        ],
      },
      sparkDx: { op: "sub", args: [{ variable: "starX" }, 0.56] },
      sparkDy: { op: "add", args: [{ variable: "starY" }, 0.22] },
      pulse2: { op: "sin", args: [{ op: "mul", args: [{ variable: "phaseAng" }, 2] }] },
      auraR: {
        op: "add",
        args: [
          0.24,
          {
            op: "mul",
            args: [
              { variable: "castPower" },
              { op: "add", args: [0.075, { op: "mul", args: [{ variable: "pulse2" }, 0.045] }] },
            ],
          },
        ],
      },
      auraOp: {
        op: "clamp",
        args: [
          {
            op: "add",
            args: [
              0.18,
              {
                op: "mul",
                args: [
                  { variable: "castPower" },
                  { op: "add", args: [0.24, { op: "mul", args: [{ variable: "pulse2" }, 0.12] }] },
                ],
              },
            ],
          },
          0.12,
          0.58,
        ],
      },
      sparkOp1: {
        op: "clamp",
        args: [
          {
            op: "add",
            args: [
              0.52,
              {
                op: "mul",
                args: [
                  { variable: "castPower" },
                  { op: "add", args: [0.32, { op: "mul", args: [{ variable: "pulse2" }, 0.25] }] },
                ],
              },
            ],
          },
          0.32,
          1,
        ],
      },
      sparkBob: {
        op: "mul",
        args: [
          { op: "cos", args: [{ op: "mul", args: [{ variable: "phaseAng" }, 2] }] },
          { op: "add", args: [0.015, { op: "mul", args: [{ variable: "castPower" }, 0.035] }] },
        ],
      },
    },
    nodes: [
      {
        id: "star-aura",
        geometry: { kind: "ellipse", cx: 0.56, cy: -0.22, rx: 0.24, ry: 0.24, z: 0.02 },
        attrs: { fill: "surface-gold", opacity: 0.22 },
      },
      {
        id: "star-aura-ring",
        geometry: { kind: "ellipse", cx: 0.56, cy: -0.22, rx: 0.29, ry: 0.29, z: 0.03 },
        attrs: { fill: "none", stroke: "surface-gold", "stroke-width": 0.02, opacity: 0.35 },
      },
      {
        id: "wand-wing-up",
        z: 0.05,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M 0.349 -0.104 C 0.213 -0.226 0.287 -0.31 0.374 -0.251 L 0.393 -0.139 Z",
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.034 },
      },
      {
        id: "wand-wing-dn",
        z: 0.05,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M 0.399 -0.042 C 0.486 0.119 0.585 0.066 0.548 -0.032 L 0.442 -0.076 Z",
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.034 },
      },
      {
        id: "wand-shaft",
        z: 0.06,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "roundedPolygon",
          points: [
            [-0.067, 0.235, 0.02],
            [0.385, -0.135, 0.02],
            [0.437, -0.069, 0.02],
            [-0.028, 0.285, 0.02],
          ],
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.036 },
      },
      {
        id: "wand-shaft-stripe",
        z: 0.07,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "polyline",
          points: [
            [0.014, 0.211, 0.07],
            [0.349, -0.053, 0.07],
          ],
        },
        attrs: {
          fill: "none",
          stroke: "ink",
          "stroke-width": 0.02,
          "stroke-linecap": "round",
          opacity: 0.18,
        },
      },
      {
        id: "wand-pommel",
        geometry: { kind: "ellipse", cx: -0.06, cy: 0.27, rx: 0.056, ry: 0.056, z: 0.075 },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.034 },
      },
      {
        id: "wand-collar",
        z: 0.08,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "roundedPolygon",
          points: [
            [0.332, -0.126, 0.022],
            [0.381, -0.166, 0.022],
            [0.466, -0.059, 0.022],
            [0.416, -0.02, 0.022],
          ],
        },
        attrs: { fill: "surface-gold", stroke: "ink", "stroke-width": 0.034 },
      },
      {
        id: "star-head",
        z: 0.1,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M 0.672 -0.329 Q 0.742 -0.334 0.707 -0.273 Q 0.672 -0.212 0.698 -0.147 Q 0.725 -0.082 0.656 -0.097 Q 0.587 -0.111 0.533 -0.066 Q 0.479 -0.021 0.472 -0.091 Q 0.465 -0.161 0.405 -0.198 Q 0.346 -0.235 0.41 -0.263 Q 0.474 -0.292 0.491 -0.36 Q 0.508 -0.429 0.555 -0.376 Q 0.602 -0.324 0.672 -0.329 Z",
        },
        attrs: {
          fill: "surface-gold",
          stroke: "ink",
          "stroke-width": 0.036,
          "stroke-linejoin": "round",
        },
      },
      {
        id: "star-gem",
        geometry: { kind: "ellipse", cx: 0.56, cy: -0.22, rx: 0.062, ry: 0.062, z: 0.12 },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.024 },
      },
      {
        id: "spark-1",
        z: 0.13,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M 0.8 -0.428 Q 0.816 -0.359 0.874 -0.34 Q 0.816 -0.321 0.8 -0.252 Q 0.784 -0.321 0.726 -0.34 Q 0.784 -0.359 0.8 -0.428 Z",
        },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.024, opacity: 0.88 },
      },
      {
        id: "spark-2",
        z: 0.13,
        localTransform: [1, 0, 0, 1, 0, 0],
        geometry: {
          kind: "path",
          d: "M 0.42 -0.536 Q 0.432 -0.485 0.476 -0.47 Q 0.432 -0.455 0.42 -0.404 Q 0.408 -0.455 0.364 -0.47 Q 0.408 -0.485 0.42 -0.536 Z",
        },
        attrs: { fill: "surface-gold", stroke: "ink", "stroke-width": 0.022, opacity: 0.85 },
      },
    ],
    channels: [
      { path: ["nodes", 0, "geometry", "cx"], value: { variable: "starX" } },
      { path: ["nodes", 0, "geometry", "cy"], value: { variable: "starY" } },
      { path: ["nodes", 0, "geometry", "rx"], value: { variable: "auraR" } },
      { path: ["nodes", 0, "geometry", "ry"], value: { variable: "auraR" } },
      { path: ["nodes", 0, "attrs", "opacity"], value: { variable: "auraOp" } },
      { path: ["nodes", 1, "geometry", "cx"], value: { variable: "starX" } },
      { path: ["nodes", 1, "geometry", "cy"], value: { variable: "starY" } },
      { path: ["nodes", 1, "geometry", "rx"], value: { op: "add", args: [{ variable: "auraR" }, 0.055] } },
      { path: ["nodes", 1, "geometry", "ry"], value: { op: "add", args: [{ variable: "auraR" }, 0.055] } },
      { path: ["nodes", 1, "attrs", "opacity"], value: { op: "mul", args: [{ variable: "auraOp" }, 1.2] } },
      ...[2, 3, 4, 5, 7, 8].flatMap((idx) => [
        { path: ["nodes", idx, "localTransform", 0], value: { variable: "cosT" } },
        { path: ["nodes", idx, "localTransform", 1], value: { variable: "sinT" } },
        { path: ["nodes", idx, "localTransform", 2], value: { variable: "negSinT" } },
        { path: ["nodes", idx, "localTransform", 3], value: { variable: "cosT" } },
        { path: ["nodes", idx, "localTransform", 4], value: { variable: "tx" } },
        { path: ["nodes", idx, "localTransform", 5], value: { variable: "ty" } },
      ]),
      { path: ["nodes", 6, "geometry", "cx"], value: { variable: "pommelX" } },
      { path: ["nodes", 6, "geometry", "cy"], value: { variable: "pommelY" } },
      { path: ["nodes", 9, "geometry", "cx"], value: { variable: "starX" } },
      { path: ["nodes", 9, "geometry", "cy"], value: { variable: "starY" } },
      { path: ["nodes", 10, "localTransform", 4], value: { variable: "sparkDx" } },
      { path: ["nodes", 10, "localTransform", 5], value: { op: "sub", args: [{ variable: "sparkDy" }, { variable: "sparkBob" }] } },
      { path: ["nodes", 10, "attrs", "opacity"], value: { variable: "sparkOp1" } },
      { path: ["nodes", 11, "localTransform", 4], value: { variable: "sparkDx" } },
      { path: ["nodes", 11, "localTransform", 5], value: { op: "add", args: [{ variable: "sparkDy" }, { variable: "sparkBob" }] } },
      { path: ["nodes", 11, "attrs", "opacity"], value: { variable: "sparkOp1" } },
    ],
  },
};

export const starHalo: Attachment = defineDeclarativeAttachment(starHaloData);
export const propBoba: Attachment = defineDeclarativeAttachment(propBobaData);
export const propMagicWand: Attachment = defineDeclarativeAttachment(propMagicWandData);

export const declarativeAttachmentData: readonly DeclarativeAttachmentData[] = [
  starHaloData,
  propBobaData,
  propMagicWandData,
];

export const declarativeAttachments: readonly {
  name: string;
  attachment: Attachment;
}[] = [
  { name: "Star Halo", attachment: starHalo },
  { name: "Bubble Tea", attachment: propBoba },
  { name: "Magic Wand", attachment: propMagicWand },
];
