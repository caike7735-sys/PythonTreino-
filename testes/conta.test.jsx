// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App.jsx";

vi.mock("../src/python/cliente.js", () => ({
  criarPython: () => ({ pedir: vi.fn(), encerrar() {} }),
}));

vi.mock("../src/python/linguagem.js", () => ({ ajudar: async () => null }));

const USUARIO = { id: 7, nome: "Ana", email: "ana@exemplo.com" };
const PENDENTES = "treino-python:7";
const local = (chave) => JSON.parse(localStorage.getItem(chave));
const guardar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));
const entrarDireto = () => guardar("treino-python-sessao", { token: "t", usuario: USUARIO });
const clicar = (nome) => fireEvent.click(screen.getByRole("button", { name: nome }));
const preencher = (campo, value) =>
  fireEvent.change(screen.getByLabelText(campo), { target: { value } });
const escrever = (codigo) => preencher("Código Python", codigo);

// Uma API de mentira que guarda o progresso na memória.
let conta, falha, pedidos;
beforeEach(() => {
  localStorage.clear();
  // O jsdom não tem tela: vale como celular, que usa o editor leve no lugar do Monaco.
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  history.replaceState(null, "", "/");
  Element.prototype.scrollIntoView = () => {};
  conta = { atual: null, feitos: {}, dicas: {}, codigo: {} };
  falha = null;
  pedidos = [];
  vi.stubGlobal("fetch", async (url, { method, body, headers }) => {
    const caminho = url.replace("http://api.teste", "");
    const corpo = body && JSON.parse(body);
    pedidos.push({ rota: `${method} ${caminho}`, corpo, token: headers.Authorization });
    if (falha === "rede") throw new TypeError("sem rede");
    if (falha) return Response.json({ detail: "E-mail ou senha incorretos." }, { status: falha });
    if (["/auth/esqueci-senha", "/auth/conferir-link"].includes(caminho))
      return new Response(null, { status: 204 });
    if (caminho.startsWith("/auth/")) return Response.json({ token: "t", usuario: USUARIO });
    if (method === "GET") return Response.json(conta);
    if (method === "PUT") conta.atual = corpo.exercicio_id;
    if (method === "PATCH") {
      const id = caminho.split("/").pop();
      if ("codigo" in corpo) conta.codigo[id] = corpo.codigo;
      if (corpo.resolvido) conta.feitos[id] = true;
      if ("dicas_vistas" in corpo) conta.dicas[id] = corpo.dicas_vistas;
    }
    return new Response(null, { status: 204 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("mostra o erro do login e deixa praticar sem conta", async () => {
  render(<App />);
  falha = 401;
  preencher("E-mail", "ana@exemplo.com");
  preencher("Senha", "errada");
  clicar("Entrar");
  expect((await screen.findByRole("alert")).textContent).toBe("E-mail ou senha incorretos.");

  clicar("Praticar sem conta");
  expect(screen.getByText("Salvo só neste navegador")).toBeTruthy();
});

it("cria a conta levando o progresso do navegador", async () => {
  guardar("treino-python", { atual: "area", feitos: { ola: true }, codigo: { ola: "x" } });
  render(<App />);
  clicar("Criar uma conta");
  preencher("Nome", "Ana");
  preencher("E-mail", "ana@exemplo.com");
  preencher("Senha", "senha-segura");
  clicar("Criar conta");

  expect(await screen.findByText("Progresso salvo")).toBeTruthy();
  await vi.waitFor(() => expect(conta.atual).toBe("area"));
  expect(conta).toMatchObject({ feitos: { ola: true }, codigo: { ola: "x" } });
  const cadastro = pedidos.find((p) => p.rota === "POST /auth/cadastro");
  expect(cadastro.corpo).toEqual({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" });
  expect(localStorage.getItem("treino-python")).toBeNull();
});

it("ao levar o progresso, não troca o código que a conta já tinha", async () => {
  conta = { atual: "ola", feitos: {}, dicas: {}, codigo: { ola: "da conta" } };
  guardar("treino-python", { atual: "area", feitos: { ola: true }, codigo: { ola: "local" } });
  render(<App />);
  preencher("E-mail", "ana@exemplo.com");
  preencher("Senha", "senha-segura");
  clicar("Entrar");
  await vi.waitFor(() => expect(conta.feitos).toEqual({ ola: true }));
  expect(conta.codigo).toEqual({ ola: "da conta" });
  expect(conta.atual).toBe("ola");
});

it("continua de onde parou e junta a digitação em um envio só", async () => {
  conta = { atual: "ola", feitos: {}, dicas: {}, codigo: { ola: "print(1)" } };
  entrarDireto();
  render(<App />);
  expect((await screen.findByLabelText("Código Python")).value).toBe("print(1)");

  escrever("print(2)");
  escrever("print(23)");
  await vi.waitFor(() => expect(conta.codigo.ola).toBe("print(23)"), { timeout: 3000 });
  expect(pedidos.filter((p) => p.rota === "PATCH /progresso/ola")).toHaveLength(1);
  expect(pedidos.every((p) => p.token === "Bearer t")).toBe(true);
  await vi.waitFor(() => expect(local(PENDENTES)).toBeNull());
});

it("sem internet, guarda no navegador e envia quando a conexão volta", async () => {
  entrarDireto();
  render(<App />);
  await screen.findByLabelText("Código Python");
  falha = "rede";
  escrever("print(9)");
  expect(await screen.findByText(/Sem conexão/, {}, { timeout: 3000 })).toBeTruthy();
  expect(local(PENDENTES).exercicios.ola).toEqual({ codigo: "print(9)" });

  falha = null;
  window.dispatchEvent(new Event("online"));
  expect(await screen.findByText("Progresso salvo")).toBeTruthy();
  expect(conta.codigo.ola).toBe("print(9)");
});

it("sessão vencida volta para a tela de entrar sem perder o que faltava enviar", async () => {
  entrarDireto();
  guardar(PENDENTES, { atual: null, exercicios: { ola: { codigo: "print(5)" } } });
  falha = 401;
  render(<App />);
  expect(await screen.findByText("Sua sessão terminou. Entre de novo.")).toBeTruthy();
  expect(local(PENDENTES).exercicios.ola.codigo).toBe("print(5)");
});

it("sair envia o que falta antes de voltar para a tela de entrar", async () => {
  entrarDireto();
  render(<App />);
  await screen.findByLabelText("Código Python");
  escrever("print(3)");
  clicar("Sair");
  expect(await screen.findByLabelText("E-mail")).toBeTruthy();
  expect(conta.codigo.ola).toBe("print(3)");
  expect(local("treino-python-sessao")).toBeNull();
});

it("pede o link de nova senha", async () => {
  render(<App />);
  clicar("Esqueci a senha");
  expect(screen.queryByLabelText("Senha")).toBeNull();
  preencher("E-mail", "ana@exemplo.com");
  clicar("Enviar link");
  expect((await screen.findByRole("status")).textContent).toMatch(/o link chega/);
  expect(pedidos[0]).toMatchObject({
    rota: "POST /auth/esqueci-senha",
    corpo: { email: "ana@exemplo.com" },
  });
  clicar("Voltar");
  expect(screen.getByLabelText("Senha")).toBeTruthy();
});

it("o link do e-mail abre a nova senha, mesmo com outra sessão aberta, e entra na conta", async () => {
  guardar("treino-python-sessao", { visitante: true });
  history.replaceState(null, "", "/#redefinir=abc.def");
  render(<App />);
  preencher("Nova senha", "senha-nova-1");
  clicar("Salvar e entrar");
  expect(await screen.findByText("Progresso salvo")).toBeTruthy();
  const troca = pedidos.find((p) => p.rota === "POST /auth/redefinir-senha");
  expect(troca.corpo).toEqual({ token: "abc.def", senha: "senha-nova-1" });
  expect(location.hash).toBe("");
});

it("avisa que o link venceu assim que a página abre", async () => {
  history.replaceState(null, "", "/#redefinir=velho");
  falha = 400;
  render(<App />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Enviar link" })).toBeTruthy();
  expect(screen.queryByLabelText("Nova senha")).toBeNull();
});

it("se o link vencer antes de salvar, mostra o erro e deixa pedir outro", async () => {
  history.replaceState(null, "", "/#redefinir=velho");
  render(<App />);
  falha = 400;
  preencher("Nova senha", "senha-nova-1");
  clicar("Salvar e entrar");
  expect(await screen.findByRole("alert")).toBeTruthy();
  clicar("Pedir outro link");
  expect(screen.getByRole("button", { name: "Enviar link" })).toBeTruthy();
});
