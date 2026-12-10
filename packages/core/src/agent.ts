import type { Activity, Mood, SemanticIntent } from "./index.js";

export type AgentState =
  | "idle"
  | "listening"
  | "thinking"
  | "tooling"
  | "speaking"
  | "success"
  | "error";

export const AGENT_STATES: readonly AgentState[] = [
  "idle",
  "listening",
  "thinking",
  "tooling",
  "speaking",
  "success",
  "error",
] as const;

export interface AgentStateProfile {
  intent: SemanticIntent;
  activity: Activity;
  mood: Mood;
  duration?: number;
}

const PROFILES: Record<AgentState, AgentStateProfile> = {
  idle: { intent: "idle", activity: "idle", mood: "calm" },
  listening: { intent: "curious", activity: "waiting", mood: "curious" },
  thinking: { intent: "thinking", activity: "waiting", mood: "curious" },
  tooling: { intent: "working", activity: "working", mood: "calm" },
  speaking: { intent: "speaking", activity: "working", mood: "happy" },
  success: { intent: "success", activity: "success", mood: "happy", duration: 2.6 },
  error: { intent: "alert", activity: "waiting", mood: "curious", duration: 2.8 },
};

/** Pure mapping from AI Agent lifecycle states to rig-agnostic Mofli intents. */
export function agentStateProfile(state: AgentState): AgentStateProfile {
  if (!Object.hasOwn(PROFILES, state)) {
    throw new Error(`Invalid agent state: ${String(state)}`);
  }
  return { ...PROFILES[state] };
}

export interface AgentPetTarget {
  react(intent: SemanticIntent, duration?: number): void;
  say?(text: string, options?: { stream?: boolean; ttl?: number }): void;
  clearBubble?(): void;
}

export interface AgentAdapter {
  getState(): AgentState;
  setState(state: AgentState, message?: string, options?: { ttl?: number }): void;
  streamText(chunk: string): void;
  finishStream(nextState?: AgentState, options?: { keepBubbleMs?: number }): void;
  clearBubble(): void;
  reset(): void;
}

/**
 * Bind an LLM / AI Agent lifecycle to any Mofli companion target (createPet, <mofli-pet>, createFloatingPet).
 * Framework- and DOM-independent.
 */
export function createAgentAdapter(target: AgentPetTarget): AgentAdapter {
  let state: AgentState = "idle";
  let buffer = "";

  return {
    getState: () => state,
    setState(next: AgentState, message?: string, options?: { ttl?: number }) {
      const profile = agentStateProfile(next);
      state = next;
      if (next !== "speaking") buffer = "";
      target.react(profile.intent, profile.duration);
      if (message !== undefined) {
        if (message.trim()) {
          target.say?.(message, { stream: false, ttl: options?.ttl });
        } else {
          target.clearBubble?.();
        }
      } else if (next === "idle") {
        target.clearBubble?.();
      }
    },
    streamText(chunk: string) {
      if (!chunk) return;
      if (state !== "speaking") {
        state = "speaking";
        target.react("speaking");
      }
      buffer += chunk;
      target.say?.(buffer, { stream: true });
    },
    finishStream(nextState: AgentState = "idle", options?: { keepBubbleMs?: number }) {
      const profile = agentStateProfile(nextState);
      state = nextState;
      target.react(profile.intent, profile.duration);
      if (buffer && options?.keepBubbleMs !== 0) {
        target.say?.(buffer, {
          stream: false,
          ttl: options?.keepBubbleMs ?? 4500,
        });
      } else {
        target.clearBubble?.();
      }
      buffer = "";
    },
    clearBubble() {
      buffer = "";
      target.clearBubble?.();
    },
    reset() {
      state = "idle";
      buffer = "";
      target.react("idle");
      target.clearBubble?.();
    },
  };
}
