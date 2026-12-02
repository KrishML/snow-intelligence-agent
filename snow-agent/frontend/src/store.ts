import { create } from "zustand";

export type AuthStatus = "unknown" | "signed_in" | "signed_out";

interface UiState {
  authStatus: AuthStatus;
  // Held in memory only; the session itself lives in an httpOnly cookie.
  csrfToken: string | null;
  isAdmin: boolean;
  setSignedIn: (csrfToken: string | null, isAdmin?: boolean) => void;
  setSignedOut: () => void;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
}

export const useUi = create<UiState>()((set) => ({
  authStatus: "unknown",
  csrfToken: null,
  isAdmin: false,
  setSignedIn: (csrfToken, isAdmin = false) => set({ authStatus: "signed_in", csrfToken, isAdmin }),
  setSignedOut: () => set({ authStatus: "signed_out", csrfToken: null, isAdmin: false }),
  chatOpen: false,
  setChatOpen: (chatOpen) => set({ chatOpen }),
}));

// Earlier versions stored the API token here; make sure no copy lingers.
try {
  localStorage.removeItem("snow-agent-ui");
} catch {
  // storage unavailable
}
