import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.resolve(rootDir, "assets");
const clientDir = path.resolve(rootDir, "client");
const outDir = path.resolve(rootDir, "dist");

const MIME_BY_EXT: Record<string, string> = {
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

function serveRootAssets(): Plugin {
  return {
    name: "serve-root-assets",
    configureServer(server) {
      server.middlewares.use("/assets", (req, res, next) => {
        const cleanUrl = (req.url || "/").split("?")[0] || "/";
        const rel = cleanUrl.replace(/^\/+/, "");
        const candidate = path.resolve(assetsDir, rel);
        if (!candidate.startsWith(assetsDir)) return next();
        if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return next();
        const ext = path.extname(candidate).toLowerCase();
        res.setHeader("Content-Type", MIME_BY_EXT[ext] ?? "application/octet-stream");
        res.setHeader("Cache-Control", "public, max-age=3600");
        fs.createReadStream(candidate).pipe(res);
      });
    },
    closeBundle() {
      if (fs.existsSync(assetsDir) && fs.existsSync(outDir)) {
        fs.cpSync(assetsDir, path.join(outDir, "assets"), { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  root: clientDir,
  plugins: [react(), tailwindcss(), serveRootAssets()],
  resolve: {
    alias: {
      "@": path.resolve(clientDir, "src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    fs: {
      allow: [rootDir],
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
  build: {
    outDir,
    emptyOutDir: true,
  },
});
