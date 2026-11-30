/// <reference types="vite/client" />
// Modules for convex-test (vite's glob has no extglob support, so exclusions are listed explicitly).
export const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./test.setup.ts", "!./**/*.d.ts"]);
