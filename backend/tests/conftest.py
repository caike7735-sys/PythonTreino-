import pytest
from fastapi.testclient import TestClient

from app import main
from app.banco import BancoLocal, BancoTurso
from app.config import Config

from . import turso_falso


@pytest.fixture(params=["sqlite", "turso"])
def banco(request, tmp_path):
    """Um banco vazio por teste. Nunca usa o Turso de verdade nem o treino.db."""
    arquivo = tmp_path / "teste.db"
    if request.param == "sqlite":
        return BancoLocal(arquivo)
    return BancoTurso(
        "libsql://banco.turso.io", turso_falso.TOKEN, turso_falso.transporte(arquivo)
    )


@pytest.fixture
def cliente(banco, monkeypatch):
    monkeypatch.setattr(main, "abrir_banco", lambda config: banco)
    config = Config(_env_file=None, jwt_secret="segredo-somente-para-os-testes-0123456789")
    with TestClient(main.criar_app(config)) as cliente:
        yield cliente


@pytest.fixture
def cadastrar(cliente):
    def cadastrar(email="ana@exemplo.com", senha="senha-segura", nome="Ana"):
        r = cliente.post("/auth/cadastro", json={"nome": nome, "email": email, "senha": senha})
        assert r.status_code == 201, r.text
        return {"Authorization": f"Bearer {r.json()['token']}"}

    return cadastrar
