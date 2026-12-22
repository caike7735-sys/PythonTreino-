// Roda o Ruff da pasta backend/.venv ou, sem ela (como no CI), o que estiver instalado.
// Uso: node ferramentas/ruff.js [--corrigir]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const ruff =
  ["backend/.venv/Scripts/ruff.exe", "backend/.venv/bin/ruff"].find(existsSync) ?? "ruff";
const etapas = process.argv.includes("--corrigir")
  ? [
      ["check", "--fix", "."],
      ["format", "."],
    ]
  : [
      ["check", "."],
      ["format", "--check", "."],
    ];

for (const etapa of etapas) {
  const { status, error } = spawnSync(ruff, etapa, { stdio: "inherit" });
  if (error) console.error("Ruff não encontrado. Instale as dependências da pasta backend.");
  if (status !== 0) process.exit(status ?? 1);
}
