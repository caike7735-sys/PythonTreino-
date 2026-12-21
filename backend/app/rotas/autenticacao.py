from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..banco import Banco, banco_do_app
from ..esquemas import Cadastro, Login, Sessao, Usuario
from ..seguranca import criar_token, gerar_hash, senha_confere, usuario_atual

rotas = APIRouter(prefix="/auth", tags=["Conta"])
BancoApp = Annotated[Banco, Depends(banco_do_app)]


def _sessao(request: Request, usuario: dict) -> Sessao:
    config = request.app.state.config
    return Sessao(
        token=criar_token(usuario["id"], config.jwt_secret, config.jwt_horas),
        usuario=Usuario(**usuario),
    )


@rotas.post("/cadastro", status_code=status.HTTP_201_CREATED)
def cadastrar(dados: Cadastro, request: Request, banco: BancoApp) -> Sessao:
    criadas = banco.executar(
        "INSERT INTO usuarios (nome, email, senha_hash) VALUES (:nome, :email, :senha_hash)"
        " ON CONFLICT (email) DO NOTHING RETURNING id, nome, email",
        {"nome": dados.nome, "email": dados.email, "senha_hash": gerar_hash(dados.senha)},
    )
    if not criadas:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com esse e-mail.")
    return _sessao(request, criadas[0])


@rotas.post("/login")
def entrar(dados: Login, request: Request, banco: BancoApp) -> Sessao:
    linhas = banco.executar(
        "SELECT id, nome, email, senha_hash FROM usuarios WHERE email = :email",
        {"email": dados.email},
    )
    usuario = linhas[0] if linhas else None
    if not senha_confere(dados.senha, usuario and usuario.pop("senha_hash")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos.")
    return _sessao(request, usuario)


@rotas.get("/eu")
def eu(usuario: Annotated[dict, Depends(usuario_atual)]) -> Usuario:
    return Usuario(**usuario)
