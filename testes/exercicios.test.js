// Usa o mesmo Python do site (Pyodide) para conferir os exercícios e o corretor.
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, it } from "vitest";
import { NIVEIS, TEMAS, TODOS, lembrete } from "../src/exercicios.js";
import corretor from "../src/python/corretor.py?raw";

let corrigir;
beforeAll(async () => {
  const py = await loadPyodide();
  py.runPython(corretor);
  corrigir = py.globals.get("corrigir");
});

const testar = (ex, codigo) =>
  JSON.parse(corrigir(JSON.stringify({ modo: "testar", codigo, testes: ex.testes })));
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
    expect(testar(ex, ex.solucao).testes.filter((t) => !t.ok)).toEqual([]);
  });
});

describe("valor fixo em variável pronta", () => {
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

describe("explicação dos erros", () => {
  it.each([
    ["ola", 'print("olá, python!")', /maiúsculas e minúsculas/],
    ["ola", 'print("Olá', /aspas e não foi fechado/],
    ["criar", 'nome = "Ana"\nidade = "25"', /Tire as aspas/],
    ["area", "base = 5\narea = base * 3", /valor fixo para base/],
    ["area", "area = Base * altura", /quis dizer base/],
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
