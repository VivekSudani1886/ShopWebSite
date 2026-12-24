'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut, RotateCw, RotateCcw, Maximize2, Minimize2, Check, Loader2, Move, AlertCircle, RefreshCw } from 'lucide-react';

interface ImageAdjustModalProps {
  isOpen: boolean;
  imageSrc: string;
  onClose: () => void;
  onSave: (adjustedDataUrl: string) => void;
}

export default function ImageAdjustModal({
  isOpen,
  imageSrc,
  onClose,
  onSave,
}: ImageAdjustModalProps) {
  const [mounted, setMounted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageObjRef = useRef<HTMLImageElement | null>(null);

  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0); // in degrees: 0, 90, 180, 270
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [bgColor, setBgColor] = useState<'#ffffff' | '#f8fafc'>('#ffffff');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dragging state
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setMounted(true);
  }, []);

  const fitToContain = (img: HTMLImageElement = imageObjRef.current!) => {
    if (!img) return;
    const canvasSize = 800;
    const maxDim = Math.max(img.width, img.height);
    const initialScale = (canvasSize * 0.9) / maxDim;
    setScale(initialScale);
    setPosition({ x: 0, y: 0 });
  };

  const fitToCover = (img: HTMLImageElement = imageObjRef.current!) => {
    if (!img) return;
    const canvasSize = 800;
    const minDim = Math.min(img.width, img.height);
    const coverScale = canvasSize / minDim;
    setScale(coverScale);
    setPosition({ x: 0, y: 0 });
  };

  // Load and initialize image
  useEffect(() => {
    if (!isOpen || !imageSrc) return;

    setIsLoading(true);
    setError(null);
    setScale(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      imageObjRef.current = img;
      setIsLoading(false);
      fitToContain(img);
    };

    img.onerror = () => {
      setIsLoading(false);
      setError('Unable to load image for editing. If using an external URL, the server may block cross-origin editing.');
    };

    img.src = imageSrc;
  }, [isOpen, imageSrc]);

  // Redraw canvas whenever scale, rotation, position, or bgColor changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageObjRef.current;
    if (!canvas || !img || isLoading) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 800;
    canvas.width = size;
    canvas.height = size;

    // Fill background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    // Center point
    ctx.translate(size / 2 + position.x, size / 2 + position.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);

    // Draw image centered
    ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
    ctx.restore();
  }, [scale, rotation, position, bgColor, isLoading]);

  // Pointer drag handlers for panning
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

  // Touch drag handlers for mobile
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

  const handleTouchEnd = () => {
    isDraggingRef.current = false;
  };

  const handleRotateLeft = () => setRotation((prev) => (prev - 90 + 360) % 360);
  const handleRotateRight = () => setRotation((prev) => (prev + 90) % 360);

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsSaving(true);
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

      // Upload to server / cloudinary
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl }),
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Failed to upload adjusted image');
      }

      onSave(data.url);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save adjusted image.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-200 font-sans">
      <div className="relative w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 border border-slate-100 flex flex-col max-h-[95vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Adjust & Fit Product Image</h3>
            <p className="text-xs text-slate-500">Ensure the full product fits cleanly without missing parts</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* 1:1 Square Canvas Interactive Viewport */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs font-semibold text-slate-500 px-1">
            <span>Product Card 1:1 Preview (Drag to Move)</span>
            <span className="text-blue-600 font-bold">{Math.round(scale * 100)}% Size</span>
          </div>

          <div
            className="relative aspect-square w-full max-w-sm mx-auto overflow-hidden rounded-2xl border-2 border-dashed border-blue-400/80 bg-slate-100 flex items-center justify-center shadow-inner cursor-grab active:cursor-grabbing select-none"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {isLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                <span className="text-xs font-medium">Loading image...</span>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="w-full h-full object-contain pointer-events-none rounded-xl"
              />
            )}

            {/* Hint Badge */}
            <div className="absolute bottom-2.5 right-2.5 bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 pointer-events-none">
              <Move className="h-3 w-3" />
              <span>Drag to center</span>
            </div>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="space-y-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
          {/* Zoom Slider */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1"><ZoomIn className="h-3.5 w-3.5 text-blue-600" /> Adjust Dimensions / Size</span>
              <button
                type="button"
                onClick={() => fitToContain()}
                className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer underline"
              >
                Reset Size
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

          {/* Quick Fit & Rotation Buttons */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() => fitToContain()}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
              title="Show Full Product without Cropping"
            >
              <Minimize2 className="h-4 w-4 text-blue-600 mb-0.5" />
              <span>Fit Product</span>
            </button>

            <button
              type="button"
              onClick={() => fitToCover()}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
              title="Fill Entire Square Card"
            >
              <Maximize2 className="h-4 w-4 text-slate-600 mb-0.5" />
              <span>Fill Card</span>
            </button>

            <button
              type="button"
              onClick={handleRotateLeft}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
              title="Rotate 90° Left"
            >
              <RotateCcw className="h-4 w-4 text-slate-600 mb-0.5" />
              <span>Rotate L</span>
            </button>

            <button
              type="button"
              onClick={handleRotateRight}
              className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all text-xs font-semibold active:scale-95 cursor-pointer shadow-2xs"
              title="Rotate 90° Right"
            >
              <RotateCw className="h-4 w-4 text-slate-600 mb-0.5" />
              <span>Rotate R</span>
            </button>
          </div>

          {/* Background Canvas Color */}
          <div className="flex items-center justify-between pt-1 text-xs font-semibold text-slate-600 border-t border-slate-200/60">
            <span>Canvas Background:</span>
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

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className="flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 transition-all shadow-md active:scale-95 cursor-pointer ring-2 ring-blue-500/20"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving Adjustments...</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                <span>Apply & Save Image</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
