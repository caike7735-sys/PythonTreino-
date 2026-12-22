import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..banco import Banco, banco_do_app
from ..correio import ErroCorreio, enviar_link_senha
from ..esquemas import Cadastro, LinkSenha, Login, NovaSenha, PedidoSenha, Sessao, Usuario
from ..seguranca import (
    criar_token,
    criar_token_senha,
    dono_do_link,
    gerar_hash,
    link_confere,
    senha_confere,
    usuario_atual,
)

rotas = APIRouter(prefix="/auth", tags=["Conta"])
BancoApp = Annotated[Banco, Depends(banco_do_app)]
registro = logging.getLogger("uvicorn.error")

MINUTOS_DO_LINK = 30
LINK_VENCIDO = "Este link venceu ou já foi usado. Peça outro."


def _sessao(request: Request, usuario: dict) -> Sessao:
    config = request.app.state.config
    return Sessao(
        token=criar_token(
            usuario["id"], usuario["sessao_versao"], config.jwt_secret, config.jwt_horas
        ),
        usuario=Usuario(**usuario),
    )


@rotas.post("/cadastro", status_code=status.HTTP_201_CREATED)
def cadastrar(dados: Cadastro, request: Request, banco: BancoApp) -> Sessao:
    criadas = banco.executar(
        "INSERT INTO usuarios (nome, email, senha_hash) VALUES (:nome, :email, :senha_hash)"
        " ON CONFLICT (email) DO NOTHING RETURNING id, nome, email, sessao_versao",
        {"nome": dados.nome, "email": dados.email, "senha_hash": gerar_hash(dados.senha)},
    )
    if not criadas:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com esse e-mail.")
    return _sessao(request, criadas[0])


@rotas.post("/login")
def entrar(dados: Login, request: Request, banco: BancoApp) -> Sessao:
    linhas = banco.executar(
        "SELECT id, nome, email, sessao_versao, senha_hash FROM usuarios WHERE email = :email",
        {"email": dados.email},
    )
    usuario = linhas[0] if linhas else None
    if not senha_confere(dados.senha, usuario and usuario.pop("senha_hash")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos.")
    return _sessao(request, usuario)


@rotas.post("/esqueci-senha", status_code=status.HTTP_204_NO_CONTENT)
def esqueci_senha(dados: PedidoSenha, request: Request, banco: BancoApp) -> None:
    """Envia o link de nova senha. Responde igual quando não existe conta com o e-mail."""
    config = request.app.state.config
    if not config.tem_correio:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "A recuperação de senha ainda não está disponível."
        )
    # No máximo um e-mail a cada 2 minutos por conta.
    contas = banco.executar(
        "UPDATE usuarios SET recuperacao_em = CURRENT_TIMESTAMP WHERE email = :email"
        " AND (recuperacao_em IS NULL OR recuperacao_em <= datetime('now', '-2 minutes'))"
        " RETURNING id, nome, email, senha_hash",
        {"email": dados.email},
    )
    if not contas:
        return
    conta = contas[0]
    token = criar_token_senha(conta["id"], conta["senha_hash"], config.jwt_secret, MINUTOS_DO_LINK)
    # Depois do "#", o token não é enviado a servidores nem aparece nos registros de acesso.
    link = f"{config.origens[0]}/#redefinir={token}"
    try:
        enviar_link_senha(config, conta["nome"], conta["email"], link, MINUTOS_DO_LINK)
    except ErroCorreio as erro:
        registro.error("E-mail de nova senha não enviado: %s", erro)
        banco.executar(
            "UPDATE usuarios SET recuperacao_em = NULL WHERE id = :id", {"id": conta["id"]}
        )
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Não consegui enviar o e-mail. Tente de novo."
        ) from None


def _conta_do_link(token: str, request: Request, banco: Banco) -> dict:
    """Conta dona do link de nova senha, se ele ainda vale."""
    contas = banco.executar(
        "SELECT id, senha_hash FROM usuarios WHERE id = :id", {"id": dono_do_link(token)}
    )
    segredo = request.app.state.config.jwt_secret
    if not contas or not link_confere(token, contas[0]["senha_hash"], segredo):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, LINK_VENCIDO)
    return contas[0]


@rotas.post("/conferir-link", status_code=status.HTTP_204_NO_CONTENT)
def conferir_link(dados: LinkSenha, request: Request, banco: BancoApp) -> None:
    """Diz se o link ainda vale, para o site avisar antes de a pessoa digitar a senha."""
    _conta_do_link(dados.token, request, banco)


@rotas.post("/redefinir-senha")
def redefinir_senha(dados: NovaSenha, request: Request, banco: BancoApp) -> Sessao:
    """Troca a senha usando o link do e-mail e já entra na conta."""
    conta = _conta_do_link(dados.token, request, banco)
    # Comparar com o hash antigo impede que dois envios ao mesmo tempo usem o mesmo link.
    trocadas = banco.executar(
        "UPDATE usuarios SET senha_hash = :nova, sessao_versao = sessao_versao + 1,"
        " recuperacao_em = NULL WHERE id = :id AND senha_hash = :antiga"
        " RETURNING id, nome, email, sessao_versao",
        {
            "nova": gerar_hash(dados.senha),
            "id": conta["id"],
            "antiga": conta["senha_hash"],
        },
    )
    if not trocadas:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, LINK_VENCIDO)
    return _sessao(request, trocadas[0])


@rotas.get("/eu")
def eu(usuario: Annotated[dict, Depends(usuario_atual)]) -> Usuario:
    return Usuario(**usuario)
