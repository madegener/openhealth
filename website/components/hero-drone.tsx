function Rotor() {
  return (
    <g>
      <path fill="#597d92" opacity=".42" d="M-10 0Q-3-1.6 10 .2Q2 1.6-10 0" />
      <path fill="#fffbed" opacity=".66" d="M-9 .3Q-7-1 0-.7L-3 .2Z" />
      <path fill="#557488" d="M-1 0H1L2 4Q0 7-2 4Z" />
      <path fill="#fff9e9" d="M-2 1.5H1L.5 4H-2Z" />
    </g>
  )
}

export default function HeroDrone() {
  return (
    <g fill="none" stroke="none">
      <g opacity=".76">
        <path fill="#7898a8" d="M-13-11L0-8L23-10L4-5H-5Z" />
        <g transform="translate(-13 -15)"><Rotor /></g>
        <g transform="translate(23 -14)"><Rotor /></g>
      </g>
      <path fill="#507389" d="M-5-3H5L3 5H-3Z" />
      <path d="M-6-4Q-11 0-12 9M6-4Q11 0 12 9" stroke="#7094a1" strokeWidth="1.5" strokeLinecap="round" />
      <path fill="#7194a1" d="M-8 4L4 3L8 5V15L-3 16.5L-8 15Z" />
      <path fill="#b5cfd4" d="M4 3L8 5V15L4 14Z" />
      <path fill="#fffbed" d="M-8 4L4 3V14L-8 15Z" />
      <path fill="#1e99ad" d="M-3.5 5H-.5V7.5H2V10.5H-.5V13H-3.5V10.5H-6V7.5H-3.5Z" />
      <path fill="#74919e" d="M-23-6L-6-7L14-5L13-3L-6-4L-23-4Z" />
      <path fill="#fff6de" d="M-23-7L-5-8L14-6V-4L-5-6L-23-5Z" />
      <g transform="translate(-23 -10)"><Rotor /></g>
      <g transform="translate(14 -9)"><Rotor /></g>
      <path fill="#648597" d="M-10-6Q-10-12-1-12Q10-12 10-5Q9 0-2 0Q-9 0-10-6" />
      <path fill="#cbdbdd" d="M-10-6Q-8-14 3-12Q10-11 10-5L6-2Q-8-1-10-6" />
      <path fill="#fffdf3" d="M-10-6Q-9-13 0-13Q5-13 7-10Q1-12 2-4Q-5-3-10-6" />
      <path fill="#4a8ba1" d="M-9-7Q-8-10-4-9L-3-6Q-6-5-9-7" />
      <circle className="drone-light" cx="6" cy="-6" r="1.6" fill="#24dfcf" />
    </g>
  )
}
