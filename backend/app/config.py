import os
from pathlib import Path
from typing import Self

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PASTA = Path(__file__).resolve().parent.parent


class Config(BaseSettings):
    """Lida do arquivo backend/.env ou das variáveis de ambiente (que têm prioridade)."""

    model_config = SettingsConfigDict(env_file=PASTA / ".env", extra="ignore")

    # Sem o endereço do Turso, os dados ficam no arquivo SQLite local.
    turso_database_url: str = ""
    turso_auth_token: SecretStr = SecretStr("")
    sqlite_arquivo: Path = PASTA / "treino.db"
    jwt_secret: str = Field(min_length=32)
    jwt_horas: int = 24 * 30  # quanto tempo a pessoa fica conectada
    # O primeiro endereço é o do site: é ele que vai no link do e-mail de nova senha.
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    # Conta que envia os e-mails. Sem ela, "Esqueci a senha" avisa que está indisponível.
    smtp_servidor: str = "smtp.gmail.com"
    smtp_porta: int = 465
    smtp_usuario: str = ""
    smtp_senha: SecretStr = SecretStr("")

    @model_validator(mode="after")
    def _conferir_turso(self) -> Self:
        url = self.turso_database_url
        if url and not url.startswith(("libsql://", "turso://", "https://")):
            raise ValueError("TURSO_DATABASE_URL deve começar com libsql://")
        if bool(url) != bool(self.turso_auth_token.get_secret_value()):
            raise ValueError("Preencha TURSO_DATABASE_URL e TURSO_AUTH_TOKEN, ou nenhum dos dois.")
        if os.getenv("VERCEL") and not url:
            raise ValueError("Na Vercel, cadastre TURSO_DATABASE_URL e TURSO_AUTH_TOKEN.")
        return self

    @property
    def tem_correio(self) -> bool:
        return bool(self.smtp_usuario and self.smtp_senha.get_secret_value() and self.origens)

    @property
    def origens(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
