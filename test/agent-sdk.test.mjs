import test from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_STATES,
  agentStateProfile,
  createAgentAdapter,
} from "@mofli/core";
import * as browserSdk from "@mofli/core/browser";

test("agentStateProfile maps all AI Agent states to valid intents and rejects unknown states", () => {
  for (const state of AGENT_STATES) {
    const profile = agentStateProfile(state);
    assert.ok(typeof profile.intent === "string" && profile.intent.length > 0);
    assert.ok(["idle", "working", "waiting", "success"].includes(profile.activity));
    assert.ok(["calm", "curious", "happy"].includes(profile.mood));
  }
  assert.throws(() => agentStateProfile("unknown"), /Invalid agent state/);
});

test("createAgentAdapter orchestrates thinking, tooling, streaming speech, finish, and reset", () => {
  const events = [];
  const adapter = createAgentAdapter({
    react(intent, duration) {
      events.push({ type: "react", intent, duration });
    },
    say(text, options) {
      events.push({ type: "say", text, options });
    },
    clearBubble() {
      events.push({ type: "clear" });
    },
  });

  adapter.setState("thinking", "Analyzing request...");
  assert.equal(adapter.getState(), "thinking");
  assert.equal(events[0].intent, "thinking");
  assert.equal(events[1].text, "Analyzing request...");

  adapter.setState("tooling", "Running tests...");
  assert.equal(adapter.getState(), "tooling");
  assert.equal(events[2].intent, "working");

  adapter.streamText("Hello ");
  adapter.streamText("world!");
  assert.equal(adapter.getState(), "speaking");
  const lastSay = events[events.length - 1];
  assert.equal(lastSay.type, "say");
  assert.equal(lastSay.text, "Hello world!");
  assert.equal(lastSay.options.stream, true);

  adapter.finishStream("success", { keepBubbleMs: 3000 });
  assert.equal(adapter.getState(), "success");
  const finalSay = events[events.length - 1];
  assert.equal(finalSay.text, "Hello world!");
  assert.equal(finalSay.options.ttl, 3000);

  adapter.reset();
  assert.equal(adapter.getState(), "idle");
  assert.equal(events[events.length - 1].type, "clear");
});

test("@mofli/core/browser exports developer components and audio reactivity", () => {
  assert.equal(typeof browserSdk.createPet, "function");
  assert.equal(typeof browserSdk.defineMofliElement, "function");
  assert.equal(typeof browserSdk.createFloatingPet, "function");
  assert.equal(typeof browserSdk.createReactPet, "function");
  assert.equal(typeof browserSdk.createAudioReactivity, "function");

  // createReactPet factory works with any React-like implementation (zero dependency)
  const MofliPet = browserSdk.createReactPet({
    createElement: (type, props) => ({ type, props }),
    useEffect: () => {},
    useRef: (v) => ({ current: v }),
  });
  const el = MofliPet({ rig: /** @type {any} */ ({ id: "demo" }), skin: {}, className: "pet-box" });
  assert.equal(el.type, "div");
  assert.equal(el.props.className, "pet-box");
});
