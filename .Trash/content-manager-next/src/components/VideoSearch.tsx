'use client';

import React, { useState, useCallback, useRef } from 'react';
import { Search, Loader2, Play, Clock } from 'lucide-react';
import { embeddingService } from '../lib/embedding-service';
import { VideoEmbeddingService, SearchResult } from '../lib/supabase';

interface VideoSearchProps {
  onResultClick?: (result: SearchResult) => void;
}

export function VideoSearch({ onResultClick }: VideoSearchProps) {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const performSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setIsSearching(true);
    setError(null);

    try {
      // Generate embedding for the search query
      const queryEmbedding = await embeddingService.embedText(searchQuery);
      
      // Search for similar frames
      const searchResults = await VideoEmbeddingService.searchSimilarFrames(
        queryEmbedding,
        0.7, // Similarity threshold (0.7 = 70%)
        20   // Max results
      );

      setResults(searchResults);
      setHasSearched(true);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Search failed';
      setError(errorMessage);
      setResults([]);
      setHasSearched(true);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const handleQueryChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setQuery(newQuery);

    // Clear existing timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    // Debounce search - wait 500ms after user stops typing
    searchTimeoutRef.current = setTimeout(() => {
      performSearch(newQuery);
    }, 500);
  }, [performSearch]);

  const handleSearchSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    
    // Clear timeout and search immediately
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    performSearch(query);
  }, [query, performSearch]);

  const formatTimestamp = useCallback((timestamp: number): string => {
    const minutes = Math.floor(timestamp / 60);
    const seconds = Math.floor(timestamp % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }, []);

  const handleResultClick = useCallback((result: SearchResult) => {
    onResultClick?.(result);
  }, [onResultClick]);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Search Input */}
      <form onSubmit={handleSearchSubmit} className="relative">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            value={query}
            onChange={handleQueryChange}
            placeholder="Search for scenes in your videos... (e.g., 'blue car', 'person walking', 'sunset')"
            className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg"
            disabled={isSearching}
          />
          {isSearching && (
            <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 text-blue-500 w-5 h-5 animate-spin" />
          )}
        </div>
      </form>

      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Search Results */}
      {hasSearched && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Search Results
              {!isSearching && (
                <span className="ml-2 text-sm font-normal text-gray-500">
                  ({results.length} {results.length === 1 ? 'result' : 'results'})
                </span>
              )}
            </h3>
          </div>

          {results.length === 0 && !isSearching ? (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <Search className="w-12 h-12 mx-auto" />
              </div>
              <p className="text-lg text-gray-600">No matching scenes found</p>
              <p className="text-sm text-gray-500 mt-1">
                Try different keywords or upload more videos to search
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {results.map((result, index) => (
                <div
                  key={`${result.video_id}-${result.frame_index}`}
                  className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 hover:shadow-md transition-all cursor-pointer bg-white"
                  onClick={() => handleResultClick(result)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3">
                        <div className="bg-blue-100 rounded-full p-2">
                          <Play className="w-4 h-4 text-blue-600" />
                        </div>
                        <div>
                          <h4 className="font-medium text-gray-800 truncate">
                            {result.video_name}
                          </h4>
                          <div className="flex items-center space-x-4 text-sm text-gray-500 mt-1">
                            <div className="flex items-center space-x-1">
                              <Clock className="w-4 h-4" />
                              <span>{formatTimestamp(result.frame_timestamp)}</span>
                            </div>
                            <span>Frame {result.frame_index + 1}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-blue-600">
                        {(result.similarity * 100).toFixed(1)}% match
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        Click to play
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Loading State */}
      {isSearching && results.length === 0 && (
        <div className="text-center py-12">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Searching through your videos...</p>
        </div>
      )}
    </div>
  );
}