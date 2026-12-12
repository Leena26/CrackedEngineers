import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, proxy API + WebSocket to the base station so the dashboard works from one URL.
export default defineConfig({
  plugins: [react()],
  server: {
    // 5173 is the tablet app (apps/mobile). The control room always lives on 5174; fail loudly if taken.
    port: 5174,
    strictPort: true,
    proxy: {
      "/health": "http://localhost:8080",
      "/sync": "http://localhost:8080",
      "/live": { target: "ws://localhost:8080", ws: true },
    },
  },
  test: { environment: "jsdom" },
} as any);
