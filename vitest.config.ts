import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Simulation tests (Ch 2 convection) run for several seconds each; CI runners are slower.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
