import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { z } from "zod";
import { ApiError, apiFetch, apiJson } from "../api/client";
import { chatTurnSchema } from "../api/schemas";
import { chatReducer, initialChatState, type ServerEvent } from "./reducer";

export type ChatController = ReturnType<typeof useChat>;

export type Connection = "idle" | "connecting" | "open" | "reconnecting" | "closed";

const SESSION_KEY = "snow-agent-chat-session";
const RECONNECT_BASE_MS = 1000;
export const MAX_RECONNECT_ATTEMPTS = 3;

/** Exponential backoff (1s, 2s, 4s) with up to 25% jitter either way. */
export function reconnectDelay(attempt: number, random = Math.random()): number {
  const base = RECONNECT_BASE_MS * 2 ** attempt;
  return Math.round(base * (0.75 + random * 0.5));
}

const storedSession = () => {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
};
const storeSession = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(SESSION_KEY, id);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // storage unavailable; the session just won't survive a reload
  }
};

export function useChat() {
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  const [connection, setConnection] = useState<Connection>("idle");
  const socket = useRef<WebSocket | null>(null);
  const sessionId = useRef<string | null>(null);
  const attempts = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const disposed = useRef(false);
  const intentionalClose = useRef(false);
  const started = useRef(false);

  const clearTimer = () => window.clearTimeout(timer.current);

  const openSocket = useCallback((id: string) => {
    const scheme = window.location.protocol === "https:" ? "wss" : "ws";
    // The httpOnly session cookie authenticates the socket; no credential is sent here.
    const ws = new WebSocket(`${scheme}://${window.location.host}/api/chat/session/${id}/messages`);
    socket.current = ws;
    ws.onopen = () => {
      attempts.current = 0;
      setConnection("open");
    };
    ws.onmessage = (event) => dispatch(JSON.parse(event.data) as ServerEvent);
    ws.onclose = (event) => {
      if (socket.current !== ws) return;
      socket.current = null;
      if (disposed.current) return;
      if (intentionalClose.current) {
        intentionalClose.current = false;
        return;
      }
      if (event.code === 4404 || event.code === 4401) {
        // The session is gone or we are signed out: start over rather than retry forever.
        storeSession(null);
        sessionId.current = null;
      }
      dispatch({ type: "disconnected", reason: "Chat connection lost." });
      scheduleReconnect();
    };
  }, []);

  const scheduleReconnect = useCallback(() => {
    clearTimer();
    if (attempts.current >= MAX_RECONNECT_ATTEMPTS) {
      setConnection("closed");
      return;
    }
    setConnection("reconnecting");
    const delay = reconnectDelay(attempts.current);
    attempts.current += 1;
    timer.current = window.setTimeout(() => {
      const id = sessionId.current;
      if (id) openSocket(id);
      else void connectRef.current();
    }, delay);
  }, [openSocket]);

  const connect = useCallback(async () => {
    started.current = true;
    clearTimer();
    setConnection("connecting");
    try {
      let id = sessionId.current ?? storedSession();
      if (id) {
        try {
          const history = await apiJson(`/api/chat/session/${id}/history`, z.array(chatTurnSchema));
          // Only restore when starting fresh; a live conversation keeps its local state.
          if (sessionId.current === null) dispatch({ type: "history_loaded", messages: history });
        } catch (error) {
          if (!(error instanceof ApiError && (error.status === 404 || error.status === 401))) throw error;
          id = null;
        }
      }
      if (!id) {
        const created = await apiJson("/api/chat/session", z.object({ session_id: z.string() }), {
          method: "POST",
          body: JSON.stringify({}),
        });
        id = created.session_id;
      }
      sessionId.current = id;
      storeSession(id);
      openSocket(id);
    } catch (error) {
      dispatch({
        type: "disconnected",
        reason: error instanceof Error ? error.message : "Could not start chat.",
      });
      scheduleReconnect();
    }
  }, [openSocket, scheduleReconnect]);

  const connectRef = useRef(connect);
  connectRef.current = connect;

  const send = useCallback((content: string) => {
    const ws = socket.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    dispatch({ type: "user_message", content });
    ws.send(JSON.stringify({ content }));
  }, []);

  const retry = useCallback(() => {
    const ws = socket.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !state.failedMessage) return;
    dispatch({ type: "retry" });
    ws.send(JSON.stringify({ content: state.failedMessage }));
  }, [state.failedMessage]);

  /** Cancel the running reply by closing the socket (the server stops generating) and resuming. */
  const stop = useCallback(() => {
    const id = sessionId.current;
    if (!id) return;
    dispatch({ type: "stopped" });
    intentionalClose.current = true;
    socket.current?.close();
    socket.current = null;
    attempts.current = 0;
    setConnection("connecting");
    openSocket(id);
  }, [openSocket]);

  /** Manual reconnect after automatic attempts are exhausted. */
  const reconnect = useCallback(() => {
    attempts.current = 0;
    void connect();
  }, [connect]);

  const end = useCallback(async () => {
    const id = sessionId.current;
    clearTimer();
    intentionalClose.current = true;
    socket.current?.close();
    socket.current = null;
    sessionId.current = null;
    started.current = false;
    storeSession(null);
    if (id) await apiFetch(`/api/chat/session/${id}/end`, { method: "POST" }).catch(() => undefined);
  }, []);

  // Mobile browsers suspend background sockets, so retry as soon as the tab or network returns.
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === "hidden") return;
      const ws = socket.current;
      if (ws && ws.readyState <= WebSocket.OPEN) return;
      if (!started.current || disposed.current) return;
      attempts.current = 0;
      clearTimer();
      const id = sessionId.current;
      if (id) {
        setConnection("reconnecting");
        openSocket(id);
      } else {
        void connectRef.current();
      }
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [openSocket]);

  useEffect(
    () => () => {
      disposed.current = true;
      clearTimer();
      socket.current?.close();
    },
    [],
  );

  return { state, connection, connect, send, retry, stop, reconnect, end };
}
