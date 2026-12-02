import type { Plan } from "../api/types";
import { plainText } from "../lib/format";

export type SourceKind = "live" | "weekly_run" | "webcam" | "unavailable";

export interface SourceChip {
  name: string;
  source: SourceKind;
  as_of: string | null;
}

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChip[];
  // The reply was cut short by Stop or a dropped connection.
  incomplete?: boolean;
}

export interface ChatState {
  messages: ChatMessage[];
  busy: boolean;
  error: string | null;
  plan: Plan | null;
  toolStatus: string | null;
  // Sources seen during the current turn, attached to the reply when it starts.
  pendingSources: SourceChip[];
  // The user message whose turn failed and can be retried.
  failedMessage: string | null;
  // Text for a screen-reader live region; set once per completed reply.
  announcement: string;
}

export type ServerEvent =
  | { type: "token"; content: string }
  | { type: "message_complete" }
  | { type: "error"; detail: string }
  | { type: "tool_call"; name: string }
  | ({ type: "tool_result" } & SourceChip)
  | { type: "plan_card"; plan: Plan };

export type ChatAction =
  | { type: "user_message"; content: string }
  | { type: "history_loaded"; messages: { role: "user" | "assistant"; content: string }[] }
  | { type: "retry" }
  | { type: "stopped" }
  | { type: "disconnected"; reason: string }
  | ServerEvent;

export const initialChatState: ChatState = {
  messages: [],
  busy: false,
  error: null,
  plan: null,
  toolStatus: null,
  pendingSources: [],
  failedMessage: null,
  announcement: "",
};

const lastUserContent = (messages: ChatMessage[]) =>
  [...messages].reverse().find((m) => m.role === "user")?.content ?? null;

/** Mark the in-flight reply incomplete and remember the message so it can be retried. */
function interrupt(state: ChatState, error: string | null): ChatState {
  const last = state.messages[state.messages.length - 1];
  const messages =
    state.busy && last?.role === "assistant"
      ? [...state.messages.slice(0, -1), { ...last, incomplete: true }]
      : state.messages;
  return {
    ...state,
    messages,
    busy: false,
    toolStatus: null,
    pendingSources: [],
    error,
    failedMessage: state.busy ? lastUserContent(state.messages) : state.failedMessage,
  };
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "user_message":
      return {
        ...state,
        busy: true,
        error: null,
        failedMessage: null,
        announcement: "",
        pendingSources: [],
        messages: [
          ...state.messages,
          { id: state.messages.length, role: "user", content: action.content },
        ],
      };
    case "history_loaded":
      return {
        ...initialChatState,
        messages: action.messages.map((m, id) => ({ id, ...m })),
      };
    case "retry": {
      // Drop the half-finished reply; the user message stays and is sent again.
      const last = state.messages[state.messages.length - 1];
      const messages = last?.role === "assistant" && last.incomplete ? state.messages.slice(0, -1) : state.messages;
      return { ...state, messages, busy: true, error: null, failedMessage: null, pendingSources: [] };
    }
    case "token": {
      const last = state.messages[state.messages.length - 1];
      const messages =
        last?.role === "assistant"
          ? [...state.messages.slice(0, -1), { ...last, content: last.content + action.content }]
          : [
              ...state.messages,
              {
                id: state.messages.length,
                role: "assistant" as const,
                content: action.content,
                ...(state.pendingSources.length ? { sources: state.pendingSources } : {}),
              },
            ];
      return { ...state, messages, toolStatus: null, pendingSources: [] };
    }
    case "tool_call":
      return { ...state, toolStatus: action.name };
    case "tool_result": {
      const { name, source, as_of } = action;
      return { ...state, pendingSources: [...state.pendingSources, { name, source, as_of }] };
    }
    case "message_complete": {
      const last = state.messages[state.messages.length - 1];
      return {
        ...state,
        busy: false,
        toolStatus: null,
        pendingSources: [],
        announcement: last?.role === "assistant" ? plainText(last.content).slice(0, 500) : "",
      };
    }
    case "plan_card":
      return { ...state, plan: action.plan };
    case "stopped": {
      const next = interrupt(state, null);
      return { ...next, failedMessage: null };
    }
    case "error":
      return interrupt(state, action.detail);
    case "disconnected":
      return interrupt(state, action.reason);
  }
}
