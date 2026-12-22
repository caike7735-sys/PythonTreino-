"""Envio de e-mails por SMTP (por exemplo, o Gmail com uma senha de app)."""

import smtplib
import ssl
from email.message import EmailMessage

from .config import Config


class ErroCorreio(Exception):
    """O e-mail não pôde ser enviado."""


def enviar_link_senha(config: Config, nome: str, email: str, link: str, minutos: int) -> None:
    mensagem = EmailMessage()
    mensagem["Subject"] = "Crie uma nova senha no Treino de Python"
    mensagem["From"] = f"Treino de Python <{config.smtp_usuario}>"
    mensagem["To"] = email
    mensagem.set_content(
        f"Olá, {nome}!\n\n"
        f"Para criar uma nova senha, abra este link em até {minutos} minutos:\n\n{link}\n\n"
        "Se não foi você que pediu, ignore este e-mail. Sua senha continua a mesma.\n"
    )
    _enviar(config, mensagem)


def _enviar(config: Config, mensagem: EmailMessage) -> None:
    seguro = ssl.create_default_context()
    endereco = (config.smtp_servidor, config.smtp_porta)
    try:
        if config.smtp_porta == 465:
            conexao = smtplib.SMTP_SSL(*endereco, timeout=10, context=seguro)
        else:
            conexao = smtplib.SMTP(*endereco, timeout=10)
        with conexao:
            if config.smtp_porta != 465:
                conexao.starttls(context=seguro)
            conexao.login(config.smtp_usuario, config.smtp_senha.get_secret_value())
            conexao.send_message(mensagem)
    except (OSError, smtplib.SMTPException) as erro:
        raise ErroCorreio(type(erro).__name__) from erro
