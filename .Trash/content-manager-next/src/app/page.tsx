'use client';

import { useState, useRef, DragEvent, useEffect } from 'react';
import { 
  Search, 
  Plus, 
  FileText, 
  Video, 
  Upload, 
  PenTool,
  Lightbulb,
  Camera,
  CloudUpload,
  Image as ImageIcon,
  FolderOpen,
  File,
  Play,
  X,
  Move,
  Eye
} from 'lucide-react';
import { VideoUploader } from '../components/VideoUploader';
import { VideoSearch } from '../components/VideoSearch';
import { VideoPlayer } from '../components/VideoPlayer';
import { SearchResult } from '../lib/supabase';

interface FileItem {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  uploadedAt: Date;
  position: number;
}

export default function Home() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<FileItem[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<FileItem | null>(null);
  const [selectedImage, setSelectedImage] = useState<FileItem | null>(null);
  const [selectedPDF, setSelectedPDF] = useState<FileItem | null>(null);
  const [draggedItem, setDraggedItem] = useState<FileItem | null>(null);
  const [showVideoSearch, setShowVideoSearch] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [currentVideoTime, setCurrentVideoTime] = useState(0);
  const [processedVideos, setProcessedVideos] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load files from localStorage on component mount
  useEffect(() => {
    const savedFiles = localStorage.getItem('uploadedFiles');
    if (savedFiles) {
      try {
        const parsedFiles = JSON.parse(savedFiles).map((file: any) => ({
          ...file,
          uploadedAt: new Date(file.uploadedAt)
        }));
        setUploadedFiles(parsedFiles);
      } catch (error) {
        console.error('Error loading files from localStorage:', error);
      }
    }
  }, []);

  // Save files to localStorage whenever uploadedFiles changes
  useEffect(() => {
    if (uploadedFiles.length > 0) {
      localStorage.setItem('uploadedFiles', JSON.stringify(uploadedFiles));
    }
  }, [uploadedFiles]);

  const categories = [
    { id: 'all', label: 'All', icon: null },
    { id: 'new', label: 'New', icon: Plus },
    { id: 'course', label: 'Course', icon: Video },
    { id: 'doc', label: 'Doc', icon: FileText },
    { id: 'prompt', label: 'Prompt', icon: FileText },
    { id: 'upload', label: 'Upload', icon: Upload },
    { id: 'video-search', label: 'Video Search', icon: Search }
  ];

  const folders = [
    { name: 'Writing', color: 'bg-blue-100', icon: PenTool },
    { name: 'Footage', color: 'bg-purple-100', icon: Camera },
    { name: 'Brainstorming', color: 'bg-yellow-100', icon: Lightbulb },
    { name: 'Upload Files', color: 'bg-upload', icon: CloudUpload }
  ];

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    
    const files = Array.from(e.dataTransfer.files);
    handleFiles(files);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      handleFiles(files);
    }
  };

  const handleFiles = (files: File[]) => {
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const newFile: FileItem = {
          id: Date.now().toString() + Math.random().toString(36),
          name: file.name,
          type: file.type,
          size: file.size,
          url: e.target?.result as string,
          uploadedAt: new Date(),
          position: uploadedFiles.length
        };
        setUploadedFiles(prev => [...prev, newFile]);
      };
      reader.readAsDataURL(file);
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileTypeLabel = (type: string) => {
    if (type.startsWith('image/')) return 'IMG';
    if (type.startsWith('video/')) return 'VID';
    if (type.startsWith('audio/')) return 'AUD';
    if (type.includes('pdf')) return 'PDF';
    if (type.includes('document') || type.includes('doc')) return 'DOC';
    if (type.includes('text')) return 'TXT';
    return 'FILE';
  };

  const handleVideoProcessed = (videoId: string, videoName: string) => {
    setProcessedVideos(prev => new Set([...prev, videoId]));
    console.log(`Video processed: ${videoName} (ID: ${videoId})`);
  };

  const handleSearchResult = (result: SearchResult) => {
    setSearchResult(result);
    setCurrentVideoTime(result.frame_timestamp);
    
    // Find the video in uploaded files
    const videoFile = uploadedFiles.find(file => 
      file.name === result.video_name && file.type.startsWith('video/')
    );
    
    if (videoFile) {
      setSelectedVideo(videoFile);
    }
  };

  const renderFilePreview = (file: FileItem) => {
    if (file.type.startsWith('image/')) {
      return (
        <div 
          className="relative w-full h-full cursor-pointer"
          onClick={() => setSelectedImage(file)}
        >
          <img 
            src={file.url} 
            alt={file.name} 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-30 opacity-0 hover:opacity-100 transition-opacity">
            <Eye size={48} className="text-white" />
          </div>
        </div>
      );
    } else if (file.type.startsWith('video/')) {
      return (
        <div className="relative w-full h-full">
          <video 
            src={file.url} 
            className="w-full h-full object-cover"
            controls={false}
            muted
          />
          <div 
            className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-30 opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
            onClick={() => setSelectedVideo(file)}
          >
            <Play size={48} className="text-white" />
          </div>
        </div>
      );
    } else if (file.type.includes('pdf')) {
      return (
        <div 
          className="relative w-full h-full cursor-pointer bg-gradient-to-br from-red-50 to-red-100 flex items-center justify-center"
          onClick={() => setSelectedPDF(file)}
        >
          <div className="text-center">
            <FileText size={48} className="text-red-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-red-700">PDF Document</p>
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-30 opacity-0 hover:opacity-100 transition-opacity">
            <Eye size={48} className="text-white" />
          </div>
        </div>
      );
    } else {
      return (
        <div className="file-icon">
          <File size={48} />
        </div>
      );
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <h1 className="welcome-text">Welcome back, Matt</h1>
          <button className="profile-button">
            <div className="profile-avatar">M</div>
          </button>
        </div>
        
        <div className="search-section">
          <div className="search-container-modern">
            <Search className="search-icon-modern" size={24} />
            <input
              type="text"
              placeholder="Search files, projects, and content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input-modern"
            />
            <div className="search-shortcut">⌘K</div>
          </div>
        </div>
      </header>

      <nav className="category-nav">
        <div className="category-list">
          {categories.map((category) => {
            const Icon = category.icon;
            return (
              <button
                key={category.id}
                className={`category-button ${activeCategory === category.label ? 'active' : ''}`}
                onClick={() => setActiveCategory(category.label)}
              >
                {Icon && <Icon size={16} />}
                <span>{category.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="main-content">
        {activeCategory === 'Video Search' ? (
          <section className="video-search-section space-y-8">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-gray-800 mb-2">AI Video Search</h2>
              <p className="text-gray-600">Upload videos and search through them using natural language</p>
            </div>
            
            <VideoUploader onVideoProcessed={handleVideoProcessed} />
            
            {processedVideos.size > 0 && (
              <div className="border-t pt-8">
                <VideoSearch onResultClick={handleSearchResult} />
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="folders-section">
              <div className="folders-grid">
                {folders.map((folder, index) => {
                  const IconComponent = folder.icon;
                  return (
                    <div 
                      key={index} 
                      className={`folder-item ${folder.color}`}
                      onClick={() => {
                        if (folder.name === 'Upload Files' && fileInputRef.current) {
                          fileInputRef.current.click();
                        }
                      }}
                      onDragOver={folder.name === 'Upload Files' ? handleDragOver : undefined}
                      onDragEnter={folder.name === 'Upload Files' ? handleDragEnter : undefined}
                      onDragLeave={folder.name === 'Upload Files' ? handleDragLeave : undefined}
                      onDrop={folder.name === 'Upload Files' ? handleDrop : undefined}
                    >
                      <div className="folder-icon">
                        <IconComponent size={24} />
                      </div>
                      <span className="folder-name">{folder.name}</span>
                    </div>
                  );
                })}
              </div>
            </section>
            
            {uploadedFiles.length > 0 ? (
              <section className="canvas-area">
                <h2 className="text-xl font-semibold mb-4 text-gray-800">Your Files</h2>
                <div className="canvas-grid">
                  {uploadedFiles.map((file) => (
                    <div key={file.id} className="file-card">
                      <div className="file-preview">
                        {renderFilePreview(file)}
                      </div>
                      <div className="file-info">
                        <h3 className="file-name">{file.name}</h3>
                        <div className="file-meta">
                          <span>{formatFileSize(file.size)}</span>
                          <span className="file-type">{getFileTypeLabel(file.type)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="canvas-area">
                <div className="canvas-empty">
                  <div className="canvas-empty-icon">
                    <FolderOpen size={48} />
                  </div>
                  <div className="canvas-empty-text">No files uploaded yet</div>
                  <div className="canvas-empty-subtitle">
                    Drag and drop files or click "Upload Files" to get started
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileSelect}
          className="hidden"
          accept="image/*,video/*,.pdf,.doc,.docx,.txt"
        />

        {/* Video Modal */}
        {selectedVideo && (
          <div className="media-modal" onClick={() => setSelectedVideo(null)}>
            <div className="media-modal-content" onClick={(e) => e.stopPropagation()}>
              <button 
                className="media-modal-close"
                onClick={() => setSelectedVideo(null)}
              >
                <X size={24} />
              </button>
              <VideoPlayer
                src={selectedVideo.url}
                currentTime={currentVideoTime}
                onTimeUpdate={setCurrentVideoTime}
                className="media-modal-player"
              />
              <div className="media-modal-info">
                <h3>{selectedVideo.name}</h3>
                <p>{formatFileSize(selectedVideo.size)} • {getFileTypeLabel(selectedVideo.type)}</p>
                {searchResult && (
                  <p className="text-blue-600 text-sm mt-2">
                    Found at: {Math.floor(searchResult.frame_timestamp / 60)}:{String(Math.floor(searchResult.frame_timestamp % 60)).padStart(2, '0')} 
                    ({(searchResult.similarity * 100).toFixed(1)}% match)
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Image Modal */}
        {selectedImage && (
          <div className="media-modal" onClick={() => setSelectedImage(null)}>
            <div className="media-modal-content" onClick={(e) => e.stopPropagation()}>
              <button 
                className="media-modal-close"
                onClick={() => setSelectedImage(null)}
              >
                <X size={24} />
              </button>
              <img 
                src={selectedImage.url}
                alt={selectedImage.name}
                className="media-modal-image"
              />
              <div className="media-modal-info">
                <h3>{selectedImage.name}</h3>
                <p>{formatFileSize(selectedImage.size)} • {getFileTypeLabel(selectedImage.type)}</p>
              </div>
            </div>
          </div>
        )}

        {/* PDF Modal */}
        {selectedPDF && (
          <div className="media-modal" onClick={() => setSelectedPDF(null)}>
            <div className="media-modal-content pdf-modal" onClick={(e) => e.stopPropagation()}>
              <button 
                className="media-modal-close"
                onClick={() => setSelectedPDF(null)}
              >
                <X size={24} />
              </button>
              <div className="pdf-viewer">
                <iframe 
                  src={selectedPDF.url}
                  className="pdf-frame"
                  title={selectedPDF.name}
                />
              </div>
              <div className="media-modal-info">
                <h3>{selectedPDF.name}</h3>
                <p>{formatFileSize(selectedPDF.size)} • {getFileTypeLabel(selectedPDF.type)}</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
