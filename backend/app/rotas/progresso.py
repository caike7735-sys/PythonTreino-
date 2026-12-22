from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response, status

from ..banco import Banco, banco_do_app
from ..esquemas import ExercicioAtual, IdExercicio, Mudanca, Progresso
from ..seguranca import usuario_atual

rotas = APIRouter(prefix="/progresso", tags=["Progresso"])
BancoApp = Annotated[Banco, Depends(banco_do_app)]
Logado = Annotated[dict, Depends(usuario_atual)]
SEM_CONTEUDO = Response(status_code=status.HTTP_204_NO_CONTENT)


@rotas.get("")
def ler(usuario: Logado, banco: BancoApp) -> Progresso:
    """Tudo o que a pessoa já fez, para o site continuar de onde ela parou."""
    linhas = banco.executar(
        "SELECT exercicio_id, codigo, dicas_vistas, resolvido_em IS NOT NULL AS resolvido"
        " FROM progresso WHERE usuario_id = :usuario",
        {"usuario": usuario["id"]},
    )
    return Progresso(
        atual=usuario["exercicio_atual"],
        feitos={x["exercicio_id"]: True for x in linhas if x["resolvido"]},
        dicas={x["exercicio_id"]: x["dicas_vistas"] for x in linhas if x["dicas_vistas"]},
        codigo={x["exercicio_id"]: x["codigo"] for x in linhas if x["codigo"] is not None},
    )


@rotas.put("/atual", status_code=status.HTTP_204_NO_CONTENT)
def mudar_atual(dados: ExercicioAtual, usuario: Logado, banco: BancoApp) -> Response:
    banco.executar(
        "UPDATE usuarios SET exercicio_atual = :exercicio WHERE id = :usuario",
        {"exercicio": dados.exercicio_id, "usuario": usuario["id"]},
    )
    return SEM_CONTEUDO


@rotas.patch("/{exercicio_id}", status_code=status.HTTP_204_NO_CONTENT)
def atualizar(
    exercicio_id: Annotated[IdExercicio, Path()],
    dados: Mudanca,
    usuario: Logado,
    banco: BancoApp,
) -> Response:
    """Cria ou atualiza o progresso de um exercício.

    Dicas vistas nunca diminuem e um exercício resolvido continua resolvido.
    """
    banco.executar(
        """
        INSERT INTO progresso (usuario_id, exercicio_id, codigo, dicas_vistas, resolvido_em)
        VALUES (
            :usuario, :exercicio, :codigo,
            coalesce(:dicas, 0),
            CASE WHEN :resolvido THEN CURRENT_TIMESTAMP END
        )
        ON CONFLICT (usuario_id, exercicio_id) DO UPDATE SET
            codigo = coalesce(excluded.codigo, progresso.codigo),
            dicas_vistas = max(progresso.dicas_vistas, excluded.dicas_vistas),
            resolvido_em = coalesce(progresso.resolvido_em, excluded.resolvido_em),
            atualizado_em = CURRENT_TIMESTAMP
        """,
        {
            "usuario": usuario["id"],
            "exercicio": exercicio_id,
            "codigo": dados.codigo,
            "dicas": dados.dicas_vistas,
            "resolvido": dados.resolvido,
        },
    )
    return SEM_CONTEUDO


@rotas.delete("", status_code=status.HTTP_204_NO_CONTENT)
def zerar(usuario: Logado, banco: BancoApp) -> Response:
    """Apaga todo o progresso da pessoa, mantendo a conta."""
    quem = {"usuario": usuario["id"]}
    banco.transacao(
        [
            ("DELETE FROM progresso WHERE usuario_id = :usuario", quem),
            ("UPDATE usuarios SET exercicio_atual = NULL WHERE id = :usuario", quem),
        ]
    )
    return SEM_CONTEUDO
