"""Formato dos dados que entram e saem da API."""

from typing import Annotated

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator

IdExercicio = Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,40}$")]


class Cadastro(BaseModel):
    nome: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    email: EmailStr
    senha: Annotated[str, Field(min_length=8, max_length=128)]

    @field_validator("email")
    @classmethod
    def minusculo(cls, email: str) -> str:
        return email.lower()


class Login(BaseModel):
    email: EmailStr
    senha: Annotated[str, Field(max_length=128)]

    @field_validator("email")
    @classmethod
    def minusculo(cls, email: str) -> str:
        return email.lower()


class PedidoSenha(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def minusculo(cls, email: str) -> str:
        return email.lower()


class LinkSenha(BaseModel):
    token: Annotated[str, Field(max_length=1000)]


class NovaSenha(LinkSenha):
    senha: Annotated[str, Field(min_length=8, max_length=128)]


class Usuario(BaseModel):
    id: int
    nome: str
    email: str


class Sessao(BaseModel):
    token: str
    usuario: Usuario


class Progresso(BaseModel):
    """Mesmo formato que o site já usa para guardar o progresso no navegador."""

    atual: str | None
    feitos: dict[str, bool]
    dicas: dict[str, int]
    codigo: dict[str, str]


class ExercicioAtual(BaseModel):
    exercicio_id: IdExercicio


class Mudanca(BaseModel):
    """Só os campos enviados são alterados."""

    codigo: Annotated[str, Field(max_length=20000)] | None = None
    dicas_vistas: Annotated[int, Field(ge=0, le=10)] | None = None
    resolvido: bool | None = None
