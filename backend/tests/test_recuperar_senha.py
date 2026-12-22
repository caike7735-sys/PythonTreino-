from datetime import UTC, datetime, timedelta

import jwt
import pytest
from pydantic import SecretStr

from app.correio import ErroCorreio
from app.rotas import autenticacao

EMAIL = "ana@exemplo.com"


@pytest.fixture
def links(cliente, monkeypatch):
    """Liga a recuperação de senha e guarda os links em vez de enviar e-mails."""
    config = cliente.app.state.config
    config.smtp_usuario = "site@exemplo.com"
    config.smtp_senha = SecretStr("senha-de-app")
    enviados = []
    monkeypatch.setattr(
        autenticacao,
        "enviar_link_senha",
        lambda config, nome, email, link, minutos: enviados.append((email, link)),
    )
    return enviados


def pedir(cliente, email=EMAIL):
    return cliente.post("/auth/esqueci-senha", json={"email": email})


def redefinir(cliente, token, senha="senha-nova-1"):
    return cliente.post("/auth/redefinir-senha", json={"token": token, "senha": senha})


def entrar(cliente, senha):
    return cliente.post("/auth/login", json={"email": EMAIL, "senha": senha}).status_code


def test_troca_a_senha_uma_vez_e_derruba_os_acessos_antigos(cliente, cadastrar, links):
    antigo = cadastrar()
    assert pedir(cliente, "ANA@exemplo.com").status_code == 204
    [(email, link)] = links
    endereco, token = link.split("/#redefinir=")
    assert (email, endereco) == (EMAIL, "http://127.0.0.1:5173")

    assert redefinir(cliente, token, "curta").status_code == 422
    r = redefinir(cliente, token)
    assert r.status_code == 200, r.text
    novo = {"Authorization": f"Bearer {r.json()['token']}"}
    assert cliente.get("/auth/eu", headers=novo).status_code == 200
    assert cliente.get("/auth/eu", headers=antigo).status_code == 401
    assert (entrar(cliente, "senha-segura"), entrar(cliente, "senha-nova-1")) == (401, 200)

    assert redefinir(cliente, token, "outra-senha-2").status_code == 400  # só vale uma vez


def test_nao_revela_se_a_conta_existe_nem_repete_o_email(cliente, cadastrar, links):
    cadastrar()
    assert pedir(cliente, "nao@existe.com").status_code == 204
    assert links == []
    assert [pedir(cliente).status_code for _ in range(3)] == [204, 204, 204]
    assert len(links) == 1


def test_recusa_links_invalidos(cliente, cadastrar, links):
    acesso = cadastrar()["Authorization"].removeprefix("Bearer ")
    segredo = cliente.app.state.config.jwt_secret
    ontem = datetime.now(UTC) - timedelta(days=1)
    pedir(cliente)
    bom = links[0][1].split("=")[1]
    vencido = autenticacao.criar_token_senha(1, "x", segredo, -1)
    forjado = jwt.encode({"sub": "1", "exp": ontem}, segredo, algorithm="HS256")
    sem_assinatura = jwt.encode({"sub": "1"}, None, algorithm="none")
    for token in ["", "lixo", acesso, vencido, forjado, sem_assinatura, bom[:-4] + "AAAA"]:
        assert redefinir(cliente, token).status_code == 400
    # o link do e-mail também não serve para entrar na conta
    assert cliente.get("/auth/eu", headers={"Authorization": f"Bearer {bom}"}).status_code == 401
    assert entrar(cliente, "senha-segura") == 200


def test_link_vence(cliente, cadastrar, links, monkeypatch):
    cadastrar()
    monkeypatch.setattr(autenticacao, "MINUTOS_DO_LINK", -1)
    pedir(cliente)
    assert redefinir(cliente, links[0][1].split("=")[1]).status_code == 400


def test_falha_no_envio_deixa_tentar_de_novo(cliente, cadastrar, links, monkeypatch):
    cadastrar()

    def falhar(*args):
        raise ErroCorreio("sem conexão")

    with monkeypatch.context() as m:
        m.setattr(autenticacao, "enviar_link_senha", falhar)
        assert pedir(cliente).status_code == 503
    assert pedir(cliente).status_code == 204
    assert len(links) == 1


def test_sem_correio_configurado(cliente):
    assert pedir(cliente).status_code == 503


def test_acesso_antigo_sem_versao_continua_valendo(cliente, cadastrar):
    cadastrar()
    expira = datetime.now(UTC) + timedelta(hours=1)
    token = jwt.encode(
        {"sub": "1", "exp": expira}, cliente.app.state.config.jwt_secret, algorithm="HS256"
    )
    assert cliente.get("/auth/eu", headers={"Authorization": f"Bearer {token}"}).status_code == 200
