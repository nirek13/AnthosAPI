'use client';

import React, { useState, useCallback } from 'react';
import { Upload, Video, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useFrameExtractor } from '../hooks/useFrameExtractor';
import { embeddingService } from '../lib/embedding-service';
import { VideoEmbeddingService } from '../lib/supabase';

interface VideoUploaderProps {
  onVideoProcessed?: (videoId: string, videoName: string) => void;
}

export function VideoUploader({ onVideoProcessed }: VideoUploaderProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processedVideo, setProcessedVideo] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const { extractFrames, isExtracting, progress: extractionProgress } = useFrameExtractor();

  const generateVideoId = useCallback(() => {
    return `video_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }, []);

  const processVideo = useCallback(async (file: File) => {
    setIsProcessing(true);
    setError(null);
    setStatus('Initializing...');

    try {
      const videoId = generateVideoId();
      const videoName = file.name;

      // Step 1: Extract frames
      setStatus('Extracting frames from video...');
      const frames = await extractFrames(file, 1); // 1 frame per second
      
      if (frames.length === 0) {
        throw new Error('No frames were extracted from the video');
      }

      setStatus(`Extracted ${frames.length} frames. Loading AI model...`);

      // Step 2: Initialize CLIP model
      await embeddingService.preloadModel();
      setStatus('AI model loaded. Generating embeddings...');

      // Step 3: Generate embeddings for each frame
      const embeddings = [];
      
      for (let i = 0; i < frames.length; i++) {
        const frame = frames[i];
        setStatus(`Processing frame ${i + 1} of ${frames.length}...`);
        
        try {
          const embedding = await embeddingService.embedImage(frame.data);
          embeddings.push({
            frameIndex: frame.index,
            timestamp: frame.timestamp,
            embedding
          });
        } catch (frameError) {
          console.warn(`Failed to process frame ${i + 1}:`, frameError);
          // Continue with other frames
        }
      }

      if (embeddings.length === 0) {
        throw new Error('Failed to generate embeddings for any frames');
      }

      setStatus('Saving to database...');

      // Step 4: Save embeddings to Supabase
      await VideoEmbeddingService.saveEmbeddings(videoId, videoName, embeddings);

      setStatus('Video processed successfully!');
      setProcessedVideo(videoName);
      onVideoProcessed?.(videoId, videoName);

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
      setError(errorMessage);
      setStatus('');
    } finally {
      setIsProcessing(false);
    }
  }, [extractFrames, generateVideoId, onVideoProcessed]);

  const handleFileSelect = useCallback((file: File) => {
    if (!file.type.startsWith('video/')) {
      setError('Please select a valid video file');
      return;
    }

    if (file.size > 100 * 1024 * 1024) { // 100MB limit
      setError('Video file is too large. Please select a file smaller than 100MB');
      return;
    }

    processVideo(file);
  }, [processVideo]);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files);
    const videoFile = files.find(file => file.type.startsWith('video/'));

    if (videoFile) {
      handleFileSelect(videoFile);
    } else {
      setError('No video file found. Please drop a valid video file.');
    }
  }, [handleFileSelect]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Upload Area */}
      <div
        className={`
          border-2 border-dashed rounded-lg p-8 text-center transition-colors
          ${isDragOver ? 'border-blue-400 bg-blue-50' : 'border-gray-300 hover:border-gray-400'}
          ${isProcessing ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
        `}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => document.getElementById('video-upload')?.click()}
      >
        <div className="flex flex-col items-center space-y-4">
          {isProcessing ? (
            <Loader2 className="w-12 h-12 text-blue-500 animate-spin" />
          ) : processedVideo ? (
            <CheckCircle className="w-12 h-12 text-green-500" />
          ) : (
            <Upload className="w-12 h-12 text-gray-400" />
          )}
          
          <div>
            {processedVideo ? (
              <p className="text-lg font-medium text-green-600">
                Video processed successfully!
              </p>
            ) : (
              <>
                <p className="text-lg font-medium text-gray-700">
                  {isProcessing ? 'Processing video...' : 'Upload a video to search'}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Drag and drop or click to select (Max 100MB)
                </p>
              </>
            )}
          </div>
        </div>

        <input
          id="video-upload"
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handleFileInput}
          disabled={isProcessing}
        />
      </div>

      {/* Progress */}
      {isProcessing && (
        <div className="mt-6 space-y-3">
          <div className="flex items-center space-x-2 text-sm text-gray-600">
            <Video className="w-4 h-4" />
            <span>{status}</span>
          </div>
          
          {isExtracting && (
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${extractionProgress}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-center space-x-2 text-red-700">
            <AlertCircle className="w-5 h-5" />
            <span className="text-sm">{error}</span>
          </div>
        </div>
      )}
    </div>
  );
}