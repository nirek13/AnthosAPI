import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface VideoEmbedding {
  id: number;
  video_id: string;
  video_name: string;
  frame_timestamp: number;
  frame_index: number;
  embedding: number[];
  created_at: string;
}

export interface SearchResult {
  video_id: string;
  video_name: string;
  frame_timestamp: number;
  frame_index: number;
  similarity: number;
}

export class VideoEmbeddingService {
  static async saveEmbeddings(
    videoId: string,
    videoName: string,
    embeddings: Array<{
      frameIndex: number;
      timestamp: number;
      embedding: number[];
    }>
  ): Promise<void> {
    const { error } = await supabase
      .from('video_embeddings')
      .insert(
        embeddings.map(({ frameIndex, timestamp, embedding }) => ({
          video_id: videoId,
          video_name: videoName,
          frame_timestamp: timestamp,
          frame_index: frameIndex,
          embedding: `[${embedding.join(',')}]` // Convert array to string for pgvector
        }))
      );

    if (error) {
      throw new Error(`Failed to save embeddings: ${error.message}`);
    }
  }

  static async searchSimilarFrames(
    queryEmbedding: number[],
    threshold = 0.8,
    limit = 10
  ): Promise<SearchResult[]> {
    const { data, error } = await supabase.rpc('search_video_frames', {
      query_embedding: `[${queryEmbedding.join(',')}]`,
      match_threshold: threshold,
      match_count: limit
    });

    if (error) {
      throw new Error(`Search failed: ${error.message}`);
    }

    return data || [];
  }

  static async deleteVideoEmbeddings(videoId: string): Promise<void> {
    const { error } = await supabase.rpc('delete_video_embeddings', {
      video_id_param: videoId
    });

    if (error) {
      throw new Error(`Failed to delete embeddings: ${error.message}`);
    }
  }

  static async getVideoEmbeddings(videoId: string): Promise<VideoEmbedding[]> {
    const { data, error } = await supabase
      .from('video_embeddings')
      .select('*')
      .eq('video_id', videoId)
      .order('frame_timestamp');

    if (error) {
      throw new Error(`Failed to fetch embeddings: ${error.message}`);
    }

    return data || [];
  }
}