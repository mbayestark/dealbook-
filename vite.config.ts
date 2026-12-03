import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";

// One id per build (the commit on Cloudflare Pages). The app compares it with /version.json to reload itself after a deploy.
const buildId = process.env.CF_PAGES_COMMIT_SHA ?? String(Date.now());
const versionFile: Plugin = {
  name: "version-file",
  generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ id: buildId }) }); },
};

/**
 * Content-Security-Policy, written into dist/_headers (Cloudflare Pages) at build time:
 * only this site and this app's own Convex deployment, no inline script, and the splash <style> by its hash.
 */
function contentSecurityPolicy(mode: string): Plugin {
  let outDir = "dist";
  return {
    name: "content-security-policy",
    apply: "build",
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
      const origin = (u: string | undefined) => (u ? new URL(u).host : null);
      const cloud = origin(env.VITE_CONVEX_URL) ?? "*.convex.cloud";
      const site = origin(env.VITE_CONVEX_SITE_URL) ?? cloud.replace(/\.convex\.cloud$/, ".convex.site");
      const html = readFileSync(resolve(outDir, "index.html"), "utf8");
      const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
      if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) throw new Error("CSP: inline <script> in index.html is not allowed");
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        `style-src 'self' ${styles.join(" ")}`.trim(),
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        `connect-src 'self' https://${cloud} wss://${cloud} https://${site}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; ");
      const file = resolve(outDir, "_headers");
      const headers = readFileSync(file, "utf8");
      if (!headers.includes("__CSP__")) throw new Error("CSP: placeholder __CSP__ missing from public/_headers");
      writeFileSync(file, headers.replace("__CSP__", csp));
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), versionFile, contentSecurityPolicy(mode)],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
}));
