"""Terminal e corretor das respostas, executados pelo Pyodide."""

import ast
import code
import contextlib
import difflib
import io
import itertools
import json
import linecache
import math
import re
import sys
import time
import traceback
import unicodedata

ARQUIVO = "resposta.py"
AQUI = (lambda: 0).__code__.co_filename  # este arquivo, que não deve aparecer nos erros
LIMITE = 20000


class SaidaDemais(BaseException):
    pass


class Saida(io.StringIO):
    def write(self, texto):
        if self.tell() + len(texto) > LIMITE:
            raise SaidaDemais()
        return super().write(texto)


class FaltaEntrada(BaseException):
    pass


class Entrada:
    """Faz o papel do teclado: cada input() recebe o próximo valor da fila.

    "nomes" diz a variável de cada valor e "linhas" a variável criada em cada linha. Assim,
    altura = input() recebe a altura mesmo que venha antes da base.
    """

    def __init__(self, valores=(), nomes=(), linhas=None):
        self.valores, self.lidos = valores, 0
        self.fila, self.nomes, self.linhas = list(range(len(valores))), nomes, linhas or {}

    def proximo(self, linha):
        for nome in self.linhas.get(linha, []):
            i = self.nomes.index(nome)
            if i in self.fila:
                self.fila.remove(i)
                return self.valores[i]
        return self.valores[self.fila.pop(0)]

    def __call__(self, pergunta="", /):
        if not self.fila:
            raise FaltaEntrada()
        valor = self.proximo(sys._getframe(1).f_lineno)
        self.lidos += 1
        return valor


def eh_chamada(ver):
    return "(" in ver and not ver.startswith("(")


def igual(a, b, livre=False):
    """Com "livre", os textos são frases do enunciado e a escrita deles não conta."""
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b or math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(igual(x, y, livre) for x, y in zip(a, b, strict=True))
    if livre and isinstance(a, str) and isinstance(b, str):
        return mesmo_texto(a, b)
    return type(a) is type(b) and a == b


def mostrar(valor):
    texto = repr(valor)
    return texto if len(texto) <= 300 else texto[:300] + "..."


def normalizar(texto):
    return "\n".join(linha.rstrip() for linha in texto.strip("\n").split("\n")).rstrip()


PARTES = re.compile(r"(?<![\w.])-?\d+(?:[.,]\d+)*\+?|\d+(?:[.,]\d+)*\+?|[^\W\d_]+")


def partes(linha):
    """Palavras e números da linha, sem acento, pontuação nem diferença de maiúsculas."""
    simples = unicodedata.normalize("NFD", linha.casefold())
    return PARTES.findall("".join(c for c in simples if not unicodedata.combining(c)))


def mesma_palavra(a, b):
    """Palavras com 5 letras ou mais aceitam um erro de digitação. Números precisam ser iguais."""
    if a == b:
        return True
    if not (a.isalpha() and b.isalpha()) or min(len(a), len(b)) < 5:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    trocada = a[i : i + 2] == b[i : i + 2][::-1] and a[i + 2 :] == b[i + 2 :]
    return trocada or b[i + 1 :] in (a[i:], a[i + 1 :]) or a[i + 1 :] == b[i:]


def mesma_linha(a, b):
    x, y = partes(a), partes(b)
    if not x or not y:
        return a.rstrip() == b.rstrip()  # desenhos, como os feitos com asteriscos
    if len(x) == len(y) and all(map(mesma_palavra, x, y)):
        return True
    # "Boanoite" no lugar de "Boa noite"
    return "".join(x) == "".join(y) and "".join(x).isalpha()


def mesmo_texto(a, b):
    """O texto mostrado vale pelo que diz: a escrita não conta, mas o conteúdo e as linhas sim."""
    if a == b:
        return True
    x, y = ([n for n in t.split("\n") if n.strip()] for t in (a, b))
    return len(x) == len(y) and all(map(mesma_linha, x, y))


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
    if "cannot assign to expression" in m and re.match(
        r"\s*[^\W\d]\w*(-\w+)+\s*=(?!=)", e.text or ""
    ):
        return "Nome de variável não pode ter hífen, porque - é o sinal de menos. Use _ no lugar."
    if "instead of '='" in m or "cannot assign" in m:
        return "Confira o sinal de igual: = guarda um valor, == compara dois valores."
    if "Missing parentheses in call to 'print'" in m:
        return "O print precisa de parênteses, como em print(valor)."
    if "forgot a comma" in m:
        return "Parece que falta uma vírgula ou um operador entre dois valores."
    if "invalid character" in m:
        return "Há um caractere que o Python não aceita. Aspas curvas copiadas de outro lugar causam isso."
    return "O Python não entendeu esta linha. Confira parênteses, aspas, vírgulas e dois-pontos."


def explicar_execucao(e, nomes, entrada):
    m = str(e)
    if isinstance(e, SaidaDemais):
        return "Seu código imprimiu texto demais. O laço tem uma condição para terminar?"
    if isinstance(e, FaltaEntrada):
        if not entrada.valores:
            return "Este exercício não usa input(). Crie os valores no código ou receba pelos parâmetros da função."
        return (
            "Seu código chamou input() mais vezes do que o exercício precisa. Esperado: "
            + str(len(entrada.valores))
            + "."
        )
    if isinstance(e, UnboundLocalError):
        return (
            "A variável "
            + str(e.name or "")
            + " foi usada dentro da função antes de receber um valor."
        )
    if isinstance(e, NameError):
        nome = e.name or ""
        dica = "O nome " + nome + " não existe. "
        perto = difflib.get_close_matches(nome.lower(), [n.lower() for n in nomes], 1, 0.7)
        if perto:
            certo = next(n for n in nomes if n.lower() == perto[0])
            return (
                dica
                + "Você quis dizer "
                + certo
                + "? Cada letra conta, inclusive maiúsculas e minúsculas."
            )
        return (
            dica + "Se for uma variável, crie antes de usar. Se for um texto, coloque entre aspas."
        )
    if isinstance(e, TypeError):
        if entrada.lidos and re.search(r"\bstr(ing)?\b", m):
            return "O input() sempre devolve texto. Para fazer contas, converta com int(input()) ou float(input())."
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
        if "invalid literal for int()" in m:
            return "O int() só converte número inteiro. Para número com casas decimais, use float(). Texto comum não precisa de conversão."
        if "could not convert string to float" in m:
            return "O float() só converte números, com ponto no lugar da vírgula, como 2.5."
        return "O valor recebido não serve para essa conversão ou operação."
    if isinstance(e, SystemExit):
        return "Não é preciso usar exit() ou quit() aqui."
    return "O código parou com um erro durante a execução."


def texto_do_terminal(e, cores=False):
    """O erro como o Python mostra no terminal, sem as linhas deste arquivo."""
    tb, passos = e.__traceback__, []
    while tb:
        if tb.tb_frame.f_code.co_filename != AQUI:
            passos.append(tb)
        tb = tb.tb_next
    for passo, seguinte in itertools.zip_longest(passos, passos[1:]):
        passo.tb_next = seguinte
    return "".join(
        traceback.format_exception(type(e), e, passos[0] if passos else None, colorize=cores)
    ).rstrip()


def descrever_erro(e, nomes, entrada=None):
    if isinstance(e, SyntaxError):
        linha, explicacao = e.lineno, explicar_sintaxe(e)
        original = type(e).__name__ + ": " + str(e.msg)
        terminal = texto_do_terminal(e)
    else:
        linha, tb = None, e.__traceback__
        while tb:
            if tb.tb_frame.f_code.co_filename == ARQUIVO:
                linha = tb.tb_lineno
            tb = tb.tb_next
        explicacao = explicar_execucao(e, nomes, entrada)
        interno = isinstance(e, (SaidaDemais, FaltaEntrada))
        original = "" if interno else type(e).__name__ + ": " + str(e)
        terminal = "" if interno else texto_do_terminal(e)
    return {"linha": linha, "explicacao": explicacao, "original": original, "terminal": terminal}


def se_le(valor):
    """Números e textos são lidos com input(). O resto a pessoa cria no código."""
    return isinstance(valor, (int, float, str)) and not isinstance(valor, bool)


def eh_valor_fixo(no):
    try:
        ast.literal_eval(no)
        return True
    except ValueError, TypeError, SyntaxError, MemoryError, RecursionError:
        return False


def usa_input(no):
    return any(isinstance(c, ast.Name) and c.id == "input" for c in ast.walk(no))


def valores_fixos(arvore, nomes, aceita_input=False):
    """A primeira atribuição de valor fixo a cada nome: {nome: (dono, campo, posição)}.

    Com "aceita_input", vale também o que vem de input(), como estudante = input() == "s".
    """
    achados = {}
    for no in arvore.body:
        if isinstance(no, ast.AnnAssign):
            alvos = [(no.target, no, "value", None)]
        elif isinstance(no, ast.Assign) and len(no.targets) == 1:
            alvo, valor = no.targets[0], no.value
            if (
                isinstance(alvo, ast.Tuple)
                and isinstance(valor, ast.Tuple)
                and len(alvo.elts) == len(valor.elts)
            ):
                alvos = [(a, valor, "elts", i) for i, a in enumerate(alvo.elts)]
            else:
                alvos = [(alvo, no, "value", None)]
        else:
            continue
        for alvo, dono, campo, i in alvos:
            valor = getattr(dono, campo) if i is None else getattr(dono, campo)[i]
            if (
                isinstance(alvo, ast.Name)
                and alvo.id in nomes
                and alvo.id not in achados
                and valor
                and (eh_valor_fixo(valor) or aceita_input and usa_input(valor))
            ):
                achados[alvo.id] = (dono, campo, i)
    return achados


def linhas_com_input(arvore, nomes):
    """As variáveis do exercício criadas com input() em cada linha: {linha: [nomes]}."""
    linhas = {}
    for no in ast.walk(arvore):
        if not isinstance(no, (ast.Assign, ast.AnnAssign)) or not no.value:
            continue
        alvos = [
            a.id
            for alvo in getattr(no, "targets", None) or [no.target]
            for a in ast.walk(alvo)
            if isinstance(a, ast.Name) and a.id in nomes
        ]
        for c in ast.walk(no.value):
            if (
                alvos
                and isinstance(c, ast.Call)
                and isinstance(c.func, ast.Name)
                and c.func.id == "input"
            ):
                linhas.setdefault(c.lineno, []).extend(
                    a for a in alvos if a not in linhas.get(c.lineno, [])
                )
    return linhas


def redefinidos(arvore, nomes):
    return list(valores_fixos(arvore, nomes))


def com_valores(fonte, dados):
    """A resposta com os valores do teste no lugar dos que a pessoa escreveu."""
    arvore = ast.parse(fonte, ARQUIVO)
    criados_a_mao = [n for n, v in dados.items() if not se_le(v)]
    trocas = {
        **valores_fixos(arvore, dados),
        **valores_fixos(arvore, criados_a_mao, aceita_input=True),
    }
    for nome, (dono, campo, i) in trocas.items():
        antigo = getattr(dono, campo) if i is None else getattr(dono, campo)[i]
        novo = ast.parse(repr(dados[nome]), mode="eval").body
        for no in ast.walk(novo):
            ast.copy_location(no, antigo)
        if i is None:
            setattr(dono, campo, novo)
        else:
            getattr(dono, campo)[i] = novo
    return arvore


def juntar(nomes):
    return nomes[0] if len(nomes) == 1 else ", ".join(nomes[:-1]) + " e " + nomes[-1]


def diagnosticar_texto(obtido, espera):
    if obtido.lower() == espera.lower():
        return "Quase: só muda o uso de maiúsculas e minúsculas."
    if "".join(obtido.split()) == "".join(espera.split()):
        return "Quase: só mudam os espaços ou as quebras de linha."
    a, b = obtido.split("\n"), espera.split("\n")
    if len(a) != len(b):
        return (
            "Número de linhas diferente. Esperado: "
            + str(len(b))
            + ". Seu código: "
            + str(len(a))
            + "."
        )
    if difflib.SequenceMatcher(None, obtido, espera).ratio() > 0.9:
        return "Está muito perto. Compare os dois textos letra por letra, com acentos e pontuação."
    return ""


def diagnosticar_valor(obtido, espera, ver, saida, entrada):
    if obtido is None and eh_chamada(ver):
        if saida.strip():
            return "Sua função mostra o resultado com print, mas não o devolve. Troque por return."
        return (
            "Sua função devolveu None. Falta um return, ou algum caminho do código não chega nele."
        )
    if isinstance(obtido, str) and not isinstance(espera, str) and obtido == str(espera):
        if entrada.lidos:
            return (
                "O valor está certo, mas é um texto. Converta com int(input()) ou float(input())."
            )
        return "O valor está certo, mas é um texto. Tire as aspas."
    if (
        entrada.lidos
        and isinstance(obtido, str)
        and isinstance(espera, (int, float))
        and not isinstance(espera, bool)
    ):
        return "O resultado virou texto. O input() devolve texto: converta com int(input()) ou float(input())."
    if isinstance(espera, bool) and not isinstance(obtido, bool):
        return "O resultado precisa ser True ou False, sem aspas."
    if isinstance(espera, str) and isinstance(obtido, str):
        return diagnosticar_texto(obtido, espera)
    if (
        isinstance(obtido, (list, tuple))
        and isinstance(espera, list)
        and len(obtido) != len(espera)
    ):
        return "A quantidade de itens não confere. Veja onde o laço começa e termina."
    return ""


def rodar(codigo, entrada):
    """Executa a resposta em um espaço novo. Devolve (espaço, saída, erro)."""
    espaco = {"__name__": "__main__", "input": entrada}
    saida = Saida()
    try:
        with contextlib.redirect_stdout(saida):
            exec(codigo, espaco)
    except BaseException as e:
        return espaco, saida, e
    return espaco, saida, None


def criados(espaco):
    return [n for n in espaco if not n.startswith("__") and n != "input"]


def testar(fonte, t, trocar=(), ordem=None):
    """Roda um teste. "trocar" lista as variáveis que ganharam valor fixo no lugar de input().
    "ordem" diz em que ordem a pessoa pede os valores, quando a linha do input() não mostra."""
    dados = t.get("dados") or {}
    lidos = {n: dados[n] for n in ordem or dados if se_le(dados[n]) and n not in trocar}
    arvore = com_valores(fonte, {n: v for n, v in dados.items() if n not in lidos})
    entrada = Entrada(
        [str(v) for v in lidos.values()], nomes=list(lidos), linhas=linhas_com_input(arvore, lidos)
    )
    espaco, saida, erro = rodar(compile(arvore, ARQUIVO, "exec"), entrada)
    nomes = criados(espaco) + ["print", "range", "len", "True", "False", "return"]
    if erro:
        return {"ok": False, "erro": descrever_erro(erro, nomes, entrada)}

    if "saida" in t:
        obtido = normalizar(saida.getvalue())
        r = {"ok": mesmo_texto(obtido, normalizar(t["saida"])), "obtido": obtido[:600]}
        if not obtido:
            r["diagnostico"] = "Nada foi mostrado. Use print() para exibir o resultado."
        elif not r["ok"]:
            r["diagnostico"] = diagnosticar_texto(obtido, t["saida"])
    else:
        ver = t["ver"]
        for no in ast.walk(ast.parse(ver)):
            if isinstance(no, ast.Name) and no.id not in espaco:
                aviso = (
                    "A "
                    + ("função " if eh_chamada(ver) else "variável ")
                    + no.id
                    + " não foi criada."
                )
                perto = [n for n in criados(espaco) if n.lower() == no.id.lower()]
                if perto:
                    aviso += (
                        " Você escreveu " + perto[0] + ": maiúsculas e minúsculas fazem diferença."
                    )
                return {"ok": False, "obtido": "", "diagnostico": aviso}
        try:
            with contextlib.redirect_stdout(saida):
                obtido = eval(ver, espaco)
                r = {
                    "ok": bool(igual(obtido, t["espera"], t.get("livre", False))),
                    "obtido": mostrar(obtido),
                }
        except BaseException as e:
            return {"ok": False, "erro": descrever_erro(e, nomes, entrada)}
        if not r["ok"]:
            r["diagnostico"] = diagnosticar_valor(
                obtido, t["espera"], ver, saida.getvalue(), entrada
            )

    if not r["ok"]:
        trocados = redefinidos(ast.parse(fonte), lidos)
        if trocados:
            fim = ", que muda a cada teste. Tente usar input()."
            if len(trocados) > 1:
                fim = ", que mudam a cada teste. Tente usar input()."
            r["diagnostico"] = "Você deu um valor fixo para " + juntar(trocados) + fim
        elif entrada.lidos < len(entrada.valores) and not r.get("diagnostico"):
            r["diagnostico"] = (
                "Faltou usar um dos valores do enunciado. Seu código pediu "
                + str(entrada.lidos)
                + " de "
                + str(len(entrada.valores))
                + "."
            )
    return r


def lembrar_linhas(codigo):
    """Permite que o erro mostre o texto da linha, como no terminal."""
    linecache.cache[ARQUIVO] = (len(codigo), None, codigo.splitlines(True), ARQUIVO)


def corrigir(pedido):
    p = json.loads(pedido)
    lembrar_linhas(p["codigo"])
    try:
        arvore = ast.parse(p["codigo"], ARQUIVO)
        compile(arvore, ARQUIVO, "exec")
    except SyntaxError as e:
        return json.dumps({"erro": descrever_erro(e, [])})
    if not arvore.body:
        return json.dumps({"vazio": True})
    fonte = p["codigo"]
    testes = [testar(fonte, t) for t in p["testes"]]
    dados = p["testes"][0].get("dados") or {}
    lidos = [n for n, v in dados.items() if se_le(v)]
    trocados = redefinidos(arvore, lidos)
    if not all(t["ok"] for t in testes):
        # O raciocínio pode estar certo: confere de novo sem os valores fixos e em outras ordens.
        diretos = {n for nomes in linhas_com_input(arvore, lidos).values() for n in nomes}
        for trocar in ([], trocados) if trocados else ([],):
            pedidos = [n for n in lidos if n not in trocar]
            livre = 1 < len(pedidos) <= 4 and not diretos.issuperset(pedidos)
            for ordem in itertools.permutations(pedidos) if livre else [pedidos]:
                novos = []
                for t in p["testes"]:
                    novos.append(
                        testar(fonte, t, trocar, [*ordem, *(n for n in dados if n not in ordem)])
                    )
                    if not novos[-1]["ok"]:
                        break
                else:
                    return json.dumps(
                        {"testes": novos, **({"ignorados": juntar(trocar)} if trocar else {})}
                    )
    return json.dumps({"testes": testes})


class Tela(io.TextIOBase):
    encoding = "utf-8"

    def __init__(self, escrever, escoar):
        self.escrever, self.flush = escrever, escoar

    def write(self, texto):
        if not isinstance(texto, str):
            raise TypeError("write() argument must be str, not " + type(texto).__name__)
        self.escrever(texto)
        return len(texto)

    def writable(self):
        return True

    def isatty(self):
        return True


class Teclado(io.TextIOBase):
    encoding = "utf-8"

    def __init__(self, ler):
        self.ler, self.lidos, self.valores = ler, 0, ()

    def readline(self, tamanho=-1):
        linha = self.ler()
        if linha is None:
            raise KeyboardInterrupt
        self.lidos += 1
        return linha

    def readable(self):
        return True

    def isatty(self):
        return True


dormir_de_verdade = time.sleep


def dormir(segundos):
    """Mostra o que já foi impresso antes de esperar e deixa o Ctrl+C funcionar no meio."""
    sys.stdout.flush()
    if not isinstance(segundos, (int, float)) or not segundos > 0.05:
        return dormir_de_verdade(segundos)
    fim = time.monotonic() + segundos
    while (falta := fim - time.monotonic()) > 0:
        dormir_de_verdade(min(falta, 0.05))


time.sleep = dormir


def executar(codigo, escrever, ler, escoar):
    """Roda como "python resposta.py" no terminal. Sem código, abre o Python interativo."""
    if not isinstance(codigo, str):
        codigo = None  # o null do JavaScript não chega como None
    tela, teclado = Tela(escrever, escoar), Teclado(ler)
    antes = sys.stdout, sys.stderr, sys.stdin, sys.argv
    sys.stdout = sys.stderr = tela
    sys.stdin, sys.argv = teclado, [ARQUIVO if codigo is not None else ""]
    espaco = {"__name__": "__main__", "__builtins__": __builtins__}
    erro = None
    try:
        if codigo is None:
            aviso = (
                "Python " + sys.version.split()[0] + " (modo interativo)\nDigite exit() para sair."
            )
            code.interact(banner=aviso, local=espaco, exitmsg="")
        else:
            lembrar_linhas(codigo)
            espaco["__file__"] = ARQUIVO
            exec(compile(codigo, ARQUIVO, "exec"), espaco)
    except SystemExit as e:
        if e.code is not None and not isinstance(e.code, int):
            tela.write(str(e.code) + "\n")
    except BaseException as e:
        tela.write(texto_do_terminal(e, cores=True) + "\n")
        if not isinstance(e, KeyboardInterrupt):
            nomes = criados(espaco) + ["print", "range", "len", "input", "int", "float", "str"]
            erro = descrever_erro(e, nomes, teclado)
    finally:
        sys.stdout, sys.stderr, sys.stdin, sys.argv = antes
    return json.dumps({"erro": erro})
