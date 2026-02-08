from datetime import datetime
from typing import List, Optional
from uuid import UUID, uuid4
from sqlmodel import SQLModel, Field, Relationship, Column, JSON
from enum import Enum


class MessageRole(str, Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"


class ConversationBase(SQLModel):
    total_tokens_consumed: int = Field(default=0, description="Total tokens used in this conversation")


class Conversation(ConversationBase, table=True):
    __tablename__ = "conversations"
    
    id: UUID = Field(
        default_factory=uuid4,
        primary_key=True,
        index=True,
        description="Unique conversation identifier"
    )
    created_at: datetime = Field(
        default_factory=datetime.utcnow,
        description="Conversation creation timestamp"
    )
    updated_at: datetime = Field(
        default_factory=datetime.utcnow,
        description="Last update timestamp"
    )
    
    # Relationships
    raw_messages: List["RawMessage"] = Relationship(back_populates="conversation")
    memory_fragments: List["MemoryFragment"] = Relationship(back_populates="conversation")


class ConversationCreate(ConversationBase):
    pass


class ConversationRead(ConversationBase):
    id: UUID
    created_at: datetime
    updated_at: datetime


class ConversationUpdate(ConversationBase):
    total_tokens_consumed: Optional[int] = None


class RawMessageBase(SQLModel):
    role: MessageRole = Field(description="Message role (user/assistant/system)")
    content: str = Field(description="Raw message content")
    token_count: int = Field(description="Number of tokens in this message")
    is_archived: bool = Field(default=False, description="Whether message is archived/compressed")


class RawMessage(RawMessageBase, table=True):
    __tablename__ = "raw_messages"
    
    id: UUID = Field(
        default_factory=uuid4,
        primary_key=True,
        index=True,
        description="Unique message identifier"
    )
    conversation_id: UUID = Field(
        foreign_key="conversations.id",
        index=True,
        description="Reference to parent conversation"
    )
    created_at: datetime = Field(
        default_factory=datetime.utcnow,
        description="Message creation timestamp"
    )
    
    # Relationships
    conversation: Optional[Conversation] = Relationship(back_populates="raw_messages")


class RawMessageCreate(RawMessageBase):
    conversation_id: UUID


class RawMessageRead(RawMessageBase):
    id: UUID
    conversation_id: UUID
    created_at: datetime


class RawMessageUpdate(RawMessageBase):
    role: Optional[MessageRole] = None
    content: Optional[str] = None
    token_count: Optional[int] = None
    is_archived: Optional[bool] = None


class MemoryFragmentBase(SQLModel):
    content: str = Field(description="Compressed/summarized content")
    importance_score: int = Field(
        ge=1, le=10,
        description="Importance score from 1-10"
    )
    trigger_keywords: List[str] = Field(
        default_factory=list,
        sa_column=Column(JSON),
        description="Keywords that trigger this memory"
    )


class MemoryFragment(MemoryFragmentBase, table=True):
    __tablename__ = "memory_fragments"
    
    id: UUID = Field(
        default_factory=uuid4,
        primary_key=True,
        index=True,
        description="Unique memory fragment identifier"
    )
    conversation_id: UUID = Field(
        foreign_key="conversations.id",
        index=True,
        description="Reference to parent conversation"
    )
    created_at: datetime = Field(
        default_factory=datetime.utcnow,
        description="Memory fragment creation timestamp"
    )
    source_message_ids: List[str] = Field(
        default_factory=list,
        sa_column=Column(JSON),
        description="IDs of original messages that were compressed"
    )
    
    # Relationships
    conversation: Optional[Conversation] = Relationship(back_populates="memory_fragments")


class MemoryFragmentCreate(MemoryFragmentBase):
    conversation_id: UUID
    source_message_ids: Optional[List[str]] = None


class MemoryFragmentRead(MemoryFragmentBase):
    id: UUID
    conversation_id: UUID
    created_at: datetime
    source_message_ids: List[str]


class MemoryFragmentUpdate(MemoryFragmentBase):
    content: Optional[str] = None
    importance_score: Optional[int] = None
    trigger_keywords: Optional[List[str]] = None


# Response models for API
class TokenUsageStats(SQLModel):
    conversation_id: UUID
    total_tokens: int
    active_tokens: int
    archived_tokens: int
    compression_ratio: float


class ContextPayload(SQLModel):
    conversation_id: UUID
    memory_fragments: List[MemoryFragmentRead]
    recent_messages: List[RawMessageRead]
    total_context_tokens: int
    system_prompt: str


class IngestResponse(SQLModel):
    message_id: UUID
    conversation_id: UUID
    token_stats: TokenUsageStats
    compression_triggered: bool = False