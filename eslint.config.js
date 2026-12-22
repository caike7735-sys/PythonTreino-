import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

export default defineConfig([
  globalIgnores(["dist", "backend", "coverage"]),
  {
    files: ["**/*.{js,jsx}"],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ["src/python/trabalhador.js", "src/python/ajudante.js"],
    languageOptions: { globals: globals.worker },
  },
  {
    files: ["testes/**", "ferramentas/**", "*.config.js"],
    languageOptions: { globals: globals.node },
  },
  // Deixa a formatação só com o Prettier.
  prettier,
]);
