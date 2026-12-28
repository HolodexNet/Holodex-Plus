import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";
import { ManifestV3Export } from "@crxjs/vite-plugin";
import { defineConfig, BuildOptions } from "vite";
import { stripDevIcons } from "./custom-vite-plugins.ts";
import manifest from "./manifest.json" with { type: "json" };
import pkg from "./package.json" with { type: "json" };


const isDev = process.env.__DEV__ === "true";

export const baseManifest = {
  ...manifest,
  version: pkg.version,
} as ManifestV3Export;

export const baseBuildOptions: BuildOptions = {
  sourcemap: isDev,
  emptyOutDir: !isDev,
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    stripDevIcons(isDev),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  publicDir: resolve(import.meta.dirname, "public"),
});
