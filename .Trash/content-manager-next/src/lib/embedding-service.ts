import { pipeline, env } from '@xenova/transformers';

// Ensure we're using the web environment
env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.16.3/dist/';
env.allowLocalModels = false;
env.useBrowserCache = true;

class EmbeddingService {
  private static instance: EmbeddingService;
  private clipModel: any = null;
  private isLoading = false;

  private constructor() {}

  static getInstance(): EmbeddingService {
    if (!EmbeddingService.instance) {
      EmbeddingService.instance = new EmbeddingService();
    }
    return EmbeddingService.instance;
  }

  async initializeModel(): Promise<void> {
    if (this.clipModel || this.isLoading) return;

    this.isLoading = true;
    try {
      // Load the CLIP model for feature extraction
      this.clipModel = await pipeline(
        'feature-extraction',
        'Xenova/clip-vit-base-patch32',
        { 
          quantized: true, // Use quantized model for better performance
          device: 'webgpu' // Try to use WebGPU if available, fallback to CPU
        }
      );
    } catch (error) {
      console.error('Failed to load CLIP model:', error);
      throw new Error('Failed to initialize CLIP model');
    } finally {
      this.isLoading = false;
    }
  }

  async embedImage(imageData: Uint8Array | HTMLImageElement | ImageData): Promise<number[]> {
    if (!this.clipModel) {
      await this.initializeModel();
    }

    try {
      let processedImage: HTMLImageElement;

      if (imageData instanceof Uint8Array) {
        // Convert Uint8Array to HTMLImageElement
        const blob = new Blob([imageData], { type: 'image/jpeg' });
        const imageUrl = URL.createObjectURL(blob);
        
        processedImage = new Image();
        await new Promise((resolve, reject) => {
          processedImage.onload = resolve;
          processedImage.onerror = reject;
          processedImage.src = imageUrl;
        });
        
        // Clean up the blob URL
        URL.revokeObjectURL(imageUrl);
      } else if (imageData instanceof ImageData) {
        // Convert ImageData to HTMLImageElement
        const canvas = document.createElement('canvas');
        canvas.width = imageData.width;
        canvas.height = imageData.height;
        const ctx = canvas.getContext('2d');
        ctx?.putImageData(imageData, 0, 0);
        
        processedImage = new Image();
        await new Promise((resolve, reject) => {
          processedImage.onload = resolve;
          processedImage.onerror = reject;
          processedImage.src = canvas.toDataURL('image/jpeg');
        });
      } else {
        processedImage = imageData;
      }

      // Generate embedding
      const output = await this.clipModel!(processedImage);
      
      // Extract the embedding vector (flatten if needed)
      const embedding = Array.from(output.data);
      
      // Normalize the vector for better similarity calculations
      const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
      return embedding.map(val => val / magnitude);

    } catch (error) {
      console.error('Failed to embed image:', error);
      throw new Error('Failed to generate image embedding');
    }
  }

  async embedText(text: string): Promise<number[]> {
    if (!this.clipModel) {
      await this.initializeModel();
    }

    try {
      // For CLIP, we need to use the text encoder part
      // Note: This is a simplified approach - in a full implementation,
      // you might want to use the text-specific CLIP pipeline
      const textProcessor = await pipeline(
        'feature-extraction',
        'Xenova/clip-vit-base-patch32',
        { 
          quantized: true,
          task_specific_params: { text: true }
        }
      );

      const output = await textProcessor(text);
      const embedding = Array.from(output.data);
      
      // Normalize the vector
      const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
      return embedding.map(val => val / magnitude);

    } catch (error) {
      console.error('Failed to embed text:', error);
      throw new Error('Failed to generate text embedding');
    }
  }

  isModelLoaded(): boolean {
    return this.clipModel !== null;
  }

  async preloadModel(): Promise<void> {
    return this.initializeModel();
  }
}

// Export singleton instance
export const embeddingService = EmbeddingService.getInstance();