// Usa o mesmo Python do site (Pyodide) para conferir os exercícios e o corretor.
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, it } from "vitest";
import { NIVEIS, TEMAS, TODOS, lembrete, solucaoCompleta } from "../src/exercicios.js";
import corretor from "../src/python/corretor.py?raw";

const CORES = new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, "g");
let py, corrigir;
beforeAll(async () => {
  py = await loadPyodide();
  py.runPython(corretor);
  corrigir = py.globals.get("corrigir");
});

// Faz o papel do terminal: responde a cada input() com a próxima linha. No fim, Ctrl+C.
function executar(codigo, linhas = []) {
  let tela = "";
  const ler = () => {
    if (!linhas.length) return undefined;
    tela += `${linhas[0]}\n`;
    return `${linhas.shift()}\n`;
  };
  const r = py.globals.get("executar")(
    codigo,
    (t) => (tela += t),
    ler,
    () => {},
  );
  return { tela: tela.replaceAll(CORES, ""), cores: tela, erro: JSON.parse(r).erro };
}

const testar = (ex, codigo) => JSON.parse(corrigir(JSON.stringify({ codigo, testes: ex.testes })));
const exercicio = (id) => TODOS.find((ex) => ex.id === id);

describe("catálogo", () => {
  it("tem ids e títulos sem repetição dentro do tema", () => {
    expect(new Set(TODOS.map((ex) => ex.id)).size).toBe(TODOS.length);
    for (const { exercicios } of TEMAS) {
      expect(new Set(exercicios.map((ex) => ex.titulo)).size).toBe(exercicios.length);
    }
  });

  it("tem pelo menos 100 exercícios por nível e 20 por nível em cada tema", () => {
    for (const { id } of NIVEIS) {
      expect(TODOS.filter((ex) => ex.nivel === id).length).toBeGreaterThanOrEqual(100);
      for (const tema of TEMAS) {
        expect(tema.exercicios.filter((ex) => ex.nivel === id).length).toBeGreaterThanOrEqual(20);
      }
    }
  });
});

describe.each(TEMAS)("$nome", ({ exercicios }) => {
  it.each(exercicios)("$id: $titulo", (ex) => {
    expect(ex.enunciado.length).toBeGreaterThan(0);
    expect(ex.dicas.length).toBeGreaterThanOrEqual(2);
    expect(lembrete(ex)).not.toBe("");
    expect(testar(ex, "")).toEqual({ vazio: true });
    const r = testar(ex, solucaoCompleta(ex));
    expect(r.testes.filter((t) => !t.ok)).toEqual([]);
    expect(r.ignorados).toBeUndefined();
    // Nada vem pronto: sem ler ou criar os valores, a resposta não passa.
    if (ex.testes[0].dados) expect(testar(ex, ex.solucao).testes.every((t) => t.ok)).toBe(false);
  });
});

describe("valor fixo no lugar do input()", () => {
  it("aceita quando o cálculo está certo", () => {
    const r = testar(exercicio("area"), "base = 5\naltura = 3\narea = base * altura");
    expect(r.testes.every((t) => t.ok)).toBe(true);
    expect(r.ignorados).toBe("base e altura");
  });

  it("continua recusando quando o resultado também é fixo", () => {
    const r = testar(exercicio("area"), "base = 5\naltura = 3\narea = 15");
    expect(r.testes.every((t) => t.ok)).toBe(false);
    expect(r.testes[1].diagnostico).toMatch(/valor fixo para base e altura/);
  });
});

describe("texto mostrado na tela", () => {
  const passa = (id, codigo) => testar(exercicio(id), codigo).testes.every((t) => t.ok);
  const idade = (sim, nao) =>
    `idade = int(input())\nif idade >= 18: print("${sim}")\nelse: print("${nao}")`;

  it.each([
    ["ola", 'print("ola python")'],
    ["ola", 'print(" OLÁ,  Pyton")'],
    ["variaveis-facil-11", 'print("bom dia!")\nprint("BOA NOITE")'],
    ["variaveis-facil-01", 'cidade = "recife"\nuf = "pe"'],
    ["maioridade", idade("maior de idade.", "MENOR DE IDADE")],
    [
      "condicoes-facil-04",
      'nota = float(input())\nsituacao = "Aprovado" if nota >= 6 else "Reprovado"',
    ],
    ["funcoes-facil-07", 'def dizer_oi(nome):\n    return "oi " + nome'],
  ])("não recusa pela escrita: %s com %j", (id, codigo) => expect(passa(id, codigo)).toBe(true));

  it.each([
    ["ola", 'print("Tchau, Python!")'],
    ["ola", 'print("Olá, Python!")\nprint("Olá, Python!")'],
    ["variaveis-facil-11", 'print("Boa noite")\nprint("Bom dia")'],
    ["variaveis-facil-11", 'print("Bom dia Boa noite")'],
    ["variaveis-medio-07", 'valor = float(input())\nprint(f"R$ {valor}")'],
    ["maioridade", idade("Menor de idade", "Maior de idade")],
    ["repeticoes-medio-07", 'n = int(input())\nfor i in range(n): print("*" * n)'],
    ["ola", 'Print("Olá, Python!")'],
    ["criar", 'Nome = "Ana"\nidade = 25'],
    ["funcoes-facil-13", 'def gritar(texto):\n    return texto + "!"'],
  ])("recusa quando faz outra coisa: %s com %j", (id, codigo) =>
    expect(passa(id, codigo)).toBe(false),
  );

  it("não confunde as respostas diferentes de um mesmo exercício", () => {
    const mesmo = py.globals.get("mesmo_texto");
    for (const ex of TODOS) {
      const textos = ex.testes.map((t) => t.saida ?? (t.livre && t.espera));
      const unicos = [...new Set(textos.filter((t) => typeof t === "string"))];
      for (const a of unicos) {
        for (const b of unicos) expect([ex.id, a, b, mesmo(a, b)]).toEqual([ex.id, a, b, a === b]);
      }
    }
  });
});

describe("input()", () => {
  it("espera cada valor no terminal, como no VS Code", () => {
    const codigo = 'a = int(input("A: "))\nb = int(input("B: "))\nprint(a + b)';
    expect(executar(codigo, ["2", "3"])).toMatchObject({ tela: "A: 2\nB: 3\n5\n", erro: null });
  });

  it("mostra KeyboardInterrupt com Ctrl+C, sem linhas do corretor", () => {
    const { tela, erro } = executar('input("A: ")');
    expect(tela).toMatch(/^A: Traceback[^]*line 1, in <module>[^]*KeyboardInterrupt\n$/);
    expect(tela).not.toMatch(/<exec>/);
    expect(erro).toBeNull();
  });

  it("não conta a pergunta como parte da resposta", () => {
    const r = testar(exercicio("contar"), 'n = int(input("N: "))\nfor i in range(n): print(i + 1)');
    expect(r.testes.every((t) => t.ok)).toBe(true);
  });

  it("aceita input() em qualquer ordem", () => {
    const ex = exercicio("variaveis-facil-04"); // troco = pago - preco
    const fim = "\ntroco = pago - preco";
    for (const inicio of [
      "preco = float(input())\npago = float(input())",
      "pago = float(input())\npreco = float(input())",
      "pago, preco = float(input()), float(input())",
      "x = input()\ny = input()\npreco = float(x)\npago = float(y)",
      "y = input()\nx = input()\npreco = float(x)\npago = float(y)",
      "preco = 50\npago = float(input())",
    ]) {
      expect(testar(ex, inicio + fim).testes.every((t) => t.ok)).toBe(true);
    }
  });

  it("troca os valores da lista criada, em qualquer forma de escrever", () => {
    const ex = exercicio("repeticoes-medio-18");
    const fim = "\nsomas = [x + y for x, y in zip(a, b)]";
    for (const inicio of ["a = [1]\nb = [2]", "a, b = [1], [2]", "a: list = [1]\nb = [2]"]) {
      expect(testar(ex, inicio + fim).testes.every((t) => t.ok)).toBe(true);
    }
  });
});

describe("erro igual ao do terminal", () => {
  const terminal = (codigo) => executar(codigo).tela.trimEnd();

  it("mostra o traceback só com as linhas da resposta", () => {
    expect(terminal("def f(n):\n    return n / 0\n\nprint(f(2))")).toBe(
      [
        "Traceback (most recent call last):",
        '  File "resposta.py", line 4, in <module>',
        "    print(f(2))",
        "          ~^^^",
        '  File "resposta.py", line 2, in f',
        "    return n / 0",
        "           ~~^~~",
        "ZeroDivisionError: division by zero",
      ].join("\n"),
    );
  });

  it("mostra a linha do erro de sintaxe", () => {
    expect(terminal('nome-uf = "PE"')).toBe(
      [
        '  File "resposta.py", line 1',
        '    nome-uf = "PE"',
        "    ^^^^^^^",
        "SyntaxError: cannot assign to expression here. Maybe you meant '==' instead of '='?",
      ].join("\n"),
    );
  });
});

describe("terminal", () => {
  it("colore o erro e explica em português", () => {
    const { cores, erro } = executar("print(nome)");
    expect(cores).toContain("\u001b[");
    expect(erro).toMatchObject({ linha: 1, explicacao: expect.stringMatching(/nome não existe/) });
  });

  it("sai em silêncio com exit() e mostra a mensagem do sys.exit", () => {
    expect(executar("print(1)\nexit()\nprint(2)")).toMatchObject({ tela: "1\n", erro: null });
    expect(executar('import sys\nsys.exit("fim")').tela).toBe("fim\n");
  });

  it("abre o Python interativo", () => {
    const { tela } = executar(null, ["x = 2", "x * 21", "y", "exit()"]);
    expect(tela).toMatch(/>>> x \* 21\n42\n/);
    expect(tela).toMatch(/NameError: name 'y' is not defined/);
  });

  it("aceita time.sleep", () => {
    expect(executar("import time\ntime.sleep(0.1)\nprint('ok')").tela).toBe("ok\n");
  });
});

describe("explicação dos erros", () => {
  it.each([
    ["variaveis-medio-05", 'texto = input()\ngrito = texto + "!"', /maiúsculas e minúsculas/],
    ["ola", 'print("Olá', /aspas e não foi fechado/],
    ["criar", 'nome-uf = "PE"', /não pode ter hífen/],
    ["criar", 'nome = "Ana"\nidade = "25"', /Tire as aspas/],
    ["area", "base = 5\narea = base * 3", /valor fixo para base/],
    ["area", "base = float(input())\narea = Base * 2", /quis dizer base/],
    ["area", "area = base * altura", /base não existe/],
    ["area", "base = input()\naltura = input()\narea = base * altura", /converta com int/],
    ["area", "base = int(input())\naltura = int(input())\narea = base * altura", /use float/],
    ["area", "a = input()\nb = input()\nc = input()", /mais vezes do que o exercício precisa/],
    ["variaveis-facil-02", "a = input()\nb = input()\nsoma = a + b", /resultado virou texto/],
    ["dobro", "def dobro(n):\n    return int(input())", /não usa input/],
    ["maioridade", "if idade >= 18\n    print(1)", /dois-pontos/],
    ["maioridade", "if idade >= 18:\nprint(1)", /Falta recuo/],
    ["contar", "while True: print(1)", /imprimiu texto demais/],
    ["dobro", "def dobro(n):\n    print(n * 2)", /Troque por return/],
  ])("%s com %j", (id, codigo, explicacao) => {
    const r = testar(exercicio(id), codigo);
    expect(r.testes?.every((t) => t.ok)).not.toBe(true);
    expect(JSON.stringify(r)).toMatch(explicacao);
  });
});
