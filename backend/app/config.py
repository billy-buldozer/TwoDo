from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(Path(__file__).resolve().parents[2] / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "TwoDo"
    database_url: str = "sqlite+aiosqlite:///./twodo.db"
    secret_key: str = "twodo-dev-secret-change-me-in-production"
    algorithm: str = "HS256"
    access_token_expire_days: int = 30
    cookie_name: str = "twodo_session"
    cookie_secure: bool = False

    dev_username: str = "antoni"
    dev_display_name: str = "Antoni"
    dev_password: str = "twodo123"

    partner_username: str = "partnerka"
    partner_display_name: str = "Kochanie"
    partner_password: str = "twodo123"

    relationship_start_date: str = "2024-01-01"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
