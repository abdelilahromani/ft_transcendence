import { useEffect, useState } from 'react'

type Pt = [number, number]
type Curve = [Pt, Pt, Pt, Pt]

const CENTER: Pt = [240, 205]
const curves: Curve[] = [
  [[112, 92], [190, 70], [170, 170], [221, 190]],
  [[388, 84], [380, 150], [300, 130], [259, 190]],
  [[392, 318], [300, 340], [330, 240], [259, 222]],
  [[86, 312], [150, 262], [190, 300], [221, 222]],
]
const dotColors = ['#F4F6FA', '#7FB6E6', 'var(--color-gold-400)', '#F4F6FA']

const d = (c: Curve) => `M${c[0]} C${c[1]} ${c[2]} ${c[3]}`
const at = (c: Curve, t: number): Pt => {
  const u = 1 - t
  const f = (i: 0 | 1) => u ** 3 * c[0][i] + 3 * u * u * t * c[1][i] + 3 * u * t * t * c[2][i] + t ** 3 * c[3][i]
  return [f(0), f(1)]
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/** Four pieces of work travelling separate paths toward one shared mark. */
export default function ConvergeArt({ className }: { className?: string }) {
  const reduced = useReducedMotion()
  return (
    <svg viewBox="0 0 480 400" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden="true" focusable="false">
      <defs>
        <filter id="tr-paper" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="3" dy="4" stdDeviation="0" floodColor="#030c1a" floodOpacity="0.5" result="lit" />
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 0.5" result="speck" />
          <feComposite in="speck" in2="SourceAlpha" operator="in" result="speckIn" />
          <feMerge><feMergeNode in="lit" /><feMergeNode in="speckIn" /></feMerge>
        </filter>
      </defs>

      <g fill="none" stroke="#fff">
        <circle cx={CENTER[0]} cy={CENTER[1]} r="86" strokeOpacity="0.09" />
        <circle cx={CENTER[0]} cy={CENTER[1]} r="140" strokeOpacity="0.07" strokeDasharray="2 7" strokeLinecap="round" />
        <circle cx={CENTER[0]} cy={CENTER[1]} r="186" strokeOpacity="0.06" />
      </g>

      <g fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="1.5" strokeLinecap="round">
        {curves.map((c, i) => <path key={i} d={d(c)} />)}
      </g>

      {curves.map((c, i) =>
        reduced ? (
          <circle key={i} cx={at(c, 0.55)[0]} cy={at(c, 0.55)[1]} r="3.5" fill={dotColors[i]} />
        ) : (
          <circle key={i} r="3.5" fill={dotColors[i]} opacity="0">
            <animateMotion dur="5s" begin={`${i * 1.1}s`} repeatCount="indefinite" path={d(c)} calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines="0.45 0 0.25 1" />
            <animate attributeName="opacity" dur="5s" begin={`${i * 1.1}s`} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.12;0.82;1" />
          </circle>
        ),
      )}

      <g filter="url(#tr-paper)">
        <g transform="translate(100 96) rotate(-10)">
          <path d="M-32-24H18L32-10V24H-32Z" fill="#F4F6FA" />
          <path d="M18-24V-10H32Z" fill="#C3CFE2" />
          <rect x="-22" y="-8" width="34" height="3" rx="1.5" className="fill-ocean-700" opacity="0.28" />
          <rect x="-22" y="3" width="24" height="3" rx="1.5" className="fill-ocean-700" opacity="0.28" />
        </g>
        <g transform="translate(396 82) rotate(12)">
          <path d="M-36 12A36 36 0 0 1 36 12Z" fill="#3F8FD6" />
          <path d="M-20 12A20 20 0 0 1 20 12Z" fill="#9CC8EE" />
        </g>
        <g transform="translate(396 322) rotate(8)">
          <path d="M-36 26H36L0-36Z" className="fill-gold-400" />
          <path d="M-18 26H18L0-8Z" fill="#F2B705" />
        </g>
        <circle cx="86" cy="312" r="22" fill="none" stroke="#F4F6FA" strokeWidth="9" />
        <circle cx="86" cy="312" r="4" className="fill-brand-500" />
      </g>

      <g filter="url(#tr-paper)">
        <rect x="206" y="171" width="68" height="68" rx="14" fill="none" className="stroke-gold-400" strokeWidth="1.5" opacity="0" />
        <rect x="218" y="183" width="44" height="44" rx="10" className="fill-brand-500" />
      </g>
      <rect x="208" y="173" width="64" height="64" rx="14" fill="none" className="stroke-gold-400" strokeWidth="1.5" strokeOpacity="0.8" />
    </svg>
  )
}
