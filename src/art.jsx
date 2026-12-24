// Lis: motyw przewodni, rysowany jedną złotą linią. Rysunek 400 × 360.
const HALF = {
  outline: 'M200 113C187 109 177 111 168 117C150 78 110 32 60 8C42 58 38 112 48 156C39 186 34 212 14 236C38 239 55 248 67 261C67 255 66 251 64 247C92 262 113 283 128 305C128 299 127 294 125 289C148 316 172 343 200 353',
  mask: 'M14 236C60 225 110 222 137 237C158 249 166 284 181 315',
  detail: 'M76 46C62 88 62 116 71 143M76 46C104 66 126 92 140 119M86 78C84 100 90 119 102 133M102 92C104 107 111 119 121 126M168 117C180 160 181 204 163 247M82 171C108 160 140 170 160 197M186 130C191 160 192 190 187 224M92 252C108 256 122 267 132 282M118 246C132 252 144 268 152 288'
};
const EYE = 'M89 185C114 177 143 189 157 218C128 223 103 210 89 185Z';
const IRIS = 'M106 189C122 187 139 197 148 213C130 213 116 206 106 189Z';
const NOSE = 'M177 315C188 307 212 307 223 315C221 331 210 341 200 343C190 341 179 331 177 315Z';
const both = (children) => <>{children}<g transform="matrix(-1 0 0 1 400 0)">{children}</g></>;

// Złoto wspólne dla wszystkich rysunków na stronie.
export function Gold() {
  return (
    <svg width="0" height="0" aria-hidden="true" style="position: absolute">
      <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="360" y2="360"><stop offset="0" stop-color="#fbeec4" /><stop offset=".45" stop-color="#dcb163" /><stop offset=".7" stop-color="#f6e0a4" /><stop offset="1" stop-color="#b98a3e" /></linearGradient>
    </svg>
  );
}

// shadow: z ciemności wyłaniają się tylko oczy i ślad konturu. small: mniej kresek, żeby mały rysunek był czytelny.
export function FoxHead({ shadow = false, small = false, width = small ? 9 : 3 }) {
  return (
    <g class={shadow ? 'fox' : 'fox drawn'} fill="none" stroke="url(#gold)" stroke-width={width} stroke-linecap="round" stroke-linejoin="round">
      {both(<path d={HALF.outline + 'V113Z'} fill="#10141c" stroke="none" />)}
      <g opacity={shadow ? 0.34 : 1}>
        {both(<><path class="line" pathLength="1" d={HALF.outline} />{!shadow && <path class="line" pathLength="1" d={HALF.mask} />}</>)}
        {!shadow && !small && <g stroke-width={width * 0.6} opacity=".85">{both(<path class="line" pathLength="1" d={HALF.detail} />)}</g>}
      </g>
      {!shadow && <path d={NOSE} fill="url(#gold)" stroke="none" />}
      {!shadow && !small && <path d="M207 137A15 15 0 1 0 207 165A18 18 0 0 1 207 137ZM200 178l3 6-3 6-3-6Z" fill="url(#gold)" stroke="none" />}
      <g class="eyes" stroke="none">{both(<><path d={EYE} fill={small ? 'none' : '#07090d'} stroke="url(#gold)" stroke-width={small ? 0 : width * 0.7} stroke-opacity={shadow ? 0.5 : 1} /><path d={small ? EYE : IRIS} fill="#f7d88a" />{!small && <path d="M126 188L133 213L122 209Z" fill="#07090d" />}</>)}</g>
    </g>
  );
}

export function Fox({ size = 48 }) {
  return <svg viewBox="0 -6 400 372" width={size} height={size * 0.93} aria-hidden="true"><FoxHead small={size < 100} /></svg>;
}

// Sosna z kilku kresek.
const pine = (x, base, h) => {
  const w = h * 0.2;
  let d = `M${x} ${base - h}V${base}`;
  for (let i = 1; i <= 6; i++) { const y = base - h + (h * 0.14 * i), r = w * (0.25 + i * 0.125); d += `M${x - r} ${y + r * 0.55}Q${x - r * 0.3} ${y + r * 0.3} ${x} ${y - r * 0.2}Q${x + r * 0.3} ${y + r * 0.3} ${x + r} ${y + r * 0.55}`; }
  return d;
};
const row = (base, trees) => trees.map(([x, h]) => pine(x, base, h)).join('');
const SIDES = [[-60, 210], [-104, 160], [-150, 230], [-200, 180], [-260, 220], [-320, 170], [460, 200], [506, 230], [552, 160], [600, 210], [660, 180], [720, 220]];
const FAR = row(600, [[4, 150], [44, 190], [82, 130], [322, 140], [360, 200], [398, 150], ...SIDES]);
const NEAR = row(640, [[-20, 270], [24, 210], [386, 280], [346, 190], ...SIDES.map(([x, h]) => [x + 22, h + 50])]);
const SPARKS = [[52, 86, 5], [98, 150, 3], [160, 46, 3], [246, 92, 3], [306, 40, 6], [356, 128, 4], [24, 200, 3], [380, 216, 3], [-70, 100, 5], [-150, 170, 3], [470, 100, 4], [560, 170, 6]];
const spark = ([x, y, r]) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
// Podziałka wokół księżyca.
const TICKS = Array.from({ length: 72 }, (_, i) => { const a = i * Math.PI / 36, r = i % 6 ? 163 : 158; return `M${200 + Math.cos(a) * r} ${300 + Math.sin(a) * r}L${200 + Math.cos(a) * 168} ${300 + Math.sin(a) * 168}`; }).join('');

// Noc w lesie: księżyc, sosny, mgła i lis. Boki są narysowane z zapasem na szeroki ekran.
export function Night({ shadow, label, view = '0 0 400 760', align = 'xMidYMax' }) {
  return (
    <svg class="night" viewBox={view} preserveAspectRatio={align + ' slice'} role="img" aria-label={label}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0f15" /><stop offset="1" stop-color="#1d2331" /></linearGradient>
        <radialGradient id="glow"><stop offset="0" stop-color="#e9c97f" stop-opacity=".3" /><stop offset="1" stop-color="#e9c97f" stop-opacity="0" /></radialGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1218" stop-opacity="0" /><stop offset="1" stop-color="#0f1218" /></linearGradient>
      </defs>
      <rect x="-1000" y="-600" width="2400" height="1200" fill="url(#sky)" />
      <circle cx="200" cy="300" r="250" fill="url(#glow)" />
      <path d={SPARKS.map(spark).join('')} fill="#f2dca6" />
      <g fill="none" stroke="url(#gold)" stroke-linecap="round">
        <circle cx="200" cy="300" r="146" stroke-width="2" />
        <circle cx="200" cy="300" r="152" stroke-width=".8" />
        <path d={TICKS} stroke-width="1" opacity=".7" />
        <path d={FAR} stroke="#8d7a4e" stroke-width="1.1" opacity=".6" />
      </g>
      <svg x="64" y="258" width="272" height="253" viewBox="0 -6 400 372"><FoxHead shadow={shadow} /></svg>
      <path d={NEAR} fill="none" stroke="#c9a65c" stroke-width="1.5" stroke-linecap="round" opacity=".75" />
      <rect x="-1000" y="470" width="2400" height="131" fill="url(#ground)" />
      <rect x="-1000" y="600" width="2400" height="600" fill="#0f1218" />
    </svg>
  );
}

// Wąski pas nocy nad imprezą.
export function NightStrip() {
  return (
    <svg class="strip" viewBox="0 0 240 200" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <g fill="none" stroke="#dcb163" stroke-linecap="round">
        <circle cx="150" cy="112" r="78" stroke-width="1.6" />
        <circle cx="150" cy="112" r="83" stroke-width=".7" />
        <path d={pine(56, 206, 110) + pine(28, 206, 76) + pine(230, 206, 120)} stroke-width="1.3" opacity=".7" />
      </g>
      <path d={[[84, 26, 5], [40, 70, 3]].map(spark).join('')} fill="#f2dca6" />
      <svg x="80" y="72" width="140" height="130" viewBox="0 -6 400 372"><FoxHead width={5} /></svg>
    </svg>
  );
}
