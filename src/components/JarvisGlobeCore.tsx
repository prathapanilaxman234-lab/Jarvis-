import { memo, useEffect, useRef, useState } from 'react';
import { JarvisState, STATE_META } from '../types/jarvis';
import { BACKGROUND_IMAGE_SRC, STARTUP_VIDEO_SRC } from './JarvisStartupOverlay';

interface JarvisGlobeCoreProps {
  state: JarvisState;
  booted: boolean;
  activeStepTag: string | null;
  speechPulse: number;
  onInteract: () => void;
}

function formatClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function HudClockTag({ activeStepTag }: { activeStepTag: string | null }) {
  const [clock, setClock] = useState<string>(() => formatClock());

  useEffect(() => {
    if (activeStepTag) return;
    const id = window.setInterval(() => setClock(formatClock()), 1000);
    return () => window.clearInterval(id);
  }, [activeStepTag]);

  return (
    <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-200 tabular-nums">
      {activeStepTag ?? clock}
    </span>
  );
}

export const JarvisGlobeCore = memo(function JarvisGlobeCore({
  state,
  booted,
  activeStepTag,
  speechPulse,
  onInteract,
}: JarvisGlobeCoreProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { label } = STATE_META[state];
  const isActive = state !== 'sleeping';

  // Only run the animated HUD video AFTER JARVIS has started via wake word
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !booted) return;
    video.playbackRate =
      state === 'thinking' ? 1.25 : state === 'speaking' ? 1.15 : isActive ? 1.0 : 0.7;
    if (video.paused) {
      void video.play().catch(() => {});
    }
  }, [booted, state, isActive]);

  const ariaAction = !booted
    ? 'Say Hey Jarvis to start'
    : state === 'sleeping'
    ? 'Wake JARVIS'
    : state === 'speaking'
    ? 'Stop speaking and listen'
    : 'JARVIS is active';

  const frameBorderClass =
    state === 'listening'
      ? 'border-[#ff2a42]/80 shadow-[0_0_32px_rgba(255,42,66,0.25)]'
      : state === 'thinking'
      ? 'border-amber-400/75 shadow-[0_0_28px_rgba(245,158,11,0.2)]'
      : state === 'speaking'
      ? 'border-white/60 shadow-[0_0_32px_rgba(255,255,255,0.2)]'
      : booted
      ? 'border-emerald-500/50 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
      : 'border-white/15';

  return (
    <button
      type="button"
      onClick={onInteract}
      aria-label={`${ariaAction} (${label})`}
      data-pulse={speechPulse}
      className={`group relative w-full max-w-[680px] aspect-video rounded overflow-hidden border bg-[#020204] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff2a42] cursor-pointer active:scale-[0.995] ${frameBorderClass}`}
    >
      {/* Iron Man Background Photo (always visible behind the video) */}
      <img
        src={BACKGROUND_IMAGE_SRC}
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full object-cover object-top transition-all duration-700 ${
          booted ? 'opacity-65 scale-[1.03]' : 'opacity-85 scale-100'
        }`}
      />

      {/* Subtle dark atmospheric scrim so HUD overlays stay crisp */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          booted
            ? 'bg-gradient-to-t from-[#020204]/80 via-[#020204]/35 to-[#020204]/45'
            : 'bg-gradient-to-t from-[#020204]/85 via-[#020204]/25 to-[#020204]/40'
        }`}
      />

      {/* Live Holographic HUD Video blended over Iron Man ONLY after JARVIS starts */}
      {booted && (
        <video
          ref={videoRef}
          src={STARTUP_VIDEO_SRC}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="relative z-10 w-full h-full object-contain mix-blend-screen"
        />
      )}

      {/* Precision HUD Corner Reticles */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute z-20 top-2 left-2 w-2.5 h-2.5 border-t border-l border-white/55"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute z-20 top-2 right-2 w-2.5 h-2.5 border-t border-r border-white/55"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute z-20 bottom-2 left-2 w-2.5 h-2.5 border-b border-l border-white/55"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute z-20 bottom-2 right-2 w-2.5 h-2.5 border-b border-r border-white/55"
      />

      {/* Bottom Live State & Clock / Step HUD Bar */}
      <div className="pointer-events-none absolute z-20 bottom-2.5 inset-x-3.5 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black/75 border border-white/15">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              !booted
                ? 'bg-[#ff2a42] animate-pulse'
                : state === 'listening'
                ? 'bg-[#ff2a42] animate-pulse'
                : state === 'thinking'
                ? 'bg-amber-400 animate-pulse'
                : state === 'speaking'
                ? 'bg-white animate-pulse'
                : 'bg-emerald-400'
            }`}
            aria-hidden="true"
          />
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-100">
            {!booted
              ? 'HEY JARVIS'
              : state === 'sleeping'
              ? 'SECURE'
              : label}
          </span>
        </div>

        <div className="px-2.5 py-1 rounded bg-black/75 border border-white/15">
          <HudClockTag activeStepTag={activeStepTag} />
        </div>
      </div>
    </button>
  );
});
