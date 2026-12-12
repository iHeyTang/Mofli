import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Users,
  RotateCcw,
  Play,
  Square,
  RefreshCw,
  Heart,
  Zap,
  Clapperboard,
  Plus,
  Minus,
  Layers,
  Camera,
  SlidersHorizontal,
} from "lucide-react";
import {
  layoutPetGroup,
  stepPetGroup,
  type Behavior,
  type PetConfig,
  type PetCrowdBody,
  type PetEngineSnapshot,
  type PetSequence,
} from "@mofli/core";
import { createPet, type PetController } from "@mofli/core/browser";
import {
  characterPresets,
  createCharacterPetConfig,
  presetNames,
  registry,
} from "./catalog.js";
import { useModel } from "./components.js";

const MAX_PETS = 6;

interface MixerPreset {
  id: string;
  label: string;
  channel: string;
  clip: Behavior;
  blendMode: "override" | "additive";
}

const MIXER_LAYERS: readonly MixerPreset[] = [
  {
    id: "layer-float",
    label: "漂浮呼吸",
    channel: "lift",
    blendMode: "additive",
    clip: {
      version: 1,
      id: "pg-float",
      duration: 1.15,
      priority: 15,
      loop: "pingpong",
      blendMode: "additive",
      fadeIn: 0.25,
      fadeOut: 0.25,
      defaultEase: [0.37, 0, 0.63, 1],
      tracks: {
        lift: [
          { at: 0, value: -4 },
          { at: 1.15, value: 26 },
        ],
      },
    },
  },
  {
    id: "layer-tilt",
    label: "节拍歪头",
    channel: "tilt",
    blendMode: "additive",
    clip: {
      version: 1,
      id: "pg-tilt",
      duration: 0.72,
      priority: 20,
      loop: "pingpong",
      blendMode: "additive",
      fadeIn: 0.2,
      fadeOut: 0.2,
      defaultEase: "easeInOut",
      tracks: {
        tilt: [
          { at: 0, value: -13 },
          { at: 0.72, value: 13 },
        ],
      },
    },
  },
  {
    id: "layer-squash",
    label: "果冻弹跳",
    channel: "squash",
    blendMode: "additive",
    clip: {
      version: 1,
      id: "pg-squash",
      duration: 0.64,
      priority: 25,
      loop: true,
      blendMode: "additive",
      fadeIn: 0.18,
      fadeOut: 0.2,
      tracks: {
        squash: [
          { at: 0, value: 0 },
          { at: 0.2, value: 0.15, ease: "easeOut" },
          { at: 0.44, value: -0.11, ease: "easeInOut" },
          { at: 0.64, value: 0, ease: "smoothstep" },
        ],
      },
    },
  },
  {
    id: "layer-sway",
    label: "左右摇摆",
    channel: "sway",
    blendMode: "additive",
    clip: {
      version: 1,
      id: "pg-sway",
      duration: 0.9,
      priority: 18,
      loop: "pingpong",
      blendMode: "additive",
      fadeIn: 0.22,
      fadeOut: 0.22,
      defaultEase: "smoothstep",
      tracks: {
        sway: [
          { at: 0, value: -16 },
          { at: 0.9, value: 16 },
        ],
      },
    },
  },
];

const BUDDY_PROPS = [
  "prop-mug",
  "prop-boba",
  "prop-magic-wand",
  "prop-guitar",
  "prop-muyu",
  "prop-camera",
  "prop-book",
  "prop-gamepad",
] as const;

interface ActorSlot {
  id: string;
  domId: string;
  isMain: boolean;
  label: string;
  presetIdx: number;
  propIdx: number;
}

interface EventEntry {
  id: number;
  who: string;
  text: string;
}

function buildBuddyConfig(presetIdx: number, propIdx: number): { label: string; config: PetConfig } {
  const preset = characterPresets[((presetIdx % characterPresets.length) + characterPresets.length) % characterPresets.length]!;
  const raw = createCharacterPetConfig(preset);
  const nativeProp = raw.attachments.find((a) => a.type.startsWith("prop-") || a.type.startsWith("desk-"));
  const propType = propIdx === 0 && nativeProp ? nativeProp.type : BUDDY_PROPS[propIdx % BUDDY_PROPS.length]!;
  const config: PetConfig = {
    ...raw,
    skin: {
      ...raw.skin,
      variants: {
        ...(raw.skin.variants ?? {}),
        hands: "paws",
      },
    },
    attachments: [
      ...raw.attachments.filter((a) => !a.type.startsWith("prop-") && !a.type.startsWith("desk-")),
      { id: propType, type: propType, version: 1 },
    ],
  };
  return { label: presetNames[preset.id] ?? preset.name, config };
}

function computePetSize(stageWidth: number, count: number): number {
  const base = stageWidth < 460 ? 148 : stageWidth < 720 ? 192 : 228;
  if (count <= 2) return base;
  if (count <= 4) return Math.round(base * (stageWidth < 460 ? 0.78 : 0.84));
  return Math.round(base * (stageWidth < 460 ? 0.66 : 0.72));
}

export function PlaygroundPage() {
  const m = useModel();
  const stageRef = useRef<HTMLDivElement>(null);

  const initialBuddyIdx = (() => {
    const idx = characterPresets.findIndex((p) => p.skinId !== m.skin.id);
    return idx >= 0 ? idx : 1;
  })();

  const [actors, setActors] = useState<ActorSlot[]>(() => [
    { id: "a", domId: "pg-actor-a", isMain: true, label: m.skin.name, presetIdx: -1, propIdx: 0 },
    {
      id: "b",
      domId: "pg-actor-b",
      isMain: false,
      label: (() => {
        const p = characterPresets[initialBuddyIdx % characterPresets.length];
        return p ? (presetNames[p.id] ?? p.name) : "小伙伴";
      })(),
      presetIdx: initialBuddyIdx,
      propIdx: 0,
    },
  ]);
  const [selectedId, setSelectedId] = useState("a");
  const [activeSeq, setActiveSeq] = useState<string | null>(null);
  const [freeHopping, setFreeHopping] = useState(false);
  const [rendererMode, setRendererMode] = useState<"svg" | "canvas">("svg");
  const [activeLayers, setActiveLayers] = useState<Record<string, boolean>>({});
  const [layerWeight, setLayerWeight] = useState(1);
  const [energySignal, setEnergySignal] = useState(0.25);
  const [savedSnapshot, setSavedSnapshot] = useState<{
    actorId: string;
    label: string;
    data: PetEngineSnapshot;
  } | null>(null);
  const activeLayersRef = useRef(activeLayers);
  activeLayersRef.current = activeLayers;
  const layerWeightRef = useRef(layerWeight);
  layerWeightRef.current = layerWeight;
  const energySignalRef = useRef(energySignal);
  energySignalRef.current = energySignal;
  const freeHoppingRef = useRef(false);
  const hopBrainsRef = useRef<
    Map<
      string,
      {
        mode: "rest" | "crouch" | "air" | "settle";
        timer: number;
        crouchDur: number;
        elapsed: number;
        airDur: number;
        startX: number;
        startY: number;
        targetX: number;
        targetY: number;
        slideX: number;
        slideY: number;
        peakLift: number;
        dir: number;
        intensity: number;
      }
    >
  >(new Map());
  const stageHopsRef = useRef<
    Map<
      string,
      {
        phase: "crouch" | "air" | "settle" | "pause";
        elapsed: number;
        crouchDur: number;
        airDur: number;
        pauseDur: number;
        startX: number;
        startY: number;
        targetX: number;
        slideX: number;
        peakLift: number;
        dir: number;
        intensity: number;
        queue: Array<{ dx: number; lift: number; airDur?: number; onLand?: () => void }>;
        onLand?: () => void;
      }
    >
  >(new Map());
  const [events, setEvents] = useState<EventEntry[]>([]);

  // Imperative refs for 60fps zero-rerender physics & DOM positioning
  const actorElsRef = useRef(new Map<string, HTMLDivElement>());
  const shadowElsRef = useRef(new Map<string, HTMLDivElement>());
  const hostElsRef = useRef(new Map<string, HTMLDivElement>());
  const petsRef = useRef(new Map<string, PetController>());
  const mountedSigsRef = useRef(new Map<string, string>());
  const bodiesRef = useRef(new Map<string, PetCrowdBody>());
  const contactActiveRef = useRef(new Set<string>());
  const draggingIdRef = useRef<string | null>(null);
  const focusRef = useRef<{ id: string | null; until: number }>({ id: null, until: 0 });
  const greetGazeUntilRef = useRef(0);
  const lastCollisionFxAtRef = useRef(0);
  const nextBuddyIdRef = useRef(2);
  const eventSeqRef = useRef(1);

  const actorsRef = useRef(actors);
  actorsRef.current = actors;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const pushEvent = (who: string, text: string) => {
    const id = eventSeqRef.current++;
    setEvents((prev) => [{ id, who, text }, ...prev].slice(0, 4));
  };

  const labelFor = (id: string) =>
    actorsRef.current.find((a) => a.id === id)?.label ?? id;

  const getSelectedPet = () =>
    petsRef.current.get(selectedIdRef.current) ?? petsRef.current.get("a") ?? null;

  const setActorShadow = (
    id: string,
    groundX: number,
    groundY: number,
    size: number,
    lift: number,
    alpha: number,
    squashSpread = 0,
  ) => {
    const sh = shadowElsRef.current.get(id);
    if (!sh) return;
    if (alpha <= 0.005) {
      sh.style.opacity = "0";
      return;
    }
    const w = size * 0.56;
    const h = Math.max(10, size * 0.11);
    const altShrink = Math.max(0.54, 1 - lift / 280);
    const scaleX = altShrink * (1 + squashSpread * 0.24);
    const scaleY = altShrink * (1 + squashSpread * 0.14);
    const cx = groundX + size * 0.5 - w * 0.5;
    const cy = groundY + size * 0.79 - h * 0.5;
    sh.style.width = `${w.toFixed(1)}px`;
    sh.style.height = `${h.toFixed(1)}px`;
    sh.style.opacity = (alpha * Math.max(0.32, 1 - lift / 240)).toFixed(3);
    sh.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
  };

  const hideAllShadows = () => {
    for (const sh of shadowElsRef.current.values()) sh.style.opacity = "0";
  };

  const aimGazeToward = (
    b: PetCrowdBody,
    pet: PetController,
    rect: DOMRect,
    aimX: number,
    aimY: number,
  ) => {
    const cx = b.x + b.size * 0.5;
    const cy = b.y + b.size * 0.5;
    const radius = Math.max(120, b.size * 0.8);
    if (b.gaze) {
      b.gaze.targetX = Math.max(-1, Math.min(1, (aimX - cx) / radius));
      b.gaze.targetY = Math.max(-1, Math.min(1, (aimY - cy) / radius));
      b.gaze.hold = Math.max(b.gaze.hold, 1.35);
      b.gaze.lockTimer = 0;
      b.gaze.lockPeerId = null;
    }
    pet.lookAtClientPoint(rect.left + aimX, rect.top + aimY, {
      attention: 0.78,
      radius,
    });
  };

  const applyAllPositions = () => {
    for (const [id, body] of bodiesRef.current) {
      const el = actorElsRef.current.get(id);
      if (!el) continue;
      el.style.width = `${body.size}px`;
      el.style.height = `${body.size}px`;
      el.style.transform = `translate3d(${body.x.toFixed(2)}px, ${body.y.toFixed(2)}px, 0)`;
    }
  };

  const arrangeCrowd = (list: readonly ActorSlot[] = actorsRef.current) => {
    const stage = stageRef.current;
    if (!stage || list.length === 0) return;
    stageHopsRef.current.clear();
    hopBrainsRef.current.clear();
    hideAllShadows();
    const rect = stage.getBoundingClientRect();
    const size = computePetSize(rect.width, list.length);
    const pts = layoutPetGroup(
      list.length,
      {
        width: rect.width,
        height: rect.height,
        padX: 14,
        padTop: rect.width < 520 ? 44 : 50,
        padBottom: rect.width < 520 ? 48 : 30,
      },
      size,
    );
    list.forEach((slot, idx) => {
      const pt = pts[idx] ?? { x: 20, y: 60 };
      const existing = bodiesRef.current.get(slot.id);
      if (existing) {
        existing.x = pt.x;
        existing.y = pt.y;
        existing.vx = 0;
        existing.vy = 0;
        existing.size = size;
        existing.dragged = false;
        existing.wallContact = null;
      } else {
        bodiesRef.current.set(slot.id, {
          id: slot.id,
          x: pt.x,
          y: pt.y,
          vx: 0,
          vy: 0,
          size,
          dragged: false,
          wallContact: null,
        });
      }
      if (contactActiveRef.current.has(slot.id)) {
        petsRef.current.get(slot.id)?.clearContact();
        contactActiveRef.current.delete(slot.id);
      }
    });
    applyAllPositions();
  };

  const handlePropTap = (id: string, pet: PetController, type: string) => {
    const who = labelFor(id);
    pushEvent(who, `prop.tap · ${type}`);
    focusRef.current = { id, until: performance.now() + 2000 };
    pet.impulse({ y: 1.0, squash: 0.55 });
    if (type === "prop-muyu") {
      pet.setPropState({ state: "calm", duration: 1.4 });
      pet.emitCue({ kind: "badge", text: "+1", mount: "head.crown" });
    } else if (type === "prop-camera") {
      pet.setPropState({ state: "burst", duration: 1.5 });
      pet.emitCue({ kind: "sparkle", mount: "head.crown" });
    } else if (type === "prop-guitar") {
      pet.setPropState({ state: "solo", duration: 1.8 });
      pet.emitCue({ kind: "note", mount: "head.crown" });
    } else if (type === "prop-mug") {
      pet.setPropState({ state: "sip", duration: 1.6 });
      pet.emitCue({ kind: "heart", count: 1, mount: "head.crown" });
    } else {
      pet.emitCue({ kind: "sparkle", count: 2, mount: "head.crown" });
    }
    // Crowd reaction: nearby buddies glance over and bounce!
    let delay = 90;
    for (const [otherId, otherPet] of petsRef.current) {
      if (otherId === id) continue;
      window.setTimeout(() => {
        otherPet.impulse({ y: -0.65, squash: -0.3 });
        otherPet.emitCue({ kind: "note", count: 1, mount: "head.crown" });
      }, delay);
      delay += 80;
    }
  };

  // Keep main pet label synced if user edits skin in Studio
  useEffect(() => {
    setActors((prev) =>
      prev.map((a) => (a.isMain ? { ...a, label: m.skin.name } : a)),
    );
  }, [m.skin.name]);

  // Mount / reconcile live createPet() controllers for every actor in the squad
  useEffect(() => {
    const activeIds = new Set(actors.map((a) => a.id));

    // Destroy removed actors
    for (const [id, pet] of [...petsRef.current.entries()]) {
      if (!activeIds.has(id)) {
        pet.destroy();
        petsRef.current.delete(id);
        mountedSigsRef.current.delete(id);
        bodiesRef.current.delete(id);
        contactActiveRef.current.delete(id);
      }
    }

    const stage = stageRef.current;
    const rect = stage?.getBoundingClientRect();
    const targetSize = computePetSize(rect?.width ?? 800, actors.length);
    const layoutPts = rect
      ? layoutPetGroup(
          actors.length,
          {
            width: rect.width,
            height: rect.height,
            padX: 14,
            padTop: rect.width < 520 ? 44 : 50,
            padBottom: rect.width < 520 ? 48 : 30,
          },
          targetSize,
        )
      : [];

    let sizeChanged = false;
    for (const body of bodiesRef.current.values()) {
      if (body.size !== targetSize) {
        body.size = targetSize;
        sizeChanged = true;
      }
    }

    let spawnedNew = false;
    actors.forEach((slot, idx) => {
      const sig = slot.isMain
        ? `${rendererMode}:main:${m.skin.id}`
        : `${rendererMode}:buddy:${slot.presetIdx}:${slot.propIdx}`;
      const prevSig = mountedSigsRef.current.get(slot.id);
      const host = hostElsRef.current.get(slot.id);
      if (!host) return;

      if (!bodiesRef.current.has(slot.id)) {
        const pt = layoutPts[idx] ?? { x: 40 + idx * 140, y: 120 };
        bodiesRef.current.set(slot.id, {
          id: slot.id,
          x: pt.x,
          y: pt.y,
          vx: 0,
          vy: 0,
          size: targetSize,
          dragged: false,
          wallContact: null,
        });
        spawnedNew = true;
      }

      if (prevSig === sig && petsRef.current.has(slot.id)) return;

      // Remount this pet cleanly
      petsRef.current.get(slot.id)?.destroy();
      const config = slot.isMain
        ? m.export()
        : buildBuddyConfig(slot.presetIdx, slot.propIdx).config;
      const pet = createPet({
        container: host,
        renderer: rendererMode,
        registry,
        config,
        idleDozeAfter: 0,
      });
      pet.setSignal("energy", energySignalRef.current);
      if (slot.id === selectedIdRef.current) {
        for (const preset of MIXER_LAYERS) {
          if (activeLayersRef.current[preset.id]) {
            pet.playLayer(preset.clip, {
              id: preset.id,
              weight: layerWeightRef.current,
              blendMode: preset.blendMode,
            });
          }
        }
      }
      petsRef.current.set(slot.id, pet);
      mountedSigsRef.current.set(slot.id, sig);

      pet.on("tap", (e) => {
        setSelectedId(slot.id);
        focusRef.current = { id: slot.id, until: performance.now() + 1800 };
        if (!e.attachment) pushEvent(labelFor(slot.id), `tap · ${e.region}`);
      });
      pet.on("prop.tap", (e) => {
        setSelectedId(slot.id);
        handlePropTap(slot.id, pet, e.type);
      });
      pet.on("pet", (e) => {
        pushEvent(labelFor(slot.id), `pet · 轻抚 ${(e.intensity * 100).toFixed(0)}%`);
        if (!slot.isMain) {
          pet.emitCue({ kind: "heart", count: 1, mount: "head.crown" });
        }
      });
      pet.on("attachments.change", (e) => {
        pushEvent(labelFor(slot.id), `attachments · ${e.attachments.length} 件`);
      });
      pet.on("sequence.end", (e) => {
        if (slot.id === selectedIdRef.current) setActiveSeq(null);
        pushEvent(
          labelFor(slot.id),
          `sequence · ${e.id ?? "show"} (${e.interrupted ? "打断" : "完成"})`,
        );
      });
      pet.on("prop.state", (e) => {
        pushEvent(labelFor(slot.id), `prop.state · ${e.state}`);
      });

      if (!slot.isMain) {
        pet.impulse({ y: -1.4, squash: -0.55 });
        pet.emitCue({ kind: "sparkle", count: 2, mount: "head.crown" });
      }
    });

    if (sizeChanged || spawnedNew) {
      arrangeCrowd(actors);
    } else {
      applyAllPositions();
    }
  }, [actors, m.skin.id, rendererMode]);

  useEffect(() => {
    const pet = petsRef.current.get(selectedId);
    if (!pet) return;
    const ids = new Set(pet.getLayers().map((l) => l.id));
    const next: Record<string, boolean> = {};
    for (const preset of MIXER_LAYERS) {
      if (ids.has(preset.id)) next[preset.id] = true;
    }
    setActiveLayers(next);
  }, [selectedId, rendererMode]);

  // Cleanup all mounted controllers on unmount
  useEffect(() => {
    return () => {
      for (const pet of petsRef.current.values()) pet.destroy();
      petsRef.current.clear();
      mountedSigsRef.current.clear();
      bodiesRef.current.clear();
    };
  }, []);

  // 60fps N-pet soft-body physics, multi-sided squish & crowd gaze loop powered by @mofli/core stepPetGroup!
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const stage = stageRef.current;
      if (stage && bodiesRef.current.size > 0) {
        const rect = stage.getBoundingClientRect();
        const bodies = actorsRef.current
          .map((a) => bodiesRef.current.get(a.id))
          .filter((b): b is PetCrowdBody => Boolean(b));

        const isGroupGreet = now < greetGazeUntilRef.current;
        const activeFocus =
          draggingIdRef.current ??
          (!isGroupGreet && focusRef.current.id && now < focusRef.current.until
            ? focusRef.current.id
            : null);

        // Host-driven 2D free-roam hopping demo: host plans full-stage 2D targets (up/down/left/right/diagonal)
        // with parabolic lift, while Mofli SDK embodies crouch anticipation, airborne lean/stretch & landing squash!
        const savedBallisticVel = new Map<string, { vx: number; vy: number }>();
        if (freeHoppingRef.current) {
          const padBottom = rect.width < 520 ? 64 : 78;
          const pickNextTarget = (b: PetCrowdBody) => {
            const minX = 16;
            const maxX = Math.max(minX, rect.width - 16 - b.size);
            const minY = 58;
            const maxY = Math.max(minY, rect.height - padBottom - b.size);
            const spanX = maxX - minX;
            const spanY = maxY - minY;
            const maxReach = Math.min(280, Math.max(110, Math.hypot(spanX, spanY) * 0.48));
            const minReach = Math.min(95, maxReach * 0.55);

            let bestX = b.x;
            let bestY = b.y;
            let bestScore = -Infinity;
            for (let tries = 0; tries < 8; tries++) {
              // Bias angle softly inward when close to stage edges so pets roam the entire 2D canvas
              const cx = minX + spanX * 0.5;
              const cy = minY + spanY * 0.5;
              const toCenterAngle = Math.atan2(cy - b.y, cx - b.x);
              const edgeBias =
                b.x < minX + 56 ||
                b.x > maxX - 56 ||
                b.y < minY + 52 ||
                b.y > maxY - 52
                  ? 0.55
                  : 0.15;
              const angle =
                Math.random() < edgeBias
                  ? toCenterAngle + (Math.random() - 0.5) * 1.5
                  : Math.random() * Math.PI * 2;
              const dist = minReach + Math.random() * Math.max(10, maxReach - minReach);
              const tx = Math.max(minX, Math.min(maxX, b.x + Math.cos(angle) * dist));
              const ty = Math.max(minY, Math.min(maxY, b.y + Math.sin(angle) * dist));
              const travel = Math.hypot(tx - b.x, ty - b.y);
              let minPeerDist = Infinity;
              for (const other of bodies) {
                if (other.id === b.id) continue;
                const d = Math.hypot(tx - other.x, ty - other.y);
                if (d < minPeerDist) minPeerDist = d;
              }
              const clearBonus = Math.min(minPeerDist, b.size * 1.15);
              const score = travel * 0.85 + clearBonus * 1.1;
              if (score > bestScore) {
                bestScore = score;
                bestX = tx;
                bestY = ty;
              }
            }
            const dx = bestX - b.x;
            const dy = bestY - b.y;
            const dist = Math.hypot(dx, dy);
            const bigHop = Math.random() < 0.36;
            const clampSlide = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
            const rawSlideX = clampSlide(dx * 0.065, 13);
            const rawSlideY = clampSlide(dy * 0.05, 8);
            const landX = Math.max(minX, Math.min(maxX, bestX - rawSlideX));
            const landY = Math.max(minY, Math.min(maxY, bestY - rawSlideY));
            return {
              targetX: landX,
              targetY: landY,
              slideX: bestX - landX,
              slideY: bestY - landY,
              dir: Math.max(-1, Math.min(1, dx / Math.max(95, dist * 0.72))),
              peakLift: (bigHop ? 104 : 72) + Math.min(50, dist * 0.18),
              airDur: 0.44 + Math.min(0.16, dist / 1100) + (bigHop ? 0.06 : 0),
              intensity: bigHop ? 0.92 : 0.78,
            };
          };

          for (const b of bodies) {
            const pet = petsRef.current.get(b.id);
            if (!pet) continue;
            if (b.dragged) {
              hopBrainsRef.current.delete(b.id);
              stageHopsRef.current.delete(b.id);
              setActorShadow(b.id, b.x, b.y, b.size, 0, 0);
              pet.clearLocomotion();
              continue;
            }
            if (stageHopsRef.current.has(b.id)) continue;

            let brain = hopBrainsRef.current.get(b.id);
            if (!brain) {
              const idx = Math.max(0, bodies.indexOf(b));
              const plan = pickNextTarget(b);
              aimGazeToward(
                b,
                pet,
                rect,
                plan.targetX + plan.slideX + b.size * 0.5,
                plan.targetY + plan.slideY + b.size * 0.5,
              );
              brain = {
                mode: "crouch",
                timer: 0,
                crouchDur: 0.19 + idx * 0.06,
                elapsed: 0,
                airDur: plan.airDur,
                startX: b.x,
                startY: b.y,
                targetX: plan.targetX,
                targetY: plan.targetY,
                slideX: plan.slideX,
                slideY: plan.slideY,
                peakLift: plan.peakLift,
                dir: plan.dir,
                intensity: plan.intensity,
              };
              hopBrainsRef.current.set(b.id, brain);
            }

            if (brain.mode === "rest") {
              b.vx *= Math.exp(-dt * 12);
              b.vy *= Math.exp(-dt * 12);
              setActorShadow(b.id, b.x, b.y, b.size, 0, 0);
              brain.timer -= dt;
              if (brain.timer <= 0) {
                const plan = pickNextTarget(b);
                aimGazeToward(
                  b,
                  pet,
                  rect,
                  plan.targetX + plan.slideX + b.size * 0.5,
                  plan.targetY + plan.slideY + b.size * 0.5,
                );
                brain.mode = "crouch";
                brain.crouchDur = 0.2;
                brain.elapsed = 0;
                brain.startX = b.x;
                brain.startY = b.y;
                brain.targetX = plan.targetX;
                brain.targetY = plan.targetY;
                brain.slideX = plan.slideX;
                brain.slideY = plan.slideY;
                brain.peakLift = plan.peakLift;
                brain.airDur = plan.airDur;
                brain.dir = plan.dir;
                brain.intensity = plan.intensity;
              }
            } else if (brain.mode === "crouch") {
              b.vx = 0;
              b.vy = 0;
              brain.elapsed += dt;
              const cu = Math.min(1, brain.elapsed / brain.crouchDur);
              const coil = Math.sin(cu * Math.PI * 0.5);
              setActorShadow(b.id, b.x, b.y, b.size, 0, 0.55 * coil, coil * 0.85);
              pet.setLocomotion({
                vx: 0,
                vy: 0,
                grounded: true,
                phase: "crouch",
                intensity: brain.intensity * (0.25 + 0.75 * coil),
                facing: brain.dir,
              });
              if (cu >= 1) {
                brain.mode = "air";
                brain.elapsed = 0;
                brain.startX = b.x;
                brain.startY = b.y;
              }
            } else if (brain.mode === "air") {
              brain.elapsed += dt;
              const u = Math.min(1, brain.elapsed / brain.airDur);
              const ux = u * 0.65 + (1 - Math.pow(1 - u, 1.85)) * 0.35;
              const lift = 4 * u * (1 - u) * brain.peakLift;
              const prevX = b.x;
              const prevY = b.y;
              b.x = brain.startX + (brain.targetX - brain.startX) * ux;
              const groundY = brain.startY + (brain.targetY - brain.startY) * ux;
              b.y = Math.max(46, groundY - lift);
              const instVx = (b.x - prevX) / Math.max(0.004, dt);
              const instVy = (b.y - prevY) / Math.max(0.004, dt);
              setActorShadow(b.id, b.x, groundY, b.size, lift, 0.75, 0);

              if (u >= 1) {
                b.x = brain.targetX;
                b.y = brain.targetY;
                b.vx = 0;
                b.vy = 0;
                brain.mode = "settle";
                brain.elapsed = 0;
                pet.setLocomotion({
                  vx: 0,
                  vy: 0,
                  grounded: true,
                  phase: "land",
                  intensity: brain.intensity,
                  facing: brain.dir,
                });
              } else {
                // Smoothly swell launch velocity over first 18% of flight so takeoff tilt & stretch glide in
                const launchRamp = Math.sin(Math.min(1, u / 0.18) * Math.PI * 0.5);
                pet.setLocomotion({
                  vx: Math.max(-3.5, Math.min(3.5, (instVx / b.size) * 1.1 * launchRamp)),
                  vy: Math.max(-3.5, Math.min(3.5, (instVy / b.size) * 0.56 * launchRamp)),
                  grounded: false,
                  phase: "airborne",
                  facing: brain.dir,
                });
              }
            } else if (brain.mode === "settle") {
              brain.elapsed += dt;
              const su = Math.min(1, brain.elapsed / 0.26);
              const glide = 1 - Math.pow(1 - Math.min(1, su / 0.65), 3);
              b.x = brain.targetX + brain.slideX * glide;
              b.y = brain.targetY + brain.slideY * glide;
              const shadowFade = 1 - su;
              const cushionSpread = Math.sin(Math.min(1, su * 1.5) * Math.PI);
              setActorShadow(b.id, b.x, b.y, b.size, 0, 0.72 * shadowFade, cushionSpread * 0.9);
              if (su >= 1) {
                brain.mode = "rest";
                brain.timer = 0.55 + Math.random() * 0.75;
              }
            }
            // Stash host trajectory velocity so stepPetGroup resolves soft-body contacts & gaze
            // without damping or double-integrating the jump arc!
            savedBallisticVel.set(b.id, { vx: 0, vy: 0 });
            b.vx = 0;
            b.vy = 0;
          }
        }

        // One-shot / combo real-displacement stage hops (smooth anticipation -> ease-out parabolic arc -> landing slide settle)
        let stageHopMoved = false;
        if (stageHopsRef.current.size > 0) {
          for (const [id, hop] of [...stageHopsRef.current.entries()]) {
            const b = bodiesRef.current.get(id);
            const pet = petsRef.current.get(id);
            if (!b || !pet || b.dragged) {
              stageHopsRef.current.delete(id);
              if (b) setActorShadow(id, b.x, b.y, b.size, 0, 0);
              pet?.clearLocomotion();
              continue;
            }
            stageHopMoved = true;
            hop.elapsed += dt;
            if (hop.phase === "crouch") {
              const cu = Math.min(1, hop.elapsed / hop.crouchDur);
              const coil = Math.sin(cu * Math.PI * 0.5);
              setActorShadow(id, b.x, b.y, b.size, 0, 0.58 * coil, coil * 0.9);
              pet.setLocomotion({
                vx: 0,
                vy: 0,
                grounded: true,
                phase: "crouch",
                intensity: hop.intensity * (0.25 + 0.75 * coil),
                facing: hop.dir,
              });
              if (cu >= 1) {
                hop.phase = "air";
                hop.elapsed = 0;
              }
            } else if (hop.phase === "air") {
              const u = Math.min(1, hop.elapsed / hop.airDur);
              const ux = u * 0.65 + (1 - Math.pow(1 - u, 1.85)) * 0.35;
              const lift = 4 * u * (1 - u) * hop.peakLift;
              const prevX = b.x;
              const prevY = b.y;
              b.x = hop.startX + (hop.targetX - hop.startX) * ux;
              b.y = Math.max(46, hop.startY - lift);
              const instVx = (b.x - prevX) / Math.max(0.004, dt);
              const instVy = (b.y - prevY) / Math.max(0.004, dt);
              setActorShadow(id, b.x, hop.startY, b.size, lift, 0.76, 0);
              if (u >= 1) {
                b.x = hop.targetX;
                b.y = hop.startY;
                pet.setLocomotion({
                  vx: 0,
                  vy: 0,
                  grounded: true,
                  phase: "land",
                  intensity: hop.intensity,
                  facing: hop.dir,
                });
                hop.onLand?.();
                hop.phase = "settle";
                hop.elapsed = 0;
              } else {
                const launchRamp = Math.sin(Math.min(1, u / 0.18) * Math.PI * 0.5);
                pet.setLocomotion({
                  vx: Math.max(-3.5, Math.min(3.5, (instVx / b.size) * 1.1 * launchRamp)),
                  vy: Math.max(-3.5, Math.min(3.5, (instVy / b.size) * 0.56 * launchRamp)),
                  grounded: false,
                  phase: "airborne",
                  facing: hop.dir,
                });
              }
            } else if (hop.phase === "settle") {
              const su = Math.min(1, hop.elapsed / 0.24);
              const glide = 1 - Math.pow(1 - Math.min(1, su / 0.7), 3);
              b.x = hop.targetX + hop.slideX * glide;
              b.y = hop.startY;
              const cushionSpread = Math.sin(Math.min(1, su * 1.5) * Math.PI);
              setActorShadow(id, b.x, b.y, b.size, 0, 0.72 * (1 - su), cushionSpread * 0.95);
              if (su >= 1) {
                setActorShadow(id, b.x, b.y, b.size, 0, 0);
                if (hop.queue.length > 0) {
                  hop.phase = "pause";
                  hop.elapsed = 0;
                } else {
                  stageHopsRef.current.delete(id);
                }
              }
            } else if (hop.phase === "pause") {
              if (hop.elapsed >= hop.pauseDur) {
                const next = hop.queue.shift();
                if (!next) {
                  stageHopsRef.current.delete(id);
                } else {
                  const minX = 12;
                  const maxX = Math.max(minX, rect.width - 12 - b.size);
                  const desiredX = b.x + next.dx;
                  let finalX = Math.max(minX, Math.min(maxX, desiredX));
                  let dir = next.dx === 0 ? 0 : Math.sign(next.dx);
                  if (next.dx !== 0 && Math.abs(finalX - b.x) < 16) {
                    finalX = Math.max(minX, Math.min(maxX, b.x - next.dx));
                    dir = Math.sign(finalX - b.x);
                  }
                  const slideX = Math.max(-12, Math.min(12, (finalX - b.x) * 0.07));
                  aimGazeToward(b, pet, rect, finalX + b.size * 0.5 + dir * 70, b.y + b.size * 0.5 - 24);
                  hop.phase = "crouch";
                  hop.elapsed = 0;
                  hop.crouchDur = 0.19;
                  hop.airDur = next.airDur ?? 0.46;
                  hop.startX = b.x;
                  hop.startY = b.y;
                  hop.targetX = finalX - slideX;
                  hop.slideX = slideX;
                  hop.peakLift = next.lift;
                  hop.dir = dir;
                  hop.intensity = Math.min(1, Math.max(0.7, next.lift / 105));
                  hop.onLand = next.onLand;
                }
              }
            }
            savedBallisticVel.set(id, { vx: 0, vy: 0 });
            b.vx = 0;
            b.vy = 0;
          }
        }

        const res = stepPetGroup(
          bodies,
          { minX: 10, maxX: rect.width - 10, minY: 46, maxY: rect.height - 16 },
          dt,
          {
            focusId: activeFocus,
            gazeMode: isGroupGreet ? "centroid" : "autonomous",
          },
        );

        // Restore host ballistic velocities after stepPetGroup contact/gaze resolution
        for (const [id, vel] of savedBallisticVel) {
          const b = bodiesRef.current.get(id);
          if (b && !b.dragged) {
            b.vx = vel.vx + b.vx * 0.35;
            b.vy = vel.vy;
          }
        }

        // Apply motion inertia for freely gliding pets (skip when host active locomotion drives them)
        for (const b of bodies) {
          if (b.dragged || freeHoppingRef.current) continue;
          const speed = Math.hypot(b.vx, b.vy);
          if (speed > 8) {
            petsRef.current.get(b.id)?.feedMotion({
              vx: Math.max(-3, Math.min(3, (b.vx / b.size) * 0.42)),
              vy: Math.max(-3, Math.min(3, (b.vy / b.size) * 0.42)),
            });
          }
        }

        // Wall bounces
        for (const wb of res.wallBounces) {
          const pet = petsRef.current.get(wb.id);
          if (!pet) continue;
          pet.impulse({
            x: wb.hitX,
            y: wb.hitY,
            spin: wb.hitX * 0.7,
            squash: 0.75,
          });
          pet.emitCue({ kind: "sparkle", count: 2, mount: "head.crown" });
          pushEvent(labelFor(wb.id), "wall.bounce · 弹性回弹");
        }

        // Elastic pet-to-pet billiard collisions
        for (const col of res.collisions) {
          const petA = petsRef.current.get(col.aId);
          const petB = petsRef.current.get(col.bId);
          petA?.impulse({
            x: -col.nx * col.jolt,
            y: -col.ny * col.jolt,
            spin: -col.nx * col.jolt * 0.65,
            squash: 0.72,
          });
          petB?.impulse({
            x: col.nx * col.jolt,
            y: col.ny * col.jolt,
            spin: col.nx * col.jolt * 0.65,
            squash: 0.72,
          });
          if (now - lastCollisionFxAtRef.current > 360) {
            lastCollisionFxAtRef.current = now;
            petA?.emitCue({ kind: "sparkle", count: 2, mount: "head.crown" });
            petB?.emitCue({ kind: "sparkle", count: 2, mount: "head.crown" });
            pushEvent("多宠", `collide · ${labelFor(col.aId)} ⇄ ${labelFor(col.bId)}`);
          }
        }

        // Multi-directional soft-body contacts (supports 3-pet sandwich squish + wall pin!)
        for (const b of bodies) {
          const pet = petsRef.current.get(b.id);
          if (!pet) continue;
          const contacts = res.contactsById[b.id] ?? [];
          if (contacts.length > 0) {
            pet.setContacts(contacts);
            contactActiveRef.current.add(b.id);
          } else if (contactActiveRef.current.has(b.id)) {
            pet.clearContact();
            contactActiveRef.current.delete(b.id);
          }
        }

        if (res.moved || freeHoppingRef.current || stageHopMoved) applyAllPositions();

        // Mutual eye-contact sparkle: whenever two pets' free glances happen to meet, both pop stars!
        for (const ec of res.eyeContacts) {
          const petA = petsRef.current.get(ec.aId);
          const petB = petsRef.current.get(ec.bId);
          petA?.emitCue({ kind: "star", count: 2, mount: "head.crown" });
          petB?.emitCue({ kind: "star", count: 2, mount: "head.crown" });
          petA?.impulse({ y: -0.78, squash: -0.35 });
          petB?.impulse({ y: -0.78, squash: -0.35 });
          pushEvent("对视", `${labelFor(ec.aId)} ✦ ${labelFor(ec.bId)} 冒星星`);
        }

        // Apply each pet's independent idle glance (skip mid-hop so locomotion gaze leads naturally)
        for (const b of bodies) {
          const brain = hopBrainsRef.current.get(b.id);
          if (freeHoppingRef.current && brain && brain.mode !== "rest") continue;
          if (stageHopsRef.current.has(b.id)) continue;
          const g = res.gazeById[b.id];
          const pet = petsRef.current.get(b.id);
          if (!g || !pet) continue;
          pet.lookAtClientPoint(rect.left + g.x, rect.top + g.y, {
            attention: g.attention,
            radius: g.radius,
          });
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    const onResize = () => arrangeCrowd(actorsRef.current);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const startActorDrag = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const stage = stageRef.current;
    const pet = petsRef.current.get(id);
    const body = bodiesRef.current.get(id);
    if (!stage || !pet || !body) return;

    setSelectedId(id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const originX = body.x;
    const originY = body.y;
    let lastX = e.clientX;
    let lastY = e.clientY;
    let lastAt = performance.now() / 1000;
    let moved = false;
    let smoothVx = 0;
    let smoothVy = 0;
    body.vx = 0;
    body.vy = 0;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY);
      if (!moved && dist > 6) {
        moved = true;
        draggingIdRef.current = id;
        body.dragged = true;
        focusRef.current = { id, until: performance.now() + 2400 };
        pet.stopSequence();
        pushEvent(labelFor(id), "drag · start");
      }
      if (!moved) return;
      const rect = stage.getBoundingClientRect();
      const maxX = Math.max(10, rect.width - body.size - 10);
      const maxY = Math.max(46, rect.height - body.size - 16);
      const rawX = originX + (ev.clientX - startClientX);
      const rawY = originY + (ev.clientY - startClientY);
      body.x = Math.max(10, Math.min(maxX, rawX));
      body.y = Math.max(46, Math.min(maxY, rawY));

      const overX = rawX < 10 ? rawX - 10 : rawX > maxX ? rawX - maxX : 0;
      const overY = rawY < 46 ? rawY - 46 : rawY > maxY ? rawY - maxY : 0;
      const overDist = Math.hypot(overX, overY);
      body.wallContact =
        overDist > 3
          ? {
              nx: overX / overDist,
              ny: overY / overDist,
              depth: Math.min(1, overDist / (body.size * 0.24)),
            }
          : null;

      const nowSec = performance.now() / 1000;
      const dtSec = Math.max(0.008, nowSec - lastAt);
      const rawVx = (ev.clientX - lastX) / dtSec;
      const rawVy = (ev.clientY - lastY) / dtSec;
      smoothVx = smoothVx * 0.55 + rawVx * 0.45;
      smoothVy = smoothVy * 0.55 + rawVy * 0.45;
      lastX = ev.clientX;
      lastY = ev.clientY;
      lastAt = nowSec;
      applyAllPositions();
      pet.feedMotion({
        vx: Math.max(-3.5, Math.min(3.5, (smoothVx / body.size) * 0.45)),
        vy: Math.max(-3.5, Math.min(3.5, (smoothVy / body.size) * 0.45)),
      });
    };

    const onEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      if (moved) {
        draggingIdRef.current = null;
        body.dragged = false;
        body.wallContact = null;
        const holdDecay = Math.exp(-Math.max(0, performance.now() / 1000 - lastAt) * 18);
        smoothVx *= holdDecay;
        smoothVy *= holdDecay;
        const speed = Math.hypot(smoothVx, smoothVy);
        body.vx = Math.max(-950, Math.min(950, smoothVx * 0.55));
        body.vy = Math.max(-950, Math.min(950, smoothVy * 0.55));
        if (speed > 140) {
          pet.impulse({
            x: Math.max(-2.2, Math.min(2.2, (smoothVx / body.size) * 0.36)),
            y: Math.max(-2.2, Math.min(2.2, (smoothVy / body.size) * 0.36)),
            spin: Math.max(-2, Math.min(2, (smoothVx / body.size) * 0.28)),
            squash: 0.48,
          });
        }
        pushEvent(labelFor(id), `drag · end (v=${Math.round(speed)}px/s)`);

        // Multi-pet proximity cuddle: gently placing next to ANY neighbor(s) makes all of them lean inward!
        if (speed < 340 && bodiesRef.current.size >= 2) {
          const rect = stage.getBoundingClientRect();
          const cAx = rect.left + body.x + body.size * 0.5;
          const cAy = rect.top + body.y + body.size * 0.5;
          const cuddleRange = body.size * 0.96;
          const closeNeighbors: PetCrowdBody[] = [];
          for (const other of bodiesRef.current.values()) {
            if (other.id === id) continue;
            const d = Math.hypot(
              other.x + other.size * 0.5 - (body.x + body.size * 0.5),
              other.y + other.size * 0.5 - (body.y + body.size * 0.5),
            );
            if (d < cuddleRange) closeNeighbors.push(other);
          }
          if (closeNeighbors.length > 0) {
            // Aim placed pet at its closest neighbor, and every close neighbor back at the placed pet!
            closeNeighbors.sort(
              (u, v) =>
                Math.hypot(u.x - body.x, u.y - body.y) -
                Math.hypot(v.x - body.x, v.y - body.y),
            );
            const primary = closeNeighbors[0]!;
            const pX = rect.left + primary.x + primary.size * 0.5;
            const pY = rect.top + primary.y + primary.size * 0.5;
            const gazeRad = Math.max(84, body.size * 0.52);
            pet.lookAtClientPoint(pX, pY, { attention: 1, radius: gazeRad });
            if (body.gaze) {
              body.gaze.lockPeerId = primary.id;
              body.gaze.lockTimer = 1.9;
            }
            const dirMain = primary.x >= body.x ? 1 : -1;
            pet.impulse({ x: dirMain * 0.48, y: -0.9, spin: dirMain * 0.38 });
            pet.emitCue({ kind: "heart", count: 1, mount: "head.crown" });
            pet.react("happy", 1.8);

            for (const nb of closeNeighbors) {
              const nbPet = petsRef.current.get(nb.id);
              if (!nbPet) continue;
              nbPet.lookAtClientPoint(cAx, cAy, { attention: 1, radius: Math.max(84, nb.size * 0.52) });
              if (nb.gaze) {
                nb.gaze.lockPeerId = id;
                nb.gaze.lockTimer = 1.9;
              }
              const dirNb = body.x >= nb.x ? 1 : -1;
              nbPet.impulse({ x: dirNb * 0.48, y: -0.9, spin: dirNb * 0.38 });
              nbPet.emitCue({ kind: "heart", count: 1, mount: "head.crown" });
              nbPet.react("happy", 1.8);
            }
            pushEvent(
              actorsRef.current.length > 2 ? "多宠" : "双宠",
              `proximity · ${closeNeighbors.length + 1} 只贴贴问好`,
            );
          }
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  };

  const addBuddy = () => {
    setActors((prev) => {
      if (prev.length >= MAX_PETS) return prev;
      const usedPresets = new Set(prev.map((a) => a.presetIdx));
      let nextPreset = 0;
      for (let i = 0; i < characterPresets.length; i++) {
        const candidate = (initialBuddyIdx + prev.length - 1 + i) % characterPresets.length;
        if (!usedPresets.has(candidate)) {
          nextPreset = candidate;
          break;
        }
      }
      const serial = nextBuddyIdRef.current++;
      const id = prev.length === 1 ? "b" : `p${serial}`;
      const domId = prev.length === 1 ? "pg-actor-b" : `pg-actor-${prev.length}`;
      const propIdx = prev.length - 1;
      const preset = characterPresets[nextPreset];
      const label = preset ? (presetNames[preset.id] ?? preset.name) : `伙伴 ${prev.length}`;
      pushEvent(label, `加入舞台 (${prev.length + 1}/${MAX_PETS})`);
      return [
        ...prev,
        { id, domId, isMain: false, label, presetIdx: nextPreset, propIdx },
      ];
    });
  };

  const removeBuddy = () => {
    setActors((prev) => {
      if (prev.length <= 1) return prev;
      const removed = prev[prev.length - 1]!;
      const next = prev.slice(0, -1);
      if (selectedIdRef.current === removed.id) {
        setSelectedId("a");
      }
      pushEvent(removed.label, `离开舞台 (剩余 ${next.length} 只)`);
      return next;
    });
  };

  const cycleBuddyPreset = () => {
    setActors((prev) => {
      if (prev.length <= 1) return prev;
      const targetId =
        selectedIdRef.current !== "a" && prev.some((a) => a.id === selectedIdRef.current)
          ? selectedIdRef.current
          : prev[prev.length - 1]!.id;
      return prev.map((slot) => {
        if (slot.id !== targetId) return slot;
        const nextPreset = (slot.presetIdx + 1) % characterPresets.length;
        const nextProp = (slot.propIdx + 1) % BUDDY_PROPS.length;
        const preset = characterPresets[nextPreset];
        const label = preset ? (presetNames[preset.id] ?? preset.name) : slot.label;
        pushEvent(label, "切换伙伴形象");
        return { ...slot, presetIdx: nextPreset, propIdx: nextProp, label };
      });
    });
  };

  const greetAll = () => {
    const stage = stageRef.current;
    const rect = stage?.getBoundingClientRect();
    const list = actorsRef.current
      .map((slot) => ({
        slot,
        pet: petsRef.current.get(slot.id),
        body: bodiesRef.current.get(slot.id),
      }))
      .filter(
        (x): x is { slot: ActorSlot; pet: PetController; body: PetCrowdBody } =>
          Boolean(x.pet && x.body),
      );
    if (list.length === 0) return;

    // Group centroid so every pet in an N-pet crowd leans inward symmetrically toward the huddle center!
    const centroidX =
      list.reduce((sum, x) => sum + x.body.x + x.body.size * 0.5, 0) / list.length;
    const centroidY =
      list.reduce((sum, x) => sum + x.body.y + x.body.size * 0.5, 0) / list.length;

    // Sort left-to-right for an adorable wave stagger!
    const ordered = [...list].sort((u, v) => u.body.x - v.body.x);
    focusRef.current = { id: null, until: 0 };
    if (ordered.length >= 2) {
      greetGazeUntilRef.current = performance.now() + 2300 + ordered.length * 105;
    }

    ordered.forEach(({ slot, pet, body }, idx) => {
      const cx = body.x + body.size * 0.5;
      const cy = body.y + body.size * 0.5;
      // Aim straight toward group centroid so left-column pets lean right and right-column pets lean left!
      // Fall back to nearest neighbor only if this pet sits right at the centroid (e.g., middle of 3-pet row).
      let tx = centroidX;
      let ty = centroidY;
      if (ordered.length >= 2 && Math.abs(centroidX - cx) < 8) {
        let bestD = Infinity;
        for (const other of ordered) {
          if (other.slot.id === slot.id) continue;
          const ox = other.body.x + other.body.size * 0.5;
          const oy = other.body.y + other.body.size * 0.5;
          const d = Math.hypot(ox - cx, oy - cy);
          if (d < bestD) {
            bestD = d;
            tx = ox;
            ty = oy;
          }
        }
      }
      const dir = tx >= cx ? 1 : -1;
      window.setTimeout(() => {
        if (rect && ordered.length >= 2) {
          pet.lookAtClientPoint(rect.left + tx, rect.top + ty, {
            attention: 1,
            radius: Math.max(84, body.size * 0.52),
          });
        }
        pet.impulse({ x: dir * 0.62, y: -1.45, spin: dir * 0.48, squash: -0.6 });
        pet.react("happy", 1.8);
        pet.emitCue({
          kind: idx % 2 === 0 ? "heart" : "sparkle",
          count: 2,
          mount: "head.crown",
        });
      }, idx * 105);
    });

    pushEvent(
      ordered.length > 1 ? `全员(${ordered.length})` : labelFor(ordered[0]!.slot.id),
      "greet · 相互靠拢打招呼",
    );
  };

  const launchStageHop = (
    id: string,
    steps: Array<{ dx: number; lift: number; airDur?: number; onLand?: () => void }>,
  ) => {
    const stage = stageRef.current;
    const b = bodiesRef.current.get(id);
    const pet = petsRef.current.get(id);
    if (!stage || !b || !pet || steps.length === 0) return;
    const rect = stage.getBoundingClientRect();
    const first = steps[0]!;
    const minX = 12;
    const maxX = Math.max(minX, rect.width - 12 - b.size);
    const desiredX = b.x + first.dx;
    let finalX = Math.max(minX, Math.min(maxX, desiredX));
    let dir = first.dx === 0 ? 0 : Math.sign(first.dx);
    if (first.dx !== 0 && Math.abs(finalX - b.x) < 16) {
      // At wall edge: softly bounce back inward or hop in place with clear lean
      finalX = Math.max(minX, Math.min(maxX, b.x - first.dx * 0.65));
      dir = Math.sign(finalX - b.x) || Math.sign(first.dx);
    }
    const slideX = Math.max(-12, Math.min(12, (finalX - b.x) * 0.07));
    // Smoothly guide pointer/idle gaze toward the upcoming landing spot so head turns organically
    // and never snaps back to stale pre-jump gaze after landing
    aimGazeToward(
      b,
      pet,
      rect,
      finalX + b.size * 0.5 + dir * 70,
      b.y + b.size * 0.5 - (dir === 0 ? 90 : 24),
    );
    // Pause free-hop brain on this pet if active so manual hop runs cleanly
    hopBrainsRef.current.delete(id);
    stageHopsRef.current.set(id, {
      phase: "crouch",
      elapsed: 0,
      crouchDur: 0.19,
      airDur: first.airDur ?? 0.46,
      pauseDur: 0.22,
      startX: b.x,
      startY: b.y,
      targetX: finalX - slideX,
      slideX,
      peakLift: first.lift,
      dir,
      intensity: Math.min(1, Math.max(0.7, first.lift / 100)),
      queue: steps.slice(1),
      onLand: first.onLand,
    });
  };

  const waveHopAll = () => {
    const ordered = [...actorsRef.current]
      .map((slot) => ({
        slot,
        pet: petsRef.current.get(slot.id),
        body: bodiesRef.current.get(slot.id),
      }))
      .filter((x) => x.pet && x.body)
      .sort((u, v) => u.body!.x - v.body!.x);
    ordered.forEach(({ slot, pet }, idx) => {
      window.setTimeout(() => {
        launchStageHop(slot.id, [{ dx: 0, lift: 112, airDur: 0.46 }]);
        pet!.emitCue({ kind: "star", count: 2, mount: "head.crown" });
      }, idx * 105);
    });
    pushEvent(`全员(${ordered.length})`, "wave · 接力人浪起跳");
  };

  const toggleFreeHopping = () => {
    const next = !freeHoppingRef.current;
    freeHoppingRef.current = next;
    setFreeHopping(next);
    hopBrainsRef.current.clear();
    stageHopsRef.current.clear();
    hideAllShadows();
    if (!next) {
      for (const pet of petsRef.current.values()) pet.clearLocomotion();
      pushEvent("全员", "locomotion · 暂停自由蹦跳");
    } else {
      pushEvent("全员", "locomotion · 开启宿主驱动自由蹦跳");
    }
  };

  const runHopCombo = () => {
    const id = selectedIdRef.current;
    const pet = getSelectedPet();
    if (!pet) return;
    launchStageHop(id, [
      { dx: -120, lift: 86, airDur: 0.44 },
      { dx: 155, lift: 98, airDur: 0.46 },
      {
        dx: -35,
        lift: 136,
        airDur: 0.52,
        onLand: () => {
          pet.emitCue({ kind: "sparkle", count: 3, mount: "head.crown" });
          pet.react("happy", 1.1);
        },
      },
    ]);
    pushEvent(selectedLabel, "locomotion · 左蹦右跳连击");
  };

  const runShow = (which: "celebrate" | "photo" | "muyu") => {
    const pet = getSelectedPet();
    if (!pet) return;
    const seqs: Record<typeof which, PetSequence> = {
      celebrate: {
        id: "celebrate",
        priority: 40,
        interruptible: true,
        steps: [
          { type: "wear", attachment: "hat", transition: { style: "drop" } },
          { type: "impulse", y: -1.7, squash: -0.7 },
          { type: "react", intent: "happy", duration: 1.55 },
          { type: "cue", cue: { kind: "sparkle", count: 3 } },
          { type: "wait", duration: 0.45 },
          { type: "cue", cue: { kind: "heart", count: 2 } },
          { type: "wait", duration: 1.1 },
          { type: "unwear", target: "hat", transition: { style: "fade" } },
        ],
      },
      photo: {
        id: "photo-shoot",
        priority: 40,
        interruptible: true,
        steps: [
          { type: "wear", attachment: "prop-camera", transition: { style: "pop" } },
          { type: "prop.state", state: "aim", duration: 0.7 },
          { type: "wait", duration: 0.6 },
          { type: "prop.state", state: "burst", duration: 1.2 },
          { type: "impulse", y: 0.9, squash: 0.55 },
          { type: "cue", cue: { kind: "sparkle", count: 3 } },
          { type: "wait", duration: 0.55 },
          { type: "cue", cue: { kind: "badge", text: "SNAP" } },
          { type: "wait", duration: 0.9 },
          { type: "prop.state", state: "idle" },
        ],
      },
      muyu: {
        id: "muyu-zen",
        priority: 40,
        interruptible: true,
        steps: [
          { type: "wear", attachment: "prop-muyu", transition: { style: "drop" } },
          { type: "prop.state", state: "calm", duration: 0.7 },
          { type: "impulse", y: 0.85, squash: 0.5 },
          { type: "cue", cue: { kind: "badge", text: "+1" } },
          { type: "wait", duration: 0.55 },
          { type: "prop.state", state: "frenzy", duration: 1.2 },
          { type: "impulse", y: 1.2, squash: 0.75 },
          { type: "cue", cue: { kind: "badge", text: "+10" } },
          { type: "wait", duration: 0.5 },
          { type: "cue", cue: { kind: "sparkle", count: 3 } },
          { type: "wait", duration: 0.75 },
          { type: "prop.state", state: "idle" },
        ],
      },
    };
    const skin = pet.getSkin();
    if ((which === "photo" || which === "muyu") && (skin.variants?.hands ?? "none") !== "paws") {
      pet.setSkin({
        ...skin,
        variants: { ...(skin.variants ?? {}), hands: "paws" },
      });
    }
    if (pet.playSequence(seqs[which])) {
      setActiveSeq(which);
      pushEvent(labelFor(selectedId), `playSequence · ${seqs[which].id}`);
    }
  };

  const toggleMixerLayer = (preset: MixerPreset) => {
    const pet = getSelectedPet();
    if (!pet) return;
    const isOn = Boolean(activeLayers[preset.id]);
    if (isOn) {
      pet.stopLayer(preset.id, 0.22);
      setActiveLayers((prev) => {
        const next = { ...prev };
        delete next[preset.id];
        return next;
      });
      pushEvent(labelFor(selectedIdRef.current), `stopLayer · ${preset.label}`);
    } else {
      pet.playLayer(preset.clip, {
        id: preset.id,
        weight: layerWeight,
        blendMode: preset.blendMode,
      });
      setActiveLayers((prev) => ({ ...prev, [preset.id]: true }));
      pushEvent(
        labelFor(selectedIdRef.current),
        `playLayer · ${preset.label} (${preset.channel})`,
      );
    }
  };

  const toggleAllMixerLayers = () => {
    const pet = getSelectedPet();
    if (!pet) return;
    const activeCount = MIXER_LAYERS.filter((l) => activeLayers[l.id]).length;
    if (activeCount > 0) {
      pet.stopAllLayers(0.22);
      setActiveLayers({});
      pushEvent(labelFor(selectedIdRef.current), "stopAllLayers · 清空叠加轨");
    } else {
      const next: Record<string, boolean> = {};
      for (const preset of MIXER_LAYERS) {
        pet.playLayer(preset.clip, {
          id: preset.id,
          weight: layerWeight,
          blendMode: preset.blendMode,
        });
        next[preset.id] = true;
      }
      setActiveLayers(next);
      pushEvent(labelFor(selectedIdRef.current), "playLayer · 4 轨同步叠乘");
    }
  };

  const updateLayerWeight = (nextWeight: number) => {
    setLayerWeight(nextWeight);
    const pet = getSelectedPet();
    if (!pet) return;
    for (const preset of MIXER_LAYERS) {
      if (activeLayersRef.current[preset.id]) {
        pet.setLayerWeight(preset.id, nextWeight, 0.16);
      }
    }
  };

  const updateEnergySignal = (val: number) => {
    setEnergySignal(val);
    for (const pet of petsRef.current.values()) {
      pet.setSignal("energy", val);
    }
  };

  const wearShowcasePart = (typeId: string, name: string) => {
    const pet = getSelectedPet();
    if (!pet) return;
    pet.wear(typeId, { style: "pop", duration: 0.34 });
    if (typeId === "signal-antenna") {
      pet.setSignal("energy", energySignal);
    }
    pushEvent(labelFor(selectedIdRef.current), `wear · ${name}`);
  };

  const captureSnapshot = () => {
    const pet = getSelectedPet();
    if (!pet) return;
    const snap = pet.snapshot();
    const who = labelFor(selectedIdRef.current);
    setSavedSnapshot({ actorId: selectedIdRef.current, label: who, data: snap });
    pushEvent(who, `snapshot · 已保存 (${snap.layers.length} 轨)`);
  };

  const restoreSnapshot = () => {
    if (!savedSnapshot) return;
    const pet = petsRef.current.get(savedSnapshot.actorId) ?? getSelectedPet();
    if (!pet) return;
    pet.restore(savedSnapshot.data);
    const ids = new Set(pet.getLayers().map((l) => l.id));
    const nextLayers: Record<string, boolean> = {};
    for (const preset of MIXER_LAYERS) {
      if (ids.has(preset.id)) nextLayers[preset.id] = true;
    }
    setActiveLayers(nextLayers);
    const restoredEnergy = pet.getSignal("energy");
    if (restoredEnergy !== undefined) setEnergySignal(restoredEnergy);
    pushEvent(savedSnapshot.label, "restore · 已瞬时还原快照");
  };

  const selectedLabel = labelFor(selectedId);
  const activeLayerCount = MIXER_LAYERS.filter((l) => activeLayers[l.id]).length;

  return (
    <main className="playground">
      <section className="playground-stage-wrap" aria-label="互动剧场画布">
        <div
          ref={stageRef}
          id="playground-stage"
          className="playground-stage"
          style={{ backgroundColor: m.skin.colors.paper ?? "#f7f7f7" }}
        >
          <div className="playground-top-bar" role="toolbar" aria-label="舞台控制">
            <div className="pg-crowd-stepper" role="group" aria-label="同台宠物数量">
              <button
                type="button"
                id="pg-remove-buddy"
                className="prop-stage-btn pg-step-icon"
                disabled={actors.length <= 1}
                title="减少一只伙伴"
                aria-label="减少伙伴"
                onClick={removeBuddy}
              >
                <Minus size={11} />
              </button>
              <span className="pg-crowd-count" id="pg-crowd-count">
                <Users size={11} />
                {actors.length}/{MAX_PETS}
              </span>
              <button
                type="button"
                id="pg-add-buddy"
                className="prop-stage-btn pg-step-icon"
                disabled={actors.length >= MAX_PETS}
                title="添加一只新伙伴"
                aria-label="添加伙伴"
                onClick={addBuddy}
              >
                <Plus size={11} />
              </button>
            </div>
            <i />
            <button
              type="button"
              id="pg-reset-pos"
              className="prop-stage-btn"
              title="将所有宠物整齐排列在画布中"
              onClick={() => arrangeCrowd(actorsRef.current)}
            >
              <RotateCcw size={11} />
              <span>排列</span>
            </button>
            <i />
            <div className="pg-renderer-seg" role="group" aria-label="渲染引擎切换">
              <button
                type="button"
                id="pg-renderer-svg"
                className="prop-stage-btn"
                aria-pressed={rendererMode === "svg"}
                title="SVG + WebGL2 材质渲染器"
                onClick={() => {
                  if (rendererMode !== "svg") {
                    setRendererMode("svg");
                    pushEvent("舞台", "renderer · SVG");
                  }
                }}
              >
                SVG
              </button>
              <button
                type="button"
                id="pg-renderer-canvas"
                className="prop-stage-btn"
                aria-pressed={rendererMode === "canvas"}
                title="无 DOM Canvas2D 渲染器"
                onClick={() => {
                  if (rendererMode !== "canvas") {
                    setRendererMode("canvas");
                    pushEvent("舞台", "renderer · Canvas2D");
                  }
                }}
              >
                Canvas
              </button>
            </div>
          </div>

          {actors.map((slot) => (
            <div
              key={`shadow-${slot.id}`}
              className="playground-actor-shadow"
              aria-hidden="true"
              ref={(el) => {
                if (el) shadowElsRef.current.set(slot.id, el);
                else shadowElsRef.current.delete(slot.id);
              }}
            />
          ))}

          {actors.map((slot) => {
            const isSel = selectedId === slot.id;
            return (
              <div
                key={slot.id}
                id={slot.domId}
                ref={(el) => {
                  if (el) actorElsRef.current.set(slot.id, el);
                  else actorElsRef.current.delete(slot.id);
                }}
                className="playground-actor"
                onPointerDown={(e) => startActorDrag(slot.id, e)}
              >
                <div
                  className="playground-pet-host"
                  ref={(el) => {
                    if (el) hostElsRef.current.set(slot.id, el);
                    else hostElsRef.current.delete(slot.id);
                  }}
                />
                <span className={`playground-actor-tag${isSel ? " is-selected" : ""}`}>
                  {slot.label}
                </span>
              </div>
            );
          })}

          <div className="playground-footer-strip">
            <span className="playground-hint">
              闲暇自由东张西望 · 两宠刚好对视会冒星星 · 拖拽撞击挤压变形
            </span>
            {events.length > 0 && (
              <div className="playground-event-log" id="pg-event-log" aria-live="polite">
                {events.slice(0, 2).map((ev) => (
                  <span key={ev.id} className="playground-event-pill">
                    <b>{ev.who}</b> {ev.text}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <aside className="playground-panel" aria-label="SDK 交互控制台">
        <div className="panel-heading">
          <span>互动剧场 · 当前：{selectedLabel}</span>
          <Sparkles size={15} />
        </div>

        <section className="pg-section">
          <div className="pg-section-head">
            <span>多宠联动与物理 ({actors.length} 只同台)</span>
            <Zap size={12} />
          </div>
          <div className="pg-btn-grid">
            <button
              type="button"
              id="pg-greet-duo"
              className="pg-chip-btn"
              onClick={greetAll}
            >
              <Heart size={11} />
              全员打招呼
            </button>
            <button
              type="button"
              id="pg-wave-hop"
              className="pg-chip-btn"
              onClick={waveHopAll}
            >
              <Sparkles size={11} />
              人浪起跳
            </button>
            <button
              type="button"
              id="pg-hop-left"
              className="pg-chip-btn"
              onClick={() => {
                launchStageHop(selectedIdRef.current, [{ dx: -130, lift: 92, airDur: 0.46 }]);
                pushEvent(selectedLabel, "hop · 向左蹦跳");
              }}
            >
              向左蹦跳
            </button>
            <button
              type="button"
              id="pg-hop-right"
              className="pg-chip-btn"
              onClick={() => {
                launchStageHop(selectedIdRef.current, [{ dx: 130, lift: 92, airDur: 0.46 }]);
                pushEvent(selectedLabel, "hop · 向右蹦跳");
              }}
            >
              向右蹦跳
            </button>
            <button
              type="button"
              id="pg-hop-combo"
              className="pg-chip-btn"
              onClick={runHopCombo}
            >
              <Play size={11} />
              左蹦右跳连击
            </button>
            <button
              type="button"
              id="pg-free-hop"
              className="pg-chip-btn"
              aria-pressed={freeHopping}
              onClick={toggleFreeHopping}
            >
              <Zap size={11} />
              {freeHopping ? "停止自由蹦跳" : "自由蹦跳演示"}
            </button>
            <button
              type="button"
              id="pg-impulse-hop"
              className="pg-chip-btn"
              onClick={() => {
                getSelectedPet()?.impulse({ y: -1.8, squash: -0.75 });
                pushEvent(selectedLabel, "impulse · 弹跳");
              }}
            >
              垂直弹跳
            </button>
            <button
              type="button"
              id="pg-impulse-bonk"
              className="pg-chip-btn"
              onClick={() => {
                getSelectedPet()?.impulse({ x: 1.9, spin: 1.5, squash: 0.7 });
                pushEvent(selectedLabel, "impulse · 侧向轻撞");
              }}
            >
              侧向轻撞
            </button>
            <button
              type="button"
              className="pg-chip-btn"
              disabled={actors.length >= MAX_PETS}
              onClick={addBuddy}
            >
              <Plus size={11} />
              添个伙伴
            </button>
            <button
              type="button"
              id="pg-switch-buddy"
              className="pg-chip-btn"
              disabled={actors.length <= 1}
              onClick={cycleBuddyPreset}
            >
              <RefreshCw size={11} />
              换伙伴造型
            </button>
          </div>
        </section>

        <section className="pg-section">
          <div className="pg-section-head">
            <span>声明式小剧场编排</span>
            <Clapperboard size={12} />
          </div>
          <div className="pg-btn-grid">
            <button
              type="button"
              id="pg-seq-celebrate"
              className="pg-chip-btn"
              aria-pressed={activeSeq === "celebrate"}
              onClick={() => runShow("celebrate")}
            >
              <Play size={11} />
              庆祝登场
            </button>
            <button
              type="button"
              id="pg-seq-photo"
              className="pg-chip-btn"
              aria-pressed={activeSeq === "photo"}
              onClick={() => runShow("photo")}
            >
              <Play size={11} />
              快门连拍
            </button>
            <button
              type="button"
              id="pg-seq-muyu"
              className="pg-chip-btn"
              aria-pressed={activeSeq === "muyu"}
              onClick={() => runShow("muyu")}
            >
              <Play size={11} />
              功德连敲
            </button>
            <button
              type="button"
              id="pg-seq-stop"
              className="pg-chip-btn"
              disabled={!activeSeq}
              onClick={() => {
                getSelectedPet()?.stopSequence();
                setActiveSeq(null);
              }}
            >
              <Square size={11} />
              打断停止
            </button>
          </div>
        </section>

        <section className="pg-section" aria-label="多轨律动混合器">
          <div className="pg-section-head">
            <span>多轨律动混合 · BehaviorMixer ({activeLayerCount}/4)</span>
            <Layers size={12} />
          </div>
          <div className="pg-btn-grid">
            {MIXER_LAYERS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                id={`pg-${preset.id}`}
                className="pg-chip-btn"
                aria-pressed={Boolean(activeLayers[preset.id])}
                onClick={() => toggleMixerLayer(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="pg-slider-row">
            <label htmlFor="pg-layer-weight">混合权重</label>
            <input
              id="pg-layer-weight"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={layerWeight}
              onChange={(e) => updateLayerWeight(Number(e.target.value))}
            />
            <span>{Math.round(layerWeight * 100)}%</span>
          </div>
          <button
            type="button"
            id="pg-layers-toggle-all"
            className="pg-chip-btn"
            onClick={toggleAllMixerLayers}
          >
            <Layers size={11} />
            {activeLayerCount > 0 ? "淡出清空所有轨道" : "一键叠加全部 4 轨"}
          </button>
        </section>

        <section className="pg-section" aria-label="自定义信号与快照">
          <div className="pg-section-head">
            <span>自定义信号 · 快照还原</span>
            <SlidersHorizontal size={12} />
          </div>
          <div className="pg-btn-grid">
            <button
              type="button"
              id="pg-wear-antenna"
              className="pg-chip-btn"
              onClick={() => wearShowcasePart("signal-antenna", "感应光球触角")}
            >
              戴感应触角
            </button>
            <button
              type="button"
              id="pg-wear-tail"
              className="pg-chip-btn"
              onClick={() => wearShowcasePart("kitsune-tail", "渐变小狐尾")}
            >
              戴渐变狐尾
            </button>
          </div>
          <div className="pg-slider-row">
            <label htmlFor="pg-signal-energy">custom.energy</label>
            <input
              id="pg-signal-energy"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={energySignal}
              onChange={(e) => updateEnergySignal(Number(e.target.value))}
            />
            <span>{Math.round(energySignal * 100)}%</span>
          </div>
          <div className="pg-btn-grid">
            <button
              type="button"
              id="pg-snapshot-save"
              className="pg-chip-btn"
              onClick={captureSnapshot}
            >
              <Camera size={11} />
              保存快照
            </button>
            <button
              type="button"
              id="pg-snapshot-restore"
              className="pg-chip-btn"
              disabled={!savedSnapshot}
              onClick={restoreSnapshot}
            >
              <RotateCcw size={11} />
              还原快照
            </button>
          </div>
        </section>
      </aside>
    </main>
  );
}
