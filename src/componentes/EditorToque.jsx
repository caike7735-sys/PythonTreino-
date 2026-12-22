import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { ajudar } from "../python/linguagem.js";

const PARTES = new RegExp(
  [
    /(?<com>#.*)/,
    /(?<tex>(?:\b[fFrRbB]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))/,
    /(?<con>\b(?:as|break|continue|elif|else|except|finally|for|from|if|import|pass|raise|return|try|while|with)\b)/,
    /(?<pal>\b(?:and|class|def|False|in|is|lambda|None|not|or|True)\b)/,
    /(?<num>\b\d+(?:\.\d+)?\b)/,
    /(?<fun>\b[A-Za-z_]\w*(?=\())/,
  ]
    .map((r) => r.source)
    .join("|"),
  "g",
);

function colorir(texto) {
  const partes = [];
  let fim = 0;
  for (const m of texto.matchAll(PARTES)) {
    const tipo = Object.keys(m.groups).find((k) => m.groups[k] != null);
    partes.push(
      texto.slice(fim, m.index),
      <span key={m.index} className={tipo}>
        {m[0]}
      </span>,
    );
    fim = m.index + m[0].length;
  }
  return [...partes, `${texto.slice(fim)}\n`];
}

// Símbolos que dão trabalho no teclado do celular. Os pares deixam o cursor no meio.
const TECLAS = [
  "    ",
  ":",
  "()",
  '""',
  "=",
  "_",
  "[]",
  "{}",
  "*",
  "/",
  "+",
  "-",
  "<",
  ">",
  ",",
  "#",
];

// execCommand mantém o desfazer funcionando.
const inserir = (texto) => document.execCommand(texto ? "insertText" : "delete", false, texto);

function posicaoDe(campo) {
  const linhas = campo.value.slice(0, campo.selectionStart).split("\n");
  return { lineNumber: linhas.length, column: linhas.at(-1).length + 1 };
}

/** Editor para telas de toque, com o teclado do próprio aparelho. O "ref" é igual ao do Monaco. */
export default function EditorToque({
  ref,
  valor,
  lembrete,
  aoMudar,
  aoMover,
  aoConferir,
  aoTestar,
}) {
  const campo = useRef(null);
  const cores = useRef(null);
  const numeros = useRef(null);
  const editou = useRef(false);
  const [sugestoes, setSugestoes] = useState([]);
  const [erros, setErros] = useState([]);

  useImperativeHandle(
    ref,
    () => ({
      focar() {}, // não abre o teclado sozinho
      irPara(linha, coluna) {
        const antes = campo.current.value.split("\n").slice(0, linha - 1);
        const alvo = antes.reduce((soma, l) => soma + l.length + 1, coluna - 1);
        campo.current.focus();
        campo.current.setSelectionRange(alvo, alvo);
      },
      trocar(texto) {
        campo.current.focus();
        campo.current.select();
        inserir(texto);
      },
    }),
    [],
  );

  // A ajuda usa bastante memória, então só começa quando a pessoa digita.
  useEffect(() => {
    if (!editou.current) return;
    let atual = true;
    const relogio = setTimeout(async () => {
      if (!campo.current) return; // o exercício fechou
      const { lineNumber, column } = posicaoDe(campo.current);
      const linha = valor.split("\n")[lineNumber - 1].slice(0, column - 1);
      const querAjuda = /[\p{L}_][\p{L}\w]*$|\.$/u.test(linha);
      const nomes = querAjuda ? await ajudar("completar", valor, lineNumber, column - 1) : [];
      if (atual) setSugestoes((nomes ?? []).map((s) => s.nome).slice(0, 12));
      const problemas = await ajudar("problemas", valor);
      if (!atual || !problemas) return;
      setErros(problemas.map((p) => p.linha));
      aoConferir(problemas);
    }, 250);
    return () => {
      atual = false;
      clearTimeout(relogio);
    };
    // Só o texto importa: aoConferir muda a cada desenho da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  function mudar(e) {
    editou.current = true;
    aoMudar(e.target.value);
  }

  function rolar({ currentTarget: { scrollLeft, scrollTop } }) {
    cores.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    numeros.current.style.transform = `translateY(${-scrollTop}px)`;
  }

  function teclar(e) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return aoTestar();
    const linha = valor.slice(0, campo.current.selectionStart).split("\n").pop();
    const recuo = linha.match(/^ */)[0];
    inserir(`\n${recuo}${/^[^#]*:\s*(#.*)?$/.test(linha) ? "    " : ""}`);
  }

  function tocarTecla(tecla) {
    campo.current.focus({ preventScroll: true });
    inserir(tecla);
    if (/^(\(\)|""|\[\]|\{\})$/.test(tecla)) {
      const meio = campo.current.selectionStart - 1;
      campo.current.setSelectionRange(meio, meio);
    }
  }

  function aceitar(nome) {
    const { selectionStart: fim, value } = campo.current;
    const comeco = value.slice(0, fim).match(/[\p{L}\w]*$/u)[0].length;
    campo.current.focus({ preventScroll: true });
    campo.current.setSelectionRange(fim - comeco, fim);
    inserir(nome);
    setSugestoes([]);
  }

  // Sem isto, tocar em um botão tiraria o foco do código e fecharia o teclado.
  const manterFoco = (e) => e.preventDefault();

  return (
    <div className="toque">
      <style href="editor-toque" precedence="componentes">{`
        .toque { display: flex; flex-direction: column; height: 100%; }
        .toque-codigo { display: flex; flex: 1; min-height: 0; overflow: hidden; }
        .toque pre, .toque textarea { padding: 10px; font: 16px/24px var(--codigo); font-variant-ligatures: none; letter-spacing: 0; tab-size: 4; white-space: pre; }
        .toque-numeros { flex: none; min-width: 40px; text-align: right; color: #6e7681; user-select: none; }
        .toque-numeros .com-erro { color: #f14c4c; font-weight: 700; }
        .toque-area { position: relative; flex: 1; min-width: 0; overflow: hidden; }
        .toque-cores { position: absolute; top: 0; left: 0; min-width: 100%; color: #9cdcfe; pointer-events: none; }
        .toque textarea { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border: 0; border-radius: 0; outline: 0; resize: none; background: none; color: transparent; caret-color: #fff; overflow: auto; }
        .toque textarea::selection { background: rgb(38 79 120 / .8); color: transparent; }
        .toque textarea::placeholder { color: #989898; opacity: 1; }
        .toque .com { color: #6a9955; }
        .toque .tex { color: #ce9178; }
        .toque .con { color: #c586c0; }
        .toque .pal { color: #569cd6; }
        .toque .num { color: #b5cea8; }
        .toque .fun { color: #dcdcaa; }
        .toque-barra { display: flex; flex: none; gap: 6px; height: 48px; padding: 4px 8px; border-top: 1px solid #2b2b2b; background: #181818; overflow-x: auto; scrollbar-width: none; }
        .toque-barra button { flex: none; min-width: 42px; padding: 0 12px; border: 1px solid #3c3c3c; border-radius: 6px; background: #2a2a2a; font: 16px var(--codigo); touch-action: manipulation; }
        .toque-barra button:active { border-color: var(--limao); }
        .toque-barra .sugestao { border-color: #0e639c; background: #04395e; }
      `}</style>

      <div className="toque-codigo">
        <pre className="toque-numeros" ref={numeros} aria-hidden="true">
          {valor.split("\n").map((_, i) => (
            <span key={i} className={erros.includes(i + 1) ? "com-erro" : undefined}>
              {i + 1}
              {"\n"}
            </span>
          ))}
        </pre>
        <div className="toque-area">
          <pre className="toque-cores" ref={cores} aria-hidden="true">
            {colorir(valor)}
          </pre>
          <textarea
            ref={campo}
            value={valor}
            placeholder={lembrete}
            onChange={mudar}
            onKeyDown={teclar}
            onScroll={rolar}
            onSelect={(e) => aoMover(posicaoDe(e.currentTarget))}
            aria-label="Código Python"
            spellCheck="false"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
          />
        </div>
      </div>

      <div
        className="toque-barra"
        role="toolbar"
        aria-label="Sugestões e símbolos"
        onMouseDown={manterFoco}
      >
        {sugestoes.map((nome) => (
          <button key={nome} type="button" className="sugestao" onClick={() => aceitar(nome)}>
            {nome}
          </button>
        ))}
        {TECLAS.map((tecla) => (
          <button
            key={tecla}
            type="button"
            aria-label={tecla.trim() ? undefined : "Tab"}
            onClick={() => tocarTecla(tecla)}
          >
            {tecla.trim() ? tecla : "Tab"}
          </button>
        ))}
      </div>
    </div>
  );
}
