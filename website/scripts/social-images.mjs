import { mkdirSync, readFileSync } from 'node:fs'
import { cards } from '../content/cards.mjs'

// Render the share images offline. Only the resulting JPEGs are needed by Next.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const asset = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`
const font = asset('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'font/woff2')
const logo = asset('public/openhealth.svg', 'image/svg+xml')
const hills = asset('public/landschaft.webp', 'image/webp')
const lake = asset('public/zukunftssee.webp', 'image/webp')

// Align the visible portion of each demo screen with its own window.
function screen(file, width, x, y, scale) {
  const image = asset(`public/screens/${file}.png`, 'image/png')
  return `<div class="frame" style="width:${width}px">
    <div class="window"><img src="${image}" style="transform:scale(${scale}) translate(-${x}px,-${y}px)"></div>
  </div>`
}

const example = JSON.parse(readFileSync('public/beispiele/manifest.json', 'utf8'))
const modulePreview = `<div class="frame">
  <div class="window editor">
    <div class="filename"><b>{ }</b> manifest.json</div>
    <pre>{
  <span>"id"</span>: <em>"${example.id}"</em>,
  <span>"name"</span>: <em>"${example.name}"</em>,
  <span>"version"</span>: <em>"${example.version}"</em>
}</pre>
  </div>
</div>`

const trail = `<svg viewBox="0 0 1200 630" width="1200" height="630">
  <path d="M216 488 C305 490 341 546 435 536 S576 469 666 478 S833 493 923 426"
    stroke="white" fill="none" stroke-width="6" stroke-dasharray="6 14" stroke-linecap="round"/>
  <g fill="#205ee5" stroke="white" stroke-width="6">
    <circle cx="216" cy="488" r="13"/><circle cx="435" cy="536" r="13"/>
    <circle cx="666" cy="478" r="13"/><circle cx="923" cy="426" r="13"/>
    <path d="M923 410V341C950 323 969 354 999 336V381C968 398 951 369 923 385" stroke-linejoin="round"/>
  </g>
</svg>`

const previews = {
  openhealth: screen('kalender', 800, 0, 0, 800 / 1440),
  rundgang: screen('planung', 672, 410, 76, 672 / 580),
  funktionen: screen('praxisuebersicht', 888, 244, 235, 888 / 1122),
  fachrichtungen: screen('module', 816, 244, 92, 816 / 1126),
  vergleich: screen('kontingent-liste', 840, 0, 0, 840 / 1360),
  entwickler: modulePreview,
  roadmap: trail,
  projekt: '',
  impressum: '',
  umfrage: '',
  datenschutz: '',
}

function template(key, [first, second = '']) {
  return `<!DOCTYPE html><html lang="de"><meta charset="utf-8">
  <style>
    @font-face { font-family: Inter; src: url(${font}); font-weight: 100 900 }
    body { margin: 0; background: #e7f5ff; color: #101f39; font-family: Inter; text-align:center }
    .art { position:absolute; z-index:-1; left:50%; transform:translateX(-50%); top:95px; width:1200px;
      mask-image:linear-gradient(transparent, #0009 27%, black 57%) }
    .openhealth .art, .funktionen .art { width:1300px; top:82px }
    .projekt .art, .datenschutz .art { width:1392px; top:166px; mask-image:linear-gradient(transparent,black 38%) }
    .roadmap .art, .impressum .art { width:1260px; top:0; mask-image:linear-gradient(#0002,black 60%) }
    .brand { display:flex; align-items:center; justify-content:center; gap:15px;
      padding-top:51px; font-size:43px; font-weight:740; letter-spacing:-.06em }
    h1 { font-size:76px; line-height:1.04; letter-spacing:-.055em; font-weight:740; margin:30px auto 0 }
    .openhealth h1 { font-size:72px }
    .impressum h1, .datenschutz h1 { font-size:96px; margin-top:60px }
    .projekt h1, .roadmap h1 { font-size:83px; margin-top:39px }
    strong { display:block; font-weight:inherit; color:#205ee5 }
    .frame { position:absolute; left:50%; top:350px; transform:translateX(-50%);
      border:1px solid #fff; padding:9px; border-radius:27px 27px 0 0; background:#ffffff90;
      box-shadow:0 10px 45px #182f5444, 0 4px 14px #14356222 }
    .funktionen .frame { top:364px }
    .window { height:290px; overflow:hidden; border-radius:18px 18px 0 0; background:white }
    .window img { display:block; transform-origin:top left }
    .editor { width:690px; text-align:left; color:#e7f2ff; background:#132440 }
    .filename { padding:18px 32px; border-bottom:1px solid #ffffff24; font-size:21px }
    b, span { color:#8dbbff }
    b { margin-right:12px }
    pre { font:23px/1.65 monospace; margin:18px 34px }
    em { font-style:normal; color:#92e3ce }
    svg { position:absolute; inset:0; filter:drop-shadow(0 3px 4px #18354f55) }
  </style>
  <body class="${key}">
    <img class="art" src="${key === 'projekt' || key === 'datenschutz' ? lake : hills}">
    <div class="brand"><img width="58" height="58" src="${logo}">OpenHealth</div>
    <h1>${first}<strong>${second}</strong></h1>
    ${previews[key]}
  </body></html>`
}

mkdirSync('public/og', { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  for (const [key, { headline }] of Object.entries(cards)) {
    await page.setContent(template(key, headline))
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map(image => image.decode()))
    })
    await page.screenshot({ path: `public/og/${key}.jpg`, quality: 93 })
  }
} finally {
  await browser.close()
}
