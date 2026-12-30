import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Relative base keeps the static build portable under /Cadence/ and other subpaths.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    outDir: "dist",
    emptyOutDir: true,
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    coverage: { reporter: ["text"] },
  },
});
