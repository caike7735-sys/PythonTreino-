"""Acesso ao banco: Turso (nuvem) ou, sem as chaves dele, um arquivo SQLite local.

Os dois entendem o mesmo SQL. O Turso é usado pela API HTTP dele, sem driver:
https://docs.turso.tech/sdk/http/reference
"""

import sqlite3
from collections.abc import Mapping, Sequence
from contextlib import closing
from pathlib import Path
from typing import Any, Protocol

import httpx2
from fastapi import Request

from .config import PASTA, Config

PASTA_SQL = PASTA / "sql"

Valores = Mapping[str, Any]
SEM_VALORES: Valores = {}
Comando = tuple[str, Valores]


class ErroBanco(Exception):
    """O banco não respondeu ou recusou o comando."""


class Banco(Protocol):
    def executar(self, sql: str, valores: Valores = SEM_VALORES) -> list[dict]:
        """Roda um comando e devolve as linhas do resultado."""

    def transacao(self, comandos: Sequence[Comando]) -> None:
        """Roda vários comandos: ou todos valem, ou nenhum."""

    def fechar(self) -> None: ...


class BancoLocal:
    def __init__(self, arquivo: Path):
        self.arquivo = arquivo

    def _abrir(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.arquivo, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def executar(self, sql: str, valores: Valores = SEM_VALORES) -> list[dict]:
        try:
            with closing(self._abrir()) as conn:
                return [dict(linha) for linha in conn.execute(sql, valores)]
        except sqlite3.Error as erro:
            raise ErroBanco(str(erro)) from erro

    def transacao(self, comandos: Sequence[Comando]) -> None:
        try:
            # Se algo falhar, fechar a conexão sem COMMIT desfaz tudo.
            with closing(self._abrir()) as conn:
                conn.execute("BEGIN IMMEDIATE")
                for sql, valores in comandos:
                    conn.execute(sql, valores)
                conn.execute("COMMIT")
        except sqlite3.Error as erro:
            raise ErroBanco(str(erro)) from erro

    def fechar(self) -> None:
        pass


class BancoTurso:
    def __init__(self, url: str, token: str, transporte: httpx2.BaseTransport | None = None):
        self._http = httpx2.Client(
            base_url="https://" + url.split("://", 1)[1],
            headers={"Authorization": f"Bearer {token}"},
            timeout=15,
            transport=transporte,
        )

    def _pedir(self, pedido: dict) -> dict:
        try:
            resposta = self._http.post(
                "/v2/pipeline", json={"requests": [pedido, {"type": "close"}]}
            )
            resposta.raise_for_status()
            resultado = resposta.json()["results"][0]
        except httpx2.HTTPStatusError as erro:
            raise ErroBanco(f"O Turso respondeu {erro.response.status_code}.") from erro
        except (httpx2.HTTPError, ValueError, LookupError) as erro:
            raise ErroBanco(f"Sem resposta válida do Turso ({type(erro).__name__}).") from erro
        if resultado["type"] == "error":
            raise ErroBanco(resultado["error"]["message"])
        return resultado["response"]["result"]

    def executar(self, sql: str, valores: Valores = SEM_VALORES) -> list[dict]:
        resultado = self._pedir({"type": "execute", "stmt": _comando(sql, valores)})
        colunas = [coluna["name"] for coluna in resultado["cols"]]
        return [
            dict(zip(colunas, map(_do_turso, linha), strict=True)) for linha in resultado["rows"]
        ]

    def transacao(self, comandos: Sequence[Comando]) -> None:
        # Cada passo só roda se o anterior deu certo; sem COMMIT, o ROLLBACK desfaz tudo.
        passos = [{"stmt": _comando("BEGIN IMMEDIATE")}]
        for sql, valores in [*comandos, ("COMMIT", {})]:
            anterior = {"type": "ok", "step": len(passos) - 1}
            passos.append({"condition": anterior, "stmt": _comando(sql, valores)})
        falhou = {"type": "not", "cond": {"type": "ok", "step": len(passos) - 1}}
        passos.append({"condition": falhou, "stmt": _comando("ROLLBACK")})

        resultado = self._pedir({"type": "batch", "batch": {"steps": passos}})
        erros = [erro["message"] for erro in resultado["step_errors"] if erro]
        if erros:
            raise ErroBanco(erros[0])

    def fechar(self) -> None:
        self._http.close()


def _comando(sql: str, valores: Valores = SEM_VALORES) -> dict:
    nomeados = [{"name": nome, "value": _para_turso(valor)} for nome, valor in valores.items()]
    return {"sql": sql, "named_args": nomeados}


def _para_turso(valor: str | int | None) -> dict:
    if valor is None:
        return {"type": "null"}
    if isinstance(valor, int):  # inclui bool, que vira 0 ou 1
        return {"type": "integer", "value": str(int(valor))}
    return {"type": "text", "value": valor}


def _do_turso(celula: dict) -> Any:
    valor = celula.get("value")
    return int(valor) if celula["type"] == "integer" else valor


def abrir_banco(config: Config) -> Banco:
    if config.turso_database_url:
        return BancoTurso(config.turso_database_url, config.turso_auth_token.get_secret_value())
    return BancoLocal(config.sqlite_arquivo)


def migrar(banco: Banco) -> list[str]:
    """Aplica, em ordem, os arquivos .sql que ainda não rodaram neste banco."""
    banco.executar(
        "CREATE TABLE IF NOT EXISTS migracoes ("
        " nome TEXT PRIMARY KEY, aplicada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    )
    feitas = {linha["nome"] for linha in banco.executar("SELECT nome FROM migracoes")}
    novas = [a for a in sorted(PASTA_SQL.glob("*.sql")) if a.name not in feitas]
    for arquivo in novas:
        comandos = [(sql, {}) for sql in _separar(arquivo.read_text(encoding="utf-8"))]
        registro = ("INSERT INTO migracoes (nome) VALUES (:nome)", {"nome": arquivo.name})
        banco.transacao([registro, *comandos])
    return [arquivo.name for arquivo in novas]


def _separar(texto: str) -> list[str]:
    """Divide um arquivo .sql em comandos, ignorando ";" dentro de textos e comentários."""
    comandos, atual = [], ""
    for parte in texto.split(";")[:-1]:
        atual += parte + ";"
        if sqlite3.complete_statement(atual):
            comandos.append(atual.strip())
            atual = ""
    return comandos


def banco_do_app(request: Request) -> Banco:
    """Dependência do FastAPI: o banco aberto quando a API iniciou."""
    return request.app.state.banco
