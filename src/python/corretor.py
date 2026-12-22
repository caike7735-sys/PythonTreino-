"""Corretor das respostas, executado pelo Pyodide. Recebe e devolve JSON."""
import ast, contextlib, difflib, io, json, math

ARQUIVO = "<resposta>"
LIMITE = 20000

class SaidaDemais(BaseException):
    pass

class Saida(io.StringIO):
    def write(self, texto):
        if self.tell() + len(texto) > LIMITE:
            raise SaidaDemais()
        return super().write(texto)

def sem_input(*_):
    raise RuntimeError("input-indisponivel")

def eh_chamada(ver):
    return "(" in ver and not ver.startswith("(")

def igual(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b or math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(igual(x, y) for x, y in zip(a, b))
    return type(a) is type(b) and a == b

def mostrar(valor):
    texto = repr(valor)
    return texto if len(texto) <= 300 else texto[:300] + "..."

def normalizar(texto):
    return "\n".join(l.rstrip() for l in texto.strip("\n").split("\n")).rstrip()

def explicar_sintaxe(e):
    m = e.msg or ""
    if isinstance(e, TabError) or "unindent does not match" in m:
        return "O recuo das linhas não está alinhado. Use sempre 4 espaços por nível."
    if "expected an indented block" in m:
        return "Falta recuo: depois de uma linha que termina com dois-pontos, a próxima começa com 4 espaços."
    if "unexpected indent" in m:
        return "Esta linha tem espaços sobrando no começo."
    if "expected ':'" in m:
        return "Faltam os dois-pontos (:) no fim da linha."
    if "was never closed" in m:
        return "Você abriu um parêntese, colchete ou chave e não fechou."
    if "unmatched" in m or "does not match opening" in m:
        return "Há um parêntese, colchete ou chave fechando sem par correspondente."
    if "unterminated" in m:
        return "Um texto começou com aspas e não foi fechado."
    if "instead of '='" in m or "cannot assign" in m:
        return "Confira o sinal de igual: = guarda um valor, == compara dois valores."
    if "Missing parentheses in call to 'print'" in m:
        return "O print precisa de parênteses, como em print(valor)."
    if "forgot a comma" in m:
        return "Parece que falta uma vírgula ou um operador entre dois valores."
    if "invalid character" in m:
        return "Há um caractere que o Python não aceita. Aspas curvas copiadas de outro lugar causam isso."
    return "O Python não entendeu esta linha. Confira parênteses, aspas, vírgulas e dois-pontos."

def explicar_execucao(e, nomes):
    m = str(e)
    if isinstance(e, SaidaDemais):
        return "Seu código imprimiu texto demais. O laço tem uma condição para terminar?"
    if m == "input-indisponivel":
        return "Aqui não se usa input(). Os valores já chegam prontos nas variáveis ou nos parâmetros."
    if isinstance(e, UnboundLocalError):
        return "A variável " + str(e.name or "") + " foi usada dentro da função antes de receber um valor."
    if isinstance(e, NameError):
        nome = e.name or ""
        dica = "O nome " + nome + " não existe. "
        perto = difflib.get_close_matches(nome.lower(), [n.lower() for n in nomes], 1, 0.7)
        if perto:
            certo = next(n for n in nomes if n.lower() == perto[0])
            return dica + "Você quis dizer " + certo + "? Cada letra conta, inclusive maiúsculas e minúsculas."
        return dica + "Se for uma variável, crie antes de usar. Se for um texto, coloque entre aspas."
    if isinstance(e, TypeError):
        if "concatenate" in m or "unsupported operand" in m:
            return "Você misturou tipos diferentes na mesma conta, como texto e número. Para montar frases, use uma f-string."
        if "argument" in m:
            return "A quantidade de parâmetros da função não confere com a chamada."
        if "not callable" in m:
            return "Você usou parênteses em algo que não é função. Confira se uma variável tem o mesmo nome de uma função."
        if "not iterable" in m:
            return "O for precisa de uma sequência. Para repetir n vezes, use range(n)."
        if "not supported between" in m:
            return "Você comparou valores de tipos diferentes, como texto e número."
        return "Um valor tem o tipo errado para essa operação."
    if isinstance(e, ZeroDivisionError):
        return "Houve uma divisão por zero."
    if isinstance(e, IndexError):
        return "Você acessou uma posição que não existe. A primeira posição é 0 e a última é o tamanho menos 1."
    if isinstance(e, RecursionError):
        return "A função chama a si mesma sem parar."
    if isinstance(e, AttributeError):
        return "Esse valor não tem o método ou atributo que você usou. Confira a escrita."
    if isinstance(e, ValueError):
        return "O valor recebido não serve para essa conversão ou operação."
    if isinstance(e, SystemExit):
        return "Não é preciso usar exit() ou quit() aqui."
    return "O código parou com um erro durante a execução."

def descrever_erro(e, nomes):
    if isinstance(e, SyntaxError):
        linha, explicacao = e.lineno, explicar_sintaxe(e)
        original = type(e).__name__ + ": " + str(e.msg)
    else:
        linha, tb = None, e.__traceback__
        while tb:
            if tb.tb_frame.f_code.co_filename == ARQUIVO:
                linha = tb.tb_lineno
            tb = tb.tb_next
        explicacao = explicar_execucao(e, nomes)
        interno = isinstance(e, SaidaDemais) or str(e) == "input-indisponivel"
        original = "" if interno else type(e).__name__ + ": " + str(e)
    return {"linha": linha, "explicacao": explicacao, "original": original}

def eh_valor_fixo(no):
    if not isinstance(no, ast.Assign):
        return False
    valor = no.value.operand if isinstance(no.value, ast.UnaryOp) else no.value
    return isinstance(valor, ast.Constant)

def redefinidos(arvore, dados):
    nomes = [
        alvo.id
        for no in arvore.body if eh_valor_fixo(no)
        for alvo in no.targets if isinstance(alvo, ast.Name) and alvo.id in dados
    ]
    return list(dict.fromkeys(nomes))

def sem_valores_fixos(arvore, dados):
    """Cópia da resposta sem as linhas que só dão valor fixo a variáveis prontas."""
    corpo = [
        no for no in arvore.body
        if not (eh_valor_fixo(no) and all(isinstance(a, ast.Name) and a.id in dados for a in no.targets))
    ]
    return ast.Module(body=corpo, type_ignores=[])

def juntar(nomes):
    return nomes[0] if len(nomes) == 1 else ", ".join(nomes[:-1]) + " e " + nomes[-1]

def diagnosticar_texto(obtido, espera):
    if obtido.lower() == espera.lower():
        return "Quase: só muda o uso de maiúsculas e minúsculas."
    if "".join(obtido.split()) == "".join(espera.split()):
        return "Quase: só mudam os espaços ou as quebras de linha."
    a, b = obtido.split("\n"), espera.split("\n")
    if len(a) != len(b):
        return "Número de linhas diferente. Esperado: " + str(len(b)) + ". Seu código: " + str(len(a)) + "."
    if difflib.SequenceMatcher(None, obtido, espera).ratio() > 0.9:
        return "Está muito perto. Compare os dois textos letra por letra, com acentos e pontuação."
    return ""

def diagnosticar_valor(obtido, espera, ver, saida):
    if obtido is None and eh_chamada(ver):
        if saida.strip():
            return "Sua função mostra o resultado com print, mas não o devolve. Troque por return."
        return "Sua função devolveu None. Falta um return, ou algum caminho do código não chega nele."
    if isinstance(obtido, str) and not isinstance(espera, str) and obtido == str(espera):
        return "O valor está certo, mas é um texto. Tire as aspas."
    if isinstance(espera, bool) and not isinstance(obtido, bool):
        return "O resultado precisa ser True ou False, sem aspas."
    if isinstance(espera, str) and isinstance(obtido, str):
        return diagnosticar_texto(obtido, espera)
    if isinstance(obtido, (list, tuple)) and isinstance(espera, list) and len(obtido) != len(espera):
        return "A quantidade de itens não confere. Veja onde o laço começa e termina."
    return ""

def rodar(codigo, dados):
    """Executa a resposta em um espaço novo. Devolve (espaço, saída, erro)."""
    espaco = {"__name__": "__main__", "input": sem_input, **json.loads(json.dumps(dados))}
    saida = Saida()
    try:
        with contextlib.redirect_stdout(saida):
            exec(codigo, espaco)
    except BaseException as e:
        return espaco, saida, e
    return espaco, saida, None

def criados(espaco):
    return [n for n in espaco if not n.startswith("__") and n != "input"]

def testar(codigo, arvore, t):
    dados = t.get("dados") or {}
    espaco, saida, erro = rodar(codigo, dados)
    nomes = criados(espaco) + ["print", "range", "len", "True", "False", "return"]
    if erro:
        return {"ok": False, "erro": descrever_erro(erro, nomes)}

    if "saida" in t:
        obtido = normalizar(saida.getvalue())
        r = {"ok": obtido == normalizar(t["saida"]), "obtido": obtido[:600]}
        if not obtido:
            r["diagnostico"] = "Nada foi mostrado. Use print() para exibir o resultado."
        elif not r["ok"]:
            r["diagnostico"] = diagnosticar_texto(obtido, t["saida"])
    else:
        ver = t["ver"]
        for no in ast.walk(ast.parse(ver)):
            if isinstance(no, ast.Name) and no.id not in espaco:
                aviso = "A " + ("função " if eh_chamada(ver) else "variável ") + no.id + " não foi criada."
                perto = [n for n in criados(espaco) if n.lower() == no.id.lower()]
                if perto:
                    aviso += " Você escreveu " + perto[0] + ": maiúsculas e minúsculas fazem diferença."
                return {"ok": False, "obtido": "", "diagnostico": aviso}
        try:
            with contextlib.redirect_stdout(saida):
                obtido = eval(ver, espaco)
                r = {"ok": bool(igual(obtido, t["espera"])), "obtido": mostrar(obtido)}
        except BaseException as e:
            return {"ok": False, "erro": descrever_erro(e, nomes)}
        if not r["ok"]:
            r["diagnostico"] = diagnosticar_valor(obtido, t["espera"], ver, saida.getvalue())

    if not r["ok"]:
        trocados = redefinidos(arvore, dados)
        if trocados:
            fim = ", que já vem pronta e muda a cada teste. Apague essa linha."
            if len(trocados) > 1:
                fim = ", que já vêm prontas e mudam a cada teste. Apague essas linhas."
            r["diagnostico"] = "Você deu um valor fixo para " + juntar(trocados) + fim
    return r

def corrigir(pedido):
    p = json.loads(pedido)
    try:
        arvore = ast.parse(p["codigo"], ARQUIVO)
        codigo = compile(p["codigo"], ARQUIVO, "exec")
    except SyntaxError as e:
        return json.dumps({"erro": descrever_erro(e, [])})
    if p["modo"] == "executar":
        espaco, saida, erro = rodar(codigo, p["dados"])
        nomes = criados(espaco) + ["print", "range", "len"]
        return json.dumps({"saida": saida.getvalue(), "erro": descrever_erro(erro, nomes) if erro else None})
    if not arvore.body:
        return json.dumps({"vazio": True})
    testes = [testar(codigo, arvore, t) for t in p["testes"]]
    dados = p["testes"][0].get("dados") or {}
    trocados = redefinidos(arvore, dados)
    if trocados and not all(t["ok"] for t in testes) and not any(t.get("erro") for t in testes):
        # O raciocínio pode estar certo: confere de novo com os valores de cada teste.
        limpa = sem_valores_fixos(arvore, dados)
        codigo = compile(limpa, ARQUIVO, "exec")
        novos = [testar(codigo, limpa, t) for t in p["testes"]]
        if all(t["ok"] for t in novos):
            return json.dumps({"testes": novos, "ignorados": juntar(trocados)})
    return json.dumps({"testes": testes})
