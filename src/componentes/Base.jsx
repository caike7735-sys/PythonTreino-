// Cores, tipografia e peças usadas em toda a página.
// O React 19 leva cada <style href> para o <head> uma única vez.
export function EstiloBase() {
  return (
    <style href="base" precedence="base">{`
      :root {
        color-scheme: dark;
        --fundo: #151515;
        --painel: #212121;
        --realce: #2d2d2d;
        --linha: #404040;
        --tinta: #f6f6f6;
        --suave: #b6b6b6;
        --limao: #a6f12b;
        --sobre-limao: #151515;
        --erro: #ff9283;
        --texto: "Rubik", "Segoe UI", system-ui, sans-serif;
        --mono: "Cascadia Code", "Cascadia Mono", Consolas, Menlo, monospace;
      }
      * { box-sizing: border-box; }
      body { margin: 0; background: var(--fundo); color: var(--tinta); font: 16px/1.55 var(--texto); }
      h1, h2, h3, p, ul, ol, pre { margin: 0; }
      ul, ol { padding: 0; list-style: none; }
      button, input { font: inherit; color: inherit; }
      button { cursor: pointer; }
      button:disabled { opacity: .5; cursor: default; }
      :focus-visible { outline: 3px solid var(--limao); outline-offset: 3px; }
      code { font-family: var(--mono); font-size: .88em; padding: 1px 5px; border-radius: 4px; background: var(--realce); overflow-wrap: anywhere; }

      .botao { padding: 10px 18px; border: 1px solid var(--linha); border-radius: 6px; background: var(--painel); font-weight: 600; }
      .botao:hover:not(:disabled) { border-color: var(--limao); }
      .botao-principal { border-color: var(--limao); background: var(--limao); color: var(--sobre-limao); }
      .botao-principal:hover:not(:disabled) { background: #bcff4d; }
      .botao-texto { padding: 10px 0; border: 0; background: none; color: var(--limao); font-weight: 600; text-decoration: underline; text-underline-offset: 4px; }
      .botao-texto:hover { text-decoration-thickness: 2px; }

      .nivel { display: inline-flex; align-items: flex-end; gap: 2px; height: 12px; }
      .nivel i { width: 4px; border-radius: 1px; background: var(--linha); }
      .nivel i:nth-child(1) { height: 5px; }
      .nivel i:nth-child(2) { height: 8px; }
      .nivel i:nth-child(3) { height: 12px; }
      .nivel .cheia { background: var(--limao); }

      .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    `}</style>
  );
}

const FORCA = { facil: 1, medio: 2, dificil: 3 };

/** Barras de dificuldade. O nome do nível sempre aparece escrito ao lado. */
export function Nivel({ id }) {
  return (
    <span className="nivel" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <i key={n} className={n <= FORCA[id] ? "cheia" : undefined} />
      ))}
    </span>
  );
}

/** Mostra `código` e **negrito** de um texto simples. */
export function Rico({ children }) {
  return children.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((parte, i) => {
    if (/^`.+`$/.test(parte)) return <code key={i}>{parte.slice(1, -1)}</code>;
    if (/^\*\*.+\*\*$/.test(parte)) return <b key={i}>{parte.slice(2, -2)}</b>;
    return parte;
  });
}
