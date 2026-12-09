import { useEffect, useRef, useState } from 'react';
import { FastForward, Volume2, VolumeX } from 'lucide-react';

export const STARTUP_VIDEO_SRC =
  '/assets/aistudio/gemini_generated_video_82dcac39_02a50e3a.mp4';

export const BACKGROUND_IMAGE_SRC =
  '/assets/aistudio/Screenshot_20261209-224210_Google_22e68cff.png';

interface JarvisStartupOverlayProps {
  startWithAudio?: boolean;
  onComplete: () => void;
}

export function JarvisStartupOverlay({
  startWithAudio = true,
  onComplete,
}: JarvisStartupOverlayProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(false);
  const [muted, setMuted] = useState(!startWithAudio);
  const [phaseSecure, setPhaseSecure] = useState(false);
  const [exiting, setExiting] = useState(false);

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 320);
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = 0;
    video.muted = !startWithAudio;

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (!videoRef.current) return;
        videoRef.current.muted = true;
        setMuted(true);
        void videoRef.current.play().catch(() => {
          finishIntro();
        });
      });
    }

    const fallbackTimer = window.setTimeout(() => {
      finishIntro();
    }, 11500);

    return () => {
      window.clearTimeout(fallbackTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startWithAudio]);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted && video.paused) {
      void video.play().catch(() => {});
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!phaseSecure && video.currentTime >= 6.8) {
      setPhaseSecure(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="JARVIS startup sequence"
      className={`fixed inset-0 z-50 bg-[#020204] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Iron Man Workshop Fullscreen Background behind the Holographic HUD Video */}
      <img
        src={BACKGROUND_IMAGE_SRC}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-[1.02]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020204]/75 via-[#020204]/45 to-[#020204]/85"
      />

      {/* Top minimal controls */}
      <div className="absolute top-0 inset-x-0 z-10 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em]">
          <span
            className={`w-2 h-2 rounded-full ${
              phaseSecure ? 'bg-emerald-400' : 'bg-[#ff2a42] animate-pulse'
            }`}
            aria-hidden="true"
          />
          <span className={phaseSecure ? 'text-emerald-400' : 'text-zinc-200'}>
            {phaseSecure ? 'SYSTEM OPTIMIZED // SECURE' : 'INITIALIZING JARVIS'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono uppercase tracking-wider text-zinc-200 hover:text-white bg-black/70 border border-white/20 hover:border-white/45 rounded transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
            <span>{muted ? 'Unmute' : 'Sound'}</span>
          </button>

          <button
            type="button"
            onClick={finishIntro}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ef233c]/90 hover:bg-[#ff2a42] rounded transition-colors cursor-pointer"
          >
            <span>Skip</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Holographic HUD Video projected directly over the Iron Man background via mix-blend-screen */}
      <div className="relative z-10 w-full max-w-6xl px-2 sm:px-6 flex items-center justify-center">
        <div
          className={`relative w-full aspect-video rounded overflow-hidden border transition-colors duration-500 ${
            phaseSecure
              ? 'border-emerald-500/50 shadow-[0_0_50px_rgba(16,185,129,0.2)]'
              : 'border-[#ff2a42]/45 shadow-[0_0_50px_rgba(239,35,60,0.22)]'
          } bg-black/30`}
        >
          <video
            ref={videoRef}
            src={STARTUP_VIDEO_SRC}
            autoPlay
            muted={muted}
            playsInline
            preload="auto"
            onTimeUpdate={handleTimeUpdate}
            onEnded={finishIntro}
            onError={finishIntro}
            className="w-full h-full object-contain mix-blend-screen"
          />
        </div>
      </div>
    </div>
  );
}
