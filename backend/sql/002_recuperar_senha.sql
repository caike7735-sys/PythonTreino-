-- Recuperação de senha por e-mail.

-- Aumenta quando a senha é redefinida: os acessos emitidos antes deixam de valer.
ALTER TABLE usuarios ADD COLUMN sessao_versao INTEGER NOT NULL DEFAULT 0;

-- Último pedido de "esqueci a senha", para não encher a caixa de entrada de ninguém.
ALTER TABLE usuarios ADD COLUMN recuperacao_em TEXT;
