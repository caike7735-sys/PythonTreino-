import { useEffect, useRef, useState } from "react";
import { lembrete } from "../exercicios.js";
import { useTerminal } from "../hooks/useTerminal.js";
import { temToque } from "../toque.js";
import Editor from "./Editor.jsx";
import Enunciado from "./Enunciado.jsx";
import Resultado from "./Resultado.jsx";
import Terminal from "./Terminal.jsx";

const ESTADOS = {
  carregando: "Preparando o Python…",
  pronto: "Python 3.14.2",
  falhou: "O Python não carregou. Verifique a internet e tente de novo.",
};

const ABAS = { problemas: "Problemas", terminal: "Terminal", correcao: "Correção" };

/** Um exercício aberto. O App usa "key", então tudo aqui recomeça ao trocar de exercício. */
export default function Treino({ ex, salvo, anotar, python, proximo, focarAoAbrir, aoSeguir }) {
  const editor = useRef(null);
  const ultimoErro = useRef(null); // código já reprovado, para não gastar dica repetindo o teste
  const [resultado, setResultado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aba, setAba] = useState("terminal");
  const [problemas, setProblemas] = useState([]);
  const [cursor, setCursor] = useState({ lineNumber: 1, column: 1 });
  const linhaTerminal = useRef(null);
  const painel = useRef(null);

  const codigo = salvo.codigo[ex.id] ?? "";
  const terminal = useTerminal(python, codigo);
  const dicasVistas = Math.min(salvo.dicas[ex.id] ?? 0, ex.dicas.length);

  useEffect(() => {
    if (focarAoAbrir) editor.current.focar();
  }, [focarAoAbrir]);

  function mostrar(id) {
    setAba(id);
    requestAnimationFrame(() => painel.current?.scrollIntoView({ block: "nearest" }));
  }

  function irTerminal() {
    mostrar("terminal");
    if (temToque()) return;
    // Espera o painel aparecer para receber o foco.
    requestAnimationFrame(() => linhaTerminal.current?.focus({ preventScroll: true }));
  }

  function executar() {
    irTerminal();
    terminal.executar();
  }

  // No editor, o próprio Monaco cuida do F5. Aqui é para ele não recarregar a página no terminal.
  function teclar(e) {
    if (e.key !== "F5" || e.defaultPrevented) return;
    e.preventDefault();
    executar();
  }

  async function corrigir() {
    setOcupado(true);
    try {
      await terminal.parar();
      return await python.pedir({ codigo, testes: ex.testes });
    } catch {
      return null; // a falha de carregamento já aparece na barra de baixo
    } finally {
      setOcupado(false);
    }
  }

  async function testar() {
    if (ocupado) return;
    const resposta = await corrigir();
    if (!resposta) return;
    mostrar("correcao");
    let novaDica = false;
    if (resposta.testes?.every((t) => t.ok)) {
      anotar("feitos", ex.id, true);
    } else if (resposta.testes && !resposta.testes.some((t) => t.erro)) {
      novaDica = codigo !== ultimoErro.current && dicasVistas < ex.dicas.length;
      if (novaDica) anotar("dicas", ex.id, dicasVistas + 1);
      ultimoErro.current = codigo;
    }
    setResultado({ ex, resposta, novaDica });
  }

  function recomecar() {
    editor.current.trocar("");
    setResultado(null);
    ultimoErro.current = null;
  }

  return (
    <div className="treino">
      <style href="treino" precedence="componentes">{`
        .treino { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); align-items: start; gap: 28px 36px; }
        .ide { --codigo: Consolas, "Courier New", monospace; min-width: 0; border: 1px solid #2b2b2b; border-radius: 8px; background: #1f1f1f; overflow: hidden; }
        .ide-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding-right: 10px; border-bottom: 1px solid #2b2b2b; background: #181818; }
        .ide-topo .botao, .ide-topo .botao-texto { padding: 5px 12px; font-size: .9rem; }
        .ide-topo .botao-texto { padding: 5px 0; }
        .ide-arquivo { margin-right: auto; padding: 10px 18px 10px 14px; border-top: 2px solid var(--limao); background: #1f1f1f; font-size: .9rem; }
        .ide-arquivo b { margin-right: 4px; color: #ffd43b; font: 700 .8rem var(--codigo); }
        .ide-editor { height: clamp(260px, 46vh, 560px); }
        .ide-abas { display: flex; gap: 18px; padding: 0 14px; border-top: 1px solid #2b2b2b; background: #181818; }
        .ide-abas button { padding: 9px 0 7px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--suave); font-size: .86rem; }
        .ide-abas button:hover { color: var(--tinta); }
        .ide-abas [aria-selected=true] { border-color: var(--limao); color: var(--tinta); }
        .ide-abas :focus-visible { outline-offset: -3px; }
        .ide-abas small { margin-left: 6px; padding: 1px 6px; border-radius: 9px; background: #4d4d4d; color: #fff; }
        .ide-painel { height: clamp(220px, 32vh, 380px); overflow-y: auto; background: #181818; }
        .ide-correcao { padding: 4px 14px 14px; }
        .ide-correcao > p, .ide-vazio { padding: 12px 0; color: var(--suave); }
        .ide-vazio { padding: 12px 14px; }
        .ide-problemas button { width: 100%; padding: 7px 14px; border: 0; background: none; text-align: left; font-size: .92rem; }
        .ide-problemas button:hover { background: #2a2d2e; }
        .ide-problemas :focus-visible { outline-offset: -3px; }
        .ide-problemas b { color: #cca700; }
        .ide-problemas .grave { color: #f14c4c; }
        .ide-problemas small, .ide-problemas span { color: var(--suave); }
        .ide-problemas span { display: block; }
        .ide-barra { display: flex; flex-wrap: wrap; gap: 4px 18px; padding: 4px 14px; border-top: 1px solid #2b2b2b; background: #181818; color: #ccc; font-size: .78rem; }
        .ide-barra :first-child { margin-right: auto; }
        .ide-atalhos { padding: 6px 14px 8px; border-top: 1px solid #2b2b2b; color: var(--suave); font-size: .82rem; }
        @media (pointer: coarse), (max-width: 700px) {
          .ide-topo { gap: 8px 10px; padding: 0 10px 10px; }
          .ide-topo .ide-arquivo { margin-left: -10px; padding: 8px 14px; }
          .ide-topo .botao { flex: 1 1 0; order: 2; min-height: 44px; padding: 5px 4px; font-size: 1rem; white-space: nowrap; }
          .ide-topo .botao-texto { min-height: 44px; }
          .ide-topo::after { content: ""; order: 1; width: 100%; } /* passa os botões para a linha de baixo */
          .ide-editor { height: clamp(260px, 44svh, 460px); }
          .ide-painel { height: clamp(230px, 38svh, 420px); }
          .ide-painel:has(.ide-correcao, .ide-problemas) { height: auto; min-height: 230px; }
          .ide-correcao .terminal { font-size: .8rem; }
          .ide-abas { gap: 14px; padding: 0 12px; }
          .ide-abas button { min-height: 44px; font-size: .95rem; }
          .ide-problemas button { min-height: 44px; }
          .ide-atalhos { display: none; }
        }
        @media (max-width: 1240px) { .treino { grid-template-columns: minmax(0, 1fr); } }
      `}</style>

      <Enunciado
        ex={ex}
        dicasVistas={dicasVistas}
        aoPedirDica={() => anotar("dicas", ex.id, dicasVistas + 1)}
      />

      <section className="ide" aria-label="Sua resposta" onKeyDown={teclar}>
        <div className="ide-topo">
          <span className="ide-arquivo">
            <b aria-hidden="true">py</b> resposta.py
          </span>
          <button type="button" className="botao-texto" onClick={recomecar}>
            Recomeçar
          </button>
          {terminal.rodando ? (
            <button type="button" className="botao" onClick={terminal.parar}>
              <span aria-hidden="true">■</span> Parar
            </button>
          ) : (
            <button type="button" className="botao" disabled={ocupado} onClick={executar}>
              <span aria-hidden="true">▷</span> Executar
            </button>
          )}
          <button
            type="button"
            className="botao botao-principal"
            disabled={ocupado}
            onClick={testar}
          >
            Testar resposta
          </button>
        </div>

        <div className="ide-editor">
          <Editor
            ref={editor}
            valor={codigo}
            lembrete={lembrete(ex)}
            aoMudar={(texto) => anotar("codigo", ex.id, texto)}
            aoMover={setCursor}
            aoConferir={setProblemas}
            aoExecutar={executar}
            aoTestar={testar}
            aoIrTerminal={irTerminal}
          />
        </div>

        <div className="ide-abas" role="tablist" aria-label="Painel">
          {Object.entries(ABAS).map(([id, nome]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`aba-${id}`}
              aria-controls="painel"
              aria-selected={aba === id}
              onClick={() => setAba(id)}
            >
              {nome}
              {id === "problemas" && problemas.length > 0 && <small>{problemas.length}</small>}
            </button>
          ))}
        </div>
        <div
          className="ide-painel"
          ref={painel}
          role="tabpanel"
          id="painel"
          aria-labelledby={`aba-${aba}`}
        >
          {aba === "terminal" && <Terminal ref={linhaTerminal} terminal={terminal} />}
          {aba === "problemas" && (
            <Problemas
              lista={problemas}
              aoAbrir={(p) => editor.current.irPara(p.linha, p.coluna)}
            />
          )}
          {aba === "correcao" && (
            <div className="ide-correcao">
              {!resultado && <p>Clique em Testar resposta para ver a correção.</p>}
              <Resultado resultado={resultado} proximo={proximo} aoSeguir={aoSeguir} />
            </div>
          )}
        </div>

        <div className="ide-barra">
          <span role="status">{ESTADOS[python.estado]}</span>
          <span>
            Lin {cursor.lineNumber}, Col {cursor.column}
          </span>
          <span>Espaços: 4</span>
          <span>UTF-8</span>
        </div>
        <p className="ide-atalhos">
          F5 executa e Ctrl + Enter testa a resposta. F1 mostra todos os comandos do editor. Para
          sair do editor com Tab, aperte antes Ctrl + M.
        </p>
      </section>
    </div>
  );
}

function Problemas({ lista, aoAbrir }) {
  if (!lista.length) return <p className="ide-vazio">Nenhum problema encontrado no código.</p>;
  return (
    <ul className="ide-problemas">
      {lista.map((p) => (
        <li key={`${p.linha}-${p.coluna}`}>
          <button type="button" onClick={() => aoAbrir(p)}>
            <b className={p.grave ? "grave" : undefined}>{p.grave ? "Erro" : "Aviso"}</b> {p.texto}{" "}
            <small>
              [Lin {p.linha}, Col {p.coluna}]
            </small>
            <span>{p.ajuda}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
