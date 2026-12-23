from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, read from the environment."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Qatra API"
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

    # ---- auth -------------------------------------------------------------
    # CHANGE THIS IN ANY DEPLOYED ENVIRONMENT.
    jwt_secret: str = "dev-only-change-me"
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 60 * 24 * 30  # a month; phones stay signed in

    # Shared token for the account-review endpoints, until government sign-in
    # exists. Empty means the endpoints are closed.
    admin_token: str = "dev-admin-token"

    otp_length: int = 6
    otp_ttl_seconds: int = 300  # code expires after 5 minutes
    otp_resend_seconds: int = 60  # M-04 "time before resend"
    otp_max_attempts: int = 5  # NFR-01 "attempts are limited"
    otp_max_sends_per_hour: int = 5

    # How long a commission's QR ticket stays valid. Short on purpose:
    # it is shown on screen while the collector is standing there.
    qr_ttl_seconds: int = 120

    # Road routing. The public demo server is fine while developing but
    # forbids production use: point this at your own OSRM instance, or set it
    # empty to always use a straight-line estimate. Site coordinates are sent
    # to whichever server this names.
    osrm_url: str = "https://router.project-osrm.org"

    # Push notifications. "expo" really sends, "console" logs, "null" is for
    # tests. Expo Go cannot receive push on recent SDKs, so a development
    # build is needed to see them arrive.
    push_backend: str = "expo"
    # Optional, only if the Expo project enforces it.
    expo_access_token: str | None = None

    # How the code reaches the user. "console" logs it (development only);
    # swap for a real gateway in app/sms.py.
    sms_backend: str = "console"
    # When true, the code is also returned in the API response. Only ever
    # honoured together with debug=true.
    otp_expose_in_response: bool = True

    @property
    def read_database_url(self) -> str:
        return self.database_replica_url or self.database_url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def expose_otp(self) -> bool:
        return self.debug and self.otp_expose_in_response


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
