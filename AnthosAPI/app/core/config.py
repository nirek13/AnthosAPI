from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore"
    )
    
    # Application
    app_name: str = "Anthos Memory Exchange"
    app_version: str = "0.1.0"
    debug: bool = Field(default=False, description="Debug mode")
    
    # Database
    database_url: str = Field(
        default="sqlite:///./anthos.db",
        description="Database connection URL"
    )
    
    # Context Engine Configuration
    max_context_tokens: int = Field(
        default=2000,
        description="Maximum tokens before triggering compression"
    )
    compression_ratio: float = Field(
        default=0.3,
        description="Target compression ratio (0.3 = compress to 30% of original)"
    )
    min_importance_score: int = Field(
        default=5,
        description="Minimum importance score for memory fragments"
    )
    
    # Token counting
    token_model: str = Field(
        default="gpt-4",
        description="Model to use for token counting with tiktoken"
    )
    
    # Logging
    log_level: str = Field(default="INFO", description="Logging level")
    log_format: str = Field(
        default="<green>{time:YYYY-MM-DD HH:mm:ss}</green> | <level>{level: <8}</level> | <cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> - <level>{message}</level>",
        description="Log format for loguru"
    )


def get_settings() -> Settings:
    return Settings()


settings = get_settings()