import { useEffect, useState } from "react";
import { chamar } from "../api.js";
import { TODOS } from "../exercicios.js";
import { levarParaConta, progressoSemConta } from "../progresso.js";

const MODOS = {
  entrar: { titulo: "Entrar", botao: "Entrar", rota: "/auth/login" },
  criar: { titulo: "Criar conta", botao: "Criar conta", rota: "/auth/cadastro" },
  esqueci: { titulo: "Esqueci a senha", botao: "Enviar link", rota: "/auth/esqueci-senha" },
  redefinir: { titulo: "Nova senha", botao: "Salvar e entrar", rota: "/auth/redefinir-senha" },
};

/** Tela de entrar, criar conta ou recuperar a senha. "tokenSenha" vem do link do e-mail. */
export default function Conta({ aviso, tokenSenha, aoLargarLink, aoEntrar, aoSeguirSemConta }) {
  const [modo, setModo] = useState(tokenSenha ? "redefinir" : "entrar");
  const [enviado, setEnviado] = useState(false);
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [mexidos] = useState(progressoSemConta);

  const { titulo, botao, rota } = MODOS[modo];
  const senhaNova = modo === "criar" || modo === "redefinir";

  // Avisa logo ao abrir se o link do e-mail venceu ou já foi usado. Sem internet, deixa o
  // formulário aberto: a API confere de novo ao salvar.
  useEffect(() => {
    if (!tokenSenha) return;
    let ativo = true;
    chamar("POST", "/auth/conferir-link", { corpo: { token: tokenSenha } }).catch((falha) => {
      if (!ativo || falha.status !== 400) return;
      setModo("esqueci");
      setErro(falha.message);
    });
    return () => {
      ativo = false;
    };
  }, [tokenSenha]);

  function irPara(novo) {
    setModo(novo);
    setErro("");
    setEnviado(false);
  }

  function voltar() {
    irPara("entrar");
    aoLargarLink();
  }

  async function enviar(evento) {
    evento.preventDefault();
    const { levar, ...corpo } = Object.fromEntries(new FormData(evento.currentTarget));
    if (modo === "redefinir") corpo.token = tokenSenha;
    setErro("");
    setEnviado(false);
    setOcupado(true);
    try {
      const sessao = await chamar("POST", rota, { corpo });
      if (modo === "esqueci") {
        setEnviado(true);
        setOcupado(false);
        return;
      }
      // Se não der para levar agora, o progresso continua no navegador para a próxima vez.
      if (levar) await levarParaConta(sessao).catch(() => {});
      aoEntrar(sessao);
    } catch (falha) {
      setErro(falha.message);
      setOcupado(false);
    }
  }

  return (
    <main className="conta">
      <style href="conta" precedence="componentes">{`
        .conta { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); min-height: 100vh; }
        .conta-marca { display: flex; flex-direction: column; justify-content: center; gap: 20px; padding: 48px 120px 48px 56px; background: var(--limao); color: var(--sobre-limao); clip-path: polygon(0 0, 100% 0, calc(100% - 72px) 100%, 0 100%); }
        .conta-marca h1 { font: italic 800 clamp(2.2rem, 6vw, 5rem)/.95 var(--texto); text-transform: uppercase; letter-spacing: -.02em; }
        .conta-marca p { max-width: 34ch; font-size: 1.1rem; }
        .conta-form { align-self: center; display: grid; gap: 18px; width: 100%; max-width: 420px; margin: 0 auto; padding: 40px 24px; }
        .conta-form h2 { font: italic 800 1.8rem/1.1 var(--texto); text-transform: uppercase; }
        .conta-campo { display: grid; gap: 6px; }
        .conta-campo label { font-weight: 600; }
        .conta-campo small { color: var(--suave); font-size: .88rem; }
        .conta-campo input { width: 100%; padding: 11px 12px; border: 1px solid var(--linha); border-radius: 6px; background: var(--painel); }
        .conta-opcao { display: flex; align-items: flex-start; gap: 10px; }
        .conta-opcao input { flex: none; width: 18px; height: 18px; margin: 3px 0 0; accent-color: var(--limao); }
        .conta-erro { color: var(--erro); }
        .conta-trocas { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 20px; }
        @media (max-width: 860px) {
          .conta { grid-template-columns: minmax(0, 1fr); min-height: 0; }
          .conta-marca { gap: 8px; padding: 24px 24px 44px; clip-path: polygon(0 0, 100% 0, 100% calc(100% - 24px), 0 100%); }
          .conta-marca p { font-size: 1rem; }
          .conta-form { padding: 24px; }
        }
      `}</style>

      <div className="conta-marca">
        <h1>Treino de Python</h1>
        <p>
          {TODOS.length} exercícios para resolver no seu ritmo. Com uma conta, você continua de onde
          parou em qualquer computador.
        </p>
      </div>

      <form className="conta-form" onSubmit={enviar}>
        <h2>{titulo}</h2>
        {aviso && !erro && modo === "entrar" && <p role="status">{aviso}</p>}
        {modo === "esqueci" && <p>Informe o e-mail da sua conta para receber um link.</p>}

        {modo === "criar" && (
          <div className="conta-campo">
            <label htmlFor="nome">Nome</label>
            <input id="nome" name="nome" required maxLength={60} autoComplete="name" />
          </div>
        )}
        {modo !== "redefinir" && (
          <div className="conta-campo">
            <label htmlFor="email">E-mail</label>
            <input id="email" name="email" type="email" required autoComplete="email" />
          </div>
        )}
        {modo !== "esqueci" && (
          <>
            <div className="conta-campo">
              <label htmlFor="senha">{modo === "redefinir" ? "Nova senha" : "Senha"}</label>
              <input
                id="senha"
                name="senha"
                type={verSenha ? "text" : "password"}
                required
                minLength={senhaNova ? 8 : undefined}
                maxLength={128}
                autoComplete={senhaNova ? "new-password" : "current-password"}
                aria-describedby={senhaNova ? "regra-senha" : undefined}
              />
              {senhaNova && <small id="regra-senha">Pelo menos 8 caracteres.</small>}
            </div>
            <label className="conta-opcao">
              <input
                type="checkbox"
                checked={verSenha}
                onChange={(e) => setVerSenha(e.target.checked)}
              />
              Mostrar o que digitei
            </label>
          </>
        )}
        {mexidos > 0 && modo !== "esqueci" && (
          <label className="conta-opcao">
            <input type="checkbox" name="levar" defaultChecked />
            <span>
              Levar para a conta o que já fiz neste navegador ({mexidos}{" "}
              {mexidos === 1 ? "exercício" : "exercícios"})
            </span>
          </label>
        )}

        {erro && (
          <p className="conta-erro" role="alert">
            {erro}
          </p>
        )}
        {enviado && (
          <p role="status">
            Se existir uma conta com esse e-mail, o link chega em alguns minutos. Olhe também o
            spam.
          </p>
        )}
        <button type="submit" className="botao botao-principal" disabled={ocupado}>
          {ocupado ? "Aguarde…" : botao}
        </button>
        <div className="conta-trocas">
          {modo === "entrar" && (
            <>
              <button type="button" className="botao-texto" onClick={() => irPara("esqueci")}>
                Esqueci a senha
              </button>
              <button type="button" className="botao-texto" onClick={() => irPara("criar")}>
                Criar uma conta
              </button>
            </>
          )}
          {modo === "criar" && (
            <button type="button" className="botao-texto" onClick={voltar}>
              Já tenho conta
            </button>
          )}
          {modo === "redefinir" && (
            <button type="button" className="botao-texto" onClick={() => irPara("esqueci")}>
              Pedir outro link
            </button>
          )}
          {modo === "esqueci" || modo === "redefinir" ? (
            <button type="button" className="botao-texto" onClick={voltar}>
              Voltar
            </button>
          ) : (
            <button type="button" className="botao-texto" onClick={aoSeguirSemConta}>
              Praticar sem conta
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
