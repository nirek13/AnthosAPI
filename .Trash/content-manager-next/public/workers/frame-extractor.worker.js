import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

let ffmpeg = null;

async function initFFmpeg() {
  if (!ffmpeg) {
    ffmpeg = new FFmpeg();
    
    // Load FFmpeg with proper WASM files
    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    });
  }
  return ffmpeg;
}

async function extractFrames(videoFile, frameRate = 1) {
  try {
    const ffmpegInstance = await initFFmpeg();
    
    // Write video file to FFmpeg filesystem
    const inputFileName = 'input.mp4';
    await ffmpegInstance.writeFile(inputFileName, await fetchFile(videoFile));
    
    // Extract frames at specified rate (default 1 frame per second)
    const outputPattern = 'frame_%03d.jpg';
    await ffmpegInstance.exec([
      '-i', inputFileName,
      '-vf', `fps=${frameRate}`,
      '-q:v', '2', // High quality
      outputPattern
    ]);
    
    // Read extracted frames
    const frames = [];
    let frameIndex = 1;
    
    while (true) {
      try {
        const fileName = `frame_${String(frameIndex).padStart(3, '0')}.jpg`;
        const frameData = await ffmpegInstance.readFile(fileName);
        
        // Convert to blob for easier handling
        const blob = new Blob([frameData.buffer], { type: 'image/jpeg' });
        const timestamp = (frameIndex - 1) / frameRate;
        
        frames.push({
          index: frameIndex - 1,
          timestamp,
          blob,
          data: frameData
        });
        
        frameIndex++;
      } catch (error) {
        // No more frames
        break;
      }
    }
    
    // Cleanup
    await ffmpegInstance.deleteFile(inputFileName);
    for (let i = 1; i < frameIndex; i++) {
      const fileName = `frame_${String(i).padStart(3, '0')}.jpg`;
      try {
        await ffmpegInstance.deleteFile(fileName);
      } catch (e) {
        // File might not exist
      }
    }
    
    return frames;
  } catch (error) {
    throw new Error(`Frame extraction failed: ${error.message}`);
  }
}

// Worker message handler
self.onmessage = async function(e) {
  const { type, data } = e.data;
  
  try {
    switch (type) {
      case 'EXTRACT_FRAMES':
        const { videoFile, frameRate } = data;
        const frames = await extractFrames(videoFile, frameRate);
        
        self.postMessage({
          type: 'FRAMES_EXTRACTED',
          data: { frames },
          success: true
        });
        break;
        
      default:
        throw new Error(`Unknown message type: ${type}`);
    }
  } catch (error) {
    self.postMessage({
      type: 'ERROR',
      data: { error: error.message },
      success: false
    });
  }
};