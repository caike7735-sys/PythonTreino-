// A ajuda do editor (autocompletar, dicas e problemas), com o mesmo Jedi do site.
import { createRequire } from "node:module";
import { loadPyodide } from "pyodide";
import { beforeAll, expect, it } from "vitest";
import { BASE } from "../src/python/cliente.js";
import corretor from "../src/python/corretor.py?raw";
import linguagem from "../src/python/linguagem.py?raw";

let atender;
beforeAll(async () => {
  const py = await loadPyodide();
  const { packages } = createRequire(import.meta.url)("pyodide/pyodide-lock.json");
  const enderecos = ["jedi", "parso"].map((nome) => BASE + packages[nome].file_name);
  await py.loadPackage(enderecos, { messageCallback() {} });
  py.runPython(corretor);
  py.runPython(linguagem);
  atender = py.globals.get("atender");
});
const ajudar = (acao, ...dados) => JSON.parse(atender(acao, JSON.stringify(dados)));

it("usa no site a mesma versão do Pyodide dos testes", () => {
  const { version } = createRequire(import.meta.url)("pyodide/package.json");
  expect(BASE).toContain(`/v${version}/`);
});

it("completa métodos do tipo certo e nomes do código", () => {
  const nomes = ajudar("completar", 'nome = "Ana"\nnome.up', 2, 7).map((s) => s.nome);
  expect(nomes).toEqual(["upper"]);
  expect(ajudar("detalhar", 0).texto).toMatch(/uppercase/i);
  expect(ajudar("completar", "altura = 2\nalt", 2, 3)[0].nome).toBe("altura");
});

it("mostra o tipo da variável e a assinatura da função", () => {
  expect(ajudar("explicar_nome", "base = 2.5", 1, 1).titulo).toBe("(variable) base: float");
  expect(ajudar("explicar_nome", "print(1)", 1, 2).titulo).toMatch(/^\(function\) def print\(/);
  const [a] = ajudar("assinaturas", "def f(x, y): pass\nf(1, ", 2, 5);
  expect(a).toMatchObject({ titulo: "f(x, y)", atual: 1 });
});

it("acha onde o nome foi criado e onde é usado", () => {
  const codigo = "a = 1\nprint(a)";
  expect(ajudar("definicao", codigo, 2, 6)).toEqual([{ linha: 1, coluna: 0, tamanho: 1 }]);
  expect(ajudar("referencias", codigo, 2, 6)).toHaveLength(2);
});

it("aponta erro de escrita e nome que não existe, sem alarme falso", () => {
  expect(ajudar("problemas", 'nome-uf = "PE"')[0]).toMatchObject({ linha: 1, coluna: 1, fim: 8 });
  expect(ajudar("problemas", "é = 1\nprint(é, área)")).toMatchObject([
    { linha: 2, coluna: 10, fim: 14, grave: false },
  ]);
  const certo =
    "import math as m\ndef f(a, *b, **c):\n    global g\n    g = [x for x in b]\n    return a, c\n" +
    "try:\n    pass\nexcept ValueError as e:\n    print(e, m, g, f, __name__)";
  expect(ajudar("problemas", certo)).toEqual([]);
});
