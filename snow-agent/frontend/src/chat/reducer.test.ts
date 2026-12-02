import { describe, expect, it } from "vitest";
import { chatReducer, initialChatState } from "./reducer";

describe("chatReducer", () => {
  it("streams tokens into one assistant message", () => {
    let state = chatReducer(initialChatState, { type: "user_message", content: "hi" });
    expect(state.busy).toBe(true);
    state = chatReducer(state, { type: "token", content: "Hel" });
    state = chatReducer(state, { type: "token", content: "lo" });
    state = chatReducer(state, { type: "message_complete" });
    expect(state.messages.map((m) => [m.role, m.content])).toEqual([
      ["user", "hi"],
      ["assistant", "Hello"],
    ]);
    expect(state.busy).toBe(false);
  });

  it("starts a new assistant message after a user turn", () => {
    let state = chatReducer(initialChatState, { type: "token", content: "a" });
    state = chatReducer(state, { type: "user_message", content: "q" });
    state = chatReducer(state, { type: "token", content: "b" });
    expect(state.messages.map((m) => m.content)).toEqual(["a", "q", "b"]);
  });

  it("shows tool status until the next token", () => {
    let state = chatReducer(initialChatState, { type: "tool_call", name: "fetch_live_snow" });
    expect(state.toolStatus).toBe("fetch_live_snow");
    state = chatReducer(state, { type: "token", content: "x" });
    expect(state.toolStatus).toBeNull();
  });

  it("surfaces errors and disconnects and clears busy", () => {
    let state = chatReducer(initialChatState, { type: "user_message", content: "hi" });
    state = chatReducer(state, { type: "error", detail: "boom" });
    expect(state).toMatchObject({ busy: false, error: "boom" });
    state = chatReducer(state, { type: "disconnected", reason: "closed" });
    expect(state.error).toBe("closed");
  });

  it("stores the plan card", () => {
    const plan = { id: "p1" } as never;
    expect(chatReducer(initialChatState, { type: "plan_card", plan }).plan).toBe(plan);
  });

  it("attaches sources seen during a turn to the reply and clears them", () => {
    let state = chatReducer(initialChatState, { type: "user_message", content: "snow?" });
    state = chatReducer(state, { type: "tool_result", name: "fetch_live_snow", source: "live", as_of: "2026-12-02T10:00:00Z" });
    state = chatReducer(state, { type: "token", content: "Deep." });
    expect(state.messages[1].sources).toEqual([
      { name: "fetch_live_snow", source: "live", as_of: "2026-12-02T10:00:00Z" },
    ]);
    expect(state.pendingSources).toEqual([]);
  });

  it("keeps the user message for retry when a reply is cut off, then drops the partial reply", () => {
    let state = chatReducer(initialChatState, { type: "user_message", content: "plan it" });
    state = chatReducer(state, { type: "token", content: "Sure, fir" });
    state = chatReducer(state, { type: "disconnected", reason: "Chat connection closed." });
    expect(state.failedMessage).toBe("plan it");
    expect(state.messages[1]).toMatchObject({ incomplete: true, content: "Sure, fir" });

    state = chatReducer(state, { type: "retry" });
    expect(state.busy).toBe(true);
    expect(state.messages.map((m) => m.content)).toEqual(["plan it"]);
    expect(state.failedMessage).toBeNull();
  });

  it("does not offer a retry when idle disconnects or after Stop", () => {
    expect(chatReducer(initialChatState, { type: "disconnected", reason: "x" }).failedMessage).toBeNull();
    let state = chatReducer(initialChatState, { type: "user_message", content: "q" });
    state = chatReducer(state, { type: "token", content: "partial" });
    state = chatReducer(state, { type: "stopped" });
    expect(state).toMatchObject({ busy: false, failedMessage: null, error: null });
    expect(state.messages[1].incomplete).toBe(true);
  });

  it("announces only the completed reply", () => {
    let state = chatReducer(initialChatState, { type: "user_message", content: "q" });
    state = chatReducer(state, { type: "token", content: "Hel" });
    expect(state.announcement).toBe("");
    state = chatReducer(state, { type: "token", content: "lo" });
    state = chatReducer(state, { type: "message_complete" });
    expect(state.announcement).toBe("Hello");
  });

  it("restores history after a reload", () => {
    const state = chatReducer(initialChatState, {
      type: "history_loaded",
      messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }],
    });
    expect(state.messages.map((m) => m.content)).toEqual(["hi", "hello"]);
  });
});

describe("announcement text", () => {
  it("strips markdown so screen readers do not read symbols", () => {
    let state = chatReducer(initialChatState, { type: "user_message", content: "q" });
    state = chatReducer(state, { type: "token", content: "**Deep** snow [here](https://x.y) <b>now</b>" });
    state = chatReducer(state, { type: "message_complete" });
    expect(state.announcement).toBe("Deep snow here now");
  });
});
