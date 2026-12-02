import { useEffect, useRef, useState } from "react";
import type { ChatController } from "../chat/useChat";
import { Markdown } from "./Markdown";
import { PlanCard } from "./PlanCard";
import { SourceChips } from "./SourceChips";

const MAX_MESSAGE_LENGTH = 2000;
const STARTER_PROMPTS = [
  "Which resort has the best snow this weekend?",
  "Compare the top three resorts",
  "Plan a trip to the top resort",
];

export function ChatPanel({
  chat,
  initialDraft = "",
  fill = false,
}: {
  chat: ChatController;
  initialDraft?: string;
  fill?: boolean;
}) {
  const { state, connection, send, retry, stop, reconnect } = chat;
  const [draft, setDraft] = useState(initialDraft);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "end" });
  }, [state.messages, state.plan]);

  const ready = connection === "open" && !state.busy;

  return (
    <section aria-label="Chat" className={`flex h-full flex-col rounded-lg border border-line bg-surface ${fill ? "min-h-0" : "min-h-[24rem]"}`}>
      {/* Announce the finished reply once, not every streamed token. */}
      <div className="sr-only" role="status" aria-live="polite">
        {state.announcement}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" role="log" aria-label="Conversation" aria-live="off">
        {state.messages.length === 0 && connection === "open" && (
          <div className="space-y-2">
            <p className="text-sm text-muted">
              I can help with resorts, weather, snow conditions and trip plans.
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={!ready}
                  onClick={() => send(prompt)}
                  className="rounded-full border border-line-strong px-3 py-1 text-xs hover:bg-surface-muted disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
        {state.messages.map((message) =>
          message.role === "user" ? (
            <p key={message.id} className="ml-8 whitespace-pre-wrap rounded bg-primary px-3 py-2 text-sm text-on-primary">
              {message.content}
            </p>
          ) : (
            <div key={message.id} className="mr-8">
              <div className="rounded bg-surface-muted px-3 py-2 text-sm">
                <Markdown>{message.content}</Markdown>
                {message.incomplete && <p className="mt-1 text-xs italic text-muted">Reply interrupted.</p>}
              </div>
              {message.sources && message.sources.length > 0 && <SourceChips sources={message.sources} />}
            </div>
          ),
        )}
        {state.toolStatus && <p className="text-xs text-muted">Using {state.toolStatus}…</p>}
        {state.busy && !state.toolStatus && <p className="text-xs text-muted">Thinking…</p>}
        {state.plan && <PlanCard plan={state.plan} />}
        {(connection === "connecting" || connection === "reconnecting") && (
          <p className="text-sm text-muted">{connection === "connecting" ? "Connecting…" : "Reconnecting…"}</p>
        )}
        {state.error && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            {state.error}{" "}
            {state.failedMessage && connection === "open" && (
              <button className="underline" onClick={retry}>
                Retry
              </button>
            )}
            {connection === "closed" && (
              <button className="underline" onClick={reconnect}>
                Reconnect
              </button>
            )}
          </p>
        )}
        <div ref={bottom} />
      </div>
      <form
        className="flex gap-2 border-t border-line p-3"
        onSubmit={(event) => {
          event.preventDefault();
          const content = draft.trim();
          if (content && ready) {
            send(content);
            setDraft("");
          }
        }}
      >
        <input
          aria-label="Message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={connection !== "open"}
          placeholder="Ask the agent…"
          className="flex-1 rounded border border-line-strong px-3 py-2 text-sm"
        />
        {state.busy && (
          <button
            type="button"
            onClick={stop}
            className="rounded border border-line-strong px-3 py-2 text-sm hover:bg-surface-muted"
          >
            Stop
          </button>
        )}
        <button
          disabled={!ready || !draft.trim()}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
