// Starts the mock API and the Vite dev server together and stops both on Ctrl-C.
import { spawn } from "node:child_process";

const port = process.env.MOCK_PORT ?? "8099";
const children = [
  spawn(process.execPath, ["scripts/mock-server.mjs"], { stdio: "inherit", env: process.env }),
  spawn("npx", ["vite"], { stdio: "inherit", env: { ...process.env, VITE_BACKEND_URL: `http://localhost:${port}` } }),
];
const stop = () => children.forEach((child) => child.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
children.forEach((child) => child.on("exit", stop));
