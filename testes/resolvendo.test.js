// Resolve exercícios sorteados de cada tema e nível como um aluno faria, sem usar a solução
// do site: com input(), com valor escrito direto, em outra ordem e com outros caminhos.
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, it } from "vitest";
import { NIVEIS, TEMAS, TODOS } from "../src/exercicios.js";
import corretor from "../src/python/corretor.py?raw";

const RESPOSTAS = {
  // Variáveis
  "variaveis-facil-13": `
contador = int(input("Contador: "))
contador += 1
print(contador)`,
  "variaveis-facil-04": `
preco = float(input("Quanto custou? "))
pago = float(input("Quanto pagou? "))
troco = pago - preco`,
  "variaveis-medio-01": `
celsius = float(input())
fahrenheit = 32 + celsius * 1.8`,
  "variaveis-medio-15": `
mes = input("Mês: ").upper()
sigla = mes[0] + mes[1] + mes[2]`,
  "variaveis-dificil-07": `
import math
a, b = float(input()), float(input())
hipotenusa = math.sqrt(a * a + b * b)`,
  "variaveis-dificil-16": `
frase = input("Frase: ")
primeira, segunda, terceira = frase.split()
meio = "".join(reversed(segunda))`,

  // Lógica
  "logica-facil-14": `
doces = 10
criancas = 3
sobra = doces - doces // criancas * criancas`,
  "logica-facil-15": `
ovos = int(input())
caixas = int(ovos / 12)`,
  "logica-medio-03": `
temperatura = float(input("Temperatura: "))
alerta = not 10 <= temperatura <= 30`,
  "logica-medio-19": `
idade = int(input("Idade: "))
estudante = input("É estudante (s/n)? ") == "s"
if estudante:
    meia = True
else:
    meia = idade < 12 or idade >= 60`,
  "logica-dificil-13": `
chove = True
guarda_chuva = False
cumprida = True
if chove and not guarda_chuva:
    cumprida = False`,
  "logica-dificil-04": `
a, b, c = True, False, False
exato = [a, b, c].count(True) == 1`,

  // Condições
  "condicoes-facil-20": `
tentativas = int(input("Tentativas: "))
if tentativas < 3:
    print("Tente de novo")
else:
    print("Bloqueado")`,
  "condicoes-facil-04": `
nota = float(input())
situacao = "aprovado" if nota >= 6 else "reprovado"`,
  "condicoes-medio-09": `
mes = int(input("Número do mês: "))
match mes:
    case 12 | 1 | 2:
        estacao = "verão"
    case 3 | 4 | 5:
        estacao = "outono"
    case 6 | 7 | 8:
        estacao = "inverno"
    case _:
        estacao = "primavera"`,
  "condicoes-medio-18": `
quantidade = int(input("Quantidade: "))
preco = float(input("Preço: "))
desconto = 0
if quantidade >= 100:
    desconto = 0.2
elif quantidade >= 50:
    desconto = 0.1
total = preco * quantidade * (1 - desconto)`,
  "condicoes-dificil-05": `
x = int(input())
y = int(input())
if x == 0 and y == 0:
    local = "origem"
elif x * y == 0:
    local = "eixo"
elif y > 0:
    local = 1 if x > 0 else 2
else:
    local = 3 if x < 0 else 4`,
  "condicoes-dificil-15": `
regiao = input("Região: ")
peso = float(input("Peso: "))
bases = {"sul": 10, "norte": 20}
frete = bases.get(regiao, 30) + max(0, peso - 5) * 2`,

  // Repetições
  "repeticoes-facil-06": `
palavra = input("Palavra: ")
i = 0
while i < len(palavra):
    print(palavra[i])
    i += 1`,
  "repeticoes-facil-01": `
n = int(input())
for numero in range(1, n + 1):
    if numero % 2 == 0:
        print(numero)`,
  vogais: `
palavra = input("Palavra: ")
vogais = 0
for letra in palavra.lower():
    if letra in "aeiou":
        vogais += 1`,
  "repeticoes-medio-11": `
frase = input()
quantas = len([p for p in frase.split() if len(p) > 4])`,
  "repeticoes-dificil-04": `
a = int(input())
b = int(input())
while b:
    a, b = b, a % b
mdc = a`,
  "repeticoes-dificil-08": `
n = int(input("Número: "))
binario = "" if n else "0"
while n > 0:
    n, resto = divmod(n, 2)
    binario = str(resto) + binario`,

  // Funções
  "funcoes-facil-19": `
def distancia(a, b):
    if a > b:
        return a - b
    return b - a`,
  "funcoes-facil-05": `
metade = lambda n: n / 2`,
  "funcoes-medio-02": `
def potencia(base, expoente=2):
    resultado = 1
    for _ in range(expoente):
        resultado *= base
    return resultado`,
  "funcoes-medio-04": `
def inverter_frase(frase):
    palavras = frase.split(" ")
    palavras.reverse()
    return " ".join(palavras)`,
  "funcoes-dificil-19": `
def somar_estoques(a, b):
    novo = {}
    for estoque in (a, b):
        for produto, quantidade in estoque.items():
            novo[produto] = novo.get(produto, 0) + quantidade
    return novo`,
  "funcoes-dificil-14": `
def equilibrado(texto):
    pares = {")": "(", "]": "[", "}": "{"}
    abertos = []
    for letra in texto:
        if letra in "([{":
            abertos.append(letra)
        elif letra in pares:
            if not abertos or abertos.pop() != pares[letra]:
                return False
    return abertos == []`,
};

let corrigir;
beforeAll(async () => {
  const py = await loadPyodide();
  py.runPython(corretor);
  corrigir = py.globals.get("corrigir");
});

const escolhidos = Object.keys(RESPOSTAS).map((id) => TODOS.find((ex) => ex.id === id));

it("tem dois exercícios de cada nível em cada tema", () => {
  for (const { id: tema } of TEMAS)
    for (const { id: nivel } of NIVEIS)
      expect(escolhidos.filter((ex) => ex.tema === tema && ex.nivel === nivel)).toHaveLength(2);
});

describe.each(NIVEIS)("$nome", ({ id: nivel }) => {
  it.each(escolhidos.filter((ex) => ex.nivel === nivel))("$tema: $titulo", (ex) => {
    const pedido = { codigo: RESPOSTAS[ex.id], testes: ex.testes };
    const r = JSON.parse(corrigir(JSON.stringify(pedido)));
    expect(r.testes.filter((t) => !t.ok)).toEqual([]);
  });
});
