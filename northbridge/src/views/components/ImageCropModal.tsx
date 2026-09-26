import React, { useState, useEffect, useRef, useCallback } from 'react';

interface ImageCropModalProps {
  isOpen: boolean;
  file: File | null;
  onClose: () => void;
  onCropConfirmed: (croppedFile: File, previewUrl: string) => Promise<void> | void;
  isUploading?: boolean;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  file,
  onClose,
  onCropConfirmed,
  isUploading = false,
}) => {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ mouseX: number; mouseY: number; initialPanX: number; initialPanY: number }>({
    mouseX: 0,
    mouseY: 0,
    initialPanX: 0,
    initialPanY: 0,
  });

  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Load selected file into object URL
  useEffect(() => {
    if (!isOpen || !file) {
      setImageSrc(null);
      setNaturalSize(null);
      setZoom(1.0);
      setPan({ x: 0, y: 0 });
      return;
    }

    const url = URL.createObjectURL(file);
    setImageSrc(url);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = url;
    if (img.complete && img.naturalWidth) {
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
    }

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isOpen, file]);

  // Compute base cover scale (so 16:9 frame is completely filled with image)
  const getBaseScale = useCallback((viewportW: number, viewportH: number, naturalW: number, naturalH: number) => {
    return Math.max(viewportW / naturalW, viewportH / naturalH);
  }, []);

  // Compute pan limits
  const getPanBounds = useCallback((viewportW: number, viewportH: number, naturalW: number, naturalH: number, currentZoom: number) => {
    const baseScale = getBaseScale(viewportW, viewportH, naturalW, naturalH);
    const displayedW = naturalW * baseScale * currentZoom;
    const displayedH = naturalH * baseScale * currentZoom;

    const minX = viewportW - displayedW;
    const maxX = 0;
    const minY = viewportH - displayedH;
    const maxY = 0;

    return { minX, maxX, minY, maxY, displayedW, displayedH, baseScale };
  }, [getBaseScale]);

  // Center the image upon initial load or when natural size resolves
  useEffect(() => {
    if (!naturalSize || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const bounds = getPanBounds(rect.width, rect.height, naturalSize.width, naturalSize.height, 1.0);

    setZoom(1.0);
    setPan({
      x: (bounds.minX + bounds.maxX) / 2,
      y: (bounds.minY + bounds.maxY) / 2,
    });
  }, [naturalSize, getPanBounds]);

  // Handle zoom changes while keeping center pinned
  const handleZoomChange = (newZoom: number) => {
    if (!naturalSize || !viewportRef.current) return;
    const clampedZoom = Math.max(1.0, Math.min(4.0, newZoom));
    const rect = viewportRef.current.getBoundingClientRect();

    const oldBounds = getPanBounds(rect.width, rect.height, naturalSize.width, naturalSize.height, zoom);
    const newBounds = getPanBounds(rect.width, rect.height, naturalSize.width, naturalSize.height, clampedZoom);

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const scaleRatio = newBounds.displayedW / oldBounds.displayedW;

    const unconstrainedX = centerX - (centerX - pan.x) * scaleRatio;
    const unconstrainedY = centerY - (centerY - pan.y) * scaleRatio;

    setZoom(clampedZoom);
    setPan({
      x: Math.min(newBounds.maxX, Math.max(newBounds.minX, unconstrainedX)),
      y: Math.min(newBounds.maxY, Math.max(newBounds.minY, unconstrainedY)),
    });
  };

  // Pointer down (start pan drag)
  const handlePointerDown = (e: React.PointerEvent) => {
    if (isUploading) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    setDragStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      initialPanX: pan.x,
      initialPanY: pan.y,
    });
  };

  // Pointer move (dragging)
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !naturalSize || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const bounds = getPanBounds(rect.width, rect.height, naturalSize.width, naturalSize.height, zoom);

    const deltaX = e.clientX - dragStart.mouseX;
    const deltaY = e.clientY - dragStart.mouseY;

    setPan({
      x: Math.min(bounds.maxX, Math.max(bounds.minX, dragStart.initialPanX + deltaX)),
      y: Math.min(bounds.maxY, Math.max(bounds.minY, dragStart.initialPanY + deltaY)),
    });
  };

  // Pointer up / end
  const handlePointerUp = (e: React.PointerEvent) => {
    if (isDragging) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture was already released
      }
      setIsDragging(false);
    }
  };

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (isUploading) return;
    const zoomDelta = e.deltaY < 0 ? 0.1 : -0.1;
    handleZoomChange(zoom + zoomDelta);
  };

  // Reset to original fit & center
  const handleResetFit = () => {
    if (!naturalSize || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const bounds = getPanBounds(rect.width, rect.height, naturalSize.width, naturalSize.height, 1.0);

    setZoom(1.0);
    setPan({
      x: (bounds.minX + bounds.maxX) / 2,
      y: (bounds.minY + bounds.maxY) / 2,
    });
  };

  // Perform canvas crop and trigger upload
  const handleCropAndApply = async () => {
    if (!naturalSize || !imgRef.current || !viewportRef.current || !file) return;

    const rect = viewportRef.current.getBoundingClientRect();
    const bounds = getPanBounds(rect.width, rect.height, naturalSize.width, naturalSize.height, zoom);

    const effectiveScale = bounds.baseScale * zoom;
    const cropScale = 1 / effectiveScale;

    const sourceX = Math.max(0, -pan.x * cropScale);
    const sourceY = Math.max(0, -pan.y * cropScale);
    const sourceW = Math.min(naturalSize.width - sourceX, rect.width * cropScale);
    const sourceH = Math.min(naturalSize.height - sourceY, rect.height * cropScale);

    // Target 16:9 output dimensions (max 1920 width, min 1280 or source pixels)
    const targetW = Math.min(1920, Math.max(1280, Math.round(sourceW)));
    const targetH = Math.round(targetW * (9 / 16));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      imgRef.current,
      sourceX,
      sourceY,
      sourceW,
      sourceH,
      0,
      0,
      targetW,
      targetH
    );

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const cleanName = file.name.replace(/\.[^/.]+$/, '') + '.webp';
        const croppedFile = new File([blob], cleanName, { type: 'image/webp' });
        const localPreviewUrl = URL.createObjectURL(blob);
        await onCropConfirmed(croppedFile, localPreviewUrl);
      },
      'image/webp',
      0.92
    );
  };

  if (!isOpen || !file) return null;

  return (
    <div className="crop-modal-overlay" onClick={isUploading ? undefined : onClose}>
      <div className="crop-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {/* Header */}
        <div className="crop-modal-header">
          <div>
            <span className="crop-eyebrow">IMAGE FRAMING</span>
            <h2 className="crop-title">Crop Product Image (16:9)</h2>
            <p className="crop-subtitle">Drag to position the product. Use the slider or mouse wheel to zoom.</p>
          </div>
          <button
            type="button"
            className="crop-close-btn"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close cropper"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* 16:9 Cropper Viewport */}
        <div className="crop-viewport-wrapper">
          <div
            ref={viewportRef}
            className={`crop-viewport ${isDragging ? 'dragging' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          >
            {imageSrc && (
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Source to crop"
                crossOrigin="anonymous"
                className="crop-source-image"
                draggable={false}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0px) scale(${
                    naturalSize && viewportRef.current
                      ? getBaseScale(
                          viewportRef.current.clientWidth,
                          viewportRef.current.clientHeight,
                          naturalSize.width,
                          naturalSize.height
                        ) * zoom
                      : 1
                  })`,
                  transformOrigin: '0 0',
                }}
              />
            )}

            {/* Rule-of-Thirds Grid Overlay */}
            <div className="crop-grid-overlay">
              <div className="grid-line grid-line-h1" />
              <div className="grid-line grid-line-h2" />
              <div className="grid-line grid-line-v1" />
              <div className="grid-line grid-line-v2" />
              {/* Corner Viewfinder Brackets */}
              <div className="crop-corner corner-tl" />
              <div className="crop-corner corner-tr" />
              <div className="crop-corner corner-bl" />
              <div className="crop-corner corner-br" />
            </div>

            {/* Badge showing 16:9 Aspect Ratio */}
            <div className="crop-ratio-badge">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '5px' }}>
                <rect x="2" y="5" width="20" height="14" rx="2" />
              </svg>
              16:9 Product Ratio
            </div>
          </div>
        </div>

        {/* Controls Toolbar */}
        <div className="crop-controls-bar">
          <div className="crop-zoom-group">
            <button
              type="button"
              className="crop-ctrl-btn"
              onClick={() => handleZoomChange(zoom - 0.2)}
              disabled={zoom <= 1.0 || isUploading}
              title="Zoom out"
              aria-label="Zoom out"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <input
              type="range"
              min="1.0"
              max="3.5"
              step="0.02"
              value={zoom}
              onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
              disabled={isUploading}
              className="crop-zoom-slider"
              aria-label="Zoom slider"
            />

            <button
              type="button"
              className="crop-ctrl-btn"
              onClick={() => handleZoomChange(zoom + 0.2)}
              disabled={zoom >= 3.5 || isUploading}
              title="Zoom in"
              aria-label="Zoom in"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <span className="crop-zoom-label">{Math.round(zoom * 100)}%</span>
          </div>

          <button
            type="button"
            className="crop-btn-reset"
            onClick={handleResetFit}
            disabled={isUploading || zoom === 1.0}
            title="Reset position and zoom"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            Reset Fit
          </button>
        </div>

        {/* Action Buttons */}
        <div className="crop-modal-footer">
          <button
            type="button"
            className="crop-action-cancel"
            onClick={onClose}
            disabled={isUploading}
          >
            Cancel
          </button>

          <button
            type="button"
            className="crop-action-confirm"
            onClick={handleCropAndApply}
            disabled={isUploading || !naturalSize}
          >
            {isUploading ? (
              <>
                <svg className="spin-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="12" />
                </svg>
                Uploading to R2…
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Crop &amp; Upload
              </>
            )}
          </button>
        </div>

        <style>{`
          .crop-modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.82);
            backdrop-filter: blur(8px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            z-index: 10050;
            animation: cropFadeIn 0.18s ease-out;
          }

          @keyframes cropFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }

          .crop-modal-card {
            width: 100%;
            max-width: 680px;
            background: #0B0714;
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 20px;
            padding: 24px;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
            color: #FFFFFF;
            display: flex;
            flex-direction: column;
            gap: 18px;
            box-sizing: border-box;
          }

          .crop-modal-header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
          }

          .crop-eyebrow {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            color: #8ca0ff;
            display: block;
            margin-bottom: 4px;
          }

          .crop-title {
            font-size: 20px;
            font-weight: 700;
            margin: 0 0 4px;
            letter-spacing: -0.01em;
          }

          .crop-subtitle {
            font-size: 13px;
            color: rgba(255, 255, 255, 0.6);
            margin: 0;
          }

          .crop-close-btn {
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.12);
            color: rgba(255, 255, 255, 0.7);
            width: 32px;
            height: 32px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 16px;
            transition: all 0.15s ease;
          }

          .crop-close-btn:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.16);
            color: #FFFFFF;
          }

          .crop-close-btn:disabled {
            opacity: 0.4;
            cursor: not-allowed;
          }

          .crop-viewport-wrapper {
            position: relative;
            width: 100%;
            background: #000000;
            border-radius: 14px;
            border: 1px solid rgba(255, 255, 255, 0.16);
            overflow: hidden;
            box-shadow: inset 0 0 30px rgba(0, 0, 0, 0.6);
          }

          .crop-viewport {
            position: relative;
            width: 100%;
            aspect-ratio: 16 / 9;
            overflow: hidden;
            cursor: grab;
            user-select: none;
            touch-action: none;
          }

          .crop-viewport.dragging {
            cursor: grabbing;
          }

          .crop-source-image {
            position: absolute;
            top: 0;
            left: 0;
            pointer-events: none;
            will-change: transform;
          }

          .crop-grid-overlay {
            position: absolute;
            inset: 0;
            pointer-events: none;
            border: 2px solid rgba(255, 255, 255, 0.45);
            box-sizing: border-box;
          }

          .grid-line {
            position: absolute;
            background: rgba(255, 255, 255, 0.2);
          }

          .grid-line-h1 {
            top: 33.333%;
            left: 0;
            right: 0;
            height: 1px;
            border-top: 1px dashed rgba(255, 255, 255, 0.25);
          }

          .grid-line-h2 {
            top: 66.666%;
            left: 0;
            right: 0;
            height: 1px;
            border-top: 1px dashed rgba(255, 255, 255, 0.25);
          }

          .grid-line-v1 {
            left: 33.333%;
            top: 0;
            bottom: 0;
            width: 1px;
            border-left: 1px dashed rgba(255, 255, 255, 0.25);
          }

          .grid-line-v2 {
            left: 66.666%;
            top: 0;
            bottom: 0;
            width: 1px;
            border-left: 1px dashed rgba(255, 255, 255, 0.25);
          }

          .crop-corner {
            position: absolute;
            width: 16px;
            height: 16px;
            border-color: #FFFFFF;
            border-style: solid;
          }

          .corner-tl {
            top: -2px;
            left: -2px;
            border-width: 3px 0 0 3px;
          }

          .corner-tr {
            top: -2px;
            right: -2px;
            border-width: 3px 3px 0 0;
          }

          .corner-bl {
            bottom: -2px;
            left: -2px;
            border-width: 0 0 3px 3px;
          }

          .corner-br {
            bottom: -2px;
            right: -2px;
            border-width: 0 3px 3px 0;
          }

          .crop-ratio-badge {
            position: absolute;
            bottom: 10px;
            right: 10px;
            background: rgba(10, 10, 15, 0.85);
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: rgba(255, 255, 255, 0.9);
            font-size: 11px;
            font-weight: 600;
            padding: 4px 9px;
            border-radius: 6px;
            display: inline-flex;
            align-items: center;
            pointer-events: none;
            backdrop-filter: blur(4px);
          }

          .crop-controls-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            background: rgba(255, 255, 255, 0.04);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 12px;
            padding: 10px 16px;
          }

          .crop-zoom-group {
            display: flex;
            align-items: center;
            gap: 12px;
            flex: 1;
          }

          .crop-ctrl-btn {
            width: 30px;
            height: 30px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.15);
            background: rgba(255, 255, 255, 0.08);
            color: #FFFFFF;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.15s ease;
            flex-shrink: 0;
          }

          .crop-ctrl-btn:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.18);
          }

          .crop-ctrl-btn:disabled {
            opacity: 0.35;
            cursor: not-allowed;
          }

          .crop-zoom-slider {
            flex: 1;
            max-width: 220px;
            accent-color: #6366f1;
            cursor: pointer;
          }

          .crop-zoom-label {
            font-size: 12px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.7);
            font-family: monospace;
            min-width: 42px;
          }

          .crop-btn-reset {
            display: inline-flex;
            align-items: center;
            background: transparent;
            border: 1px solid rgba(255, 255, 255, 0.16);
            color: rgba(255, 255, 255, 0.85);
            font-size: 12px;
            font-weight: 600;
            padding: 6px 12px;
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.15s ease;
          }

          .crop-btn-reset:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.1);
            color: #FFFFFF;
          }

          .crop-btn-reset:disabled {
            opacity: 0.35;
            cursor: not-allowed;
          }

          .crop-modal-footer {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 12px;
            margin-top: 4px;
          }

          .crop-action-cancel {
            padding: 10px 18px;
            border-radius: 10px;
            border: 1px solid rgba(255, 255, 255, 0.16);
            background: transparent;
            color: rgba(255, 255, 255, 0.75);
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.15s ease;
          }

          .crop-action-cancel:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.08);
            color: #FFFFFF;
          }

          .crop-action-confirm {
            padding: 10px 22px;
            border-radius: 10px;
            border: none;
            background: linear-gradient(135deg, #4f46e5, #7c3aed);
            color: #FFFFFF;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 4px 14px rgba(79, 70, 229, 0.4);
            transition: all 0.15s ease;
          }

          .crop-action-confirm:hover:not(:disabled) {
            background: linear-gradient(135deg, #4338ca, #6d28d9);
            box-shadow: 0 6px 20px rgba(79, 70, 229, 0.55);
          }

          .crop-action-confirm:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }

          .spin-icon {
            animation: spin 1s linear infinite;
          }

          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    </div>
  );
};
