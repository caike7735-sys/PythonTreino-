import condicoes from "./dados/condicoes.json";
import funcoes from "./dados/funcoes.json";
import logica from "./dados/logica.json";
import repeticoes from "./dados/repeticoes.json";
import variaveis from "./dados/variaveis.json";

// Cada teste de um exercício tem um destes formatos:
//   { dados, ver, espera } -> roda o código com "dados" e avalia a expressão "ver"
//   { dados, saida }       -> compara o texto impresso com print()
// Nada vem pronto: a pessoa cria as variáveis de "dados", com input() ou com um valor qualquer.
// Com "livre", o texto esperado é uma frase do enunciado: maiúsculas, acentos e pontuação não contam.
// O corretor responde ao input() e troca os valores escritos pelos de cada teste.
export const TEMAS = [
  { id: "variaveis", nome: "Variáveis", exercicios: variaveis },
  { id: "logica", nome: "Lógica", exercicios: logica },
  { id: "condicoes", nome: "Condições", exercicios: condicoes },
  { id: "repeticoes", nome: "Repetições", exercicios: repeticoes },
  { id: "funcoes", nome: "Funções", exercicios: funcoes },
];

export const NIVEIS = [
  { id: "facil", nome: "Fácil" },
  { id: "medio", nome: "Médio" },
  { id: "dificil", nome: "Difícil" },
];

export const TODOS = TEMAS.flatMap((tema) =>
  tema.exercicios.map((ex) => ({ ...ex, tema: tema.id })),
);

/** Como criar uma variável do exercício: números e textos com input(), o resto direto no código. */
function criar(ex, nome) {
  const valor = ex.testes[0].dados[nome];
  if (typeof valor === "string") return `${nome} = input()`;
  if (typeof valor !== "number") return `${nome} = ${py(valor)}`;
  const inteiro = ex.testes.every((t) => Number.isInteger(t.dados[nome]));
  return `${nome} = ${inteiro ? "int" : "float"}(input())`;
}

export function solucaoCompleta(ex) {
  const inicio = Object.keys(ex.testes[0].dados ?? {}).map((nome) => criar(ex, nome));
  return inicio.length ? `${inicio.join("\n")}\n\n${ex.solucao}` : ex.solucao;
}

/** Aviso que aparece no editor vazio e some quando a pessoa começa a digitar. */
export function lembrete(ex) {
  const funcao = ex.testes[0].ver?.match(/^(\w+)\(/)?.[1];
  return funcao ? `Crie a função ${funcao}` : "Escreva seu código aqui";
}

/** Escreve um valor do jeito que o Python mostraria. */
export function py(v) {
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return `'${v}'`;
  if (Array.isArray(v)) return `[${v.map(py).join(", ")}]`;
  if (typeof v === "object") {
    return `{${Object.entries(v)
      .map(([k, x]) => `${py(k)}: ${py(x)}`)
      .join(", ")}}`;
  }
  return String(v);
}

export function esperado(teste) {
  if (teste.saida != null) return teste.saida;
  // "(a, b)" confere várias variáveis de uma vez
  if (teste.ver.startsWith("(")) return `(${teste.espera.map(py).join(", ")})`;
  return py(teste.espera);
}

/** O resultado do exemplo, do jeito que a pessoa vai encontrar no programa dela. */
export function resultado(teste) {
  if (teste.saida != null) return teste.saida;
  if (!teste.ver.startsWith("(")) {
    return `${teste.ver} ${teste.ver.includes("(") ? "→" : "="} ${py(teste.espera)}`;
  }
  const nomes = teste.ver.slice(1, -1).split(", ");
  return nomes.map((nome, i) => `${nome} = ${py(teste.espera[i])}`).join("\n");
}

export const dadosEmTexto = (teste) =>
  Object.entries(teste.dados ?? {})
    .map(([nome, valor]) => `${nome} = ${py(valor)}`)
    .join(", ");

export function situacao(teste) {
  if (teste.dados) return `Com ${dadosEmTexto(teste)}`;
  if (teste.saida != null) return "Texto mostrado na tela";
  return teste.ver.includes("(") ? teste.ver : `Valor de ${teste.ver}`;
}

const simples = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Com texto de busca, procura em todos os temas. Sem texto, lista só o tema atual. */
export function filtrar({ tema, nivel, busca, pendentes }, feitos) {
  const alvo = simples(busca.trim());
  return TODOS.filter(
    (ex) =>
      (alvo ? simples(ex.titulo).includes(alvo) : ex.tema === tema) &&
      (nivel === "todos" || ex.nivel === nivel) &&
      (!pendentes || !feitos[ex.id]),
  );
}

/** Próximo exercício não resolvido, de preferência no nível filtrado. */
export function proximoPendente(ex, nivel, feitos) {
  const i = TODOS.findIndex((e) => e.id === ex.id);
  const fila = [...TODOS.slice(i + 1), ...TODOS.slice(0, i)].filter((e) => !feitos[e.id]);
  return fila.find((e) => nivel === "todos" || e.nivel === nivel) ?? fila[0];
}
