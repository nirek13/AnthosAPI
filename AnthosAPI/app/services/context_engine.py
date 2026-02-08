import asyncio
import re
from typing import List, Optional, Tuple
from uuid import UUID
import tiktoken
from loguru import logger
from sqlmodel import Session

from ..core.config import settings
from ..models.domain import (
    Conversation, ConversationCreate,
    RawMessage, RawMessageCreate, MessageRole,
    MemoryFragment, MemoryFragmentCreate,
    TokenUsageStats, ContextPayload, IngestResponse
)
from ..crud.repository import (
    ConversationRepository,
    RawMessageRepository,
    MemoryFragmentRepository
)


class ContextEngine:
    def __init__(self, session: Session):
        self.session = session
        self.conversation_repo = ConversationRepository(session)
        self.message_repo = RawMessageRepository(session)
        self.fragment_repo = MemoryFragmentRepository(session)
        
        try:
            self.tokenizer = tiktoken.encoding_for_model(settings.token_model)
        except KeyError:
            logger.warning(f"Model {settings.token_model} not found, using cl100k_base encoding")
            self.tokenizer = tiktoken.get_encoding("cl100k_base")

    def count_tokens(self, text: str) -> int:
        return len(self.tokenizer.encode(text))

    def _extract_keywords(self, text: str) -> List[str]:
        words = re.findall(r'\b[A-Za-z]{3,}\b', text.lower())
        
        stop_words = {
            'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was',
            'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its', 'may', 'new',
            'now', 'old', 'see', 'two', 'who', 'boy', 'did', 'man', 'men', 'put', 'say', 'she',
            'too', 'use', 'way', 'will', 'with', 'this', 'that', 'they', 'have', 'been', 'would',
            'there', 'what', 'were', 'said', 'each', 'which', 'their', 'time', 'from', 'about'
        }
        
        keywords = [word for word in set(words) if word not in stop_words and len(word) > 3]
        return keywords[:10]

    def _compress_messages(self, messages: List[RawMessage]) -> Tuple[str, List[str], int]:
        combined_content = "\n\n".join([
            f"{msg.role.value}: {msg.content}" for msg in messages
        ])
        
        compressed_content = (
            f"Summary of {len(messages)} messages: "
            f"The conversation included discussions about various topics. "
            f"Key themes and information were exchanged between user and assistant. "
            f"[COMPRESSED FROM {sum(msg.token_count for msg in messages)} TOKENS]"
        )
        
        keywords = self._extract_keywords(combined_content)
        importance_score = min(10, max(1, len(messages) // 2 + 5))
        
        return compressed_content, keywords, importance_score

    async def ingest(self, conversation_id: UUID, message: RawMessageCreate) -> IngestResponse:
        conversation = self.conversation_repo.get_by_id(conversation_id)
        if not conversation:
            conversation = self.conversation_repo.create(ConversationCreate())
            conversation_id = conversation.id

        message.conversation_id = conversation_id
        
        if not message.token_count:
            message.token_count = self.count_tokens(message.content)

        new_message = self.message_repo.create(message)
        
        conversation.total_tokens_consumed += message.token_count
        self.conversation_repo.update(
            conversation_id, 
            {"total_tokens_consumed": conversation.total_tokens_consumed}
        )

        compression_triggered = False
        active_tokens = self.message_repo.get_total_tokens_for_conversation(
            conversation_id, include_archived=False
        )
        
        if active_tokens > settings.max_context_tokens:
            await self._trigger_compression(conversation_id)
            compression_triggered = True
            
            active_tokens = self.message_repo.get_total_tokens_for_conversation(
                conversation_id, include_archived=False
            )

        token_stats = self._calculate_token_stats(conversation_id, active_tokens)
        
        return IngestResponse(
            message_id=new_message.id,
            conversation_id=conversation_id,
            token_stats=token_stats,
            compression_triggered=compression_triggered
        )

    async def _trigger_compression(self, conversation_id: UUID) -> None:
        logger.info(f"Triggering compression for conversation {conversation_id}")
        
        active_tokens = self.message_repo.get_total_tokens_for_conversation(
            conversation_id, include_archived=False
        )
        
        target_tokens = int(active_tokens * settings.compression_ratio)
        current_tokens = 0
        
        messages_to_compress = self.message_repo.get_archivable_messages(conversation_id)
        
        if not messages_to_compress:
            logger.warning(f"No archivable messages found for conversation {conversation_id}")
            return

        compression_batch = []
        for message in messages_to_compress:
            compression_batch.append(message)
            current_tokens += message.token_count
            
            if current_tokens >= (active_tokens - target_tokens):
                break

        if compression_batch:
            compressed_content, keywords, importance_score = self._compress_messages(compression_batch)
            
            source_ids = [str(msg.id) for msg in compression_batch]
            
            fragment = MemoryFragmentCreate(
                conversation_id=conversation_id,
                content=compressed_content,
                importance_score=importance_score,
                trigger_keywords=keywords,
                source_message_ids=source_ids
            )
            
            created_fragment = self.fragment_repo.create(fragment)
            
            message_ids_to_archive = [msg.id for msg in compression_batch]
            archived_count = self.message_repo.archive_messages(message_ids_to_archive)
            
            logger.info(
                f"Compressed {archived_count} messages ({current_tokens} tokens) "
                f"into memory fragment {created_fragment.id}"
            )

    async def retrieve_context(
        self, 
        conversation_id: UUID, 
        current_query: Optional[str] = None
    ) -> ContextPayload:
        conversation = self.conversation_repo.get_by_id(conversation_id)
        if not conversation:
            raise ValueError(f"Conversation {conversation_id} not found")

        memory_fragments = self.fragment_repo.get_by_conversation(
            conversation_id,
            min_importance=settings.min_importance_score
        )
        
        active_messages = self.message_repo.get_active_messages(conversation_id)
        
        if current_query:
            query_keywords = self._extract_keywords(current_query)
            relevant_fragments = self.fragment_repo.search_by_keywords(
                conversation_id, query_keywords
            )
            
            fragment_ids = {frag.id for frag in relevant_fragments}
            memory_fragments = [
                frag for frag in memory_fragments 
                if frag.id in fragment_ids or frag.importance_score >= 8
            ]

        total_context_tokens = (
            sum(self.count_tokens(frag.content) for frag in memory_fragments) +
            sum(msg.token_count for msg in active_messages)
        )

        system_prompt = self._build_system_prompt(memory_fragments, active_messages)

        return ContextPayload(
            conversation_id=conversation_id,
            memory_fragments=memory_fragments,
            recent_messages=active_messages,
            total_context_tokens=total_context_tokens,
            system_prompt=system_prompt
        )

    def _build_system_prompt(
        self, 
        memory_fragments: List[MemoryFragment], 
        recent_messages: List[RawMessage]
    ) -> str:
        prompt_parts = [
            "You are an AI assistant. Below is the conversation context:"
        ]
        
        if memory_fragments:
            prompt_parts.append("\n## MEMORY CONTEXT (Compressed History):")
            for fragment in sorted(memory_fragments, key=lambda x: x.importance_score, reverse=True):
                prompt_parts.append(f"- {fragment.content}")
        
        if recent_messages:
            prompt_parts.append("\n## RECENT MESSAGES:")
            for msg in sorted(recent_messages, key=lambda x: x.created_at):
                prompt_parts.append(f"{msg.role.value}: {msg.content}")
        
        prompt_parts.append("\nRespond based on the above context.")
        return "\n".join(prompt_parts)

    def _calculate_token_stats(self, conversation_id: UUID, active_tokens: int) -> TokenUsageStats:
        total_tokens = self.message_repo.get_total_tokens_for_conversation(
            conversation_id, include_archived=True
        )
        archived_tokens = total_tokens - active_tokens
        
        compression_ratio = archived_tokens / total_tokens if total_tokens > 0 else 0.0
        
        return TokenUsageStats(
            conversation_id=conversation_id,
            total_tokens=total_tokens,
            active_tokens=active_tokens,
            archived_tokens=archived_tokens,
            compression_ratio=compression_ratio
        )

    async def force_compression(self, conversation_id: UUID) -> bool:
        try:
            await self._trigger_compression(conversation_id)
            return True
        except Exception as e:
            logger.error(f"Failed to force compression for conversation {conversation_id}: {e}")
            return False