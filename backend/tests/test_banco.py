import pytest
from pydantic import ValidationError

from app.banco import BancoTurso, ErroBanco, migrar
from app.config import Config

from . import turso_falso


def test_migrar_roda_uma_vez_so(banco):
    assert migrar(banco) == ["001_estrutura.sql", "002_recuperar_senha.sql"]
    assert migrar(banco) == []


def test_transacao_desfaz_tudo_se_um_comando_falha(banco):
    banco.executar("CREATE TABLE t (n INTEGER PRIMARY KEY)")
    inserir = "INSERT INTO t (n) VALUES (:n)"
    with pytest.raises(ErroBanco, match="UNIQUE"):
        banco.transacao([(inserir, {"n": 1}), (inserir, {"n": 1})])
    assert banco.executar("SELECT n FROM t") == []


def test_token_errado(tmp_path):
    banco = BancoTurso("libsql://banco.turso.io", "errado", turso_falso.transporte(tmp_path / "b"))
    with pytest.raises(ErroBanco, match="401"):
        banco.executar("SELECT 1")


def test_banco_fora_do_ar_responde_503(cliente, banco, monkeypatch):
    def falhar(*_):
        raise ErroBanco("detalhe interno")

    monkeypatch.setattr(banco, "executar", falhar)
    r = cliente.get("/saude")
    assert r.status_code == 503
    assert "interno" not in r.text


def test_config_exige_url_e_token_juntos():
    segredo = "x" * 32
    with pytest.raises(ValidationError):
        Config(_env_file=None, jwt_secret=segredo, turso_database_url="libsql://b.turso.io")


def test_na_vercel_o_turso_e_obrigatorio(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    with pytest.raises(ValidationError, match="Na Vercel"):
        Config(_env_file=None, jwt_secret="x" * 32)


def test_origens_aceitam_barra_no_fim():
    config = Config(
        _env_file=None, jwt_secret="x" * 32, cors_origins="https://a.app/, https://b.app"
    )
    assert config.origens == ["https://a.app", "https://b.app"]
