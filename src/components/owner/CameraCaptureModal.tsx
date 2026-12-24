'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import {
  Camera,
  X,
  RefreshCw,
  Check,
  FlipHorizontal,
  Loader2,
  Image as ImageIcon,
  UserCheck,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Maximize2,
  Minimize2,
  Move,
  Upload,
} from 'lucide-react';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (url: string) => void;
}

export default function CameraCaptureModal({ isOpen, onClose, onCapture }: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const adjustCanvasRef = useRef<HTMLCanvasElement>(null);
  const adjustImageRef = useRef<HTMLImageElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const nativeFileInputRef = useRef<HTMLInputElement>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isShutterFlashing, setIsShutterFlashing] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Adjustment state for the captured photo
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [bgColor, setBgColor] = useState<'#ffffff' | '#f8fafc'>('#ffffff');
  const [isAdjustImageReady, setIsAdjustImageReady] = useState(false);

  // Dragging state
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setMounted(true);
  }, []);

  const stopCamera = () => {
    const activeStream = streamRef.current || stream;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsVideoPlaying(false);
  };

  const attachStreamToVideo = (video: HTMLVideoElement | null, mediaStream: MediaStream | null) => {
    if (video && mediaStream) {
      video.setAttribute('playsinline', 'true');
      video.muted = true;
      video.srcObject = mediaStream;
      video
        .play()
        .then(() => setIsVideoPlaying(true))
        .catch(() => {
          if (video.readyState >= 2) setIsVideoPlaying(true);
        });
    }
  };

  const setVideoRef = useCallback((videoElement: HTMLVideoElement | null) => {
    videoRef.current = videoElement;
    const activeStream = streamRef.current || stream;
    if (videoElement && activeStream) {
      attachStreamToVideo(videoElement, activeStream);
    }
  }, [stream]);

  const startLiveCamera = async (facing: 'environment' | 'user' = facingMode) => {
    stopCamera();
    setIsInitializing(true);
    setCameraError(null);

    let mediaStream: MediaStream | null = null;

    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          try {
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } catch (e2) {
            console.warn('getUserMedia fallback failed:', e2);
          }
        }
      }

      if (!mediaStream && typeof navigator !== 'undefined') {
        const legacyGetUserMedia =
          (navigator as any)?.getUserMedia ||
          (navigator as any)?.webkitGetUserMedia ||
          (navigator as any)?.mozGetUserMedia ||
          (navigator as any)?.msGetUserMedia;

        if (legacyGetUserMedia) {
          mediaStream = await new Promise((resolve, reject) => {
            legacyGetUserMedia.call(
              navigator,
              { video: true, audio: false },
              (s: MediaStream) => resolve(s),
              (err: any) => reject(err)
            );
          });
        }
      }

      if (mediaStream) {
        streamRef.current = mediaStream;
        setStream(mediaStream);
        if (videoRef.current) {
          attachStreamToVideo(videoRef.current, mediaStream);
        }
      } else {
        const isInsecureHttp =
          typeof window !== 'undefined' &&
          window.location.protocol === 'http:' &&
          window.location.hostname !== 'localhost' &&
          window.location.hostname !== '127.0.0.1';
        setCameraError(
          isInsecureHttp
            ? 'Live camera needs HTTPS on mobile; tap to open phone camera'
            : 'Tap to open your device camera'
        );
      }
    } catch (err) {
      console.warn('Camera stream error:', err);
      setCameraError('Tap to open your device camera');
    } finally {
      setIsInitializing(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (!capturedImage) {
        startLiveCamera(facingMode);
      }
    } else {
      stopCamera();
      setCapturedImage(null);
      setIsAdjustImageReady(false);
    }
    return () => stopCamera();
  }, [isOpen]);

  const toggleFacingMode = () => {
    const newFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(newFacing);
    startLiveCamera(newFacing);
  };

  // Initialize interactive dimension adjust view on selected/captured photo
  const initAdjustImage = (dataUrl: string) => {
    setCapturedImage(dataUrl);
    setIsAdjustImageReady(false);
    setScale(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      adjustImageRef.current = img;
      setIsAdjustImageReady(true);
      // Auto "Fit Product" so 100% of the item is visible without cut off
      const canvasSize = 800;
      const maxDim = Math.max(img.width, img.height);
      const initialScale = (canvasSize * 0.9) / maxDim;
      setScale(initialScale);
    };
    img.src = dataUrl;
  };

  const takeLivePhoto = () => {
    const video = videoRef.current;

    // If live video is delivering frames, snap the frame directly
    if (video && video.videoWidth > 0 && stream) {
      setIsShutterFlashing(true);
      setTimeout(() => setIsShutterFlashing(false), 200);

      const canvas = captureCanvasRef.current;
      if (canvas) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (facingMode === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          stopCamera();
          initAdjustImage(dataUrl);
          return;
        }
      }
    }

    // Fallback: Open native camera/photo selector
    nativeCameraInputRef.current?.click();
  };

  const handleNativeFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        stopCamera();
        initAdjustImage(dataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setIsAdjustImageReady(false);
    startLiveCamera(facingMode);
  };

  // Redraw 1:1 canvas whenever adjustment changes
  useEffect(() => {
    const canvas = adjustCanvasRef.current;
    const img = adjustImageRef.current;
    if (!canvas || !img || !isAdjustImageReady) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 800;
    canvas.width = size;
    canvas.height = size;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2 + position.x, size / 2 + position.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);

    ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
    ctx.restore();
  }, [scale, rotation, position, bgColor, isAdjustImageReady]);

  const fitToContain = () => {
    const img = adjustImageRef.current;
    if (!img) return;
    const canvasSize = 800;
    const maxDim = Math.max(img.width, img.height);
    setScale((canvasSize * 0.9) / maxDim);
    setPosition({ x: 0, y: 0 });
  };

  const fitToCover = () => {
    const img = adjustImageRef.current;
    if (!img) return;
    const canvasSize = 800;
    const minDim = Math.min(img.width, img.height);
    setScale(canvasSize / minDim);
    setPosition({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    dragStartRef.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    setPosition({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      isDraggingRef.current = true;
      dragStartRef.current = {
        x: e.touches[0].clientX - position.x,
        y: e.touches[0].clientY - position.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingRef.current || e.touches.length !== 1) return;
    setPosition({
      x: e.touches[0].clientX - dragStartRef.current.x,
      y: e.touches[0].clientY - dragStartRef.current.y,
    });
  };

  const handleRotateLeft = () => setRotation((prev) => (prev - 90 + 360) % 360);
  const handleRotateRight = () => setRotation((prev) => (prev + 90) % 360);

  // Upload ONLY the finished adjusted canvas to Cloudinary
  const handleConfirmAndUpload = async () => {
    const canvas = adjustCanvasRef.current;
    if (!canvas) return;

    setIsUploading(true);

    try {
      const finalDataUrl = canvas.toDataURL('image/jpeg', 0.92);

      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: finalDataUrl }),
      });

      const data = await response.json();
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'Failed to upload photo');
      }

      onCapture(data.url);
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-200 font-sans">
      <div className="relative w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 border border-slate-100 animate-in zoom-in-95 duration-200 max-h-[95vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 rounded-full text-blue-700">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {capturedImage ? 'Adjust & Position Image' : 'Take Product Photo'}
              </h3>
              <p className="text-xs text-slate-500">
                {capturedImage ? 'Scale, rotate & center before saving' : 'Live Camera Viewfinder'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Viewfinder or Interactive 1:1 Canvas */}
        {!capturedImage ? (
          <div 
            onClick={!isVideoPlaying ? () => nativeCameraInputRef.current?.click() : undefined}
            className="relative aspect-4/3 w-full overflow-hidden rounded-2xl bg-slate-950 flex items-center justify-center border border-slate-800 shadow-inner group cursor-pointer"
          >
            
            {/* Shutter Flash Animation */}
            {isShutterFlashing && (
              <div className="absolute inset-0 z-40 bg-white animate-in fade-in fade-out duration-200 pointer-events-none" />
            )}

            {/* Always Mounted Live Video Feed */}
            <video
              ref={setVideoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => setIsVideoPlaying(true)}
              onLoadedData={() => setIsVideoPlaying(true)}
              onPlay={() => setIsVideoPlaying(true)}
              className={`h-full w-full object-cover transition-transform duration-300 ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              } ${isVideoPlaying ? 'opacity-100' : 'opacity-0 absolute'}`}
            />

            {/* Fallback Viewfinder while connecting or if blocked by HTTP IP */}
            {!isVideoPlaying && (
              <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 text-white">
                <div className="p-4 bg-slate-900 rounded-full border border-slate-800 text-blue-400 shadow-lg group-hover:scale-110 transition-transform">
                  {isInitializing ? (
                    <Loader2 className="h-8 w-8 animate-spin" />
                  ) : (
                    <Camera className="h-8 w-8" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    {isInitializing ? 'Starting Live Camera...' : 'Tap to Take Camera Photo'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isInitializing
                      ? 'Please allow camera permission if prompted'
                      : cameraError || 'Opens your device camera instantly'}
                  </p>
                </div>
              </div>
            )}

            {/* Viewfinder Corner Framing Guidelines */}
            <div className="absolute inset-6 sm:inset-8 pointer-events-none border border-white/20 rounded-2xl flex flex-col justify-between p-4 z-10">
              <div className="flex justify-between">
                <div className="w-6 h-6 border-t-2 border-l-2 border-blue-400 rounded-tl-lg shadow-sm"></div>
                <div className="w-6 h-6 border-t-2 border-r-2 border-blue-400 rounded-tr-lg shadow-sm"></div>
              </div>
              <div className="self-center flex items-center justify-center">
                <div className="w-12 h-12 rounded-full border border-blue-400/40 animate-ping absolute"></div>
                <div className="w-3 h-3 rounded-full bg-blue-500 shadow-sm shadow-blue-500/80"></div>
              </div>
              <div className="flex justify-between">
                <div className="w-6 h-6 border-b-2 border-l-2 border-blue-400 rounded-bl-lg shadow-sm"></div>
                <div className="w-6 h-6 border-b-2 border-r-2 border-blue-400 rounded-br-lg shadow-sm"></div>
              </div>
            </div>

            {/* Live Overlay Controls */}
            <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-auto z-20">
              <div className="bg-black/60 backdrop-blur-md text-white text-xs font-semibold px-3 py-1 rounded-full border border-white/20 flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-full ${isVideoPlaying ? 'bg-red-500 animate-pulse' : 'bg-blue-400'}`} />
                <span>{isVideoPlaying ? `LIVE (${facingMode === 'user' ? 'Webcam' : 'Rear'})` : 'READY'}</span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFacingMode();
                }}
                className="bg-black/60 hover:bg-black/80 backdrop-blur-md text-white p-2 rounded-full border border-white/20 transition-all active:scale-95 cursor-pointer shadow-md"
                title="Switch Camera (Front/Rear)"
              >
                <FlipHorizontal className="h-4 w-4" />
              </button>
            </div>

            <canvas ref={captureCanvasRef} className="hidden" />
          </div>
        ) : (
          /* Interactive 1:1 Square Canvas Adjustment Viewport */
          <div className="space-y-3 animate-in fade-in duration-200">
            <div className="flex justify-between items-center text-xs font-semibold text-slate-500 px-1">
              <span>1:1 Catalog Square Preview (Drag to Position)</span>
              <span className="text-blue-600 font-bold">{Math.round(scale * 100)}% Size</span>
            </div>

            <div
              className="relative aspect-square w-full max-w-sm mx-auto overflow-hidden rounded-2xl border-2 border-dashed border-blue-400 bg-slate-100 flex items-center justify-center shadow-inner cursor-grab active:cursor-grabbing select-none"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleMouseUp}
            >
              {!isAdjustImageReady ? (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                  <span className="text-xs font-medium">Preparing photo...</span>
                </div>
              ) : (
                <canvas
                  ref={adjustCanvasRef}
                  className="w-full h-full object-contain pointer-events-none rounded-xl"
                />
              )}

              <div className="absolute bottom-2.5 right-2.5 bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 pointer-events-none">
                <Move className="h-3 w-3" />
                <span>Drag to center</span>
              </div>
            </div>

            {/* Adjustment Controls */}
            <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              {/* Zoom Slider */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1">
                    <ZoomIn className="h-3.5 w-3.5 text-blue-600" /> Size & Dimensions
                  </span>
                  <button
                    type="button"
                    onClick={fitToContain}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer underline"
                  >
                    Reset Fit
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <ZoomOut className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="range"
                    min="0.2"
                    max="3.0"
                    step="0.05"
                    value={scale}
                    onChange={(e) => setScale(parseFloat(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <ZoomIn className="h-4 w-4 text-slate-600 shrink-0" />
                </div>
              </div>

              {/* Quick Actions (Fit Product, Fill Card, Rotate) */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                <button
                  type="button"
                  onClick={fitToContain}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
                  title="Show Full Product (0% cut off)"
                >
                  <Minimize2 className="h-4 w-4 text-blue-600 mb-0.5" />
                  <span>Fit Product</span>
                </button>

                <button
                  type="button"
                  onClick={fitToCover}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
                  title="Fill Square Card"
                >
                  <Maximize2 className="h-4 w-4 text-slate-600 mb-0.5" />
                  <span>Fill Card</span>
                </button>

                <button
                  type="button"
                  onClick={handleRotateLeft}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
                  title="Rotate Left 90°"
                >
                  <RotateCcw className="h-4 w-4 text-slate-600 mb-0.5" />
                  <span>Rotate L</span>
                </button>

                <button
                  type="button"
                  onClick={handleRotateRight}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
                  title="Rotate Right 90°"
                >
                  <RotateCw className="h-4 w-4 text-slate-600 mb-0.5" />
                  <span>Rotate R</span>
                </button>
              </div>

              {/* Canvas Background Color */}
              <div className="flex items-center justify-between pt-1 text-xs font-semibold text-slate-600 border-t border-slate-200/60">
                <span>Background:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBgColor('#ffffff')}
                    className={`px-3 py-1 rounded-full border text-xs font-semibold transition-all ${
                      bgColor === '#ffffff'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    White
                  </button>
                  <button
                    type="button"
                    onClick={() => setBgColor('#f8fafc')}
                    className={`px-3 py-1 rounded-full border text-xs font-semibold transition-all ${
                      bgColor === '#f8fafc'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Light Grey
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Hidden Native Device Inputs */}
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleNativeFileSelect}
          className="hidden"
        />
        <input
          ref={nativeFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleNativeFileSelect}
          className="hidden"
        />

        {/* Bottom Action Buttons */}
        {!capturedImage ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={takeLivePhoto}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-blue-600 hover:bg-blue-700 py-3.5 px-4 text-xs sm:text-sm font-bold text-white transition-all shadow-lg shadow-blue-500/20 active:scale-95 cursor-pointer ring-2 ring-blue-500/30"
            >
              <Camera className="h-5 w-5" />
              <span>Snap Photo Now</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setFacingMode('user');
                  startLiveCamera('user');
                }}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center cursor-pointer transition-all active:scale-95 ${
                  facingMode === 'user' && isVideoPlaying
                    ? 'border-blue-500 bg-blue-50/80 text-blue-700 font-bold shadow-xs'
                    : 'border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 font-semibold'
                }`}
              >
                <UserCheck className="h-5 w-5 text-indigo-600" />
                <span className="text-xs">Webcam</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFacingMode('environment');
                  startLiveCamera('environment');
                }}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center cursor-pointer transition-all active:scale-95 ${
                  facingMode === 'environment' && isVideoPlaying
                    ? 'border-blue-500 bg-blue-50/80 text-blue-700 font-bold shadow-xs'
                    : 'border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 font-semibold'
                }`}
              >
                <Camera className="h-5 w-5 text-blue-600" />
                <span className="text-xs">Rear Cam</span>
              </button>

              <button
                type="button"
                onClick={() => nativeFileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 font-semibold p-3 text-center cursor-pointer transition-all active:scale-95"
              >
                <ImageIcon className="h-5 w-5 text-emerald-600" />
                <span className="text-xs">Choose File</span>
              </button>
            </div>
          </div>
        ) : (
          /* Adjustment Phase Action Buttons */
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleRetake}
              disabled={isUploading}
              className="flex-1 flex items-center justify-center gap-2 rounded-full border border-slate-300 bg-slate-50 hover:bg-slate-100 py-3 px-4 text-xs sm:text-sm font-semibold text-slate-700 disabled:opacity-50 transition-all active:scale-95 cursor-pointer shadow-xs"
            >
              <RefreshCw className="h-4 w-4 text-slate-600" />
              <span>Retake</span>
            </button>

            <button
              type="button"
              onClick={handleConfirmAndUpload}
              disabled={isUploading || !isAdjustImageReady}
              className="flex-1 flex items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 py-3 px-4 text-xs sm:text-sm font-bold text-white disabled:opacity-50 transition-all shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer ring-2 ring-emerald-500/30"
            >
              {isUploading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                </span>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  <span>Save & Use Image</span>
                </>
              )}
            </button>
          </div>
        )}

      </div>
    </div>,
    document.body
  );
}
