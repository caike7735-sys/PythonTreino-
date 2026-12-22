import { useEffect, useRef } from "react";
import { esperado, situacao } from "../exercicios.js";

function Aviso({ tipo = "", titulo, children }) {
  return (
    <div className={`aviso ${tipo}`}>
      <strong>{titulo}</strong>
      {children}
    </div>
  );
}

function Erro({ erro }) {
  return (
    <Aviso
      tipo="errado"
      titulo={erro.linha ? `Erro na linha ${erro.linha}` : "O código parou com erro"}
    >
      <p>{erro.explicacao}</p>
      {erro.original && <p className="original">{erro.original}</p>}
    </Aviso>
  );
}

function Testes({ testes, respostas }) {
  return (
    <ul className="testes">
      {respostas.map((r, i) => (
        <li key={i} className={r.ok ? "passou" : "falhou"}>
          <span className="marca">{r.ok ? "✓ Passou." : "✗ Falhou."}</span> {situacao(testes[i])}
          {!r.ok && (
            <div className="comparar">
              <div>
                <span>Esperado</span>
                <pre>{esperado(testes[i])}</pre>
              </div>
              <div>
                <span>Seu resultado</span>
                <pre>{r.erro ? r.erro.original || "(interrompido)" : r.obtido || "(nada)"}</pre>
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Conteudo({ ex, resposta: r, novaDica, proximo, aoSeguir }) {
  if (r.tempo) {
    return (
      <Aviso tipo="errado" titulo="O código demorou demais e foi interrompido">
        <p>Provavelmente é um laço infinito. Confira se a condição do while muda a cada volta.</p>
      </Aviso>
    );
  }
  if (r.quebrou) {
    return (
      <Aviso tipo="errado" titulo="O Python parou de responder">
        <p>Ele foi reiniciado. Tente de novo.</p>
      </Aviso>
    );
  }
  if (r.vazio) {
    return (
      <Aviso titulo="Ainda não há código para testar">
        <p>Escreva sua resposta no editor. Se não souber como começar, peça uma dica.</p>
      </Aviso>
    );
  }
  if (!r.testes) {
    // "Só executar", ou erro de sintaxe
    return (
      <>
        {(r.saida || !r.erro) && (
          <Aviso titulo="Saída">
            {ex.testes[0].dados && <p>{situacao(ex.testes[0])}:</p>}
            {r.saida ? (
              <pre>{r.saida}</pre>
            ) : (
              <p>O código rodou sem mostrar nada. Use print() para ver um valor.</p>
            )}
          </Aviso>
        )}
        {r.erro && <Erro erro={r.erro} />}
      </>
    );
  }

  const total = r.testes.length;
  const certos = r.testes.filter((t) => t.ok).length;
  if (certos === total) {
    return (
      <Aviso tipo="certo" titulo="Resposta certa!">
        <p>{total === 1 ? "O teste passou." : `Os ${total} testes passaram.`}</p>
        {r.ignorados && (
          <p>
            Não precisa dar valor para {r.ignorados}: já vem pronto e muda a cada teste. O corretor
            ignorou o valor fixo.
          </p>
        )}
        {proximo ? (
          <button type="button" className="botao" onClick={aoSeguir}>
            Próximo: {proximo.titulo}
          </button>
        ) : (
          <p>Você resolveu todos os exercícios do site.</p>
        )}
      </Aviso>
    );
  }

  const erro = r.testes.find((t) => t.erro)?.erro;
  const diagnostico = r.testes.find((t) => t.diagnostico)?.diagnostico;
  return (
    <>
      {erro ? (
        <Erro erro={erro} />
      ) : (
        <Aviso
          tipo="errado"
          titulo={
            total === 1 ? "Ainda não está certo" : `Ainda não: ${certos} de ${total} testes certos`
          }
        >
          {diagnostico && <p>{diagnostico}</p>}
          {novaDica && <p>Uma nova dica apareceu junto do enunciado.</p>}
        </Aviso>
      )}
      <Testes testes={ex.testes} respostas={r.testes} />
    </>
  );
}

export default function Resultado({ resultado, ...resto }) {
  const caixa = useRef(null);

  useEffect(() => {
    if (resultado) caixa.current.firstElementChild?.scrollIntoView({ block: "nearest" });
  }, [resultado]);

  return (
    <>
      <style href="resultado" precedence="componentes">{`
        .aviso { margin-top: 18px; padding: 16px 18px; border: 1px solid var(--linha); border-radius: 10px; background: var(--painel); }
        .aviso strong { display: block; margin-bottom: 2px; font-size: 1.1rem; }
        .aviso.errado { border-color: var(--erro); }
        .aviso.errado strong { color: var(--erro); }
        .aviso.certo { border-color: var(--limao); background: var(--limao); color: var(--sobre-limao); }
        .aviso.certo strong { font: italic 800 1.6rem/1.2 var(--texto); }
        .aviso .botao { margin-top: 12px; border-color: var(--fundo); background: var(--fundo); color: var(--tinta); text-align: left; }
        .aviso .botao:focus-visible { outline-color: var(--fundo); }
        .aviso pre, .comparar pre { font: .9rem/1.5 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
        .aviso pre { margin-top: 8px; max-height: 260px; overflow-y: auto; }
        .aviso .original { margin-top: 6px; color: var(--suave); font: .84rem/1.5 var(--mono); overflow-wrap: anywhere; }
        .testes { margin-top: 10px; }
        .testes li { padding: 12px 0; border-bottom: 1px solid var(--linha); overflow-wrap: anywhere; }
        .testes .marca { font-weight: 600; }
        .passou .marca { color: var(--limao); }
        .falhou .marca { color: var(--erro); }
        .comparar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 8px; }
        .comparar span { color: var(--suave); font-size: .88rem; }
      `}</style>
      <div ref={caixa} aria-live="polite">
        {resultado && <Conteudo {...resultado} {...resto} />}
      </div>
    </>
  );
}
