import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    include: ["testes/**/*.test.{js,jsx}"],
    env: { VITE_API_URL: "http://api.teste" },
    // Abaixo destes mínimos, o CI reprova.
    coverage: {
      include: ["src/**/*.{js,jsx}"],
      reporter: ["text"],
      thresholds: { lines: 75, functions: 75, statements: 70, branches: 60 },
    },
    testTimeout: 30000,
    hookTimeout: 120000,
  },
});
