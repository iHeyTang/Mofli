import {
  AGENT_STATES,
  type AgentState,
} from "./agent.js";
import type { AudioSource } from "./audio.js";
import {
  createPet,
  type AttachmentSpecInput,
  type PetController,
} from "./browser.js";
import type { AttachmentRef, PetRegistry } from "./pet-config.js";
import {
  SEMANTIC_INTENTS,
  type Activity,
  type BodyContactSignal,
  type BodyMotionSignal,
  type CueSignal,
  type Mood,
  type PetSequence,
  type PhysicsImpulse,
  type PropStateSignal,
  type PropStateSpec,
  type Rig,
  type SemanticIntent,
  type SurfaceMark,
  type WardrobeTransitionOptions,
} from "./index.js";

const ELEMENT_CSS = `
:host {
  display: inline-block;
  position: relative;
  width: 160px;
  height: 160px;
}
.root {
  position: relative;
  width: 100%;
  height: 100%;
}
.stage {
  width: 100%;
  height: 100%;
}
.bubble {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  max-width: 220px;
  padding: 7px 11px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.95);
  color: #181818;
  border: 1px solid rgba(24, 24, 24, 0.12);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
  font: 12.5px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  white-space: pre-wrap;
  word-break: break-word;
  pointer-events: none;
  display: none;
}
.bubble.visible {
  display: block;
}
`;

export interface MofliPetElement extends HTMLElement {
  rig?: Rig;
  skin?: unknown;
  registry?: PetRegistry;
  config?: unknown;
  readonly controller: PetController | null;
  react(intent: SemanticIntent, duration?: number): void;
  setAgentState(state: AgentState, message?: string): void;
  setPropState(stateOrSignal: string | PropStateSignal | null | undefined): void;
  clearPropState(): void;
  getPropStates(): PropStateSpec[];
  setAttachments(
    items: readonly AttachmentSpecInput[],
    transition?: WardrobeTransitionOptions,
  ): void;
  wear(item: AttachmentSpecInput, transition?: WardrobeTransitionOptions): void;
  unwear(idOrMount: string, transition?: WardrobeTransitionOptions): void;
  clearAttachments(transition?: WardrobeTransitionOptions): void;
  getAttachments(): AttachmentRef[];
  impulse(signal: PhysicsImpulse): void;
  feedMotion(signal: BodyMotionSignal): void;
  setContact(contact: BodyContactSignal | null): void;
  setContacts(contacts: readonly BodyContactSignal[]): void;
  clearContact(): void;
  emitCue(signal: CueSignal): void;
  playSequence(sequence: PetSequence): boolean;
  stopSequence(): void;
  addMarking(mark: SurfaceMark): void;
  removeMarking(id: string): void;
  clearMarkings(): void;
  lookAtClientPoint(
    clientX: number,
    clientY: number,
    options?: { attention?: number; radius?: number },
  ): void;
  clearLookTarget(): void;
  getMountClientPoint(
    mountId: string,
    member?: string,
  ): { x: number; y: number; scale: number; visibility: number } | null;
  say(text: string, options?: { ttl?: number }): void;
  clearBubble(): void;
  connectAudio(source: AudioSource, audioContext?: AudioContext): Promise<void>;
  connectMicrophone(): Promise<void>;
}

/**
 * Register the zero-dependency `<mofli-pet>` Custom Element (idempotent).
 */
export function defineMofliElement(
  tagName = "mofli-pet",
): CustomElementConstructor {
  if (typeof customElements === "undefined") {
    throw new Error("Custom Elements API is not available in this environment");
  }
  const existing = customElements.get(tagName);
  if (existing) return existing;

  class MofliPetHTMLElement extends HTMLElement implements MofliPetElement {
    static get observedAttributes() {
      return [
        "agent-state",
        "prop-state",
        "intent",
        "activity",
        "mood",
        "bubble",
        "paused",
        "reduced-motion",
        "idle-doze",
      ];
    }

    private _rig?: Rig;
    private _skin?: unknown;
    private _registry?: PetRegistry;
    private _config?: unknown;
    private _pet: PetController | null = null;
    private _stage: HTMLDivElement;
    private _bubble: HTMLDivElement;
    private _bubbleTimer: ReturnType<typeof setTimeout> | null = null;

    constructor() {
      super();
      const shadow = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = ELEMENT_CSS;
      const root = document.createElement("div");
      root.className = "root";
      this._bubble = document.createElement("div");
      this._bubble.className = "bubble";
      this._stage = document.createElement("div");
      this._stage.className = "stage";
      root.append(this._bubble, this._stage);
      shadow.append(style, root);
    }

    get controller() {
      return this._pet;
    }
    get rig() {
      return this._rig;
    }
    set rig(value: Rig | undefined) {
      this._rig = value;
      this.remount();
    }
    get skin() {
      return this._skin;
    }
    set skin(value: unknown) {
      this._skin = value;
      if (this._pet && this._rig && !this._registry && value) {
        try {
          this._pet.setSkin(value);
          return;
        } catch {
          // fall through to remount on incompatible rig change
        }
      }
      this.remount();
    }
    get registry() {
      return this._registry;
    }
    set registry(value: PetRegistry | undefined) {
      this._registry = value;
      this.remount();
    }
    get config() {
      return this._config;
    }
    set config(value: unknown) {
      this._config = value;
      this.remount();
    }

    connectedCallback() {
      this.remount();
    }

    disconnectedCallback() {
      if (this._bubbleTimer) {
        clearTimeout(this._bubbleTimer);
        this._bubbleTimer = null;
      }
      this._pet?.destroy();
      this._pet = null;
    }

    attributeChangedCallback(name: string, _prev: string | null, next: string | null) {
      if (name === "bubble") {
        if (next && next.trim()) this.say(next);
        else this.clearBubble();
        return;
      }
      if (name === "reduced-motion" || name === "idle-doze") {
        this.remount();
        return;
      }
      this.syncAttributes();
    }

    private remount() {
      if (!this.isConnected) return;
      this._pet?.destroy();
      this._pet = null;
      const idleAttr = this.getAttribute("idle-doze");
      const idleDozeAfter =
        idleAttr !== null && Number.isFinite(Number(idleAttr))
          ? Math.max(0, Number(idleAttr))
          : 18;
      const reducedAttr = this.getAttribute("reduced-motion");
      const reducedMotion =
        reducedAttr !== null && reducedAttr !== "false" ? true : undefined;

      const callbacks = {
        onPet: (intensity: number) =>
          this.dispatchEvent(
            new CustomEvent("mofli-pet", { detail: { intensity } }),
          ),
        onTap: () => this.dispatchEvent(new CustomEvent("mofli-tap")),
        onAttachmentTap: (detail: unknown) =>
          this.dispatchEvent(new CustomEvent("mofli-attachment-tap", { detail })),
        onPropTap: (detail: unknown) =>
          this.dispatchEvent(new CustomEvent("mofli-prop-tap", { detail })),
        onSay: (text: string, opts?: { ttl?: number }) => this.say(text, opts),
      };

      if (this._registry && this._config !== undefined) {
        this._pet = createPet({
          container: this._stage,
          registry: this._registry,
          config: this._config,
          reducedMotion,
          idleDozeAfter,
          ...callbacks,
        });
      } else if (this._rig && this._skin !== undefined) {
        this._pet = createPet({
          container: this._stage,
          rig: this._rig,
          skin: this._skin,
          reducedMotion,
          idleDozeAfter,
          ...callbacks,
        });
      }
      this.syncAttributes();
    }

    private syncAttributes() {
      const bubbleAttr = this.getAttribute("bubble");
      if (bubbleAttr && bubbleAttr.trim()) {
        this._bubble.textContent = bubbleAttr;
        this._bubble.classList.add("visible");
      }
      if (!this._pet) return;
      const pausedAttr = this.getAttribute("paused");
      this._pet.setPaused(pausedAttr !== null && pausedAttr !== "false");

      const activity = this.getAttribute("activity") as Activity | null;
      if (
        activity &&
        ["idle", "working", "waiting", "success"].includes(activity)
      ) {
        this._pet.setActivity(activity);
      }
      const mood = this.getAttribute("mood") as Mood | null;
      if (mood && ["calm", "curious", "happy"].includes(mood)) {
        this._pet.setMood(mood);
      }
      const intent = this.getAttribute("intent") as SemanticIntent | null;
      if (intent && SEMANTIC_INTENTS.includes(intent)) {
        this._pet.react(intent);
      }
      const agentState = this.getAttribute("agent-state") as AgentState | null;
      if (agentState && AGENT_STATES.includes(agentState)) {
        this._pet.setAgentState(agentState);
      }
      const propState = this.getAttribute("prop-state");
      if (propState !== null) {
        const trimmed = propState.trim();
        this._pet.setPropState(trimmed || "idle");
      }
    }

    react(intent: SemanticIntent, duration?: number) {
      this._pet?.react(intent, duration);
    }

    setPropState(stateOrSignal: string | PropStateSignal | null | undefined) {
      this._pet?.setPropState(stateOrSignal);
    }

    clearPropState() {
      this._pet?.clearPropState();
    }

    getPropStates(): PropStateSpec[] {
      return this._pet?.getPropStates() ?? [];
    }

    setAttachments(
      items: readonly AttachmentSpecInput[],
      transition?: WardrobeTransitionOptions,
    ) {
      this._pet?.setAttachments(items, transition);
    }

    wear(item: AttachmentSpecInput, transition?: WardrobeTransitionOptions) {
      this._pet?.wear(item, transition);
    }

    unwear(idOrMount: string, transition?: WardrobeTransitionOptions) {
      this._pet?.unwear(idOrMount, transition);
    }

    clearAttachments(transition?: WardrobeTransitionOptions) {
      this._pet?.clearAttachments(transition);
    }

    getAttachments(): AttachmentRef[] {
      return this._pet?.getAttachments() ?? [];
    }

    impulse(signal: PhysicsImpulse) {
      this._pet?.impulse(signal);
    }

    feedMotion(signal: BodyMotionSignal) {
      this._pet?.feedMotion(signal);
    }

    setContact(contact: BodyContactSignal | null) {
      this._pet?.setContact(contact);
    }

    setContacts(contacts: readonly BodyContactSignal[]) {
      this._pet?.setContacts(contacts);
    }

    clearContact() {
      this._pet?.clearContact();
    }

    emitCue(signal: CueSignal) {
      this._pet?.emitCue(signal);
    }

    playSequence(sequence: PetSequence): boolean {
      return this._pet?.playSequence(sequence) ?? false;
    }

    stopSequence() {
      this._pet?.stopSequence();
    }

    addMarking(mark: SurfaceMark) {
      this._pet?.addMarking(mark);
    }

    removeMarking(id: string) {
      this._pet?.removeMarking(id);
    }

    clearMarkings() {
      this._pet?.clearMarkings();
    }

    lookAtClientPoint(
      clientX: number,
      clientY: number,
      options?: { attention?: number; radius?: number },
    ) {
      this._pet?.lookAtClientPoint(clientX, clientY, options);
    }

    clearLookTarget() {
      this._pet?.clearLookTarget();
    }

    getMountClientPoint(mountId: string, member?: string) {
      return this._pet?.getMountClientPoint(mountId, member) ?? null;
    }

    setAgentState(state: AgentState, message?: string) {
      this._pet?.setAgentState(state);
      if (message !== undefined) {
        if (message.trim()) this.say(message);
        else this.clearBubble();
      } else if (state === "idle") {
        this.clearBubble();
      }
    }

    say(text: string, options?: { ttl?: number }) {
      if (this._bubbleTimer) {
        clearTimeout(this._bubbleTimer);
        this._bubbleTimer = null;
      }
      const clean = String(text ?? "");
      if (!clean.trim()) {
        this.clearBubble();
        return;
      }
      this._bubble.textContent = clean;
      this._bubble.classList.add("visible");
      if (options?.ttl && options.ttl > 0) {
        this._bubbleTimer = setTimeout(() => this.clearBubble(), options.ttl);
      }
    }

    clearBubble() {
      if (this._bubbleTimer) {
        clearTimeout(this._bubbleTimer);
        this._bubbleTimer = null;
      }
      this._bubble.textContent = "";
      this._bubble.classList.remove("visible");
    }

    async connectAudio(source: AudioSource, audioContext?: AudioContext) {
      await this._pet?.connectAudio(source, audioContext);
    }

    async connectMicrophone() {
      await this._pet?.connectMicrophone();
    }
  }

  customElements.define(tagName, MofliPetHTMLElement);
  return MofliPetHTMLElement;
}
