// Roda em um Web Worker: assim um laço infinito pode ser interrompido sem travar a página.
// Primeira mensagem: { base, corretor, memoria }. Depois: { pedido } corrige e { executar } roda
// no terminal (null abre o Python interativo).
let py;
let memoria;
let parte = "";
let enviado = 0;

function escoar() {
  if (parte) self.postMessage({ saida: parte });
  parte = "";
  enviado = Date.now();
}

// Junta os textos por alguns milissegundos, para um laço com print() não afogar a página.
function escrever(texto) {
  parte += texto;
  if (Date.now() - enviado > 40) escoar();
}

/** Para o Python até a pessoa digitar. Devolve undefined quando ela aperta Ctrl+C. */
function ler() {
  escoar();
  if (!memoria) {
    self.postMessage({ saida: "\nEste navegador não permite usar input(). Atualize-o.\n" });
    return "";
  }
  const { controle, texto } = memoria;
  Atomics.store(controle, 0, 0);
  self.postMessage({ lendo: true });
  Atomics.wait(controle, 0, 0);
  if (Atomics.load(controle, 0) === 2) return undefined;
  return new TextDecoder().decode(texto.slice(0, controle[1]));
}

self.onmessage = async ({ data }) => {
  if (data.base) {
    try {
      memoria = data.memoria;
      const { loadPyodide } = await import(/* @vite-ignore */ `${data.base}pyodide.mjs`);
      py = await loadPyodide({ indexURL: data.base });
      if (memoria) py.setInterruptBuffer(memoria.interrupcao);
      py.runPython(data.corretor);
      self.postMessage({ pronto: true });
    } catch (erro) {
      self.postMessage({ falha: String(erro) });
    }
    return;
  }
  try {
    if ("executar" in data) {
      const resposta = py.globals.get("executar")(data.executar, escrever, ler, escoar);
      escoar();
      self.postMessage({ resposta });
    } else {
      self.postMessage({ resposta: py.globals.get("corrigir")(data.pedido) });
    }
  } catch (erro) {
    self.postMessage({ quebrou: String(erro) });
  }
};
