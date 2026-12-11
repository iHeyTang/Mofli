import type { AgentState } from "./agent.js";
import {
  createPet,
  type AttachmentSpecInput,
  type AttachmentTapEvent,
  type PetController,
} from "./browser.js";
import type { PetRegistry } from "./pet-config.js";
import type {
  Activity,
  EngineOptions,
  Mood,
  PropStateSignal,
  Rig,
  SemanticIntent,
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
  rigConfig?: EngineOptions["rigConfig"];
  pose?: EngineOptions["pose"];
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

    const mountKey = props.registry
      ? JSON.stringify(props.config ?? null)
      : `${props.rig?.id ?? ""}:${JSON.stringify(props.skin ?? null)}`;

    React.useEffect(() => {
      const container = hostRef.current;
      if (!container) return;
      const pet = props.registry
        ? createPet({
            container,
            registry: props.registry,
            config: props.config,
            debug: props.debug,
            reducedMotion: props.reducedMotion,
            idleDozeAfter: props.idleDozeAfter,
            onPet: props.onPet,
            onTap: props.onTap,
            onPropTap: props.onPropTap,
            onAttachmentTap: props.onAttachmentTap,
          })
        : createPet({
            container,
            rig: props.rig!,
            skin: props.skin,
            debug: props.debug,
            reducedMotion: props.reducedMotion,
            rigConfig: props.rigConfig,
            pose: props.pose,
            idleDozeAfter: props.idleDozeAfter,
            onPet: props.onPet,
            onTap: props.onTap,
            onPropTap: props.onPropTap,
            onAttachmentTap: props.onAttachmentTap,
          });
      petRef.current = pet;
      props.onReady?.(pet);
      return () => {
        petRef.current = null;
        pet.destroy();
      };
    }, [mountKey, props.reducedMotion, props.idleDozeAfter]);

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
                  ? { id: item.id, type: item.attachment.id, color: item.color, parameters: item.parameters }
                  : item,
            ),
          )
        : "";
    React.useEffect(() => {
      if (petRef.current && props.attachments !== undefined) {
        petRef.current.setAttachments(props.attachments, props.attachmentTransition);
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
