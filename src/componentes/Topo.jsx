import { TEMAS, TODOS } from "../exercicios.js";

const ENVIO = {
  salvo: "Progresso salvo",
  salvando: "Salvando…",
  "sem-conexao": "Sem conexão. Guardado neste navegador.",
  recusado: "Uma mudança não pôde ser salva.",
};

export default function Topo({ tema, feitos, aoEscolher, temContas, usuario, envio, aoSair }) {
  const alerta = envio === "sem-conexao" || envio === "recusado";
  const total = TODOS.filter((ex) => feitos[ex.id]).length;

  return (
    <header className="topo">
      <style href="topo" precedence="componentes">{`
        .topo { border-bottom: 1px solid var(--linha); }
        .topo-marca { display: flex; align-items: stretch; justify-content: space-between; padding-left: 24px; }
        .topo h1 { padding: 18px 0; font: italic 800 clamp(1.3rem, 3.4vw, 1.9rem)/1.1 var(--texto); text-transform: uppercase; letter-spacing: -.01em; }
        .topo h1 b { color: var(--limao); }
        .topo-conta { display: flex; align-items: center; gap: 16px; min-width: 0; margin-left: auto; padding: 0 20px; font-size: .92rem; }
        .topo-conta div { min-width: 0; line-height: 1.3; text-align: right; }
        .topo-conta b { display: block; max-width: 22ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
        .topo-conta small { color: var(--suave); font-size: .84rem; }
        .topo-conta .alerta { color: var(--erro); }
        .topo-placar {
          display: flex; align-items: center; gap: 8px; padding: 0 24px 0 52px;
          background: var(--limao); color: var(--sobre-limao); font-size: .92rem; line-height: 1.2;
          clip-path: polygon(28px 0, 100% 0, 100% 100%, 0 100%);
        }
        .topo-placar strong { font: italic 800 1.7rem/1 var(--texto); font-variant-numeric: tabular-nums; }
        .topo-temas { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0 20px; padding: 0 24px; }
        .topo-temas button { padding: 10px 0 12px; border: 0; background: none; color: var(--suave); text-align: left; font-weight: 600; }
        .topo-temas button:hover, .topo-temas [aria-current] { color: var(--tinta); }
        .topo-temas .linha { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 8px; }
        .topo-temas small { font-weight: 400; font-variant-numeric: tabular-nums; }
        .topo-temas .trilho { display: block; height: 5px; border-radius: 3px; background: var(--linha); overflow: hidden; }
        .topo-temas .trilho i { display: block; height: 100%; background: var(--limao); transition: width .3s; }
        .topo-temas [aria-current] .nome { text-decoration: underline var(--limao) 3px; text-underline-offset: 6px; }
        @media (max-width: 760px) {
          .topo-marca { flex-wrap: wrap; padding-left: 16px; }
          .topo-conta { order: 3; justify-content: space-between; width: 100%; padding: 0 16px 0 0; border-top: 1px solid var(--linha); }
          .topo-conta div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; text-align: left; }
          .topo-placar { padding: 0 16px 0 38px; flex-direction: column; justify-content: center; gap: 2px; font-size: .78rem; }
          .topo-placar strong { font-size: 1.35rem; }
          .topo-temas { grid-template-columns: repeat(3, 1fr); gap: 0 16px; padding: 4px 16px; }
          .topo-temas .linha { flex-direction: column; gap: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .topo-temas .trilho i { transition: none; } }
      `}</style>

      <div className="topo-marca">
        <h1>
          Treino de <b>Python</b>
        </h1>
        {temContas && (
          <div className="topo-conta">
            <div>
              {usuario && <b>{usuario.nome}</b>}
              <small role="status" className={alerta ? "alerta" : undefined}>
                {usuario ? ENVIO[envio] : "Salvo só neste navegador"}
              </small>
            </div>
            <button type="button" className="botao-texto" onClick={aoSair}>
              {usuario ? "Sair" : "Entrar"}
            </button>
          </div>
        )}
        <p className="topo-placar">
          <strong>{total}</strong> de {TODOS.length} resolvidos
        </p>
      </div>

      <nav className="topo-temas" aria-label="Temas">
        {TEMAS.map(({ id, nome, exercicios }) => {
          const prontos = exercicios.filter((ex) => feitos[ex.id]).length;
          return (
            <button
              key={id}
              type="button"
              aria-current={id === tema || undefined}
              onClick={() => aoEscolher(id)}
            >
              <span className="linha">
                <span className="nome">{nome}</span>{" "}
                <small>
                  {prontos}/{exercicios.length}
                </small>
              </span>
              <span className="trilho">
                <i style={{ width: `${(prontos / exercicios.length) * 100}%` }} />
              </span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
