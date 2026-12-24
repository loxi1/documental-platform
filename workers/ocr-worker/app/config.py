from typing import Literal
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "ocr-worker"
    nats_url: str = "nats://localhost:4222"
    ocr_request_subject: str = "ocr.procesar-archivo"
    ocr_classified_subject: str = "documento.clasificado"

    ocr_inbox_dir: str = "./storage/inbox"
    ocr_tmp_dir: str = "./storage/tmp"
    ocr_out_dir: str = "./storage/out"

    r2_endpoint_url: str | None = None
    r2_bucket: str | None = None
    r2_access_key_id: str | None = None
    r2_secret_access_key: str | None = None
    r2_region: str = "auto"
    ocr_source_mode: Literal["legacy", "dual", "strict"] = "legacy"
    ocr_source_spool_root: str | None = None

    class Config:
        env_file = ".env"


settings = Settings()
