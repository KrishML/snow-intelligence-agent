/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.VITE_BACKEND_URL ?? "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  // Pre-bundle lazily imported dependencies so the dev server does not re-optimise mid-session.
  optimizeDeps: { include: ["@radix-ui/react-dialog", "react-markdown", "react-router-dom", "zod"] },
  server: {
    port: 5173,
    proxy: { "/api": { target: backend, changeOrigin: true, ws: true } },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
