// Local design demo with fictional data and no backend: `npm run demo`. Not used by the production build.
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __BUILD_ID__: JSON.stringify("demo"), "import.meta.env.VITE_CONVEX_URL": JSON.stringify("demo"), "import.meta.env.VITE_DEMO": JSON.stringify("1") },
  resolve: { alias: [
    { find: /^convex\/react$/, replacement: here("./demo/convex-react.tsx") },
    { find: /^@convex-dev\/auth\/react$/, replacement: here("./demo/convex-auth-react.tsx") },
  ] },
});
