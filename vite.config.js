import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    include: ["testes/**/*.test.{js,jsx}"],
    env: { VITE_API_URL: "http://api.teste" },
    testTimeout: 30000,
    hookTimeout: 120000,
  },
});
