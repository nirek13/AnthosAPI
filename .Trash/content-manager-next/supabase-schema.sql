-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Create video_embeddings table
CREATE TABLE video_embeddings (
  id SERIAL PRIMARY KEY,
  video_id TEXT NOT NULL,
  video_name TEXT NOT NULL,
  frame_timestamp DECIMAL NOT NULL,
  frame_index INTEGER NOT NULL,
  embedding vector(512),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX ON video_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX ON video_embeddings (video_id);
CREATE INDEX ON video_embeddings (frame_timestamp);

-- RPC function for vector similarity search
CREATE OR REPLACE FUNCTION search_video_frames(
  query_embedding vector(512),
  match_threshold float DEFAULT 0.8,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  video_id text,
  video_name text,
  frame_timestamp decimal,
  frame_index integer,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ve.video_id,
    ve.video_name,
    ve.frame_timestamp,
    ve.frame_index,
    1 - (ve.embedding <=> query_embedding) as similarity
  FROM video_embeddings ve
  WHERE 1 - (ve.embedding <=> query_embedding) > match_threshold
  ORDER BY ve.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Function to delete embeddings for a video
CREATE OR REPLACE FUNCTION delete_video_embeddings(video_id_param text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM video_embeddings WHERE video_id = video_id_param;
END;
$$;

-- Grant permissions (adjust as needed for your setup)
GRANT ALL ON video_embeddings TO authenticated;
GRANT EXECUTE ON FUNCTION search_video_frames TO authenticated;
GRANT EXECUTE ON FUNCTION delete_video_embeddings TO authenticated;