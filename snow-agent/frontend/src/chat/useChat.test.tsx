import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_RECONNECT_ATTEMPTS, reconnectDelay, useChat } from "./useChat";

class FakeSocket {
  static instances: FakeSocket[] = [];
  static OPEN = 1;
  static CONNECTING = 0;
  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }
  receive(event: object) {
    this.onmessage?.({ data: JSON.stringify(event) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1000 });
  }
}

const calls: string[] = [];
function mockFetch(history: unknown[] = []) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/history")) return new Response(JSON.stringify(history));
      if (url === "/api/chat/session") return new Response(JSON.stringify({ session_id: "s1" }));
      return new Response("{}");
    }),
  );
}

beforeEach(() => {
  FakeSocket.instances = [];
  calls.length = 0;
  sessionStorage.clear();
  vi.stubGlobal("WebSocket", FakeSocket);
  mockFetch();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function started() {
  const hook = renderHook(() => useChat());
  await act(async () => {
    await hook.result.current.connect();
  });
  act(() => FakeSocket.instances[0].open());
  return hook;
}

describe("reconnectDelay", () => {
  it("backs off exponentially with bounded jitter", () => {
    expect(reconnectDelay(0, 0.5)).toBe(1000);
    expect(reconnectDelay(1, 0.5)).toBe(2000);
    expect(reconnectDelay(2, 0.5)).toBe(4000);
    expect(reconnectDelay(0, 0)).toBe(750);
    expect(reconnectDelay(0, 1)).toBe(1250);
  });
});

describe("useChat", () => {
  it("opens the socket on a new session without sending credentials", async () => {
    const { result } = await started();
    expect(FakeSocket.instances[0].url).toMatch(/\/api\/chat\/session\/s1\/messages$/);
    expect(FakeSocket.instances[0].sent).toEqual([]);
    expect(result.current.connection).toBe("open");
    expect(sessionStorage.getItem("snow-agent-chat-session")).toBe("s1");
  });

  it("reconnects to the same session after a drop, with no new session and no duplicate messages", async () => {
    const { result } = await started();
    act(() => result.current.send("hello"));
    act(() => FakeSocket.instances[0].receive({ type: "token", content: "Hi" }));
    vi.useFakeTimers();
    act(() => FakeSocket.instances[0].drop());
    expect(result.current.connection).toBe("reconnecting");
    expect(result.current.state.failedMessage).toBe("hello");

    act(() => vi.advanceTimersByTime(1500));
    expect(FakeSocket.instances).toHaveLength(2);
    expect(FakeSocket.instances[1].url).toBe(FakeSocket.instances[0].url);
    act(() => FakeSocket.instances[1].open());
    expect(result.current.connection).toBe("open");
    expect(calls.filter((c) => c === "POST /api/chat/session")).toHaveLength(1);

    act(() => result.current.retry());
    expect(FakeSocket.instances[1].sent).toEqual([JSON.stringify({ content: "hello" })]);
    expect(result.current.state.messages.filter((m) => m.role === "user")).toHaveLength(1);
  });

  it("gives up after the maximum attempts and offers a manual reconnect", async () => {
    const { result } = await started();
    vi.useFakeTimers();
    act(() => FakeSocket.instances[0].drop());
    for (let attempt = 0; attempt < MAX_RECONNECT_ATTEMPTS; attempt++) {
      act(() => vi.advanceTimersByTime(6000));
      const latest = FakeSocket.instances[FakeSocket.instances.length - 1];
      act(() => latest.drop());
    }
    expect(result.current.connection).toBe("closed");
    const count = FakeSocket.instances.length;
    act(() => vi.advanceTimersByTime(60000));
    expect(FakeSocket.instances).toHaveLength(count);

    vi.useRealTimers();
    act(() => result.current.reconnect());
    await waitFor(() => expect(FakeSocket.instances).toHaveLength(count + 1));
  });

  it("reconnects immediately when the browser comes back online", async () => {
    await started();
    vi.useFakeTimers();
    act(() => FakeSocket.instances[0].drop());
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it("Stop resumes the same session without an error or a retry offer", async () => {
    const { result } = await started();
    act(() => result.current.send("long question"));
    act(() => FakeSocket.instances[0].receive({ type: "token", content: "partial" }));
    act(() => result.current.stop());
    expect(result.current.state).toMatchObject({ busy: false, error: null, failedMessage: null });
    expect(FakeSocket.instances).toHaveLength(2);
    expect(FakeSocket.instances[1].url).toBe(FakeSocket.instances[0].url);
    expect(calls.filter((c) => c === "POST /api/chat/session")).toHaveLength(1);
  });

  it("restores history for a stored session after a page reload", async () => {
    sessionStorage.setItem("snow-agent-chat-session", "s9");
    mockFetch([{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }]);
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.connect();
    });
    expect(result.current.state.messages.map((m) => m.content)).toEqual(["hi", "hello"]);
    expect(FakeSocket.instances[0].url).toContain("/s9/");
    expect(calls).not.toContain("POST /api/chat/session");
  });

  it("starts a new session when the stored one has expired", async () => {
    sessionStorage.setItem("snow-agent-chat-session", "old");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? "GET"} ${url}`);
        if (url.endsWith("/history")) return new Response('{"detail":"gone"}', { status: 404 });
        return new Response(JSON.stringify({ session_id: "fresh" }));
      }),
    );
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.connect();
    });
    expect(FakeSocket.instances[0].url).toContain("/fresh/");
    expect(sessionStorage.getItem("snow-agent-chat-session")).toBe("fresh");
  });
});
