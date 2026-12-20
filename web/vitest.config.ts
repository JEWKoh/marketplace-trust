import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", environment: "node", include: ["tests/unit/**/*.test.ts", "src/**/*.test.ts"] } },
      {
        extends: true,
        test: { name: "component", environment: "jsdom", include: ["src/**/*.test.tsx"], setupFiles: ["tests/setup-component.ts"] },
      },
      { extends: true, test: { name: "api", environment: "node", include: ["tests/api/**/*.test.ts"] } },
      { extends: true, test: { name: "integration", environment: "node", include: ["tests/integration/**/*.test.ts"], testTimeout: 240000 } },
    ],
  },
});
