"""Ajuda enquanto a pessoa digita, como no VS Code. Usa o Jedi e roda depois do corretor.py."""

import builtins

import jedi

AMBIENTE = jedi.InterpreterEnvironment()
jedi.settings.case_insensitive_completion = True
sugestoes = []


def script(codigo):
    return jedi.Script(codigo, path=ARQUIVO, environment=AMBIENTE)


def completar(codigo, linha, coluna):
    global sugestoes
    sugestoes = script(codigo).complete(linha, coluna)[:300]
    return [{"nome": s.name, "tipo": s.type} for s in sugestoes]


def detalhar(i):
    """A documentação é lenta de buscar, então vem só para a sugestão escolhida."""
    s = sugestoes[i]
    assinaturas = s.get_signatures()
    return {
        "titulo": assinaturas[0].to_string() if assinaturas else s.description,
        "texto": s.docstring(raw=True),
    }


def explicar_nome(codigo, linha, coluna):
    s = script(codigo)
    achados = s.goto(linha, coluna, follow_imports=True) or s.help(linha, coluna)
    if not achados:
        return None
    nome = achados[0]
    if nome.type == "keyword":
        return {"titulo": nome.name, "texto": ""}
    if nome.type in ("statement", "param"):
        tipos = sorted({t.name for t in s.infer(linha, coluna)})
        rotulo = "(variable) " if nome.type == "statement" else "(parameter) "
        return {
            "titulo": rotulo + nome.name + (": " + " | ".join(tipos) if tipos else ""),
            "texto": "",
        }
    assinaturas = nome.get_signatures()
    rotulo = {"function": "(function) def ", "class": "(class) "}.get(
        nome.type, "(" + nome.type + ") "
    )
    return {
        "titulo": rotulo + (assinaturas[0].to_string() if assinaturas else nome.name),
        "texto": nome.docstring(raw=True),
    }


def assinaturas(codigo, linha, coluna):
    return [
        {
            "titulo": a.to_string(),
            "texto": a.docstring(raw=True),
            "parametros": [p.to_string() for p in a.params],
            "atual": a.index if a.index is not None else 0,
        }
        for a in script(codigo).get_signatures(linha, coluna)
    ]


def lugares(nomes):
    return [
        {"linha": n.line, "coluna": n.column, "tamanho": len(n.name)}
        for n in nomes
        if n.line and str(n.module_path or "").endswith(ARQUIVO)
    ]


def definicao(codigo, linha, coluna):
    return lugares(script(codigo).goto(linha, coluna))


def referencias(codigo, linha, coluna):
    return lugares(script(codigo).get_references(linha, coluna, scope="file"))


def nomes_criados(arvore):
    nomes = set(dir(builtins)) | {"__file__", "__annotations__"}
    for no in ast.walk(arvore):
        if isinstance(no, ast.Name) and not isinstance(no.ctx, ast.Load):
            nomes.add(no.id)
        elif isinstance(no, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            nomes.add(no.name)
            nomes.update(p.name for p in no.type_params)
        elif isinstance(no, ast.arg):
            nomes.add(no.arg)
        elif isinstance(no, ast.alias):
            if no.name == "*":
                return None  # não dá para saber o que foi importado
            nomes.add((no.asname or no.name).split(".")[0])
        elif isinstance(no, (ast.ExceptHandler, ast.MatchAs, ast.MatchStar)) and no.name:
            nomes.add(no.name)
        elif isinstance(no, ast.MatchMapping) and no.rest:
            nomes.add(no.rest)
    return nomes


def problemas(codigo):
    """Erros de escrita em vermelho e nomes que não existem em amarelo."""
    try:
        arvore = ast.parse(codigo, ARQUIVO)
        compile(codigo, ARQUIVO, "exec")
    except SyntaxError as e:
        linha, coluna = e.lineno or 1, max(e.offset or 1, 1)
        fim = e.end_offset if e.end_lineno == linha and (e.end_offset or 0) > coluna else coluna + 1
        return [
            {
                "linha": linha,
                "coluna": coluna,
                "fim": fim,
                "grave": True,
                "texto": str(e.msg),
                "ajuda": explicar_sintaxe(e),
            }
        ]
    except ValueError:
        return []
    criados = nomes_criados(arvore)
    if criados is None:
        return []
    linhas = codigo.split("\n")
    achados = []
    for no in ast.walk(arvore):
        if isinstance(no, ast.Name) and isinstance(no.ctx, ast.Load) and no.id not in criados:
            coluna = len(linhas[no.lineno - 1].encode()[: no.col_offset].decode()) + 1
            achados.append(
                {
                    "linha": no.lineno,
                    "coluna": coluna,
                    "fim": coluna + len(no.id),
                    "grave": False,
                    "texto": '"' + no.id + '" is not defined',
                    "ajuda": "O nome " + no.id + " ainda não foi criado.",
                }
            )
    return sorted(achados, key=lambda p: (p["linha"], p["coluna"]))


ACOES = {
    f.__name__: f
    for f in (completar, detalhar, explicar_nome, assinaturas, definicao, referencias, problemas)
}


def atender(acao, dados):
    return json.dumps(ACOES[acao](*json.loads(dados)))
