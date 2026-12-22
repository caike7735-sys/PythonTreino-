def test_saude(cliente):
    assert cliente.get("/saude").json() == {"status": "ok"}


def test_cadastro_login_e_conta(cliente, cadastrar):
    cabecalho = cadastrar(email="Ana@Exemplo.com")
    assert cliente.get("/auth/eu", headers=cabecalho).json() == {
        "id": 1,
        "nome": "Ana",
        "email": "ana@exemplo.com",
    }

    r = cliente.post("/auth/login", json={"email": "ANA@exemplo.com", "senha": "senha-segura"})
    assert r.status_code == 200
    assert r.json()["usuario"]["nome"] == "Ana"


def test_email_repetido(cliente, cadastrar):
    cadastrar()
    r = cliente.post(
        "/auth/cadastro", json={"nome": "Outra", "email": "ana@exemplo.com", "senha": "12345678"}
    )
    assert r.status_code == 409


def test_login_errado_nao_diz_qual_campo(cliente, cadastrar):
    cadastrar()
    for email, senha in [("ana@exemplo.com", "errada123"), ("nao@existe.com", "senha-segura")]:
        r = cliente.post("/auth/login", json={"email": email, "senha": senha})
        assert r.status_code == 401
        assert r.json()["detail"] == "E-mail ou senha incorretos."


def test_cadastro_invalido(cliente):
    for corpo in [
        {"nome": "Ana", "email": "sem-arroba", "senha": "12345678"},
        {"nome": "Ana", "email": "a@b.com", "senha": "curta"},
        {"nome": "   ", "email": "a@b.com", "senha": "12345678"},
    ]:
        assert cliente.post("/auth/cadastro", json=corpo).status_code == 422


def test_rotas_protegidas_exigem_login(cliente):
    assert cliente.get("/progresso").status_code == 401
    r = cliente.get("/progresso", headers={"Authorization": "Bearer token-falso"})
    assert r.status_code == 401


def test_progresso_completo(cliente, cadastrar):
    cabecalho = cadastrar()
    vazio = {"atual": None, "feitos": {}, "dicas": {}, "codigo": {}}
    assert cliente.get("/progresso", headers=cabecalho).json() == vazio

    def mudar(exercicio, **campos):
        r = cliente.patch(f"/progresso/{exercicio}", json=campos, headers=cabecalho)
        assert r.status_code == 204, r.text

    assert (
        cliente.put("/progresso/atual", json={"exercicio_id": "ola"}, headers=cabecalho).status_code
        == 204
    )
    mudar("ola", codigo='print("oi")')
    mudar("ola", dicas_vistas=2)
    mudar("ola", dicas_vistas=1)  # dicas vistas nunca diminuem
    mudar("ola", resolvido=True, codigo='print("Olá, Python!")')
    mudar("ola", resolvido=False)  # resolvido continua resolvido
    mudar("criar", codigo="")  # código vazio também é guardado

    assert cliente.get("/progresso", headers=cabecalho).json() == {
        "atual": "ola",
        "feitos": {"ola": True},
        "dicas": {"ola": 2},
        "codigo": {"ola": 'print("Olá, Python!")', "criar": ""},
    }

    assert cliente.delete("/progresso", headers=cabecalho).status_code == 204
    assert cliente.get("/progresso", headers=cabecalho).json() == vazio


def test_cada_pessoa_ve_so_o_seu_progresso(cliente, cadastrar):
    ana = cadastrar()
    beto = cadastrar(email="beto@exemplo.com", nome="Beto")
    cliente.patch("/progresso/ola", json={"resolvido": True}, headers=ana)
    assert cliente.get("/progresso", headers=beto).json()["feitos"] == {}
    assert cliente.get("/progresso", headers=ana).json()["feitos"] == {"ola": True}


def test_valida_dados_do_progresso(cliente, cadastrar):
    cabecalho = cadastrar()
    assert cliente.patch("/progresso/Inválido!", json={}, headers=cabecalho).status_code == 422
    r = cliente.patch("/progresso/ola", json={"codigo": "x" * 20001}, headers=cabecalho)
    assert r.status_code == 422
    r = cliente.patch("/progresso/ola", json={"dicas_vistas": 99}, headers=cabecalho)
    assert r.status_code == 422
