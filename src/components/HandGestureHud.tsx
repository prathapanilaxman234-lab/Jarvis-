import { RefObject } from 'react';
import { AirCursorState, PinchRipple } from '../hooks/useHandGestures';

interface HandGestureHudProps {
  enabled: boolean;
  cursor: AirCursorState;
  pinchRipple: PinchRipple | null;
  videoRef: RefObject<HTMLVideoElement | null>;
}

export function HandGestureHud({
  enabled,
  cursor,
  pinchRipple,
  videoRef,
}: HandGestureHudProps) {
  if (!enabled) return null;

  return (
    <>
      {/* Hidden offscreen video feed capturing frames locally after camera permission */}
      <video
        ref={videoRef}
        playsInline
        muted
        aria-hidden="true"
        data-gesture-ignore="true"
        className="pointer-events-none fixed -left-[9999px] top-0 w-px h-px opacity-0"
      />

      {/* Full-Viewport Stark Air Cursor Layer (no camera preview box) */}
      <div
        aria-hidden="true"
        data-gesture-ignore="true"
        className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
      >
        {cursor.visible && (
          <div
            data-gesture-ignore="true"
            style={{
              transform: `translate3d(${cursor.x}px, ${cursor.y}px, 0)`,
            }}
            className="fixed top-0 left-0 -ml-5 -mt-5 will-change-transform"
          >
            {/* Outer Tactical Reticle Ring */}
            <div
              className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-transform duration-100 ${
                cursor.pinching
                  ? 'scale-75 border-emerald-400 bg-emerald-400/20 shadow-[0_0_20px_rgba(16,185,129,0.7)]'
                  : cursor.hoverLabel
                  ? 'scale-110 border-[#ff2a42] bg-[#ff2a42]/15 shadow-[0_0_20px_rgba(255,42,66,0.65)]'
                  : 'border-white/75 bg-white/5 shadow-[0_0_12px_rgba(255,255,255,0.3)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  cursor.pinching ? 'bg-emerald-300' : 'bg-[#ff2a42]'
                }`}
              />
            </div>

            {/* Target Label Chip */}
            {cursor.hoverLabel && (
              <div className="absolute left-11 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-black/85 border border-[#ff2a42]/70 text-[10px] font-mono uppercase tracking-wider text-white whitespace-nowrap">
                {cursor.hoverLabel}
              </div>
            )}
          </div>
        )}

        {/* Expanding Pinch Click Pulse */}
        {pinchRipple && (
          <div
            key={pinchRipple.id}
            data-gesture-ignore="true"
            style={{
              transform: `translate3d(${pinchRipple.x}px, ${pinchRipple.y}px, 0)`,
            }}
            className="fixed top-0 left-0 -ml-6 -mt-6 w-12 h-12 rounded-full border-2 border-emerald-400 animate-ping"
          />
        )}
      </div>
    </>
  );
}
