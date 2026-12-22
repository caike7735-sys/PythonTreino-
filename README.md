# Treino de Python

[![CI](https://github.com/caike7735-sys/PythonTreino-/actions/workflows/CI.yml/badge.svg)](https://github.com/caike7735-sys/PythonTreino-/actions/workflows/CI.yml)

Plataforma web para praticar Python com **325 exercícios corrigidos na hora**, direto no navegador e sem instalar nada.

**[Acessar o site](https://python-treino.vercel.app)** (dá para usar sem criar conta) · [Documentação da API](https://python-treino-api.vercel.app/docs)

![Editor e terminal, com um erro no código e a explicação em português](docs/erro-explicado.jpg)

## O que ele faz

- **Executa Python de verdade no navegador**, com Pyodide (WebAssembly).
- **Explica os erros em português.** Um `NameError`, por exemplo, vira "O nome altur não existe. Você quis dizer altura?".
- **Parece o VS Code.** O editor é o Monaco, com autocompletar, documentação, erros sublinhados e os mesmos atalhos.
- **Funciona no celular,** com um editor leve, barra de símbolos e sugestões para tocar.
- **Tem um terminal de verdade,** com `input()`, Ctrl+C, erros coloridos e o Python interativo.
- **Nenhuma variável vem pronta:** a pessoa resolve sozinha, com dicas e correções.
- **Organiza os exercícios** em 5 temas (variáveis, lógica, condições, repetições e funções) e 3 níveis, com busca, filtros, dicas e solução.
- **Salva o progresso** no navegador ou em uma conta, para continuar em outro computador.
- **Aguenta ficar sem internet durante o uso:** o que não foi enviado fica guardado e segue quando a conexão volta.
- **Tem contas com recuperação de senha** por e-mail.

![Exercício resolvido, com todos os testes aprovados](docs/resposta-certa.jpg)

![O site no celular, com o editor leve e a barra de símbolos](docs/celular.jpg)

## Tecnologias

| Parte          | Tecnologias                                                   |
| -------------- | ------------------------------------------------------------- |
| Site           | React 19, Vite, Monaco, Pyodide, Jedi, Web Workers            |
| API            | Python 3.14, FastAPI, Pydantic                                |
| Banco de dados | SQL com Turso (libSQL) em produção e SQLite no ambiente local |
| Segurança      | JWT, Argon2                                                   |
| Qualidade      | Vitest, Testing Library, pytest, ESLint, Prettier, Ruff       |
| Publicação     | GitHub Actions (CI) e Vercel (deploy do site e da API)        |

## Como funciona

```mermaid
flowchart LR
    A[Site em React] -->|código do aluno| B[Web Worker com Pyodide]
    B -->|resultado e explicação| A
    A -->|conta e progresso| C[API em FastAPI]
    C --> D[(Turso / SQLite)]
    C -->|link de nova senha| E[E-mail por SMTP]
```

Algumas decisões do projeto:

- **O código do aluno roda no navegador dele, não no servidor.** Isso evita executar código desconhecido na API. O Web Worker permite interromper um laço infinito sem travar a página.
- **O `input()` para de verdade o Python,** usando memória dividida com o Web Worker. Isso exige os cabeçalhos COOP e COEP, que ficam em `vite.config.js` e `vercel.json`.
- **O link de nova senha vale 30 minutos e uma única vez.** Ele é assinado também com o hash da senha atual, então deixa de valer assim que a senha muda. A troca também encerra os acessos abertos em outros aparelhos.
- **A digitação é enviada em grupos,** e não a cada tecla, para reduzir as chamadas à API.
- **As mudanças no banco são arquivos SQL numerados,** aplicados uma única vez quando a API inicia.

## Testes e qualidade

Os testes automáticos cobrem a interface, a API e os próprios exercícios: a solução de cada um dos 325 é executada em Python para garantir que passa na correção. Outros 30, sorteados entre os três níveis, são resolvidos de outras formas, como um aluno faria. Os testes da API rodam em SQLite e em uma simulação do Turso.

A cada push, o GitHub Actions reprova a versão se encontrar:

- um teste falhando;
- cobertura abaixo do mínimo: 75% das linhas no site e 85% na API;
- um problema apontado pelo ESLint ou pelo Ruff, incluindo funções da API com complexidade ciclomática acima de 10;
- código fora do padrão de formatação.

## Rodar no seu computador

Você precisa do Node.js 24 e do Python 3.14.

```bash
git clone https://github.com/caike7735-sys/PythonTreino-.git
cd PythonTreino-
```

**API**, em um terminal:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # no Linux e no macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env          # no Linux e no macOS: cp .env.example .env
python run.py
```

Troque o `JWT_SECRET` do arquivo `.env` por um texto aleatório. Sem as chaves do Turso, a API usa um arquivo SQLite local. A documentação interativa fica em http://127.0.0.1:8000/docs.

**Site**, em outro terminal, na pasta principal:

```bash
npm install
npm run dev
```

**Testes e qualidade:**

```bash
npm run verificar               # ESLint, Prettier e Ruff
npm run corrigir                # arruma o que der para arrumar sozinho
npm run test:cobertura          # site e exercícios, na pasta principal
python -m pytest --cov=app      # API, na pasta backend
```

## Estrutura

```text
src/
  componentes/   telas e partes da interface
  dados/         os exercícios, em JSON
  editor/        o editor do VS Code (Monaco) configurado para Python
  hooks/         sessão, progresso, terminal e Python no navegador
  python/        terminal, corretor, ajuda do editor e Web Workers
backend/
  app/           rotas, segurança, banco e e-mail
  sql/           estrutura do banco
  tests/         testes da API
testes/          testes do site e dos exercícios
ferramentas/     atalho que roda o Ruff junto com o ESLint e o Prettier
```

## Autor

Feito por **Caike** · [GitHub](https://github.com/caike7735-sys)
