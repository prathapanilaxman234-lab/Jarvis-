import { JarvisState, STATE_META } from '../types/jarvis';

interface AcousticWaveProps {
  state: JarvisState;
  pulseTick: number;
}

const WEIGHTS = [
  0.22, 0.35, 0.52, 0.44, 0.72, 0.6, 0.88, 0.75, 1, 0.84, 0.92, 0.68, 0.78, 0.5, 0.62, 0.38, 0.24,
];

export function AcousticWave({ state, pulseTick }: AcousticWaveProps) {
  const { accentHex } = STATE_META[state];

  return (
    <div
      className="flex items-center justify-center gap-1 h-7 px-3"
      aria-hidden="true"
    >
      {WEIGHTS.map((weight, idx) => {
        const dynamicBoost =
          state === 'speaking'
            ? ((idx + pulseTick) % 3 === 0 ? 1 : 0.72)
            : 1;
        const baseHeightPx = Math.max(4, Math.round(weight * 24 * dynamicBoost));
        const animClass =
          state === 'speaking'
            ? 'jarvis-wave-bar jarvis-wave-speaking'
            : state === 'listening'
            ? 'jarvis-wave-bar jarvis-wave-listening'
            : state === 'thinking'
            ? 'jarvis-wave-bar jarvis-wave-thinking'
            : 'jarvis-wave-bar';

        return (
          <span
            key={idx}
            className={`${animClass} w-[3px] rounded-full`}
            style={{
              height: `${state === 'sleeping' ? 4 : baseHeightPx}px`,
              backgroundColor: accentHex,
              opacity: state === 'sleeping' ? 0.3 : 0.85,
              animationDelay: `${idx * 45}ms`,
            }}
          />
        );
      })}
    </div>
  );
}
