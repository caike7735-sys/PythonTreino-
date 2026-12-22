import { useState } from "react";
import { NIVEIS, TEMAS, dadosEmTexto, resultado, solucaoCompleta } from "../exercicios.js";
import { Nivel, Rico } from "./Base.jsx";

export default function Enunciado({ ex, dicasVistas, aoPedirDica }) {
  const [solucao, setSolucao] = useState(false);
  const total = ex.dicas.length;
  const teste = ex.testes[0];
  const temExemplo = teste.dados || teste.ver?.includes("(");

  return (
    <section className="enunciado" aria-labelledby="titulo">
      <style href="enunciado" precedence="componentes">{`
        .enunciado-nivel { display: flex; align-items: center; gap: 8px; color: var(--suave); font-size: .92rem; }
        .enunciado h2 { margin: 6px 0 14px; font: italic 800 clamp(1.6rem, 3vw, 2.2rem)/1.1 var(--texto); text-wrap: balance; }
        .enunciado-texto { display: grid; gap: 10px; max-width: 62ch; }
        .enunciado-nomes { color: var(--suave); font-size: .9rem; }
        .enunciado dl { display: grid; gap: 14px; margin: 18px 0 0; }
        .enunciado dt { color: var(--suave); font-size: .9rem; }
        .enunciado dd { margin: 4px 0 0; }
        .enunciado pre { padding: 12px 14px; border-radius: 6px; background: var(--painel); font: .88rem/1.5 var(--mono); overflow-x: auto; }
        .dicas { margin-top: 20px; }
        .dicas li { margin-bottom: 10px; padding: 10px 14px; border: 1px solid var(--limao); border-radius: 6px; }
        .dicas li strong { color: var(--limao); }
      `}</style>

      <p className="enunciado-nivel">
        <Nivel id={ex.nivel} />
        {NIVEIS.find((n) => n.id === ex.nivel).nome} em {TEMAS.find((t) => t.id === ex.tema).nome}
      </p>
      <h2 id="titulo">{ex.titulo}</h2>
      <div className="enunciado-texto">
        {ex.enunciado.map((p) => (
          <p key={p}>
            <Rico>{p}</Rico>
          </p>
        ))}
        {teste.dados && (
          <p className="enunciado-nomes">
            Use nas suas variáveis os mesmos nomes que aparecem em destaque.
          </p>
        )}
      </div>

      <dl>
        {temExemplo && (
          <div>
            <dt>
              {teste.dados
                ? `Exemplo: com ${dadosEmTexto(teste)}, ${teste.ver ? "o resultado é" : "aparece na tela"}`
                : "Exemplo"}
            </dt>
            <dd>
              <pre>{resultado(teste)}</pre>
            </dd>
          </div>
        )}
      </dl>

      <div className="dicas">
        <ol aria-live="polite">
          {ex.dicas.slice(0, dicasVistas).map((dica, i) => (
            <li key={dica}>
              <strong>Dica {i + 1}:</strong> <Rico>{dica}</Rico>
            </li>
          ))}
        </ol>
        {solucao ? (
          <pre aria-label="Solução">{solucaoCompleta(ex)}</pre>
        ) : (
          <button
            type="button"
            className="botao-texto"
            onClick={() => (dicasVistas < total ? aoPedirDica() : setSolucao(true))}
          >
            {dicasVistas === 0
              ? "Ver uma dica"
              : dicasVistas < total
                ? `Ver outra dica (${dicasVistas} de ${total})`
                : "Ver a solução"}
          </button>
        )}
      </div>
    </section>
  );
}
