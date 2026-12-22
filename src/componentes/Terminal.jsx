import { useEffect, useRef, useState } from "react";
import { temToque } from "../toque.js";

const ESC = String.fromCharCode(27);
const CORES = {
  30: "#666666",
  31: "#f14c4c",
  32: "#23d18b",
  33: "#e5e510",
  34: "#3b8eea",
  35: "#d670d6",
  36: "#29b8db",
  37: "#e5e5e5",
};

/** Mostra as cores ANSI, como as do erro no Python 3.14, e o retorno de linha (\r). */
function Ansi({ texto }) {
  const limpo = texto
    .split("\n")
    .map((linha) => linha.replace(/\r+$/, "").split("\r").pop())
    .join("\n");
  const partes = [];
  let estilo = {};
  limpo.split(`${ESC}[`).forEach((parte, i) => {
    if (i === 0) return partes.push(parte);
    const [, codigos, final, resto] = parte.match(/^([\d;?]*)([A-Za-z]?)([\s\S]*)$/);
    if (final === "m") {
      for (const codigo of (codigos || "0").split(";").map(Number)) {
        if (codigo === 0) estilo = {};
        else if (codigo === 1) estilo = { ...estilo, fontWeight: 700 };
        else if (codigo === 39) estilo = { ...estilo, color: undefined };
        else if (CORES[codigo % 60]) estilo = { ...estilo, color: CORES[codigo % 60] };
      }
    }
    partes.push(
      <span key={i} style={estilo}>
        {resto}
      </span>,
    );
  });
  return partes;
}

export default function Terminal({ terminal, ref }) {
  const { texto, rodando, lendo, erro, digitar, cancelar, limpar } = terminal;
  const caixa = useRef(null);
  const [toque] = useState(temToque);
  const [linha, setLinha] = useState("");
  const [historico, setHistorico] = useState([]);
  const [posicao, setPosicao] = useState(0); // 0 é a linha nova; 1, a última digitada

  useEffect(() => {
    caixa.current.scrollTop = caixa.current.scrollHeight;
  }, [texto, erro]);

  // No celular o teclado só abre quando o programa pede um valor.
  useEffect(() => {
    if (toque && lendo) ref.current.focus();
  }, [toque, lendo, texto, ref]);

  function enviar(e) {
    e.preventDefault();
    if (linha.trim()) setHistorico([linha, ...historico].slice(0, 50));
    setPosicao(0);
    setLinha("");
    digitar(linha);
  }

  function teclar(e) {
    if (e.ctrlKey && e.key.toLowerCase() === "c" && getSelection().isCollapsed) {
      const { selectionStart: a, selectionEnd: b } = e.currentTarget;
      if (a !== b) return; // há texto escolhido: é copiar
      e.preventDefault();
      setLinha("");
      cancelar();
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      limpar();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const nova = Math.min(
        historico.length,
        Math.max(0, posicao + (e.key === "ArrowUp" ? 1 : -1)),
      );
      setPosicao(nova);
      setLinha(nova ? historico[nova - 1] : "");
    }
  }

  // Clicar em qualquer ponto leva ao cursor, a menos que a pessoa esteja selecionando texto.
  const focar = () => getSelection().isCollapsed && ref.current.focus({ preventScroll: true });

  return (
    <div className="terminal" ref={caixa} onClick={focar}>
      <style href="terminal" precedence="componentes">{`
        .terminal { height: 100%; padding: 8px 14px; overflow-y: auto; cursor: text; }
        .terminal-tela { font: 14px/19px var(--codigo); white-space: pre-wrap; overflow-wrap: anywhere; color: #ccc; }
        .terminal input { width: min(60%, 500px); padding: 0; border: 0; outline: 0; background: none; color: #ccc; font: inherit; caret-color: #ccc; }
        .terminal-erro { margin-top: 10px; padding: 8px 12px; border-left: 3px solid var(--limao); background: #252525; font-size: .92rem; cursor: auto; }
        .terminal form { display: inline; }
        .terminal ::placeholder { color: #7d7d7d; opacity: 1; }
        .terminal button { padding: 4px 14px; border: 0; border-radius: 6px; background: var(--limao); color: var(--sobre-limao); font: 600 14px var(--texto); }
        /* Abaixo de 16px o iPhone dá zoom ao tocar no campo. */
        @media (pointer: coarse), (max-width: 700px) { .terminal-tela { font-size: 16px; line-height: 22px; } }
      `}</style>
      <div className="terminal-tela">
        <span role="log" aria-label="Saída do terminal">
          <Ansi texto={texto} />
        </span>
        <form onSubmit={enviar}>
          <input
            ref={ref}
            value={linha}
            aria-label={rodando ? "Digite para o programa" : "Comando do terminal"}
            onChange={(e) => setLinha(e.target.value)}
            onKeyDown={teclar}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            placeholder={toque ? (lendo ? "digite aqui" : "toque para digitar") : undefined}
          />
          {toque && linha && (
            <button type="submit" onMouseDown={(e) => e.preventDefault()}>
              Enviar
            </button>
          )}
        </form>
      </div>
      {erro && (
        <p className="terminal-erro" role="status">
          {erro.linha && <strong>Linha {erro.linha}: </strong>}
          {erro.explicacao}
        </p>
      )}
    </div>
  );
}
