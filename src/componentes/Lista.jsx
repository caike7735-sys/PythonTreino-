import { useEffect, useRef, useState } from "react";
import { NIVEIS, TEMAS, filtrar } from "../exercicios.js";
import { Nivel } from "./Base.jsx";

export default function Lista({ atual, filtro, feitos, aoFiltrar, aoAbrir }) {
  const [aberta, setAberta] = useState(false); // só faz diferença em telas estreitas
  const rolagem = useRef(null);
  const visiveis = filtrar(filtro, feitos);

  // Mantém o exercício aberto à vista dentro da lista, sem mexer na rolagem da página.
  useEffect(() => {
    const caixa = rolagem.current;
    const item = caixa.querySelector("[aria-current]");
    if (!item) return;
    const topo = item.offsetTop - caixa.offsetTop;
    if (topo < caixa.scrollTop || topo + item.offsetHeight > caixa.scrollTop + caixa.clientHeight) {
      caixa.scrollTop = topo - caixa.clientHeight / 3;
    }
  }, [atual.id]);

  return (
    <aside className={`lista ${aberta ? "aberta" : ""}`}>
      <style href="lista" precedence="componentes">{`
        .lista { position: sticky; top: 20px; display: flex; flex-direction: column; max-height: calc(100vh - 40px); border-radius: 10px; background: var(--painel); overflow: hidden; }
        .lista-abrir { display: none; }
        .lista-filtros { display: grid; gap: 12px; padding: 16px; border-bottom: 1px solid var(--linha); }
        .lista-filtros input[type=search] { width: 100%; padding: 9px 12px; border: 1px solid #7a7a7a; border-radius: 6px; background: var(--fundo); }
        .lista-filtros ::placeholder { color: var(--suave); opacity: 1; }
        .lista-niveis { display: grid; grid-template-columns: repeat(4, auto); padding: 3px; border-radius: 6px; background: var(--fundo); }
        .lista-niveis button { padding: 6px 4px; border: 0; border-radius: 4px; background: none; font-size: .88rem; }
        .lista-niveis button:hover { background: var(--realce); }
        .lista-niveis [aria-pressed=true], .lista-niveis [aria-pressed=true]:hover { background: var(--limao); color: var(--sobre-limao); font-weight: 600; }
        .lista-pendentes { display: flex; align-items: center; gap: 8px; font-size: .92rem; cursor: pointer; }
        .lista-pendentes input { width: 18px; height: 18px; margin: 0; accent-color: var(--limao); }
        .lista-rolagem { overflow-y: auto; padding: 4px 8px 12px; }
        .lista h3 { display: flex; align-items: center; gap: 8px; padding: 14px 8px 6px; color: var(--suave); font-size: .88rem; font-weight: 600; }
        .lista li button { display: flex; gap: 10px; width: 100%; padding: 8px; border: 0; border-radius: 6px; background: none; text-align: left; line-height: 1.35; }
        .lista li button:hover { background: var(--realce); }
        .lista li [aria-current], .lista li [aria-current]:hover { background: var(--tinta); color: var(--fundo); font-weight: 600; }
        .lista .marca { flex: none; width: 18px; height: 18px; margin-top: 1px; border: 2px solid #7a7a7a; border-radius: 50%; }
        .lista .feito .marca { display: grid; place-items: center; border-color: var(--limao); background: var(--limao); color: var(--sobre-limao); font-size: 12px; font-weight: 800; line-height: 1; }
        .lista li small { display: block; color: var(--suave); font-weight: 400; }
        .lista li [aria-current] small { color: inherit; }
        .lista-vazia { padding: 20px 8px; color: var(--suave); }
        @media (max-width: 960px) {
          .lista { position: static; max-height: none; }
          .lista-abrir { display: flex; justify-content: space-between; gap: 12px; padding: 13px 16px; border: 0; background: none; font-weight: 600; text-align: left; }
          .lista-corpo { display: none; }
          .aberta .lista-corpo { display: block; border-top: 1px solid var(--linha); }
          .lista-rolagem { max-height: 55vh; }
        }
        @media (min-width: 961px) { .lista-corpo { display: contents; } }
      `}</style>

      <button
        type="button"
        className="lista-abrir"
        aria-expanded={aberta}
        onClick={() => setAberta(!aberta)}
      >
        Escolher exercício <span aria-hidden="true">{aberta ? "▲" : "▼"}</span>
      </button>

      <div className="lista-corpo">
        <div className="lista-filtros">
          <input
            type="search"
            aria-label="Buscar exercício em todos os temas"
            placeholder="Buscar em todos os temas"
            value={filtro.busca}
            onChange={(e) => aoFiltrar({ busca: e.target.value })}
          />
          <div className="lista-niveis" role="group" aria-label="Nível">
            {[{ id: "todos", nome: "Todos" }, ...NIVEIS].map(({ id, nome }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filtro.nivel === id}
                onClick={() => aoFiltrar({ nivel: id })}
              >
                {nome}
              </button>
            ))}
          </div>
          <label className="lista-pendentes">
            <input
              type="checkbox"
              checked={filtro.pendentes}
              onChange={(e) => aoFiltrar({ pendentes: e.target.checked })}
            />
            Só os que faltam resolver
          </label>
        </div>

        <nav className="lista-rolagem" aria-label="Exercícios" ref={rolagem}>
          {NIVEIS.map((nivel) => {
            const itens = visiveis.filter((ex) => ex.nivel === nivel.id);
            return (
              itens.length > 0 && (
                <section key={nivel.id}>
                  <h3>
                    <Nivel id={nivel.id} /> {nivel.nome} ({itens.length})
                  </h3>
                  <ul>
                    {itens.map((ex) => (
                      <li key={ex.id}>
                        <button
                          type="button"
                          className={feitos[ex.id] ? "feito" : undefined}
                          aria-current={ex.id === atual.id || undefined}
                          onClick={() => {
                            aoAbrir(ex.id);
                            setAberta(false);
                          }}
                        >
                          <span className="marca" aria-hidden="true">
                            {feitos[ex.id] && "✓"}
                          </span>
                          <span>
                            {ex.titulo}
                            {feitos[ex.id] && <span className="so-leitor"> (resolvido)</span>}
                            {filtro.busca.trim() && (
                              <small>{TEMAS.find((t) => t.id === ex.tema).nome}</small>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            );
          })}
          {visiveis.length === 0 && (
            <p className="lista-vazia">
              Nenhum exercício com esses filtros.{" "}
              <button
                type="button"
                className="botao-texto"
                onClick={() => aoFiltrar({ busca: "", nivel: "todos", pendentes: false })}
              >
                Limpar filtros
              </button>
            </p>
          )}
        </nav>
      </div>
    </aside>
  );
}
