import type { AgentState } from "./agent.js";
import {
  createPet,
  type AttachmentSpecInput,
  type AttachmentTapEvent,
  type PetController,
  type PetRendererOption,
} from "./browser.js";
import type { PetRegistry } from "./pet-config.js";
import type {
  Activity,
  EngineOptions,
  Mood,
  PropStateSignal,
  Rig,
  SemanticIntent,
  SkinSurfaceStyle,
  WardrobeTransitionOptions,
} from "./index.js";

/**
 * Minimal duck-typed React subset so `@mofli/core` remains 100% zero-dependency
 * while providing a first-class typed `<MofliPet />` React component factory.
 */
export interface ReactLike {
  createElement(
    type: string,
    props: Record<string, unknown> | null,
    ...children: unknown[]
  ): unknown;
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  useRef<T>(initialValue: T): { current: T };
}

export type MofliPetProps = {
  /** Rendering backend: "svg" (default), "canvas", or a custom FrameRenderer / factory. */
  renderer?: PetRendererOption;
  /** Optional host-defined custom numeric signals hot-updated in place (`custom.<name>`). */
  signals?: Readonly<Record<string, number>>;
  className?: string;
  style?: Record<string, string | number>;
  agentState?: AgentState;
  propState?: string | PropStateSignal | null;
  intent?: SemanticIntent;
  activity?: Activity;
  mood?: Mood;
  paused?: boolean;
  debug?: boolean;
  reducedMotion?: boolean;
  idleDozeAfter?: number;
  idleGlance?: boolean;
  maxFps?: number | null;
  idleFps?: number | null;
  pauseWhenOffscreen?: boolean;
  pauseWhenHidden?: boolean;
  rigConfig?: EngineOptions["rigConfig"];
  pose?: EngineOptions["pose"];
  /** Optional runtime surface style (multi-color gradient & GPU material params) hot-updated in place. */
  surface?: SkinSurfaceStyle | null;
  /** Optional runtime attachment list diffed smoothly via setAttachments without remounting. */
  attachments?: readonly AttachmentSpecInput[];
  attachmentTransition?: WardrobeTransitionOptions;
  onPet?: (intensity: number) => void;
  onTap?: () => void;
  onPropTap?: (event: AttachmentTapEvent) => void;
  onAttachmentTap?: (event: AttachmentTapEvent) => void;
  onReady?: (controller: PetController) => void;
} & (
  | { rig: Rig; skin: unknown; registry?: never; config?: never }
  | { registry: PetRegistry; config: unknown; rig?: never; skin?: never }
);

/**
 * Create a zero-dependency React `<MofliPet />` component bound to the host app's React runtime.
 * Supports flicker-free in-place hot updates for skin, config, surface gradients, rigConfig, pose,
 * attachments, and low-power frame-rate options without destroying the underlying controller or DOM.
 *
 * Example:
 *   import React from "react";
 *   import { createReactPet } from "@mofli/core/browser";
 *   export const MofliPet = createReactPet(React);
 */
export function createReactPet(React: ReactLike) {
  return function MofliPet(props: MofliPetProps) {
    const hostRef = React.useRef<HTMLDivElement | null>(null);
    const petRef = React.useRef<PetController | null>(null);
    const didMountSkinRef = React.useRef(false);
    const didMountConfigRef = React.useRef(false);
    const callbacksRef = React.useRef({
      onPet: props.onPet,
      onTap: props.onTap,
      onPropTap: props.onPropTap,
      onAttachmentTap: props.onAttachmentTap,
      onReady: props.onReady,
    });
    callbacksRef.current = {
      onPet: props.onPet,
      onTap: props.onTap,
      onPropTap: props.onPropTap,
      onAttachmentTap: props.onAttachmentTap,
      onReady: props.onReady,
    };

    const configRigId =
      props.registry &&
      props.config &&
      typeof props.config === "object" &&
      "skin" in props.config &&
      (props.config as { skin?: { rig?: unknown } }).skin &&
      typeof (props.config as { skin?: { rig?: unknown } }).skin?.rig === "string"
        ? String((props.config as { skin?: { rig?: string } }).skin!.rig)
        : "";
    // Only remount when switching between registry/direct mode, changing registry instance, or swapping rigs.
    const mountModeKey = props.registry
      ? `registry:${configRigId}`
      : `direct:${props.rig?.id ?? ""}`;

    React.useEffect(() => {
      const container = hostRef.current;
      if (!container) return;
      didMountSkinRef.current = false;
      didMountConfigRef.current = false;
      const sharedOpts = {
        container,
        renderer: props.renderer,
        debug: props.debug,
        reducedMotion: props.reducedMotion,
        idleDozeAfter: props.idleDozeAfter,
        idleGlance: props.idleGlance,
        maxFps: props.maxFps,
        idleFps: props.idleFps,
        pauseWhenOffscreen: props.pauseWhenOffscreen,
        pauseWhenHidden: props.pauseWhenHidden,
        onPet: (intensity: number) => callbacksRef.current.onPet?.(intensity),
        onTap: () => callbacksRef.current.onTap?.(),
        onPropTap: (ev: AttachmentTapEvent) =>
          callbacksRef.current.onPropTap?.(ev),
        onAttachmentTap: (ev: AttachmentTapEvent) =>
          callbacksRef.current.onAttachmentTap?.(ev),
      };
      const pet = props.registry
        ? createPet({
            ...sharedOpts,
            registry: props.registry,
            config: props.config,
          })
        : createPet({
            ...sharedOpts,
            rig: props.rig!,
            skin: props.skin,
            rigConfig: props.rigConfig,
            pose: props.pose,
          });
      petRef.current = pet;
      if (props.surface !== undefined) {
        pet.setSurface(props.surface);
      }
      if (props.signals) {
        for (const [k, v] of Object.entries(props.signals)) {
          pet.setSignal(k, v);
        }
      }
      callbacksRef.current.onReady?.(pet);
      return () => {
        petRef.current = null;
        pet.destroy();
      };
    }, [mountModeKey, props.registry, props.rig, props.idleGlance, props.renderer]);

    const signalsKey = props.signals ? JSON.stringify(props.signals) : "";
    React.useEffect(() => {
      const pet = petRef.current;
      if (!pet || !props.signals) return;
      pet.clearSignals();
      for (const [k, v] of Object.entries(props.signals)) {
        pet.setSignal(k, v);
      }
    }, [signalsKey]);

    // Hot-update direct { skin, rigConfig, pose } in place without remounting!
    const directCharKey = !props.registry
      ? JSON.stringify({
          skin: props.skin ?? null,
          rigConfig: props.rigConfig ?? null,
          pose: props.pose ?? null,
        })
      : "";
    React.useEffect(() => {
      if (props.registry || !petRef.current) return;
      if (!didMountSkinRef.current) {
        didMountSkinRef.current = true;
        return;
      }
      petRef.current.setCharacter(
        {
          skin: props.skin,
          ...(props.rigConfig !== undefined ? { rigConfig: props.rigConfig } : {}),
          ...(props.pose !== undefined ? { pose: props.pose } : {}),
        },
        { restart: false },
      );
      if (props.surface !== undefined) {
        petRef.current.setSurface(props.surface);
      }
    }, [directCharKey]);

    // Hot-update registry { config } in place (skin, rigConfig, pose, and attachments) without remounting!
    const registryConfigKey = props.registry
      ? JSON.stringify(props.config ?? null)
      : "";
    React.useEffect(() => {
      if (!props.registry || !petRef.current) return;
      if (!didMountConfigRef.current) {
        didMountConfigRef.current = true;
        return;
      }
      petRef.current.setConfig(props.config, props.attachmentTransition);
      if (props.surface !== undefined) {
        petRef.current.setSurface(props.surface);
      }
    }, [registryConfigKey]);

    const surfaceKey =
      props.surface !== undefined ? JSON.stringify(props.surface) : "";
    React.useEffect(() => {
      if (petRef.current && props.surface !== undefined) {
        petRef.current.setSurface(props.surface);
      }
    }, [surfaceKey]);

    React.useEffect(() => {
      if (petRef.current && props.idleDozeAfter !== undefined) {
        petRef.current.setIdleDozeAfter(props.idleDozeAfter);
      }
    }, [props.idleDozeAfter]);

    React.useEffect(() => {
      if (petRef.current) {
        petRef.current.setReducedMotion(props.reducedMotion);
      }
    }, [props.reducedMotion]);

    React.useEffect(() => {
      if (petRef.current && props.maxFps !== undefined) {
        petRef.current.setMaxFps(props.maxFps);
      }
    }, [props.maxFps]);

    React.useEffect(() => {
      if (petRef.current && props.idleFps !== undefined) {
        petRef.current.setIdleFps(props.idleFps);
      }
    }, [props.idleFps]);

    React.useEffect(() => {
      if (petRef.current && props.pauseWhenOffscreen !== undefined) {
        petRef.current.setPauseWhenOffscreen(props.pauseWhenOffscreen);
      }
    }, [props.pauseWhenOffscreen]);

    React.useEffect(() => {
      if (petRef.current && props.pauseWhenHidden !== undefined) {
        petRef.current.setPauseWhenHidden(props.pauseWhenHidden);
      }
    }, [props.pauseWhenHidden]);

    React.useEffect(() => {
      if (petRef.current && props.activity) {
        petRef.current.setActivity(props.activity);
      }
    }, [props.activity]);

    React.useEffect(() => {
      if (petRef.current && props.mood) {
        petRef.current.setMood(props.mood);
      }
    }, [props.mood]);

    React.useEffect(() => {
      if (petRef.current && props.intent) {
        petRef.current.react(props.intent);
      }
    }, [props.intent]);

    React.useEffect(() => {
      if (petRef.current && props.agentState) {
        petRef.current.setAgentState(props.agentState);
      }
    }, [props.agentState]);

    const propStateKey =
      props.propState && typeof props.propState === "object"
        ? JSON.stringify(props.propState)
        : (props.propState ?? "");
    React.useEffect(() => {
      if (petRef.current && props.propState !== undefined) {
        petRef.current.setPropState(props.propState);
      }
    }, [propStateKey]);

    const attachmentsKey =
      props.attachments !== undefined
        ? JSON.stringify(
            props.attachments.map((item) =>
              typeof item === "string"
                ? item
                : "attachment" in item
                  ? {
                      id: item.id,
                      type: item.attachment.id,
                      color: item.color,
                      parameters: item.parameters,
                    }
                  : item,
            ),
          )
        : "";
    React.useEffect(() => {
      if (petRef.current && props.attachments !== undefined) {
        petRef.current.setAttachments(
          props.attachments,
          props.attachmentTransition,
        );
      }
    }, [attachmentsKey]);

    React.useEffect(() => {
      if (petRef.current && props.paused !== undefined) {
        petRef.current.setPaused(props.paused);
      }
    }, [props.paused]);

    React.useEffect(() => {
      if (petRef.current && props.debug !== undefined) {
        petRef.current.setDebug(props.debug);
      }
    }, [props.debug]);

    return React.createElement("div", {
      ref: hostRef,
      className: props.className,
      style: { width: 180, height: 180, ...props.style },
    });
  };
}
