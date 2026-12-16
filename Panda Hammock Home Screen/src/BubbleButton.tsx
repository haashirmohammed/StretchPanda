// Glowing particle "bubble" button, styled after Bubble_animation.mp4
// and recoloured to the StretchPanda palette.

const BROWN = '#704B47'
const DARK = '#2B1D1B'
const CREAM = '#FCEB95'

// Deterministic pseudo-random so the particle layout is stable between renders.
function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

const PARTICLES = Array.from({ length: 140 }, (_, i) => {
  const angle = rand(i + 1) * Math.PI * 2
  // Cluster particles around the ring, with a soft falloff outward.
  const radius = 78 + Math.pow(rand(i + 101), 1.6) * 52
  return {
    cx: 150 + Math.cos(angle) * radius,
    cy: 150 + Math.sin(angle) * radius,
    r: 0.8 + rand(i + 201) * 2.2,
    delay: (-rand(i + 301) * 3).toFixed(2),
    dur: (2 + rand(i + 401) * 2.5).toFixed(2),
  }
})

const TRAIL = Array.from({ length: 7 }, (_, i) => ({
  x: 150 + Math.sin(i * 1.3) * 10,
  r: 2.4 + (i % 3) * 0.7,
  delay: (-i * 0.42).toFixed(2),
}))

export default function BubbleButton({
  label = 'Start',
  onClick,
}: {
  label?: string
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bubble-btn group relative grid h-[300px] w-[300px] place-items-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-[#704B47]/40"
      aria-label={label}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        viewBox="0 0 300 300"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="bubble-glow" cx="50%" cy="50%" r="50%">
            <stop offset="45%" stopColor={BROWN} stopOpacity="0.38" />
            <stop offset="70%" stopColor={BROWN} stopOpacity="0.14" />
            <stop offset="100%" stopColor={BROWN} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bubble-core" cx="45%" cy="40%" r="65%">
            <stop offset="0%" stopColor="#3a2826" />
            <stop offset="100%" stopColor="#0d0807" />
          </radialGradient>
          <linearGradient id="bubble-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={CREAM} />
            <stop offset="50%" stopColor={BROWN} />
            <stop offset="100%" stopColor={CREAM} />
          </linearGradient>
        </defs>

        {/* Soft halo */}
        <circle className="bubble-breathe" cx="150" cy="150" r="140" fill="url(#bubble-glow)" />

        {/* Rising trail into the bubble */}
        {TRAIL.map((d, i) => (
          <circle
            key={`t${i}`}
            className="bubble-rise"
            cx={d.x}
            cy="300"
            r={d.r}
            fill={BROWN}
            style={{ animationDelay: `${d.delay}s` }}
          />
        ))}

        {/* Particle cloud */}
        <g className="bubble-spin">
          {PARTICLES.map((p, i) => (
            <circle
              key={i}
              className="bubble-twinkle"
              cx={p.cx}
              cy={p.cy}
              r={p.r}
              fill={i % 4 === 0 ? DARK : BROWN}
              style={{ animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
            />
          ))}
        </g>

        {/* Dark core and rotating ring */}
        <circle cx="150" cy="150" r="70" fill="url(#bubble-core)" />
        <g className="bubble-spin-fast">
          <circle
            cx="150"
            cy="150"
            r="72"
            fill="none"
            stroke="url(#bubble-ring)"
            strokeWidth="5"
            strokeDasharray="160 30 60 30"
            strokeLinecap="round"
          />
        </g>
        <circle
          className="bubble-pulse"
          cx="150"
          cy="150"
          r="72"
          fill="none"
          stroke={CREAM}
          strokeWidth="2"
        />
      </svg>

      <span className="wordmark relative text-[26px] uppercase leading-none tracking-[-0.05em] text-[#fceb95] transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
        {label}
      </span>
    </button>
  )
}
