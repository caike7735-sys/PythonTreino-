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


def criar_token(usuario_id: int, segredo: str, horas: int) -> str:
    expira = datetime.now(UTC) + timedelta(hours=horas)
    return jwt.encode({"sub": str(usuario_id), "exp": expira}, segredo, algorithm="HS256")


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
        "SELECT id, nome, email, exercicio_atual FROM usuarios WHERE id = :id", {"id": usuario_id}
    )
    if not linhas:  # conta apagada depois de o token ser emitido
        raise negado
    return linhas[0]
