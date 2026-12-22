from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, read from the environment."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Symbios API"
    debug: bool = False

    # Read-write connection: the Postgres primary.
    database_url: str = "postgresql+psycopg://symbios:symbios@localhost:5432/symbios"
    # Read-only connection: the Postgres hot standby. Falls back to the
    # primary when unset so the API still works with a single instance.
    database_replica_url: str | None = None

    # RabbitMQ / Celery
    celery_broker_url: str = "amqp://symbios:symbios@localhost:5672//"
    celery_result_backend: str = (
        "db+postgresql+psycopg://symbios:symbios@localhost:5432/symbios"
    )

    # Comma-separated list of allowed CORS origins.
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    @property
    def read_database_url(self) -> str:
        return self.database_replica_url or self.database_url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
