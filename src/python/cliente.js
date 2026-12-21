import corretor from "./corretor.py?raw";

// A mesma versão do pacote "pyodide" usado nos testes (package.json).
const BASE = "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/";
const TEMPO_LIMITE = 5000;

/** Controla o Python do navegador. "aoMudar" recebe: carregando, pronto ou falhou. */
export function criarPython(aoMudar) {
  let sessao = null;

  function iniciar() {
    const worker = new Worker(new URL("./trabalhador.js", import.meta.url));
    const esta = { worker, responder: null };
    esta.pronto = new Promise((ok, falhar) => {
      worker.onmessage = ({ data }) => {
        if (data.pronto) ok();
        else if (data.falha) falhar(new Error(data.falha));
        else esta.responder?.(data);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        falhar(new Error(e.message));
        esta.responder?.({ quebrou: e.message });
      };
    });
    sessao = esta;
    aoMudar("carregando");
    esta.pronto.then(
      () => sessao === esta && aoMudar("pronto"),
      () => {
        worker.terminate();
        if (sessao !== esta) return;
        sessao = null; // a próxima tentativa carrega tudo de novo
        aoMudar("falhou");
      },
    );
    worker.postMessage({ base: BASE, corretor });
  }

  function reiniciar() {
    sessao?.worker.terminate();
    iniciar();
  }

  async function pedir(pedido) {
    if (!sessao) iniciar();
    const esta = sessao;
    await esta.pronto;
    const data = await new Promise((ok) => {
      const relogio = setTimeout(() => ok({ tempo: true }), TEMPO_LIMITE);
      esta.responder = (d) => {
        clearTimeout(relogio);
        ok(d);
      };
      esta.worker.postMessage({ pedido: JSON.stringify(pedido) });
    });
    if (data.resposta) return JSON.parse(data.resposta);
    if (sessao === esta) reiniciar();
    return data.tempo ? { tempo: true } : { quebrou: true };
  }

  function encerrar() {
    sessao?.worker.terminate();
    sessao = null;
  }

  iniciar();
  return { pedir, encerrar };
}
