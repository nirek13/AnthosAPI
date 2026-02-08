from contextlib import asynccontextmanager
from fastapi import FastAPI
from loguru import logger
import sys

from app.core.config import settings
from app.core.database import create_db_and_tables
from app.api.routes import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.remove()
    logger.add(
        sys.stderr,
        format=settings.log_format,
        level=settings.log_level,
        colorize=True
    )
    
    logger.info("Starting Anthos Memory Exchange API")
    logger.info(f"Debug mode: {settings.debug}")
    logger.info(f"Max context tokens: {settings.max_context_tokens}")
    logger.info(f"Database URL: {settings.database_url}")
    
    logger.info("Creating database and tables")
    create_db_and_tables()
    
    yield
    
    logger.info("Shutting down Anthos Memory Exchange API")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="""
    **Anthos Memory Exchange** - A middleware API designed to optimize LLM context windows.
    
    ## Core Features
    - **Context Compression**: Automatically compress old messages into semantic memories
    - **Smart Retrieval**: Retrieve relevant context based on current queries  
    - **Token Optimization**: Replace stateless patterns with efficient abstraction
    - **Memory Management**: Balance between detail and efficiency
    
    ## Usage Flow
    1. **Ingest** messages via `/chat/ingest`
    2. **Retrieve** optimized context via `/chat/{id}/context` 
    3. **Monitor** token usage and compression stats
    4. **Debug** compression manually if needed
    
    Built with FastAPI, SQLModel, and designed for production scalability.
    """,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

app.include_router(router, prefix="/api/v1")


@app.get("/")
async def root():
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "status": "running",
        "docs": "/docs",
        "api": "/api/v1"
    }


if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.debug,
        log_level=settings.log_level.lower()
    )