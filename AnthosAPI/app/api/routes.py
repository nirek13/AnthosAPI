from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session
from loguru import logger

from ..core.database import get_session
from ..models.domain import (
    RawMessageCreate, IngestResponse, ContextPayload,
    TokenUsageStats, ConversationRead, ConversationCreate
)
from ..services.context_engine import ContextEngine
from ..crud.repository import ConversationRepository


router = APIRouter()


def get_context_engine(session: Session = Depends(get_session)) -> ContextEngine:
    return ContextEngine(session)


def get_conversation_repo(session: Session = Depends(get_session)) -> ConversationRepository:
    return ConversationRepository(session)


@router.post(
    "/chat/ingest",
    response_model=IngestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ingest a new message",
    description="Accepts a message and processes it through the context engine. May trigger compression if token limits are exceeded."
)
async def ingest_message(
    message: RawMessageCreate,
    engine: ContextEngine = Depends(get_context_engine)
) -> IngestResponse:
    try:
        logger.info(f"Ingesting message for conversation {message.conversation_id}")
        result = await engine.ingest(message.conversation_id, message)
        logger.info(
            f"Message ingested successfully. "
            f"Compression triggered: {result.compression_triggered}"
        )
        return result
    except Exception as e:
        logger.error(f"Failed to ingest message: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to ingest message: {str(e)}"
        )


@router.get(
    "/chat/{conversation_id}/context",
    response_model=ContextPayload,
    summary="Get optimized context",
    description="Returns the optimized payload (memory fragments + recent history) for a conversation, ready to send to LLM providers."
)
async def get_context(
    conversation_id: UUID,
    query: Optional[str] = None,
    engine: ContextEngine = Depends(get_context_engine)
) -> ContextPayload:
    try:
        logger.info(f"Retrieving context for conversation {conversation_id}")
        context = await engine.retrieve_context(conversation_id, query)
        logger.info(
            f"Context retrieved: {len(context.memory_fragments)} fragments, "
            f"{len(context.recent_messages)} recent messages, "
            f"{context.total_context_tokens} total tokens"
        )
        return context
    except ValueError as e:
        logger.warning(f"Conversation not found: {conversation_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        logger.error(f"Failed to retrieve context: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve context: {str(e)}"
        )


@router.post(
    "/debug/compress",
    response_model=dict,
    summary="Force compression",
    description="Manually trigger compression for a conversation (debug endpoint)."
)
async def force_compression(
    conversation_id: UUID,
    engine: ContextEngine = Depends(get_context_engine)
) -> dict:
    try:
        logger.info(f"Force compression requested for conversation {conversation_id}")
        success = await engine.force_compression(conversation_id)
        
        if success:
            logger.info(f"Compression completed for conversation {conversation_id}")
            return {
                "conversation_id": conversation_id,
                "compression_successful": True,
                "message": "Compression completed successfully"
            }
        else:
            logger.warning(f"Compression failed for conversation {conversation_id}")
            return {
                "conversation_id": conversation_id,
                "compression_successful": False,
                "message": "Compression failed - check logs for details"
            }
    except Exception as e:
        logger.error(f"Failed to force compression: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to force compression: {str(e)}"
        )


@router.get(
    "/chat/{conversation_id}/stats",
    response_model=TokenUsageStats,
    summary="Get token usage statistics",
    description="Returns detailed token usage statistics for a conversation."
)
async def get_token_stats(
    conversation_id: UUID,
    engine: ContextEngine = Depends(get_context_engine)
) -> TokenUsageStats:
    try:
        logger.info(f"Retrieving token stats for conversation {conversation_id}")
        active_tokens = engine.message_repo.get_total_tokens_for_conversation(
            conversation_id, include_archived=False
        )
        stats = engine._calculate_token_stats(conversation_id, active_tokens)
        return stats
    except Exception as e:
        logger.error(f"Failed to retrieve token stats: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve token stats: {str(e)}"
        )


@router.post(
    "/conversations",
    response_model=ConversationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new conversation",
    description="Creates a new conversation and returns its details."
)
async def create_conversation(
    conversation_repo: ConversationRepository = Depends(get_conversation_repo)
) -> ConversationRead:
    try:
        logger.info("Creating new conversation")
        conversation = conversation_repo.create(ConversationCreate())
        logger.info(f"Created conversation {conversation.id}")
        return ConversationRead.model_validate(conversation)
    except Exception as e:
        logger.error(f"Failed to create conversation: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create conversation: {str(e)}"
        )


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationRead,
    summary="Get conversation details",
    description="Returns details for a specific conversation."
)
async def get_conversation(
    conversation_id: UUID,
    conversation_repo: ConversationRepository = Depends(get_conversation_repo)
) -> ConversationRead:
    try:
        conversation = conversation_repo.get_by_id(conversation_id)
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Conversation {conversation_id} not found"
            )
        return ConversationRead.model_validate(conversation)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to retrieve conversation: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve conversation: {str(e)}"
        )


@router.get(
    "/health",
    summary="Health check",
    description="Simple health check endpoint."
)
async def health_check() -> dict:
    return {
        "status": "healthy",
        "service": "Anthos Memory Exchange",
        "version": "0.1.0"
    }