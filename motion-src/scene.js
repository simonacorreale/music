// Builds an animated HTML scene from one of the Figma SVG exports.
// The page exposes window.render(t) which draws the frame at time t (seconds).
const fs = require('fs');

function buildScene(svgPath, cfg) {
  const src = fs.readFileSync(svgPath, 'utf8');

  // --- extract layers -------------------------------------------------------
  const tiles = [];
  const tileRe = /<mask id="(mask\d+_[^"]+)"[\s\S]*?<\/mask>\s*<g mask="url\(#\1\)">([\s\S]*?)<\/g>\s*(<path d="M([-\d.]+) ([-\d.]+)[^"]*" stroke-width[^>]*\/>)/g;
  let m;
  while ((m = tileRe.exec(src))) {
    const maskDef = m[0].slice(0, m[0].indexOf('</mask>') + 7);
    tiles.push({ maskDef, maskId: m[1], bauble: m[2], diamond: m[3], cx: +m[4], top: +m[5] });
  }
  const glow = src.match(/<g filter="url\(#filter0[^"]*\)">[\s\S]*?<\/g>/)[0];
  const logo = src.match(/<g clip-path="url\(#clip1[^"]*\)">[\s\S]*?<\/g>/)[0];
  const textStart = src.indexOf('<use xlink:href="#stroke0');
  const textEnd = src.lastIndexOf('</g>\n<defs>');
  const text = src.slice(textStart, textEnd);
  const defs = src.match(/<defs>([\s\S]*?)<\/defs>/)[1];
  const stroke0Id = src.match(/<path id="(stroke0[^"]*)"/)[1];
  const logoRect = src.match(/<clipPath id="clip1[^"]*">\s*<rect width="([\d.]+)" height="([\d.]+)"[^>]*translate\(([\d.]+) ([\d.]+)\)/);
  const logoBox = { w: +logoRect[1], h: +logoRect[2], x: +logoRect[3], y: +logoRect[4] };

  const tileSvg = tiles.map((t, i) => `
    ${t.maskDef}
    <g class="tile" id="tile${i}">
      <g mask="url(#${t.maskId})"><g class="bauble" id="bauble${i}">${t.bauble}</g></g>
      ${t.diamond.replace('<path ', `<path class="diamond" id="diamond${i}" pathLength="1" `)}
    </g>`).join('\n');

  const meta = {
    tiles: tiles.map(t => ({ cx: t.cx, top: t.top, cy: t.top + 277.358 })),
    logoBox, stroke0Id, cfg,
  };

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:#000;overflow:hidden}
svg{display:block}
</style></head><body>
<svg id="root" width="1920" height="1080" viewBox="0 0 1920 1080" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
<defs>${defs}
  <clipPath id="txtShape" clipPathUnits="userSpaceOnUse"><path d="${src.match(/<path id="stroke0[^"]*" d="([^"]+)"/)[1]}"/></clipPath>
  <linearGradient id="shineGrad" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/>
    <stop offset="0.35" stop-color="#FFF8EA" stop-opacity="0.55"/>
    <stop offset="0.5" stop-color="#FFFFFF" stop-opacity="1"/>
    <stop offset="0.65" stop-color="#FFF8EA" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="wipeGrad" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff"/>
    <stop offset="0.75" stop-color="#fff"/>
    <stop offset="1" stop-color="#000"/>
  </linearGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
    <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
  </radialGradient>
  <radialGradient id="bokehGrad">
    <stop offset="0" stop-color="#F3D29B" stop-opacity="1"/>
    <stop offset="1" stop-color="#F3D29B" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="sparkGlow">
    <stop offset="0" stop-color="#FFF4DC" stop-opacity="0.9"/>
    <stop offset="1" stop-color="#E0B56F" stop-opacity="0"/>
  </radialGradient>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>
  <filter id="txtBlur" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur id="txtBlurStd" stdDeviation="0"/></filter>
  <filter id="logoBlur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur id="logoBlurStd" stdDeviation="0"/></filter>
  <g id="textLayer">${text}</g>
</defs>
<rect width="1920" height="1080" fill="black"/>
<g id="scene">
  <g id="pattern">${tileSvg}</g>
  <g id="glow">${glow}</g>
  <g id="bokeh"></g>
</g>
<g id="snowBack" filter="url(#soft)"></g>
<g id="logo" filter="url(#logoBlur)">${logo}</g>
<g id="textBands"></g>
<g id="shine" clip-path="url(#txtShape)">
  <rect id="shineRect" x="-200" y="0" width="240" height="1080" fill="url(#shineGrad)" opacity="0.9"/>
</g>
<g id="sparkles"></g>
<g id="snowFront"></g>
<rect width="1920" height="1080" fill="url(#vignette)"/>
<rect id="fade" width="1920" height="1080" fill="black" opacity="1"/>
</svg>
<script>
const META = ${JSON.stringify(meta)};
${fs.readFileSync(__dirname + '/anim.js', 'utf8')}
</script>
</body></html>`;
}

module.exports = { buildScene };
