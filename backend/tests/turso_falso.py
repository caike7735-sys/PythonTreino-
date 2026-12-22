"""Imita a API HTTP do Turso sobre um arquivo SQLite, para testar o BancoTurso sem internet."""

import json
import sqlite3
from contextlib import closing

import httpx2

TOKEN = "token-de-teste"


def _valor(v):
    return int(v["value"]) if v["type"] == "integer" else v.get("value")


def _celula(v):
    if v is None:
        return {"type": "null"}
    return (
        {"type": "integer", "value": str(v)} if isinstance(v, int) else {"type": "text", "value": v}
    )


def _rodar(conn, stmt):
    cursor = conn.execute(stmt["sql"], {a["name"]: _valor(a["value"]) for a in stmt["named_args"]})
    linhas = [[_celula(v) for v in linha] for linha in cursor]
    return {"cols": [{"name": c[0]} for c in cursor.description or []], "rows": linhas}


def _vale(cond, resultados):
    if cond is None:
        return True
    if cond["type"] == "not":
        return not _vale(cond["cond"], resultados)
    return resultados[cond["step"]] is not None


def _lote(conn, passos):
    resultados, erros = [], []
    for passo in passos:
        resultado = erro = None
        if _vale(passo.get("condition"), resultados):
            try:
                resultado = _rodar(conn, passo["stmt"])
            except sqlite3.Error as e:
                erro = {"message": str(e)}
        resultados.append(resultado)
        erros.append(erro)
    return {"step_results": resultados, "step_errors": erros}


def transporte(arquivo):
    def responder(pedido: httpx2.Request) -> httpx2.Response:
        assert str(pedido.url) == "https://banco.turso.io/v2/pipeline"
        if pedido.headers["Authorization"] != f"Bearer {TOKEN}":
            return httpx2.Response(401)
        corpo = json.loads(pedido.content)["requests"][0]
        with closing(sqlite3.connect(arquivo, isolation_level=None)) as conn:
            try:
                if corpo["type"] == "batch":
                    resultado = _lote(conn, corpo["batch"]["steps"])
                else:
                    resultado = _rodar(conn, corpo["stmt"])
                item = {"type": "ok", "response": {"type": corpo["type"], "result": resultado}}
            except sqlite3.Error as e:
                item = {"type": "error", "error": {"message": str(e)}}
        return httpx2.Response(200, json={"results": [item]})

    return httpx2.MockTransport(responder)
