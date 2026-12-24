// Lis: motyw przewodni. Rysunek 400 × 360.
const HEAD = 'M58 6C40 60 36 110 46 150C34 184 32 214 12 236C34 250 74 262 108 284C140 306 172 344 200 354C228 344 260 306 292 284C326 262 366 250 388 236C368 214 366 184 354 150C364 110 360 60 342 6C292 30 250 74 230 112C210 109 190 109 170 112C150 74 108 30 58 6Z';

function Eyes() {
  return (
    <g class="eyes">
      <path d="M88 184C112 176 142 188 156 218C128 222 102 210 88 184ZM312 184C288 176 258 188 244 218C272 222 298 210 312 184Z" fill="#0b0d12" />
      <path d="M102 188C120 185 140 196 149 214C128 214 113 206 102 188ZM298 188C280 185 260 196 251 214C272 214 287 206 298 188Z" fill="#f3c063" />
      <path d="M124 187L131 213L120 209ZM276 187L269 213L280 209Z" fill="#0b0d12" />
    </g>
  );
}

export function FoxHead({ shadow = false }) {
  if (shadow) return <g><path d={HEAD} fill="#0b0d12" /><Eyes /></g>;
  return (
    <g>
      <path d={HEAD} fill="#cf6a33" />
      <path d="M342 6C360 60 364 110 354 150C366 184 368 214 388 236C366 250 326 262 292 284C260 306 228 344 200 354L200 110C210 110 220 110.5 230 112C250 74 292 30 342 6Z" fill="#a34b22" />
      <path d="M74 44C62 84 62 112 68 142C90 126 116 117 142 114C126 86 104 62 74 44ZM326 44C338 84 338 112 332 142C310 126 284 117 258 114C274 86 296 62 326 44Z" fill="#14161d" />
      <path d="M200 110L178 111C184 170 180 210 166 250L200 330Z" fill="#e38a50" />
      <path d="M12 236C62 232 108 224 136 238C160 250 168 290 184 318L200 354C172 344 140 306 108 284C74 262 34 250 12 236Z" fill="#f7f2e8" />
      <path d="M388 236C338 232 292 224 264 238C240 250 232 290 216 318L200 354C228 344 260 306 292 284C326 262 366 250 388 236Z" fill="#d6cebf" />
      <path d="M176 314C188 306 212 306 224 314C222 332 210 342 200 344C190 342 178 332 176 314Z" fill="#0b0d12" />
      <path d="M208 130A17 17 0 1 0 208 162A20 20 0 0 1 208 130Z" fill="#f2dca6" />
      <Eyes />
    </g>
  );
}

export function Fox({ size = 48 }) {
  return <svg viewBox="0 0 400 360" width={size} height={size * 0.9} aria-hidden="true"><FoxHead /></svg>;
}

const pine = (x, base, h) => {
  const w = h * 0.23;
  const tier = (top, bottom, width) => `M${x} ${base - h * top}L${x + w * width} ${base - h * bottom}Q${x} ${base - h * (bottom + 0.05)} ${x - w * width} ${base - h * bottom}Z`;
  return tier(1, 0.62, 0.5) + tier(0.8, 0.34, 0.78) + tier(0.56, 0.06, 1) + `M${x - h * 0.02} ${base - h * 0.1}h${h * 0.04}V${base}h${-h * 0.04}Z`;
};
const FAR = [[-10, 150], [36, 190], [84, 140], [330, 150], [372, 200], [420, 160], [-60, 180], [470, 190], [-120, 150], [530, 150], [-180, 190], [590, 180]].map(([x, h]) => pine(x, 600, h)).join('');
const NEAR = [[-24, 290], [30, 220], [392, 300], [350, 210], [-90, 250], [470, 240], [-160, 300], [550, 290], [-230, 230], [630, 240]].map(([x, h]) => pine(x, 640, h)).join('');
const STARS = [[40, 60], [92, 130], [150, 40], [230, 74], [300, 36], [352, 118], [380, 58], [22, 190], [-60, 90], [-130, 150], [450, 90], [520, 160], [-190, 60], [580, 60], [270, 120], [120, 84]];

// Noc w lesie: księżyc, sosny, mgła i lis. Boki są narysowane z zapasem na szeroki ekran.
export function Night({ shadow, label, view = '0 0 400 760', align = 'xMidYMax' }) {
  return (
    <svg class="night" viewBox={view} preserveAspectRatio={align + ' slice'} role="img" aria-label={label}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1218" /><stop offset="1" stop-color="#2a3144" /></linearGradient>
        <linearGradient id="moon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbf1d6" /><stop offset="1" stop-color="#dcbf82" /></linearGradient>
        <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#aeb9d2" stop-opacity="0" /><stop offset=".5" stop-color="#aeb9d2" stop-opacity=".26" /><stop offset="1" stop-color="#aeb9d2" stop-opacity="0" /></linearGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1218" stop-opacity="0" /><stop offset="1" stop-color="#0f1218" /></linearGradient>
      </defs>
      <rect x="-1000" y="-600" width="2400" height="1200" fill="url(#sky)" />
      {STARS.map(([x, y], i) => <circle cx={x} cy={y} r={i % 3 ? 1.1 : 1.8} fill="#f2e6c8" opacity={i % 3 ? 0.6 : 0.95} />)}
      <circle cx="200" cy="300" r="196" fill="#f2dca6" opacity=".05" />
      <circle cx="200" cy="300" r="172" fill="#f2dca6" opacity=".08" />
      <circle cx="200" cy="300" r="146" fill="url(#moon)" />
      <path d={FAR} fill="#1d2332" />
      <rect class="mist" x="-600" y="420" width="1600" height="130" fill="url(#mist)" />
      <svg x="64" y="262" width="272" height="245" viewBox="0 0 400 360"><FoxHead shadow={shadow} /></svg>
      <path d={NEAR} fill="#0c0f15" />
      <rect class="mist slow" x="-600" y="470" width="1600" height="120" fill="url(#mist)" />
      <rect x="-1000" y="470" width="2400" height="131" fill="url(#ground)" />
      <rect x="-1000" y="600" width="2400" height="600" fill="#0f1218" />
    </svg>
  );
}

// Wąski pas nocy nad imprezą.
export function NightStrip() {
  return (
    <svg class="strip" viewBox="0 0 240 200" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <circle cx="150" cy="104" r="92" fill="#f2dca6" opacity=".07" />
      <circle cx="150" cy="104" r="70" fill="#ead09a" />
      <path d={pine(226, 206, 150) + pine(62, 206, 104) + pine(30, 206, 70)} fill="#0a0c11" />
      <svg x="80" y="78" width="140" height="126" viewBox="0 0 400 360"><FoxHead /></svg>
    </svg>
  );
}
