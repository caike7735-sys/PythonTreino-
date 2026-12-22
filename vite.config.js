import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Liberam a memória dividida, usada para o input() esperar a pessoa digitar.
// Os mesmos cabeçalhos ficam no vercel.json.
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { headers },
  preview: { headers },
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 4500 }, // o editor (Monaco) é grande, mas carrega à parte
  test: {
    include: ["testes/**/*.test.{js,jsx}"],
    env: { VITE_API_URL: "http://api.teste" },
    // Abaixo destes mínimos, o CI reprova.
    coverage: {
      include: ["src/**/*.{js,jsx}"],
      // Só funcionam em um navegador de verdade. O Python que eles usam tem testes próprios.
      exclude: [
        "src/editor/monaco.js",
        "src/componentes/Editor.jsx",
        "src/python/trabalhador.js",
        "src/python/ajudante.js",
      ],
      reporter: ["text"],
      thresholds: { lines: 75, functions: 75, statements: 70, branches: 60 },
    },
    testTimeout: 30000,
    hookTimeout: 120000,
  },
});
