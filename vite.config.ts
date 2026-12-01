import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// These headers let the CPU fallback use several processor cores. The app also works without them.
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default defineConfig({
  plugins: [react()],
  base: "./",                       // works from any folder, e.g. GitHub Pages
  server: { headers },
  preview: { headers },
  worker: { format: "es" },
  build: {
    outDir: "dist",
    // Fonts go into the stylesheet; everything else stays a separate file.
    assetsInlineLimit: (file: string) => /\.woff2?$/.test(file),
    chunkSizeWarningLimit: 2000,
  },
});
