import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// Dev-only middleware kept in plain JS so the app's typecheck does not need Node types.
// @ts-ignore -- plain JS module with no type declarations
import { localSyncPlugin } from "./vite.sync.js";

// The app's typecheck runs without Node types, so this one process read is declared here.
declare const process: { env: Record<string, string | undefined> };

// The preview hostname changes per VM, so it is passed in at start-up
// (comma separated) instead of being committed to this file.
const allowedHosts = (process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react(), localSyncPlugin()],
  server: { allowedHosts },
});
