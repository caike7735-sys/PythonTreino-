import { BASE } from "./cliente.js";
import corretor from "./corretor.py?raw";
import linguagem from "./linguagem.py?raw";

let pronto = null;
let worker = null;
let ultimo = 0;
const espera = new Map();

function iniciar() {
  pronto = new Promise((ok, falhar) => {
    worker = new Worker(new URL("./ajudante.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.pronto) ok();
      else if (data.falha) falhar(new Error(data.falha));
      else {
        espera.get(data.id)?.(JSON.parse(data.resposta));
        espera.delete(data.id);
      }
    };
    worker.onerror = (e) => {
      e.preventDefault();
      falhar(new Error(e.message));
    };
    worker.postMessage({ base: BASE, corretor, linguagem });
  });
}

/** Pede ajuda ao Jedi. Devolve null se ele não carregou: o editor segue funcionando sem ela. */
export async function ajudar(acao, ...dados) {
  if (!pronto) iniciar();
  try {
    await pronto;
  } catch {
    return null;
  }
  return new Promise((ok) => {
    const id = ++ultimo;
    espera.set(id, ok);
    worker.postMessage({ id, acao, dados });
  });
}
