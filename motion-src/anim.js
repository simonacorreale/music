const NS = 'http://www.w3.org/2000/svg';
const XL = 'http://www.w3.org/1999/xlink';
const C = META.cfg;
const $ = id => document.getElementById(id);
const el = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) {
    if (k === 'href') e.setAttributeNS(XL, 'xlink:href', attrs[k]);
    else e.setAttribute(k, attrs[k]);
  }
  if (parent) parent.appendChild(e);
  return e;
};
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(C.seed || 7);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t, s, d) => clamp((t - s) / d);
const easeOutCubic = p => 1 - Math.pow(1 - p, 3);
const easeInOutSine = p => -(Math.cos(Math.PI * p) - 1) / 2;
const easeOutBack = p => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const lerp = (a, b, p) => a + (b - a) * p;

// ---------------- setup ----------------
const tiles = META.tiles.map((t, i) => {
  const d = Math.hypot(t.cx - 960, t.cy - 540);
  return { ...t, i, dist: d, diamond: $('diamond' + i), bauble: $('bauble' + i), swingDir: R() < 0.5 ? -1 : 1 };
});
const maxDist = Math.max(...tiles.map(t => t.dist));
tiles.forEach(t => {
  t.diamond.setAttribute('stroke-dasharray', '1 1');
  t.order = C.tileOrder === 'top' ? clamp((t.cy + 130) / 1250) : t.dist / maxDist;
});

const txtBox = document.querySelector('#' + META.stroke0Id).getBBox();
const bands = (C.bands || [[txtBox.y - 25, txtBox.y + txtBox.height + 25]]).map((b, i) => {
  const defs = document.querySelector('defs');
  const cp = el('clipPath', { id: 'bandClip' + i }, defs);
  el('rect', { x: 0, y: b[0], width: 1920, height: b[1] - b[0] }, cp);
  const mk = el('mask', { id: 'wipe' + i, maskUnits: 'userSpaceOnUse', x: -4000, y: 0, width: 8000, height: 1080 }, defs);
  const Wr = txtBox.width / 0.75 + 300;
  const wr = el('rect', { y: 0, height: 1080, width: Wr, fill: 'url(#wipeGrad)' }, mk);
  const outer = el('g', { 'clip-path': `url(#bandClip${i})` }, $('textBands'));
  const inner = el('g', {}, outer);
  const masked = el('g', { mask: `url(#wipe${i})` }, inner);
  el('use', { href: '#textLayer' }, masked);
  return { wr, inner, Wr, x0: txtBox.x - 40, x1: txtBox.x + txtBox.width + 40 };
});

// snow
function makeSnow(parent, n, rMin, rMax, vMin, vMax, op) {
  return Array.from({ length: n }, () => {
    const f = { x: R() * 1920, y: R() * 1180 - 50, r: lerp(rMin, rMax, R()), v: lerp(vMin, vMax, R()), a: 10 + R() * 30, w: 0.4 + R() * 0.9, ph: R() * 6.28, o: lerp(op[0], op[1], R()) };
    f.e = el('circle', { r: f.r, fill: '#FFFFFF' }, parent);
    return f;
  });
}
const snowBack = makeSnow($('snowBack'), 110, 1.2, 3.2, 25, 60, [0.25, 0.6]);
const snowFront = makeSnow($('snowFront'), 45, 2.2, 4.8, 55, 110, [0.5, 0.9]);

// bokeh
const bokeh = Array.from({ length: 16 }, () => {
  const b = { x: R() * 1920, y: R() * 1080, r: 40 + R() * 110, o: 0.04 + R() * 0.1, v: 6 + R() * 14, ph: R() * 6.28 };
  b.e = el('circle', { r: b.r, fill: 'url(#bokehGrad)' }, $('bokeh'));
  return b;
});

// sparkles around the text and logo
const starPath = 'M0,-1 Q0.08,-0.08 1,0 Q0.08,0.08 0,1 Q-0.08,0.08 -1,0 Q-0.08,-0.08 0,-1 Z';
const sparkles = Array.from({ length: C.sparkleCount || 46 }, () => {
  const s = {
    x: txtBox.x - 60 + R() * (txtBox.width + 120),
    y: txtBox.y - 50 + R() * (txtBox.height + 100),
    size: 8 + R() * 18,
    t0: lerp(C.sparkles[0], C.sparkles[1], R()),
    dur: 0.6 + R() * 0.8,
    rot: R() * 45,
  };
  s.g = el('g', { opacity: 0 }, $('sparkles'));
  el('circle', { r: 2.2, fill: 'url(#sparkGlow)' }, s.g);
  el('path', { d: starPath, fill: '#FFF3D6' }, s.g);
  return s;
});

const shineRect = $('shineRect');
const scene = $('scene');
const glow = $('glow');
const logo = $('logo');
const logoBlur = $('logoBlurStd');
const fade = $('fade');
const lb = META.logoBox;
const lcx = lb.x + lb.w / 2, lcy = lb.y + lb.h / 2;

// ---------------- render ----------------
window.render = function (t) {
  const D = C.duration;

  // global zoom (slow push-in)
  const z = lerp(1.12, 1.0, easeOutCubic(clamp(t / D)));
  scene.setAttribute('transform', `translate(960 540) scale(${z}) translate(-960 -540)`);

  // pattern: diamonds draw + baubles drop & swing
  for (const tl of tiles) {
    const s1 = C.diamond[0] + tl.order * C.diamond[1];
    const pd = easeInOutSine(prog(t, s1, C.diamond[2]));
    tl.diamond.setAttribute('stroke-dashoffset', 1 - pd);
    tl.diamond.setAttribute('opacity', clamp(pd * 3));

    const s2 = C.bauble[0] + tl.order * C.bauble[1];
    const pb = prog(t, s2, C.bauble[2]);
    const dt = Math.max(0, t - s2);
    const dy = -90 * (1 - easeOutBack(pb));
    const ang = tl.swingDir * 14 * Math.exp(-1.3 * dt) * Math.sin(4.2 * dt) + 1.2 * Math.sin(t * 1.3 + tl.i);
    const px = tl.cx, py = tl.top + 150;
    tl.bauble.setAttribute('transform', `translate(0 ${dy}) rotate(${pb > 0 ? ang : 0} ${px} ${py})`);
    tl.bauble.setAttribute('opacity', easeOutCubic(clamp(pb * 1.6)));
  }

  glow.setAttribute('opacity', easeInOutSine(prog(t, C.glow[0], C.glow[1])));

  // bokeh
  const bo = easeInOutSine(prog(t, C.glow[0], C.glow[1] + 1));
  for (const b of bokeh) {
    const y = ((b.y - b.v * t) % 1300 + 1300) % 1300 - 110;
    b.e.setAttribute('cx', b.x + Math.sin(t * 0.3 + b.ph) * 25);
    b.e.setAttribute('cy', y);
    b.e.setAttribute('opacity', b.o * bo * (0.7 + 0.3 * Math.sin(t * 0.8 + b.ph)));
  }

  // logo
  const pl = prog(t, C.logo[0], C.logo[1]);
  const ls = lerp(0.82, 1, easeOutBack(pl));
  logo.setAttribute('transform', `translate(${lcx} ${lcy}) scale(${ls}) translate(${-lcx} ${-lcy + 14 * (1 - easeOutCubic(pl))})`);
  logo.setAttribute('opacity', easeOutCubic(pl));
  logoBlur.setAttribute('stdDeviation', 8 * (1 - easeOutCubic(pl)));

  // text bands
  bands.forEach((b, i) => {
    const p = prog(t, C.text[0] + i * C.text[1], C.text[2]);
    const e = easeOutCubic(p);
    b.wr.setAttribute('x', lerp(b.x0 - b.Wr, b.x1 - 0.75 * b.Wr, e));
    b.inner.setAttribute('transform', `translate(0 ${28 * (1 - e)})`);
    b.inner.setAttribute('opacity', clamp(p * 2.5));
  });

  // shine sweeps across the text
  let sx = -600;
  for (const [s, d] of C.shine) {
    const p = prog(t, s, d);
    if (p > 0 && p < 1) sx = lerp(txtBox.x - 320, txtBox.x + txtBox.width + 100, easeInOutSine(p)) + Math.tan(22 * Math.PI / 180) * (txtBox.y + txtBox.height / 2);
  }
  shineRect.setAttribute('transform', `translate(${sx} 0) skewX(-22)`);
  shineRect.setAttribute('x', 0);

  // sparkles
  for (const s of sparkles) {
    const p = (t - s.t0) / s.dur;
    if (p <= 0 || p >= 1) { s.g.setAttribute('opacity', 0); continue; }
    const k = Math.sin(Math.PI * p);
    s.g.setAttribute('opacity', k);
    s.g.setAttribute('transform', `translate(${s.x} ${s.y}) rotate(${s.rot + p * 40}) scale(${s.size * k})`);
  }

  // snow
  const so = easeInOutSine(prog(t, 0.3, 2.5));
  for (const arr of [snowBack, snowFront]) for (const f of arr) {
    const y = ((f.y + f.v * t) % 1180 + 1180) % 1180 - 50;
    f.e.setAttribute('cx', f.x + Math.sin(t * f.w + f.ph) * f.a);
    f.e.setAttribute('cy', y);
    f.e.setAttribute('opacity', f.o * so);
  }

  // fades
  const fin = 1 - easeInOutSine(prog(t, 0, C.fadeIn));
  const fout = easeInOutSine(prog(t, C.fadeOut[0], C.fadeOut[1]));
  fade.setAttribute('opacity', Math.max(fin, fout));
};
window.render(0);
window.__ready = true;
