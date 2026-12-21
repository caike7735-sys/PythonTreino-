import { useEffect, useRef, useState } from "react";
import { codigoInicial } from "../exercicios.js";
import Editor from "./Editor.jsx";
import Enunciado from "./Enunciado.jsx";
import Resultado from "./Resultado.jsx";

const ESTADOS = {
  carregando: "Preparando o Python…",
  falhou: "O Python não carregou. Verifique a internet e tente de novo.",
};

/** Um exercício aberto. O App usa "key", então tudo aqui recomeça ao trocar de exercício. */
export default function Treino({ ex, salvo, anotar, python, proximo, focarAoAbrir, aoSeguir }) {
  const editor = useRef(null);
  const ultimoErro = useRef(null); // código já reprovado, para não gastar dica repetindo o teste
  const [resultado, setResultado] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const codigo = salvo.codigo[ex.id] ?? codigoInicial(ex);
  const dicasVistas = Math.min(salvo.dicas[ex.id] ?? 0, ex.dicas.length);

  useEffect(() => {
    if (focarAoAbrir) editor.current.focar();
  }, [focarAoAbrir]);

  async function rodar(pedido) {
    if (ocupado) return null;
    setOcupado(true);
    try {
      return await python.pedir({ ...pedido, codigo });
    } catch {
      return null; // a falha de carregamento já aparece ao lado dos botões
    } finally {
      setOcupado(false);
    }
  }

  async function executar() {
    const resposta = await rodar({ modo: "executar", dados: ex.testes[0].dados ?? {} });
    if (resposta) setResultado({ ex, resposta });
  }

  async function testar() {
    const resposta = await rodar({ modo: "testar", testes: ex.testes });
    if (!resposta) return;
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
    editor.current.trocar(codigoInicial(ex));
    setResultado(null);
    ultimoErro.current = null;
  }

  return (
    <div className="treino">
      <style href="treino" precedence="componentes">{`
        .treino { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); align-items: start; gap: 28px 36px; }
        .treino-acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; margin-top: 14px; }
        .treino-estado { color: var(--suave); font-size: .92rem; }
        .treino-atalhos { margin-top: 8px; color: var(--suave); font-size: .86rem; }
        @media (max-width: 1240px) { .treino { grid-template-columns: minmax(0, 1fr); } }
      `}</style>

      <Enunciado
        ex={ex}
        dicasVistas={dicasVistas}
        aoPedirDica={() => anotar("dicas", ex.id, dicasVistas + 1)}
      />

      <section aria-label="Sua resposta">
        <Editor
          ref={editor}
          valor={codigo}
          aoMudar={(texto) => anotar("codigo", ex.id, texto)}
          aoTestar={testar}
        />
        <div className="treino-acoes">
          <button
            type="button"
            className="botao botao-principal"
            disabled={ocupado}
            onClick={testar}
          >
            Testar resposta
          </button>
          <button type="button" className="botao" disabled={ocupado} onClick={executar}>
            Só executar
          </button>
          <button type="button" className="botao-texto" onClick={recomecar}>
            Recomeçar
          </button>
          <span className="treino-estado" role="status">
            {ESTADOS[python.estado]}
          </span>
        </div>
        <p className="treino-atalhos" id="atalhos">
          Ctrl + Enter testa a resposta. Para sair do editor pelo teclado, aperte Esc e depois Tab.
        </p>
        <Resultado resultado={resultado} proximo={proximo} aoSeguir={aoSeguir} />
      </section>
    </div>
  );
}
