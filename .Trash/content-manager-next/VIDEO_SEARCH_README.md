# AI Video Search - Zero-Backend Implementation

A Next.js application that enables semantic video search using AI, running entirely in the browser with no backend server required.

## Features

- **Zero-Backend Architecture**: Uses ffmpeg.wasm, Transformers.js, and Supabase
- **Frame Extraction**: Automatically extracts frames from uploaded videos
- **AI-Powered Search**: Uses CLIP model for semantic understanding
- **Natural Language Queries**: Search for "blue car", "sunset", "person walking", etc.
- **Timestamp Navigation**: Jump directly to relevant video moments
- **Real-time Processing**: All AI processing happens in Web Workers

## Setup Instructions

### 1. Install Dependencies

Dependencies are already configured in `package.json`:

```bash
npm install
```

### 2. Configure Supabase

1. Create a free account at [Supabase](https://supabase.com)
2. Create a new project
3. Go to Settings > API and copy:
   - Project URL
   - "anon public" API key

### 3. Set Environment Variables

1. Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

2. Fill in your Supabase credentials:
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

### 4. Initialize Database Schema

1. Go to your Supabase dashboard
2. Open the SQL Editor
3. Run the contents of `supabase-schema.sql`

This will:
- Enable the pgvector extension
- Create the `video_embeddings` table
- Set up search functions and indexes

### 5. Start Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and navigate to "Video Search".

## How It Works

### Architecture

1. **Frame Extraction (ffmpeg.wasm)**
   - Extracts 1 frame per second from uploaded videos
   - Runs in a Web Worker to keep UI responsive
   - No server-side processing required

2. **AI Embeddings (Transformers.js)**
   - Uses Xenova/clip-vit-base-patch32 model
   - Generates 512-dimensional vectors for each frame
   - Runs entirely in the browser

3. **Vector Storage (Supabase + pgvector)**
   - Stores embeddings in PostgreSQL with pgvector
   - Enables fast similarity search using cosine distance
   - Serverless and scales automatically

### Usage

1. **Upload a Video**
   - Click "Video Search" in the navigation
   - Upload a video file (max 100MB)
   - Wait for processing (frames extracted + AI analysis)

2. **Search**
   - Type natural language queries: "blue car driving", "sunset over water"
   - Results show matching frames with similarity scores
   - Click results to jump to specific timestamps

3. **Watch Results**
   - Video player automatically seeks to the relevant timestamp
   - Navigate with standard video controls

## Technical Details

### File Structure

```
src/
├── components/
│   ├── VideoUploader.tsx      # Upload & processing UI
│   ├── VideoSearch.tsx        # Search interface
│   └── VideoPlayer.tsx        # Video playback with seeking
├── hooks/
│   └── useFrameExtractor.ts   # Web Worker integration
├── lib/
│   ├── embedding-service.ts   # CLIP model integration
│   └── supabase.ts           # Database operations
└── app/
    └── page.tsx              # Main application

public/
└── workers/
    └── frame-extractor.worker.js  # FFmpeg processing
```

### Performance Considerations

- **Web Workers**: Heavy processing doesn't block UI
- **Quantized Models**: Smaller model files for faster loading
- **WebGPU Support**: Automatic GPU acceleration when available
- **Efficient Indexing**: pgvector IVFFlat index for fast search

### Limitations

- Video files limited to 100MB for browser processing
- Initial model download (~50MB) required on first use
- Processing time scales with video length
- Requires modern browser with WebAssembly support

## Deployment

### Vercel (Recommended)

1. Connect your GitHub repository to Vercel
2. Add environment variables in Vercel dashboard
3. Deploy automatically on push to main

### Other Platforms

The app is a standard Next.js application and can be deployed to:
- Netlify
- AWS Amplify
- Azure Static Web Apps
- Any platform supporting Next.js

### Important Notes

- Ensure Supabase project stays within free tier limits
- Consider implementing user authentication for production
- Monitor pgvector storage usage as it grows with uploaded videos

## Troubleshooting

### Common Issues

1. **CORS Errors**: Check Supabase project settings
2. **Model Loading Fails**: Ensure stable internet connection
3. **Video Processing Stuck**: Check browser console for Web Worker errors
4. **Search Returns No Results**: Verify Supabase schema is correctly applied

### Browser Requirements

- Chrome/Edge 88+
- Firefox 89+
- Safari 14+
- WebAssembly and Web Workers support required

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details.