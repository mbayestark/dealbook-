import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// One id per build (the commit on Cloudflare Pages). The app compares it with /version.json to reload itself after a deploy.
const buildId = process.env.CF_PAGES_COMMIT_SHA ?? String(Date.now());
const versionFile: Plugin = {
  name: "version-file",
  generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ id: buildId }) }); },
};

export default defineConfig({ plugins: [react(), tailwindcss(), versionFile], define: { __BUILD_ID__: JSON.stringify(buildId) } });
