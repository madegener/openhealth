export function Shuttle() {
  return (
    <g>
      <ellipse cx="0" cy="0" rx="17" ry="1.25" fill="#435849" opacity=".32" />
      <path fill="#92a8ae" d="M-16-3v-6q0-5.8 6-5.8H7q4 0 6 3.8l3.3 6q.9 3.1-2.6 3.2L-13-1.6q-3 0-3-1.4Z" />
      <path fill="#fcf7e6" d="M-15.7-5v-5q.4-4.4 5.7-4.4H7q3.5 0 5.5 3.6L16-5Q3-3.2-15.7-5Z" />
      <path fill="#42637a" d="M-15-7v-3q.3-2.8 3.2-3h1.3v6ZM0-13h6v6H0ZM7.4-13q3 .2 4.3 3L14-6.8l-6.6.3Z" />
      <path fill="#96c6d6" d="M0-12.6h5L0-9ZM8-12q2 0 3.7 3.1L8-7.5Z" />
      <path fill="#487fb1" d="M-6.6-12.8h2.5v2.3h2.3V-8h-2.3v2.3h-2.5V-8h-2.3v-2.5h2.3Z" />
      <path fill="#ffefb4" d="m13-5.6 3-.3.4 1.7-3 .3Z" />
      <path fill="#b56651" d="M-16-6.9h1.6v2.3H-16Z" />
      {[-10, 10].map(x => (
        <circle key={x} cx={x} cy="-2.5" r="1.75" fill="#a3b8c2" stroke="#384e5b" strokeWidth="1.55" />
      ))}
    </g>
  )
}

export function SolarRoof() {
  return (
    <g transform="matrix(1 .04 .8 1 109.5 548.4)">
      <path fill="#46617b" opacity=".88" d="M0 0h14v10H0Z" />
      <path fill="#8bb4ca" opacity=".55" d="M0 0h14L0 7Z" />
      <path fill="none" stroke="#deefe4" strokeWidth=".55" opacity=".8" d="M0 0h14v9H0ZM4.7 0v9m4.6-9v9M0 4.5h14" />
      <g className="solar-glint" opacity="0" fill="#fff9ce">
        <path d="M4 0h5L6 9H1Z" opacity=".7" />
        <path d="M6-4 7 0l5 1-5 1-1 4-1-4-5-1 5-1Z" />
      </g>
    </g>
  )
}
