import { useCallback, useRef, useState } from 'react';

interface ExtractedFrame {
  index: number;
  timestamp: number;
  blob: Blob;
  data: Uint8Array;
}

interface UseFrameExtractorResult {
  extractFrames: (videoFile: File, frameRate?: number) => Promise<ExtractedFrame[]>;
  isExtracting: boolean;
  progress: number;
  error: string | null;
}

export function useFrameExtractor(): UseFrameExtractorResult {
  const [isExtracting, setIsExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);

  const initWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;

    workerRef.current = new Worker('/workers/frame-extractor.worker.js');
    return workerRef.current;
  }, []);

  const extractFrames = useCallback(
    async (videoFile: File, frameRate = 1): Promise<ExtractedFrame[]> => {
      setIsExtracting(true);
      setProgress(0);
      setError(null);

      try {
        const worker = initWorker();

        return new Promise((resolve, reject) => {
          const handleMessage = (e: MessageEvent) => {
            const { type, data, success } = e.data;

            switch (type) {
              case 'FRAMES_EXTRACTED':
                if (success) {
                  setProgress(100);
                  resolve(data.frames);
                } else {
                  reject(new Error('Frame extraction failed'));
                }
                break;

              case 'PROGRESS':
                setProgress(data.progress);
                break;

              case 'ERROR':
                reject(new Error(data.error));
                break;

              default:
                console.warn('Unknown worker message type:', type);
            }
          };

          const handleError = (error: ErrorEvent) => {
            reject(new Error(`Worker error: ${error.message}`));
          };

          worker.addEventListener('message', handleMessage);
          worker.addEventListener('error', handleError);

          // Send extraction request
          worker.postMessage({
            type: 'EXTRACT_FRAMES',
            data: { videoFile, frameRate }
          });

          // Cleanup listeners after completion
          const cleanup = () => {
            worker.removeEventListener('message', handleMessage);
            worker.removeEventListener('error', handleError);
          };

          // Store cleanup function for promise resolution
          Promise.resolve().then(() => {
            setTimeout(cleanup, 1000); // Cleanup after a short delay
          });
        });
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
        setError(errorMessage);
        throw new Error(errorMessage);
      } finally {
        setIsExtracting(false);
      }
    },
    [initWorker]
  );

  return {
    extractFrames,
    isExtracting,
    progress,
    error
  };
}