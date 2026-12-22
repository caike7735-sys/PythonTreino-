import { useEffect, useRef, useState } from "react";

const PROMPT = "PS C:\\treino> ";
const LIMITE = 60000; // guarda só o fim, como a rolagem de um terminal
const SEM_COMANDO =
  "Este terminal só tem: python resposta.py, python (modo interativo), python --version e cls.\n";

/** O terminal do VS Code: roda o arquivo, atende ao input() e aceita alguns comandos. */
export function useTerminal(python, codigo) {
  const [texto, setTexto] = useState(PROMPT);
  const [rodando, setRodando] = useState(false);
  const [lendo, setLendo] = useState(false); // um input() está esperando
  const [erro, setErro] = useState(null);
  const execucao = useRef(null);
  const interativo = useRef(false);
  const interromper = useRef(python.interromper);

  const escrever = (novo) => setTexto((antes) => (antes + novo).slice(-LIMITE));
  const voltarAoPrompt = () =>
    setTexto((antes) => (antes && !antes.endsWith("\n") ? `${antes}\n` : antes) + PROMPT);

  // Trocar de exercício para o que estiver rodando.
  useEffect(() => () => execucao.current && interromper.current(true), []);

  async function rodar(fonte) {
    setErro(null);
    setRodando(true);
    try {
      const r = await python.executar(fonte, { aoEscrever: escrever, aoLer: () => setLendo(true) });
      if (r.interrompido) escrever("^C");
      else if (r.quebrou) escrever("O Python parou de responder e foi reiniciado.");
      setErro(r.erro ?? null);
    } catch {
      escrever("O Python não carregou. Verifique a internet e tente de novo.");
    } finally {
      execucao.current = null;
      setRodando(false);
      setLendo(false);
      voltarAoPrompt();
    }
  }

  function iniciar(fonte) {
    interativo.current = fonte === null;
    execucao.current = rodar(fonte);
    return execucao.current;
  }

  async function parar() {
    if (!execucao.current) return;
    if (interativo.current) python.sair();
    else python.interromper(true);
    await execucao.current;
  }

  async function executar() {
    await parar();
    escrever("python resposta.py\n");
    await iniciar(codigo);
  }

  function digitar(linha) {
    escrever(`${linha}\n`);
    setLendo(false);
    if (execucao.current) return python.responder(`${linha}\n`);
    const comando = linha.trim().toLowerCase();
    if (/^(python3?|py)(\.exe)?\s+(\.[\\/])?resposta\.py$/.test(comando)) iniciar(codigo);
    else if (/^(python3?|py)$/.test(comando)) iniciar(null);
    else if (/^(cls|clear)$/.test(comando)) setTexto(PROMPT);
    else {
      if (/^(python3?|py)\s+(--version|-v)$/.test(comando)) escrever("Python 3.14.2\n");
      else if (comando) escrever(SEM_COMANDO);
      voltarAoPrompt();
    }
  }

  const cancelar = () => {
    if (execucao.current) python.interromper();
    else {
      escrever("^C");
      voltarAoPrompt();
    }
  };

  // Limpar durante uma execução não pode apagar a pergunta do input().
  const limpar = () => setTexto((antes) => (rodando ? antes.split("\n").pop() : PROMPT));

  return { texto, rodando, lendo, erro, executar, parar, cancelar, digitar, limpar };
}
