import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, proxy API + WebSocket to the base station so the dashboard works from one URL.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/health": "http://localhost:8080",
      "/sync": "http://localhost:8080",
      "/live": { target: "ws://localhost:8080", ws: true },
    },
  },
});
