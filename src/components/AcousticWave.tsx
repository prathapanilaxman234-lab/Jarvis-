import { JarvisState } from '../types/jarvis';

interface AcousticWaveProps {
  state: JarvisState;
  pulseTick: number;
}

const BARS = [
  0.32, 0.54, 0.4, 0.72, 0.88, 0.45, 0.62, 0.94, 0.5, 0.78,
  0.36, 0.85, 0.64, 0.42, 0.92, 0.58, 0.74, 0.48, 0.82, 0.35,
  0.66, 0.9, 0.52, 0.4,
];

export function AcousticWave({ state, pulseTick }: AcousticWaveProps) {
  const animClass =
    state === 'speaking'
      ? 'hud-eq-bar hud-eq-speaking'
      : state === 'listening'
      ? 'hud-eq-bar hud-eq-listening'
      : state === 'thinking'
      ? 'hud-eq-bar hud-eq-thinking'
      : 'hud-eq-bar';

  return (
    <div className="flex items-end justify-between gap-[3px] h-7 w-full" aria-hidden="true">
      {BARS.map((weight, idx) => {
        const active = state !== 'sleeping';
        const dynamic =
          state === 'speaking' && (idx + pulseTick) % 3 === 0 ? 1 : weight;
        const barHeight = active ? Math.max(5, Math.round(dynamic * 26)) : Math.max(3, Math.round(weight * 10));
        const isCrimson = idx % 3 !== 2;

        return (
          <div
            key={idx}
            className="flex-1 h-full flex flex-col justify-end bg-white/[0.04]"
          >
            <div
              className={`${animClass} w-full`}
              style={{
                height: `${barHeight}px`,
                backgroundColor: isCrimson ? '#ff2a42' : '#d4d4d8',
                opacity: active ? 0.9 : 0.38,
                animationDelay: `${idx * 35}ms`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
