import { useImperativeHandle, useRef } from "react";

const PARTES = new RegExp(
  [
    /(?<com>#.*)/,
    /(?<tex>(?:\b[fFrRbB]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))/,
    /(?<pal>\b(?:and|as|break|class|continue|def|del|elif|else|except|False|finally|for|from|if|import|in|is|lambda|None|not|or|pass|raise|return|True|try|while|with)\b)/,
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

// execCommand mantém o Ctrl+Z funcionando.
const inserir = (texto) => document.execCommand(texto ? "insertText" : "delete", false, texto);

function recuar(campo, voltar) {
  const { value, selectionStart: a, selectionEnd: b } = campo;
  if (!voltar && a === b) return inserir("    ");
  const inicio = value.lastIndexOf("\n", a - 1) + 1;
  const bloco = value.slice(inicio, b);
  const novo = voltar ? bloco.replace(/^ {1,4}/gm, "") : bloco.replace(/^/gm, "    ");
  if (novo === bloco) return;
  campo.setSelectionRange(inicio, b);
  inserir(novo);
  if (a !== b) campo.setSelectionRange(inicio, inicio + novo.length);
}

/** O "ref" oferece focar() e trocar(texto), que pode ser desfeito com Ctrl+Z. */
export default function Editor({ ref, valor, lembrete, aoMudar, aoTestar }) {
  const campo = useRef(null);
  const cores = useRef(null);
  const numeros = useRef(null);
  const soltarTab = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      focar: () => campo.current.focus({ preventScroll: true }),
      trocar: (texto) => {
        campo.current.focus();
        campo.current.select();
        inserir(texto);
      },
    }),
    [],
  );

  function rolar({ currentTarget: { scrollLeft, scrollTop } }) {
    cores.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    numeros.current.style.transform = `translateY(${-scrollTop}px)`;
  }

  function teclar(e) {
    if (e.key === "Escape") {
      soltarTab.current = true;
      return;
    }
    if (e.key === "Tab" && !soltarTab.current) {
      e.preventDefault();
      recuar(campo.current, e.shiftKey);
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      aoTestar();
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const linha = valor.slice(0, campo.current.selectionStart).split("\n").pop();
      const recuo = linha.match(/^ */)[0];
      inserir(`\n${recuo}${/^[^#]*:\s*(#.*)?$/.test(linha) ? "    " : ""}`);
    }
    if (e.key !== "Shift") soltarTab.current = false;
  }

  return (
    <div className="editor">
      <style href="editor" precedence="componentes">{`
        .editor { display: flex; height: 320px; border: 1px solid var(--linha); border-radius: 10px; background: #0c0c0c; overflow: hidden; }
        .editor:focus-within { border-color: var(--limao); box-shadow: 0 0 0 1px var(--limao); }
        .editor pre, .editor textarea { padding: 14px; font: 15px/24px var(--mono); font-variant-ligatures: none; letter-spacing: 0; tab-size: 4; white-space: pre; }
        .editor-numeros { flex: none; min-width: 46px; text-align: right; color: #8c8c8c; user-select: none; }
        .editor-area { position: relative; flex: 1; min-width: 0; overflow: hidden; }
        .editor-cores { position: absolute; top: 0; left: 0; min-width: 100%; pointer-events: none; }
        .editor textarea { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border: 0; outline: 0; resize: none; background: none; color: transparent; caret-color: var(--limao); overflow: auto; }
        .editor textarea::selection { background: rgb(166 241 43 / .28); color: transparent; }
        .editor textarea::placeholder { color: #9c9c9c; opacity: 1; }
        .editor .com { color: #9c9c9c; }
        .editor .tex { color: #ffd98a; }
        .editor .pal { color: var(--limao); }
        .editor .num { color: #8fd8ff; }
        .editor .fun { color: #d8b4ff; }
        @media (max-width: 960px) {
          .editor { height: 260px; }
          .editor pre, .editor textarea { font-size: 16px; }
        }
      `}</style>

      <pre className="editor-numeros" ref={numeros} aria-hidden="true">
        {valor
          .split("\n")
          .map((_, i) => i + 1)
          .join("\n")}
      </pre>
      <div className="editor-area">
        <pre className="editor-cores" ref={cores} aria-hidden="true">
          {colorir(valor)}
        </pre>
        <textarea
          ref={campo}
          value={valor}
          placeholder={lembrete}
          onChange={(e) => aoMudar(e.target.value)}
          onKeyDown={teclar}
          onScroll={rolar}
          aria-label="Código Python"
          aria-describedby="atalhos"
          spellCheck="false"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          wrap="off"
        />
      </div>
    </div>
  );
}
