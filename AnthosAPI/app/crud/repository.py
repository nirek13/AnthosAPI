from typing import List, Optional
from uuid import UUID
from sqlmodel import Session, select, and_
from ..models.domain import (
    Conversation, ConversationCreate, ConversationUpdate,
    RawMessage, RawMessageCreate, RawMessageUpdate,
    MemoryFragment, MemoryFragmentCreate, MemoryFragmentUpdate
)


class ConversationRepository:
    def __init__(self, session: Session):
        self.session = session

    def create(self, conversation: ConversationCreate) -> Conversation:
        db_conversation = Conversation.model_validate(conversation)
        self.session.add(db_conversation)
        self.session.commit()
        self.session.refresh(db_conversation)
        return db_conversation

    def get_by_id(self, conversation_id: UUID) -> Optional[Conversation]:
        return self.session.get(Conversation, conversation_id)

    def update(self, conversation_id: UUID, conversation_update: ConversationUpdate) -> Optional[Conversation]:
        db_conversation = self.session.get(Conversation, conversation_id)
        if not db_conversation:
            return None
        
        conversation_data = conversation_update.model_dump(exclude_unset=True)
        for field, value in conversation_data.items():
            setattr(db_conversation, field, value)
        
        self.session.add(db_conversation)
        self.session.commit()
        self.session.refresh(db_conversation)
        return db_conversation

    def delete(self, conversation_id: UUID) -> bool:
        db_conversation = self.session.get(Conversation, conversation_id)
        if not db_conversation:
            return False
        
        self.session.delete(db_conversation)
        self.session.commit()
        return True

    def get_all(self, skip: int = 0, limit: int = 100) -> List[Conversation]:
        statement = select(Conversation).offset(skip).limit(limit)
        return self.session.exec(statement).all()


class RawMessageRepository:
    def __init__(self, session: Session):
        self.session = session

    def create(self, message: RawMessageCreate) -> RawMessage:
        db_message = RawMessage.model_validate(message)
        self.session.add(db_message)
        self.session.commit()
        self.session.refresh(db_message)
        return db_message

    def get_by_id(self, message_id: UUID) -> Optional[RawMessage]:
        return self.session.get(RawMessage, message_id)

    def get_by_conversation(
        self, 
        conversation_id: UUID,
        include_archived: bool = True,
        skip: int = 0,
        limit: Optional[int] = None
    ) -> List[RawMessage]:
        statement = select(RawMessage).where(RawMessage.conversation_id == conversation_id)
        
        if not include_archived:
            statement = statement.where(RawMessage.is_archived == False)
        
        statement = statement.order_by(RawMessage.created_at.desc())
        
        if skip:
            statement = statement.offset(skip)
        if limit:
            statement = statement.limit(limit)
            
        return self.session.exec(statement).all()

    def get_active_messages(self, conversation_id: UUID) -> List[RawMessage]:
        return self.get_by_conversation(
            conversation_id, 
            include_archived=False
        )

    def get_archivable_messages(
        self, 
        conversation_id: UUID,
        limit: Optional[int] = None
    ) -> List[RawMessage]:
        statement = select(RawMessage).where(
            and_(
                RawMessage.conversation_id == conversation_id,
                RawMessage.is_archived == False
            )
        ).order_by(RawMessage.created_at.asc())
        
        if limit:
            statement = statement.limit(limit)
            
        return self.session.exec(statement).all()

    def update(self, message_id: UUID, message_update: RawMessageUpdate) -> Optional[RawMessage]:
        db_message = self.session.get(RawMessage, message_id)
        if not db_message:
            return None
        
        message_data = message_update.model_dump(exclude_unset=True)
        for field, value in message_data.items():
            setattr(db_message, field, value)
        
        self.session.add(db_message)
        self.session.commit()
        self.session.refresh(db_message)
        return db_message

    def archive_messages(self, message_ids: List[UUID]) -> int:
        statement = select(RawMessage).where(RawMessage.id.in_(message_ids))
        messages = self.session.exec(statement).all()
        
        for message in messages:
            message.is_archived = True
            self.session.add(message)
        
        self.session.commit()
        return len(messages)

    def get_total_tokens_for_conversation(
        self, 
        conversation_id: UUID,
        include_archived: bool = True
    ) -> int:
        statement = select(RawMessage).where(RawMessage.conversation_id == conversation_id)
        
        if not include_archived:
            statement = statement.where(RawMessage.is_archived == False)
            
        messages = self.session.exec(statement).all()
        return sum(msg.token_count for msg in messages)


class MemoryFragmentRepository:
    def __init__(self, session: Session):
        self.session = session

    def create(self, fragment: MemoryFragmentCreate) -> MemoryFragment:
        db_fragment = MemoryFragment.model_validate(fragment)
        self.session.add(db_fragment)
        self.session.commit()
        self.session.refresh(db_fragment)
        return db_fragment

    def get_by_id(self, fragment_id: UUID) -> Optional[MemoryFragment]:
        return self.session.get(MemoryFragment, fragment_id)

    def get_by_conversation(
        self, 
        conversation_id: UUID,
        min_importance: Optional[int] = None
    ) -> List[MemoryFragment]:
        statement = select(MemoryFragment).where(
            MemoryFragment.conversation_id == conversation_id
        )
        
        if min_importance is not None:
            statement = statement.where(MemoryFragment.importance_score >= min_importance)
        
        statement = statement.order_by(MemoryFragment.importance_score.desc())
        return self.session.exec(statement).all()

    def search_by_keywords(
        self, 
        conversation_id: UUID,
        keywords: List[str]
    ) -> List[MemoryFragment]:
        fragments = self.get_by_conversation(conversation_id)
        
        relevant_fragments = []
        for fragment in fragments:
            if any(keyword.lower() in keyword_list for keyword in keywords 
                   for keyword_list in [kw.lower() for kw in fragment.trigger_keywords]):
                relevant_fragments.append(fragment)
        
        return relevant_fragments

    def update(self, fragment_id: UUID, fragment_update: MemoryFragmentUpdate) -> Optional[MemoryFragment]:
        db_fragment = self.session.get(MemoryFragment, fragment_id)
        if not db_fragment:
            return None
        
        fragment_data = fragment_update.model_dump(exclude_unset=True)
        for field, value in fragment_data.items():
            setattr(db_fragment, field, value)
        
        self.session.add(db_fragment)
        self.session.commit()
        self.session.refresh(db_fragment)
        return db_fragment

    def delete(self, fragment_id: UUID) -> bool:
        db_fragment = self.session.get(MemoryFragment, fragment_id)
        if not db_fragment:
            return False
        
        self.session.delete(db_fragment)
        self.session.commit()
        return True