import { JarvisState, STATE_META } from '../types/jarvis';

interface JarvisBotProps {
  state: JarvisState;
  booted: boolean;
  onInteract: () => void;
}

const BAR_X_POSITIONS = [110, 120, 130, 140, 150, 160, 170, 180, 190];
const BAR_DELAYS = ['0s', '0.07s', '0.14s', '0.04s', '0.11s', '0.18s', '0.06s', '0.13s', '0.09s'];

export function JarvisBot({ state, booted, onInteract }: JarvisBotProps) {
  const { accentHex, label } = STATE_META[state];
  const isActive = state !== 'sleeping';

  const eyeClass =
    state === 'sleeping'
      ? 'jarvis-eye jarvis-eye-sleeping'
      : state === 'thinking'
      ? 'jarvis-eye jarvis-eye-thinking'
      : 'jarvis-eye jarvis-eye-awake';

  const barStateClass =
    state === 'speaking'
      ? 'jarvis-bar jarvis-bar-speaking'
      : state === 'thinking'
      ? 'jarvis-bar jarvis-bar-thinking'
      : state === 'listening'
      ? 'jarvis-bar jarvis-bar-listening'
      : 'jarvis-bar';

  const glowOpacity = isActive ? 0.95 : 0.35;

  const ariaAction = !booted
    ? 'Power on JARVIS'
    : state === 'sleeping'
    ? 'Wake JARVIS'
    : state === 'speaking'
    ? 'Stop speaking and listen'
    : 'JARVIS is active';

  return (
    <button
      type="button"
      onClick={onInteract}
      aria-label={`${ariaAction} (current state: ${label})`}
      className="group relative flex items-center justify-center rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 transition-transform duration-200 active:scale-[0.98] cursor-pointer"
    >
      <svg
        viewBox="0 0 360 356"
        className="w-[260px] sm:w-[300px] md:w-[324px] h-auto select-none"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="jarvis-metal-head" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#354a64" />
            <stop offset="48%" stopColor="#1c2a3c" />
            <stop offset="100%" stopColor="#0f1724" />
          </linearGradient>
          <linearGradient id="jarvis-metal-plate" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#26384f" />
            <stop offset="100%" stopColor="#101826" />
          </linearGradient>
          <linearGradient id="jarvis-visor-glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#091322" />
            <stop offset="100%" stopColor="#04080f" />
          </linearGradient>
          <radialGradient id="jarvis-ambient-field" cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor={accentHex} stopOpacity={isActive ? '0.16' : '0.06'} />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
          <filter id="jarvis-optic-glow" x="-45%" y="-45%" width="190%" height="190%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ambient calibration aura */}
        <circle cx="180" cy="176" r="168" fill="url(#jarvis-ambient-field)" />

        {/* Outer rotating mechanical HUD calibration ring */}
        <g className={isActive ? 'jarvis-orbit-slow' : ''}>
          <circle
            cx="180"
            cy="176"
            r="160"
            fill="none"
            stroke={accentHex}
            strokeOpacity={isActive ? '0.26' : '0.12'}
            strokeWidth="1"
            strokeDasharray="18 10 3 10"
          />
          {/* Cardinal calibration ticks */}
          <line x1="180" y1="10" x2="180" y2="22" stroke={accentHex} strokeOpacity="0.45" strokeWidth="1.5" />
          <line x1="180" y1="330" x2="180" y2="342" stroke={accentHex} strokeOpacity="0.45" strokeWidth="1.5" />
          <line x1="14" y1="176" x2="26" y2="176" stroke={accentHex} strokeOpacity="0.45" strokeWidth="1.5" />
          <line x1="334" y1="176" x2="346" y2="176" stroke={accentHex} strokeOpacity="0.45" strokeWidth="1.5" />
        </g>

        {/* Inner counter-rotating optical reticle arc */}
        <g className={state === 'thinking' || state === 'listening' ? 'jarvis-orbit-reverse' : ''}>
          <circle
            cx="180"
            cy="176"
            r="142"
            fill="none"
            stroke={accentHex}
            strokeOpacity={isActive ? '0.2' : '0.09'}
            strokeWidth="1.2"
            strokeDasharray="48 28 12 28"
            className={state === 'listening' || state === 'speaking' ? 'jarvis-halo-active' : ''}
          />
        </g>

        {/* Floating articulated JARVIS robot chassis (centered at x=180) */}
        <g className="jarvis-bot-float" transform="translate(30, 14)">
          {/* Signal emitter antenna */}
          <line
            x1="150"
            y1="26"
            x2="150"
            y2="56"
            stroke={accentHex}
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{ transition: 'stroke 240ms ease' }}
          />
          <rect x="142" y="50" width="16" height="8" rx="3" fill="#1b2b40" stroke="#314864" strokeWidth="1" />
          {isActive && (
            <circle
              cx="150"
              cy="20"
              r="13"
              fill="none"
              stroke={accentHex}
              strokeOpacity="0.35"
              strokeWidth="1"
              className="jarvis-halo-active"
            />
          )}
          <circle
            cx="150"
            cy="20"
            r="6.5"
            fill={accentHex}
            opacity={glowOpacity}
            filter="url(#jarvis-optic-glow)"
            style={{ transition: 'fill 240ms ease, opacity 240ms ease' }}
          />

          {/* Articulated hydraulic neck */}
          <rect x="128" y="198" width="44" height="24" rx="5" fill="#131e2e" stroke="#283c56" strokeWidth="1.2" />
          <line x1="138" y1="201" x2="138" y2="219" stroke="#2f4663" strokeWidth="1.5" />
          <line x1="162" y1="201" x2="162" y2="219" stroke="#2f4663" strokeWidth="1.5" />

          {/* Armored Torso Chassis */}
          <path
            d="M 96 220 L 204 220 Q 226 220 226 244 L 222 276 Q 220 296 198 296 L 102 296 Q 80 296 78 276 L 74 244 Q 74 220 96 220 Z"
            fill="url(#jarvis-metal-plate)"
            stroke={accentHex}
            strokeWidth="2"
            style={{ transition: 'stroke 240ms ease' }}
          />
          {/* Torso armor seam lines */}
          <path d="M 92 232 L 122 248 M 208 232 L 178 248" stroke="#314965" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M 94 282 L 124 270 M 206 282 L 176 270" stroke="#253952" strokeWidth="1.2" strokeLinecap="round" />

          {/* Concentric Arc Core */}
          <circle cx="150" cy="258" r="20" fill="#060c14" stroke="#29405b" strokeWidth="1.5" />
          <circle
            cx="150"
            cy="258"
            r="14"
            fill="none"
            stroke={accentHex}
            strokeOpacity={isActive ? '0.6' : '0.25'}
            strokeWidth="1.4"
            strokeDasharray="6 4"
          />
          <circle
            cx="150"
            cy="258"
            r="8.5"
            fill={accentHex}
            opacity={glowOpacity}
            filter="url(#jarvis-optic-glow)"
            style={{ transition: 'fill 240ms ease, opacity 240ms ease' }}
          />

          {/* Side Servo Ear Pods */}
          <rect
            x="40"
            y="98"
            width="18"
            height="54"
            rx="7"
            fill="#142031"
            stroke={accentHex}
            strokeWidth="2"
            style={{ transition: 'stroke 240ms ease' }}
          />
          <rect x="46" y="110" width="5" height="30" rx="2.5" fill={accentHex} opacity={isActive ? 0.75 : 0.25} />

          <rect
            x="242"
            y="98"
            width="18"
            height="54"
            rx="7"
            fill="#142031"
            stroke={accentHex}
            strokeWidth="2"
            style={{ transition: 'stroke 240ms ease' }}
          />
          <rect x="249" y="110" width="5" height="30" rx="2.5" fill={accentHex} opacity={isActive ? 0.75 : 0.25} />

          {/* Armored Robotic Head Shell */}
          <rect
            x="60"
            y="56"
            width="180"
            height="146"
            rx="38"
            fill="url(#jarvis-metal-head)"
            stroke={accentHex}
            strokeWidth="2.3"
            style={{ transition: 'stroke 240ms ease' }}
          />

          {/* Faceplate brow ridge & panel bolts */}
          <path
            d="M 96 66 L 204 66"
            stroke="#94a3b8"
            strokeOpacity="0.22"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="80" cy="76" r="2.2" fill="#3a5270" />
          <circle cx="220" cy="76" r="2.2" fill="#3a5270" />
          <circle cx="80" cy="182" r="2.2" fill="#3a5270" />
          <circle cx="220" cy="182" r="2.2" fill="#3a5270" />

          {/* Recessed Obsidian Optical Visor */}
          <rect
            x="78"
            y="84"
            width="144"
            height="68"
            rx="24"
            fill="url(#jarvis-visor-glass)"
            stroke="#2a405c"
            strokeWidth="1.6"
          />
          {/* Subtle visor reflection line */}
          <path
            d="M 98 92 L 154 92"
            stroke="#ffffff"
            strokeOpacity="0.08"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Mechanical Optical Iris Eyes */}
          <g className={eyeClass}>
            {/* Left optic */}
            <circle
              cx="118"
              cy="118"
              r="15.5"
              fill="none"
              stroke={accentHex}
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            <ellipse
              cx="118"
              cy="118"
              rx="11"
              ry="11"
              fill={accentHex}
              filter="url(#jarvis-optic-glow)"
            />
            <circle cx="118" cy="118" r="4" fill="#06101b" opacity="0.65" />
            <circle cx="114.5" cy="114.5" r="2" fill="#ffffff" opacity="0.7" />
          </g>

          <g className={eyeClass}>
            {/* Right optic */}
            <circle
              cx="182"
              cy="118"
              r="15.5"
              fill="none"
              stroke={accentHex}
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            <ellipse
              cx="182"
              cy="118"
              rx="11"
              ry="11"
              fill={accentHex}
              filter="url(#jarvis-optic-glow)"
            />
            <circle cx="182" cy="118" r="4" fill="#06101b" opacity="0.65" />
            <circle cx="178.5" cy="114.5" r="2" fill="#ffffff" opacity="0.7" />
          </g>

          {/* Recessed 9-bar Vocal Synthesizer Grille */}
          <rect
            x="100"
            y="162"
            width="100"
            height="28"
            rx="9"
            fill="#060b13"
            stroke="#22344b"
            strokeWidth="1.2"
          />
          <g>
            {BAR_X_POSITIONS.map((x, idx) => (
              <rect
                key={x}
                className={barStateClass}
                x={x - 2.5}
                y="167"
                width="5"
                height="18"
                rx="2.5"
                fill={accentHex}
                style={{ animationDelay: BAR_DELAYS[idx] }}
              />
            ))}
          </g>
        </g>
      </svg>
    </button>
  );
}
