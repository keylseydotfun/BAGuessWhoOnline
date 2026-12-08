import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { Character } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';
import { getAltTypeDisplayName, getCharDisplayName } from '../utils/autoEliminate';

interface ImageLightboxProps {
  open: boolean;
  character: Character | null;
  schoolLogo: string;
  onClose: () => void;
}

type BgMode = 'school' | 'dark' | 'light';

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  open,
  character,
  schoolLogo,
  onClose,
}) => {
  const { lang, t } = useLanguage();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [bgMode, setBgMode] = useState<BgMode>('school');
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    startDist: 0,
    startZoom: 1,
    startMidX: 0,
    startMidY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  zoomRef.current = zoom;
  panRef.current = pan;

  const clampPan = useCallback((x: number, y: number, targetZoom: number) => {
    if (targetZoom <= 1.01) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const w = stage ? stage.clientWidth : 640;
    const h = stage ? stage.clientHeight : 640;
    const maxX = Math.max(0, (w * (targetZoom - 1)) / 2 + 80);
    const maxY = Math.max(0, (h * (targetZoom - 1)) / 2 + 80);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }, []);

  const applyZoom = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const nextZoom = clampZoom(nextZoomRaw);
      const prevZoom = zoomRef.current;
      if (nextZoom <= 1) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const stage = stageRef.current;
      if (stage && clientX !== undefined && clientY !== undefined && prevZoom !== nextZoom) {
        const rect = stage.getBoundingClientRect();
        const cx = clientX - (rect.left + rect.width / 2);
        const cy = clientY - (rect.top + rect.height / 2);
        const ratio = nextZoom / prevZoom;
        const nextPanX = cx - (cx - panRef.current.x) * ratio;
        const nextPanY = cy - (cy - panRef.current.y) * ratio;
        setZoom(nextZoom);
        setPan(clampPan(nextPanX, nextPanY, nextZoom));
      } else {
        setZoom(nextZoom);
        setPan((prev) => clampPan(prev.x, prev.y, nextZoom));
      }
    },
    [clampPan]
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Reset view when opening or changing character
  useEffect(() => {
    if (open) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setIsDragging(false);
    }
  }, [open, character?.id]);

  // Lock page scroll behind lightbox
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Capture keyboard shortcuts (Escape, zoom, and swallow Ctrl+Z behind overlay)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyZoom(zoomRef.current + 0.35);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        applyZoom(zoomRef.current - 0.35);
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [applyZoom, onClose, open, resetView]);

  // Non-passive wheel zoom on stage
  useEffect(() => {
    const stage = stageRef.current;
    if (!open || !stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0022;
      const factor = Math.exp(delta);
      applyZoom(zoomRef.current * factor, e.clientX, e.clientY);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [applyZoom, open]);

  // Global mouse drag listeners for pan
  useEffect(() => {
    if (!open) return;
    const onMouseMove = (e: MouseEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPan(
        clampPan(
          dragRef.current.origPanX + dx,
          dragRef.current.origPanY + dy,
          zoomRef.current
        )
      );
    };
    const onMouseUp = () => {
      if (dragRef.current.active) {
        dragRef.current.active = false;
        setIsDragging(false);
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [clampPan, open]);

  if (!open || !character) return null;

  const theme = getSchoolTheme(character.school);
  const displayName = getCharDisplayName(character, lang);
  const schoolName = lang === 'ja' ? character.school_jp : theme.label;
  const altTypeLabel = getAltTypeDisplayName(character, lang);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || zoomRef.current <= 1) return;
    e.preventDefault();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panRef.current.x,
      origPanY: panRef.current.y,
    };
    setIsDragging(true);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoomRef.current > 1.05) {
      resetView();
    } else {
      applyZoom(2, e.clientX, e.clientY);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      dragRef.current.active = false;
      setIsDragging(false);
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      pinchRef.current = {
        active: true,
        startDist: dist,
        startZoom: zoomRef.current,
        startMidX: (t0.clientX + t1.clientX) / 2,
        startMidY: (t0.clientY + t1.clientY) / 2,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
      };
    } else if (e.touches.length === 1 && zoomRef.current > 1) {
      pinchRef.current.active = false;
      dragRef.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origPanX: panRef.current.x,
        origPanY: panRef.current.y,
      };
      setIsDragging(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current.active) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;
      const nextZoom = clampZoom(
        pinchRef.current.startZoom * (dist / pinchRef.current.startDist)
      );
      if (nextZoom <= 1) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const stage = stageRef.current;
      const rect = stage?.getBoundingClientRect();
      const cx = rect ? pinchRef.current.startMidX - (rect.left + rect.width / 2) : 0;
      const cy = rect ? pinchRef.current.startMidY - (rect.top + rect.height / 2) : 0;
      const ratio = nextZoom / pinchRef.current.startZoom;
      const dx = midX - pinchRef.current.startMidX;
      const dy = midY - pinchRef.current.startMidY;
      const nextPanX = cx - (cx - pinchRef.current.startPanX) * ratio + dx;
      const nextPanY = cy - (cy - pinchRef.current.startPanY) * ratio + dy;
      setZoom(nextZoom);
      setPan(clampPan(nextPanX, nextPanY, nextZoom));
    } else if (e.touches.length === 1 && dragRef.current.active) {
      const dx = e.touches[0].clientX - dragRef.current.startX;
      const dy = e.touches[0].clientY - dragRef.current.startY;
      setPan(
        clampPan(
          dragRef.current.origPanX + dx,
          dragRef.current.origPanY + dy,
          zoomRef.current
        )
      );
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchRef.current.active = false;
    }
    if (e.touches.length === 1 && zoomRef.current > 1) {
      dragRef.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origPanX: panRef.current.x,
        origPanY: panRef.current.y,
      };
      setIsDragging(true);
    } else if (e.touches.length === 0) {
      dragRef.current.active = false;
      setIsDragging(false);
    }
  };

  const stageStyle: React.CSSProperties | undefined =
    bgMode === 'school' ? { background: theme.gradient } : undefined;

  return createPortal(
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={displayName}
      onClick={onClose}
    >
      <div className="lightbox-shell" onClick={(e) => e.stopPropagation()}>
        <header className="lightbox-header">
          <div className="lightbox-title-meta">
            <div className="lightbox-title-row">
              <h2>{displayName}</h2>
              {character.is_alt && (
                <span className="status-badge badge-alt">{altTypeLabel || t('tagAlt')}</span>
              )}
            </div>
            <span className="preview-school-pill" style={{ background: theme.badgeBg }}>
              <img src={assetUrl(schoolLogo)} alt="" className="preview-pill-logo" />
              {schoolName}
            </span>
          </div>

          <div className="lightbox-header-right">
            <div className="lightbox-bg-switch" role="group">
              {(
                [
                  ['school', t('lightboxBgSchool')],
                  ['dark', t('lightboxBgDark')],
                  ['light', t('lightboxBgLight')],
                ] as Array<[BgMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={bgMode === mode ? 'is-active' : ''}
                  onClick={() => setBgMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn-cartoon-close is-light-on-dark"
              onClick={onClose}
              aria-label={t('close')}
              title={t('close')}
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div
          ref={stageRef}
          className={`lightbox-stage bg-${bgMode} ${zoom > 1 ? 'can-pan' : ''} ${isDragging ? 'is-dragging' : ''}`}
          style={stageStyle}
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          {bgMode === 'school' && (
            <>
              <div className="ba-card-pattern" style={{ backgroundImage: theme.pattern }} />
              <img
                src={assetUrl(schoolLogo)}
                alt=""
                aria-hidden="true"
                className="lightbox-school-watermark"
              />
            </>
          )}

          <img
            src={assetUrl(character.sprite)}
            alt={displayName}
            className="lightbox-sprite"
            draggable={false}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          />
        </div>

        <footer className="lightbox-controls">
          <div className="lightbox-zoom-group">
            <button
              type="button"
              className="btn-game btn-game-white btn-sm"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => applyZoom(zoom - 0.35)}
              title={t('lightboxZoomOut')}
              aria-label={t('lightboxZoomOut')}
            >
              <ZoomOut size={15} />
            </button>

            <span className="lightbox-zoom-pct tabular">{Math.round(zoom * 100)}%</span>

            <button
              type="button"
              className="btn-game btn-game-white btn-sm"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => applyZoom(zoom + 0.35)}
              title={t('lightboxZoomIn')}
              aria-label={t('lightboxZoomIn')}
            >
              <ZoomIn size={15} />
            </button>

            <button
              type="button"
              className="btn-game btn-game-yellow btn-sm"
              disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
              onClick={resetView}
            >
              <RotateCcw size={13} />
              <span>{t('lightboxResetZoom')} (100%)</span>
            </button>
          </div>

          <span className="lightbox-hint">{t('lightboxHint')}</span>
        </footer>
      </div>
    </div>,
    document.body
  );
};
