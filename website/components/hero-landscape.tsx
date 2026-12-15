import HeroDrone from './hero-drone'
import HeroMotion from './hero-motion'
import { Shuttle, SolarRoof } from './hero-village'
import './hero-landscape.css'

function Swallow({ transform, delay }: { transform: string; delay: number }) {
  return (
    <g transform={transform} fill="#435e72">
      <path className="wing" style={{ animationDelay: delay + 's' }}
        d="M-5 0Q-7-11-23-21Q-4-16 2-1ZM-6 2Q5 3 12 20Q13 7 3 0Z" />
      <path d="M-11 0Q-7 2 0-3Q6-8 9-5L13-5L8-3Q7 0 1 1L-14 8L-10 3L-17 2Z" />
      <path d="M-6 3L7-3L4 0Z" fill="#f3e7d2" opacity=".8" />
    </g>
  )
}

function Swallows() {
  return (
    <svg className="swallows" viewBox="0 0 300 210">
      <g className="glide">
        <g className="constellation" opacity="0" fill="#fff" stroke="#fff">
          <path d="M91 96L176 71L239 113L183 143L122 153ZM91 96L183 143L176 71L122 153"
            fill="none" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="176" cy="71" r="3" /><circle cx="150" cy="126" r="2" />
        </g>
        <Swallow transform="translate(91 96)" delay={-.8} />
        <Swallow transform="translate(122 153) rotate(8) scale(.5)" delay={-2.6} />
        <Swallow transform="translate(183 143) rotate(-6) scale(.7)" delay={-1.3} />
        <Swallow transform="translate(239 113) rotate(12) scale(.65)" delay={-4} />
      </g>
    </svg>
  )
}

function Turbine({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g className="windmill" transform={`translate(${x} ${y}) scale(${scale})`} opacity=".74">
      <path d="M-1.6 0L-.8-42H.9L1.7 0Z" fill="#f4f3e1" />
      <path d="M0-42H1L1.7 0H.7Z" fill="#6688a1" />
      <g transform="translate(0 -42)">
        <g className="turbine">
          {[0, 120, 240].map(angle => (
            <path key={angle} transform={`rotate(${angle})`} d="M-.5 0Q-2.7-7 .6-27L1-5L.5 0Z"
              fill="#fdf9e8" stroke="#7999b0" strokeWidth=".55" />
          ))}
          <circle r="2.1" fill="#6486a3" /><circle cx="-.4" cy="-.6" r="1.65" fill="#faf7e9" />
        </g>
      </g>
    </g>
  )
}

function Seeds() {
  return (
    <g className="seeds">
      {[0, 1, 2].map(index => (
        <g key={index} transform={`translate(${1700 - 31 * index} ${796 + 9 * index})`}>
          <g className="seed" style={{ animationDelay: index * 1.45 + 's' }} opacity="0">
            <g className="parachute">
              <path d="M-1 9L0 0Q-3-4-9-3M0 0Q-2-5-6-6M0 0L-2-7M0 0Q2-6 4-7M0 0Q3-4 9-4"
                stroke="#fffeea" strokeWidth="1.25" fill="none" strokeLinecap="round" />
              <ellipse cx="-1" cy="10" rx="1" ry="2.1" fill="#b08b50" />
            </g>
            <g className="pollen" opacity="0">
              <circle r="6" fill="#7cdff7" opacity=".38" />
              <circle r="2.5" fill="#fff" />
              <circle cx="7" cy="6" r="1.45" fill="#a5faff" />
            </g>
          </g>
        </g>
      ))}
    </g>
  )
}

export default function HeroLandscape() {
  return (
    <HeroMotion>
      {/* All ground coordinates follow the original artwork, including the road and rooftops. */}
      <svg className="panorama" viewBox="0 0 1774 887">
        <defs>
          <radialGradient id="sky-blend">
            <stop offset=".76" stopColor="white" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="clear-sky" maskUnits="userSpaceOnUse" x="250" y="220" width="232" height="174">
            <ellipse cx="371" cy="305" rx="105" ry="71" transform="rotate(18 371 305)" fill="url(#sky-blend)" />
          </mask>
        </defs>
        <image id="foothills" href="/landschaft.webp" width="1774" height="887" />
        {/* Borrow adjacent sky so the painted flock does not show through the flying one. */}
        <g mask="url(#clear-sky)"><use href="#foothills" x="-185" y="18" /></g>
        <SolarRoof />
        <g className="shuttle" opacity="0"><Shuttle /></g>
        <Turbine x={1410} y={567} scale={.87} />
        <Turbine x={1473} y={543} scale={.67} />
        <Seeds />
      </svg>
      <Swallows />
      <svg className="delivery" viewBox="0 0 460 340">
        <g className="drone" opacity="0"><HeroDrone /></g>
      </svg>
    </HeroMotion>
  )
}
