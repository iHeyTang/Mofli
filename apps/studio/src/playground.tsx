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
} from "lucide-react";
import {
  layoutPetGroup,
  stepPetGroup,
  type PetConfig,
  type PetCrowdBody,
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
  const [events, setEvents] = useState<EventEntry[]>([]);

  // Imperative refs for 60fps zero-rerender physics & DOM positioning
  const actorElsRef = useRef(new Map<string, HTMLDivElement>());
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

  const applyAllPositions = () => {
    for (const [id, body] of bodiesRef.current) {
      const el = actorElsRef.current.get(id);
      if (!el) continue;
      el.style.width = `${body.size}px`;
      el.style.height = `${body.size}px`;
      el.style.transform = `translate3d(${Math.round(body.x)}px, ${Math.round(body.y)}px, 0)`;
    }
  };

  const arrangeCrowd = (list: readonly ActorSlot[] = actorsRef.current) => {
    const stage = stageRef.current;
    if (!stage || list.length === 0) return;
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
        ? `main:${m.skin.id}`
        : `buddy:${slot.presetIdx}:${slot.propIdx}`;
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
        registry,
        config,
        idleDozeAfter: 0,
      });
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
  }, [actors, m.skin.id]);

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

        const res = stepPetGroup(
          bodies,
          { minX: 10, maxX: rect.width - 10, minY: 46, maxY: rect.height - 16 },
          dt,
          {
            focusId: activeFocus,
            gazeMode: isGroupGreet ? "centroid" : "autonomous",
          },
        );

        // Apply motion inertia for freely gliding pets
        for (const b of bodies) {
          if (b.dragged) continue;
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

        if (res.moved) applyAllPositions();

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

        // Apply each pet's independent idle glance (works for 1..N pets)
        for (const b of bodies) {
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

  const waveHopAll = () => {
    const ordered = [...actorsRef.current]
      .map((slot) => ({
        slot,
        pet: petsRef.current.get(slot.id),
        body: bodiesRef.current.get(slot.id),
      }))
      .filter((x) => x.pet && x.body)
      .sort((u, v) => u.body!.x - v.body!.x);
    ordered.forEach(({ pet }, idx) => {
      window.setTimeout(() => {
        pet!.impulse({ y: -1.9, squash: -0.78 });
        pet!.emitCue({ kind: "star", count: 2, mount: "head.crown" });
      }, idx * 95);
    });
    pushEvent(`全员(${ordered.length})`, "wave · 接力人浪起跳");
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

  const selectedLabel = labelFor(selectedId);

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
          </div>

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
      </aside>
    </main>
  );
}
