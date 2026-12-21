import logging
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .banco import Banco, ErroBanco, abrir_banco, banco_do_app, migrar
from .config import Config
from .rotas import autenticacao, progresso

registro = logging.getLogger("uvicorn.error")


def criar_app(config: Config | None = None) -> FastAPI:
    config = config or Config()

    @asynccontextmanager
    async def ciclo(app: FastAPI):
        app.state.config = config
        app.state.banco = abrir_banco(config)
        migrar(app.state.banco)
        registro.info("Banco em uso: %s", type(app.state.banco).__name__)
        yield
        app.state.banco.fechar()

    app = FastAPI(
        title="Treino de Python",
        description="Contas e progresso dos exercícios.",
        version="1.0.0",
        lifespan=ciclo,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.origens,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(autenticacao.rotas)
    app.include_router(progresso.rotas)

    @app.exception_handler(ErroBanco)
    def banco_falhou(request: Request, erro: ErroBanco) -> JSONResponse:
        registro.error("Erro no banco: %s", erro)
        return JSONResponse({"detail": "O banco de dados não respondeu. Tente de novo."}, 503)

    @app.get("/saude", tags=["Sistema"])
    def saude(banco: Annotated[Banco, Depends(banco_do_app)]) -> dict:
        banco.executar("SELECT 1")
        return {"status": "ok"}

    return app


app = criar_app()
