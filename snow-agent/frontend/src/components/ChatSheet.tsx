import * as Dialog from "@radix-ui/react-dialog";
import { Suspense, lazy, type RefObject } from "react";
import { useVisualViewport } from "../lib/useVisualViewport";
import type { ChatController } from "../chat/useChat";
import { ErrorBoundary } from "./ErrorBoundary";

const ChatPanel = lazy(() => import("./ChatPanel").then((m) => ({ default: m.ChatPanel })));

/**
 * Mobile chat as a modal bottom sheet. Radix provides the focus trap, Escape to close,
 * scroll lock and hiding of the page behind it. The conversation lives in the parent's
 * chat controller, so closing the sheet does not end it.
 */
export function ChatSheet({
  chat,
  open,
  onOpenChange,
  returnFocusTo,
  initialDraft,
}: {
  chat: ChatController;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo: RefObject<HTMLElement | null>;
  initialDraft: string;
}) {
  const viewport = useVisualViewport(open);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-overlay/40" />
        {/* Sized to the visual viewport so the keyboard never covers the input. */}
        <div
          className="fixed inset-x-0 flex items-end"
          style={viewport ? { top: viewport.top, height: viewport.height } : { top: 0, bottom: 0 }}
        >
          <Dialog.Content
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              returnFocusTo.current?.focus();
            }}
            className="flex max-h-full w-full flex-col rounded-t-xl bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl"
            style={{ height: "min(36rem, 100%)" }}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <Dialog.Title className="font-medium">Chat</Dialog.Title>
              <Dialog.Close className="rounded px-2 py-1 text-sm text-link underline">Close</Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden p-2">
              <ErrorBoundary label="chat">
                <Suspense fallback={<div role="status" aria-label="Loading chat" className="h-48 animate-pulse rounded bg-surface-sunken" />}>
                  <ChatPanel chat={chat} initialDraft={initialDraft} fill />
                </Suspense>
              </ErrorBoundary>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
