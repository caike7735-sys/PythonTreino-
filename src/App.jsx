import { useState } from "react";
import { API } from "./api.js";
import { EstiloBase } from "./componentes/Base.jsx";
import Conta from "./componentes/Conta.jsx";
import Lista from "./componentes/Lista.jsx";
import Topo from "./componentes/Topo.jsx";
import Treino from "./componentes/Treino.jsx";
import { TODOS, filtrar, proximoPendente } from "./exercicios.js";
import { useLinkSenha } from "./hooks/useLinkSenha.js";
import { useProgresso } from "./hooks/useProgresso.js";
import { usePython } from "./hooks/usePython.js";
import { useSessao } from "./hooks/useSessao.js";

export default function App() {
  const { sessao, aviso, mudar, expirar } = useSessao();
  const linkSenha = useLinkSenha();

  function entrar(nova) {
    linkSenha.limpar();
    mudar(nova);
  }

  return (
    <>
      <EstiloBase />
      {sessao && !linkSenha.token ? (
        <Site
          key={sessao.usuario?.id ?? "visitante"}
          sessao={sessao}
          aoSair={() => mudar(null)}
          aoExpirar={expirar}
        />
      ) : (
        <Conta
          key={linkSenha.token}
          aviso={aviso}
          tokenSenha={linkSenha.token}
          aoLargarLink={linkSenha.limpar}
          aoEntrar={entrar}
          aoSeguirSemConta={() => mudar({ visitante: true })}
        />
      )}
    </>
  );
}

function Site({ sessao, aoSair, aoExpirar }) {
  const progresso = useProgresso(sessao, aoExpirar);
  const { salvo, abrir, anotar } = progresso;
  const python = usePython();
  const [filtro, setFiltro] = useState({ nivel: "todos", busca: "", pendentes: false });
  const [focarAoAbrir, setFocarAoAbrir] = useState(false);

  const { feitos } = salvo;
  const ex = TODOS.find((e) => e.id === salvo.atual);
  const proximo = proximoPendente(ex, filtro.nivel, feitos);

  function abrirExercicio(id, focar = false) {
    setFocarAoAbrir(focar);
    abrir(id);
  }

  // Um tema abre no primeiro exercício pendente do nível escolhido.
  function escolherTema(tema) {
    const doTema = filtrar({ tema, nivel: filtro.nivel, busca: "", pendentes: false }, feitos);
    setFiltro({ ...filtro, busca: "" });
    abrirExercicio((doTema.find((e) => !feitos[e.id]) ?? doTema[0]).id);
  }

  function seguir() {
    abrirExercicio(proximo.id, true);
    window.scrollTo(0, 0);
  }

  async function sair() {
    await progresso.enviar();
    aoSair();
  }

  if (progresso.estado !== "pronto") {
    return (
      <main className="espera">
        <style href="espera" precedence="componentes">{`
          .espera { display: grid; place-content: center; justify-items: center; gap: 16px; min-height: 100vh; padding: 24px; text-align: center; }
          .espera div { display: flex; gap: 20px; }
        `}</style>
        {progresso.estado === "carregando" ? (
          <p role="status">Buscando o seu progresso…</p>
        ) : (
          <>
            <p role="alert">Não consegui buscar o seu progresso. Verifique a internet.</p>
            <div>
              <button type="button" className="botao botao-principal" onClick={progresso.carregar}>
                Tentar de novo
              </button>
              <button type="button" className="botao-texto" onClick={aoSair}>
                Sair da conta
              </button>
            </div>
          </>
        )}
      </main>
    );
  }

  return (
    <>
      <style href="app" precedence="componentes">{`
        .corpo { display: grid; grid-template-columns: 300px minmax(0, 1fr); align-items: start; gap: 32px; max-width: 1560px; margin: 0 auto; padding: 20px 24px 56px; }
        @media (max-width: 960px) { .corpo { grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 16px 16px 40px; } }
      `}</style>

      <Topo
        tema={ex.tema}
        feitos={feitos}
        aoEscolher={escolherTema}
        temContas={Boolean(API)}
        usuario={sessao.usuario}
        envio={progresso.envio}
        aoSair={sair}
      />
      <div className="corpo">
        <Lista
          atual={ex}
          filtro={{ ...filtro, tema: ex.tema }}
          feitos={feitos}
          aoFiltrar={(mudanca) => setFiltro({ ...filtro, ...mudanca })}
          aoAbrir={abrirExercicio}
        />
        <main>
          <Treino
            key={ex.id}
            ex={ex}
            salvo={salvo}
            anotar={anotar}
            python={python}
            proximo={proximo}
            focarAoAbrir={focarAoAbrir}
            aoSeguir={seguir}
          />
        </main>
      </div>
    </>
  );
}
