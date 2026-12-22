import corretor from "./corretor.py?raw";

// A mesma versão do pacote "pyodide" usado nos testes (package.json).
export const BASE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const TEMPO_LIMITE = 5000; // só para "Testar resposta": no terminal, quem para é a pessoa
const TEMPO_PARADA = 1500;

/** Memória dividida com o Worker. Precisa dos cabeçalhos COOP e COEP (vite.config e vercel.json). */
function criarMemoria() {
  if (!globalThis.crossOriginIsolated) return null;
  return {
    controle: new Int32Array(new SharedArrayBuffer(8)), // [situação, tamanho do texto]
    texto: new Uint8Array(new SharedArrayBuffer(65536)),
    interrupcao: new Uint8Array(new SharedArrayBuffer(1)),
  };
}

/** Controla o Python do navegador. "aoMudar" recebe: carregando, pronto ou falhou. */
export function criarPython(aoMudar) {
  let sessao = null;

  function iniciar() {
    const worker = new Worker(new URL("./trabalhador.js", import.meta.url), { type: "module" });
    const memoria = criarMemoria();
    const esta = { worker, memoria, responder: null, lendo: false };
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
    worker.postMessage({ base: BASE, corretor, memoria });
  }

  function reiniciar() {
    sessao?.worker.terminate();
    iniciar();
  }

  async function preparar() {
    if (!sessao) iniciar();
    const esta = sessao;
    await esta.pronto;
    return esta;
  }

  function concluir(esta, data) {
    esta.responder = null;
    if (data.resposta) return JSON.parse(data.resposta);
    if (sessao === esta) reiniciar();
    return data;
  }

  async function pedir(pedido) {
    const esta = await preparar();
    const data = await new Promise((ok) => {
      const relogio = setTimeout(() => ok({ tempo: true }), TEMPO_LIMITE);
      esta.responder = (d) => {
        clearTimeout(relogio);
        ok(d);
      };
      esta.worker.postMessage({ pedido: JSON.stringify(pedido) });
    });
    return concluir(esta, data);
  }

  /** Roda no terminal. "aoEscrever" recebe a saída e "aoLer" avisa que um input() espera. */
  async function executar(codigo, { aoEscrever, aoLer }) {
    const esta = await preparar();
    if (esta.memoria) esta.memoria.interrupcao[0] = 0;
    const data = await new Promise((ok) => {
      esta.responder = (d) => {
        if (d.saida) aoEscrever(d.saida);
        else if (d.lendo) {
          esta.lendo = true;
          aoLer();
        } else ok(d);
      };
      esta.worker.postMessage({ executar: codigo });
    });
    esta.lendo = false;
    return concluir(esta, data);
  }

  function acordar(esta, situacao) {
    esta.lendo = false;
    Atomics.store(esta.memoria.controle, 0, situacao);
    Atomics.notify(esta.memoria.controle, 0);
  }

  /** Entrega a linha digitada ao input() que está esperando. Vazia, vale como fim da entrada. */
  function responder(linha) {
    if (!sessao?.lendo) return;
    const { controle, texto } = sessao.memoria;
    // Copia: o TextEncoder não escreve direto em memória dividida.
    const bytes = new TextEncoder().encode(linha).slice(0, texto.length);
    texto.set(bytes);
    controle[1] = bytes.length;
    acordar(sessao, 1);
  }

  /** Se o código não parar logo, reinicia o Python. Voltar a um input() só vale sem "forcar". */
  function vigiar(esta, forcar) {
    const { responder: atual } = esta;
    setTimeout(() => {
      if (esta.responder === atual && (forcar || !esta.lendo)) atual({ interrompido: true });
    }, TEMPO_PARADA);
  }

  /** Ctrl+C. Como no terminal, o programa pode tratar a interrupção e continuar. */
  function interromper(forcar = false) {
    const esta = sessao;
    if (!esta?.responder) return;
    if (esta.lendo) acordar(esta, 2);
    else if (esta.memoria) esta.memoria.interrupcao[0] = 2;
    vigiar(esta, forcar);
  }

  /** Sai do Python interativo, como o Ctrl+Z do Windows. */
  function sair() {
    if (!sessao?.lendo) return interromper(true);
    responder("");
    vigiar(sessao, true);
  }

  function encerrar() {
    sessao?.worker.terminate();
    sessao = null;
  }

  iniciar();
  return { pedir, executar, responder, interromper, sair, encerrar };
}
