-- Estrutura inicial: contas e progresso de cada pessoa nos exercícios.
-- Os exercícios em si ficam no site (src/dados); aqui só se guarda o id de cada um.
-- Datas ficam em UTC, no formato AAAA-MM-DD HH:MM:SS.

CREATE TABLE usuarios (
    id              INTEGER PRIMARY KEY AUTOINCREMENT, -- nunca reaproveita o id de uma conta apagada
    nome            TEXT NOT NULL CHECK (length(nome) BETWEEN 1 AND 60),
    email           TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
    senha_hash      TEXT NOT NULL,
    exercicio_atual TEXT,
    criado_em       TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE progresso (
    usuario_id    INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    exercicio_id  TEXT    NOT NULL,
    codigo        TEXT    CHECK (length(codigo) <= 20000),
    dicas_vistas  INTEGER NOT NULL DEFAULT 0 CHECK (dicas_vistas BETWEEN 0 AND 10),
    resolvido_em  TEXT,
    atualizado_em TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, exercicio_id)
);
