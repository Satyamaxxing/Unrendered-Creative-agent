import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    clearMocks: true,
    restoreMocks: true,
    // Force mock mode and blank credentials regardless of .env.local or shell environment.
    env: {
      FAL_AGENT_MODE: "mock",
      FAL_KEY: "",
      FAL_KEY_ID: "",
      FAL_KEY_SECRET: "",
      SESSION_SECRET: "vitest-only-mock-session-secret-0123456789",
    },
  },
});
