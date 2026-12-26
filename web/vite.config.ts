// Build and dev-server settings for the React dashboard.
// npm run build writes the finished site to web/dist, which the Python server serves.
// npm run dev serves the UI on 127.0.0.1:5173 with live reload while you edit.
// In dev, calls to /api are passed through to the Python server on 127.0.0.1:8000.
// Fonts are never inlined as data: URLs, because the Content-Security-Policy only allows 'self'.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { assetsInlineLimit: 0 },
  server: { host: "127.0.0.1", port: 5173, proxy: { "/api": "http://127.0.0.1:8000" } },
});
