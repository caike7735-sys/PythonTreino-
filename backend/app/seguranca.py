"""Senhas (Argon2) e tokens de acesso (JWT)."""

from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash

from .banco import Banco, banco_do_app

_senhas = PasswordHash.recommended()
# Usado quando o e-mail não existe, para o login demorar o mesmo tanto nos dois casos.
_HASH_FALSO = _senhas.hash("senha-que-nao-existe")
_bearer = HTTPBearer(auto_error=False)


def gerar_hash(senha: str) -> str:
    return _senhas.hash(senha)


def senha_confere(senha: str, senha_hash: str | None) -> bool:
    return _senhas.verify(senha, senha_hash or _HASH_FALSO) and senha_hash is not None


def criar_token(usuario_id: int, versao: int, segredo: str, horas: int) -> str:
    expira = datetime.now(UTC) + timedelta(hours=horas)
    dados = {"sub": str(usuario_id), "versao": versao, "exp": expira}
    return jwt.encode(dados, segredo, algorithm="HS256")


# O link de nova senha é assinado também com o hash da senha atual. Assim ele só funciona uma
# vez (trocar a senha muda o hash) e não serve como token de acesso.
def _chave_do_link(segredo: str, senha_hash: str) -> str:
    return f"{segredo}:{senha_hash}"


def criar_token_senha(usuario_id: int, senha_hash: str, segredo: str, minutos: int) -> str:
    expira = datetime.now(UTC) + timedelta(minutes=minutos)
    dados = {"sub": str(usuario_id), "exp": expira}
    return jwt.encode(dados, _chave_do_link(segredo, senha_hash), algorithm="HS256")


def dono_do_link(token: str) -> int | None:
    """Id escrito no link, ainda sem conferir a assinatura: use só para buscar a conta."""
    try:
        return int(jwt.decode(token, options={"verify_signature": False})["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def link_confere(token: str, senha_hash: str, segredo: str) -> bool:
    try:
        jwt.decode(
            token,
            _chave_do_link(segredo, senha_hash),
            algorithms=["HS256"],
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError:
        return False
    return True


def usuario_atual(
    request: Request,
    credenciais: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    banco: Annotated[Banco, Depends(banco_do_app)],
) -> dict:
    """Dependência das rotas protegidas: devolve a conta dona do token."""
    negado = HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Faça login para continuar.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credenciais is None:
        raise negado
    try:
        dados = jwt.decode(
            credenciais.credentials, request.app.state.config.jwt_secret, algorithms=["HS256"]
        )
        usuario_id = int(dados["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise negado from None
    linhas = banco.executar(
        "SELECT id, nome, email, exercicio_atual, sessao_versao FROM usuarios WHERE id = :id",
        {"id": usuario_id},
    )
    # Conta apagada ou senha redefinida depois de o token ser emitido.
    # Tokens antigos não têm versão.
    if not linhas or linhas[0]["sessao_versao"] != dados.get("versao", 0):
        raise negado
    return linhas[0]
