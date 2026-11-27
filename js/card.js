/* =====================================================================
   Card do passaporte para Instagram (Stories 1080x1920 e Feed 1080x1350)
   Desenhado 100% em canvas: nítido, rápido e sem depender de servidor.
   ===================================================================== */

const C = {
  bg0: '#0B0607', bg1: '#2B0C11', red: '#B3232B', redHi: '#E0353F', redDeep: '#7E1A1F',
  gold: '#F2B544', goldHi: '#FFD983', cream: '#FBF1E4', paper: '#F3E4CC', paperDark: '#E5D0AE', ink: '#2A1714',
};
export const INK_BY_UNIT = { pier21: '#B3232B', park: '#1F4E8C', santaursula: '#2C7A4B', taguatinga: '#6A3D9E' };
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function rng(seedStr = 'x') {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const loadImg = (src) => new Promise((res) => {
  if (!src) return res(null);
  const i = new Image(); i.crossOrigin = 'anonymous';
  i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
});

export async function ensureFonts() {
  if (!document.fonts) return;
  await Promise.all([
    '400 100px Anton', '800 40px Manrope', '700 40px Manrope', '500 30px Manrope', '400 40px "Special Elite"',
  ].map((f) => document.fonts.load(f).catch(() => null)));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function spaced(ctx, text, x, y, spacing, align = 'center') {
  const chars = [...text];
  const w = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + spacing * (chars.length - 1);
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const prev = ctx.textAlign; ctx.textAlign = 'left';
  for (const ch of chars) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  ctx.textAlign = prev;
  return w;
}

function fitFont(ctx, text, family, weight, max, min, maxW) {
  let s = max;
  for (; s > min; s -= 2) { ctx.font = `${weight} ${s}px ${family}`; if (ctx.measureText(text).width <= maxW) break; }
  return s;
}

function arcText(ctx, text, r, centerAngle, bottom = false) {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) * 1.06;
  let ang = bottom ? centerAngle + total / r / 2 : centerAngle - total / r / 2;
  chars.forEach((ch, i) => {
    const step = (widths[i] * 1.06) / r;
    const a = bottom ? ang - step / 2 : ang + step / 2;
    ctx.save();
    ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
    ctx.rotate(bottom ? a - Math.PI / 2 : a + Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    ang = bottom ? ang - step : ang + step;
  });
}

function clampText(ctx, text, maxArcLen) {
  let t = text;
  while (t.length > 3 && ctx.measureText(t).width * 1.06 > maxArcLen) t = t.slice(0, -1);
  return t === text ? t : t.trimEnd() + '…';
}

/* Carimbo de borracha (offscreen), com textura de tinta */
function stampCanvas(st, size, rand) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const r = size / 2 - 6;
  const ink = INK_BY_UNIT[st.unidade_id] || C.red;
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = ink; ctx.fillStyle = ink;

  ctx.lineWidth = size * 0.035; ctx.beginPath(); ctx.arc(0, 0, r - ctx.lineWidth / 2, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = size * 0.012; ctx.beginPath(); ctx.arc(0, 0, r * 0.70, 0, Math.PI * 2); ctx.stroke();

  const ringR = r * 0.835;
  ctx.font = `400 ${Math.round(size * 0.088)}px "Special Elite", "Courier New", monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const sala = clampText(ctx, st.sala.toUpperCase().replace(/^O ESFOLADOR: /, 'ESFOLADOR · '), Math.PI * ringR * 0.8);
  arcText(ctx, sala, ringR, -Math.PI / 2, false);
  ctx.font = `400 ${Math.round(size * 0.075)}px "Special Elite", "Courier New", monospace`;
  const un = clampText(ctx, st.unidade.toUpperCase(), Math.PI * ringR * 0.8);
  arcText(ctx, un, ringR, Math.PI / 2, true);

  // estrelinhas separadoras
  ctx.font = `700 ${Math.round(size * 0.07)}px Manrope, sans-serif`;
  [Math.PI, 0].forEach((a) => ctx.fillText('★', Math.cos(a) * ringR, Math.sin(a) * ringR));

  // centro: data
  const d = new Date(st.data);
  ctx.font = `400 ${Math.round(size * 0.20)}px Anton, Impact, sans-serif`;
  ctx.fillText(String(d.getDate()).padStart(2, '0'), 0, -size * 0.045);
  ctx.font = `800 ${Math.round(size * 0.085)}px Manrope, sans-serif`;
  ctx.fillText(`${MESES[d.getMonth()]} · ${String(d.getFullYear()).slice(2)}`, 0, size * 0.115);

  // textura: falhas de tinta
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < size * 1.6; i++) {
    const x = rand() * size, y = rand() * size, rr = rand() * size * 0.012 + 0.4;
    ctx.globalAlpha = 0.35 + rand() * 0.65;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
  }
  // uma borda mais fraca, como carimbo batido torto
  const g = ctx.createLinearGradient(0, 0, size, size * 0.4);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';
  return cv;
}

function emptySlot(ctx, x, y, r, n) {
  ctx.save();
  ctx.strokeStyle = 'rgba(42,23,20,0.28)'; ctx.lineWidth = 4; ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(42,23,20,0.30)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(r * 0.62)}px Anton, Impact, sans-serif`;
  ctx.fillText(String(n), x, y + r * 0.02);
  ctx.restore();
}

function background(ctx, W, H, rand, cx, cy) {
  const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, H * 0.85);
  g.addColorStop(0, '#4A1018'); g.addColorStop(0.45, C.bg1); g.addColorStop(1, C.bg0);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // faixas diagonais de "sombra longa", eco do logotipo
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate((32 * Math.PI) / 180);
  [[-260, 180, 0.10], [-40, 120, 0.07], [150, 260, 0.05]].forEach(([y, h, a]) => {
    ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(-W * 2, y, W * 4, h);
  });
  ctx.restore();

  // guilhoche: anéis ondulados ao redor do avatar
  ctx.save(); ctx.translate(cx, cy);
  for (let k = 0; k < 14; k++) {
    const base = 330 + k * 34, amp = 7 + (k % 3) * 3, waves = 24 + (k % 4) * 6;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.01) {
      const rr = base + Math.sin(a * waves + k) * amp;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(242,181,68,${0.075 - k * 0.0045})`; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();

  // grão
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }
}

function frame(ctx, W, H) {
  ctx.save();
  ctx.strokeStyle = 'rgba(242,181,68,0.55)'; ctx.lineWidth = 3; roundRect(ctx, 34, 34, W - 68, H - 68, 28); ctx.stroke();
  ctx.strokeStyle = 'rgba(242,181,68,0.22)'; ctx.lineWidth = 1.5; roundRect(ctx, 50, 50, W - 100, H - 100, 20); ctx.stroke();
  ctx.fillStyle = C.gold;
  [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]].forEach(([x, y]) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-9, -9, 18, 18); ctx.restore();
  });
  ctx.restore();
}

function avatar(ctx, img, nome, cx, cy, r, total, rand) {
  // brilho
  const glow = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.75);
  glow.addColorStop(0, 'rgba(242,181,68,0.32)'); glow.addColorStop(1, 'rgba(242,181,68,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.75, 0, Math.PI * 2); ctx.fill();

  // anel de progresso em 4 fases
  const ringR = r * 1.17, lw = r * 0.095, gap = 0.16;
  for (let i = 0; i < 4; i++) {
    const a0 = -Math.PI / 2 + i * (Math.PI / 2) + gap / 2, a1 = a0 + Math.PI / 2 - gap;
    ctx.beginPath(); ctx.arc(cx, cy, ringR, a0, a1); ctx.lineCap = 'round'; ctx.lineWidth = lw;
    if (i < Math.min(total, 4)) {
      const gr = ctx.createLinearGradient(cx + Math.cos(a0) * ringR, cy + Math.sin(a0) * ringR, cx + Math.cos(a1) * ringR, cy + Math.sin(a1) * ringR);
      gr.addColorStop(0, C.goldHi); gr.addColorStop(1, C.gold);
      ctx.strokeStyle = gr; ctx.shadowColor = 'rgba(242,181,68,0.7)'; ctx.shadowBlur = 24;
    } else { ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.shadowBlur = 0; }
    ctx.stroke(); ctx.shadowBlur = 0;
  }
  // marcadores das fases
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + (i + 1) * (Math.PI / 2) - gap / 2 - 0.0;
    const x = cx + Math.cos(a) * ringR, y = cy + Math.sin(a) * ringR;
    ctx.beginPath(); ctx.arc(x, y, lw * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = i < total ? C.bg0 : 'rgba(255,255,255,0.25)'; ctx.fill();
  }

  // borda creme + foto
  ctx.beginPath(); ctx.arc(cx, cy, r + r * 0.045, 0, Math.PI * 2); ctx.fillStyle = C.cream; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  if (img) {
    const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
    ctx.drawImage(img, cx - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
  } else {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, C.redHi); g.addColorStop(1, C.redDeep);
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    ctx.fillStyle = C.cream; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `400 ${Math.round(r * 1.05)}px Anton, Impact, sans-serif`;
    ctx.fillText((nome || '?').trim()[0].toUpperCase(), cx, cy + r * 0.05);
  }
  ctx.restore();
}

function faseLabel(total) {
  if (total >= 4) return 'PASSAPORTE COMPLETO';
  if (total <= 0) return 'MISSÃO INICIADA';
  return `FASE ${total} DESBLOQUEADA`;
}

function badge(ctx, text, cx, cy, size, complete) {
  ctx.font = `800 ${size}px Manrope, sans-serif`;
  const sp = size * 0.12;
  const w = [...text].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + sp * (text.length - 1) + size * 2.2 + (complete ? size * 1.3 : 0);
  const h = size * 2.1;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, C.goldHi); g.addColorStop(1, C.gold);
  ctx.fillStyle = g; roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = C.ink; ctx.textBaseline = 'middle';
  const off = complete ? size * 0.65 : 0;
  spaced(ctx, text, cx + off, cy + 1, sp);
  if (complete) {
    const tw = [...text].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + sp * (text.length - 1);
    ctx.textAlign = 'center'; ctx.fillText('★', cx + off - tw / 2 - size * 0.95, cy + 1);
  }
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{format:'story'|'feed', foto?:string, nome:string, instagram?:string, total:number,
 *          stamps:{sala:string, unidade:string, unidade_id:string, data:string}[], logo:string}} d
 */
export async function renderCard(canvas, d) {
  await ensureFonts();
  const story = d.format !== 'feed';
  const W = 1080, H = story ? 1920 : 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = rng((d.nome || '') + (d.total || 0));
  const [logo, foto] = await Promise.all([loadImg(d.logo), loadImg(d.foto)]);

  const L = story
    ? { logoY: 92, logoS: 128, kickY: 262, titleY: 456, titleS: 158, pillY: 500, avY: 900, avR: 222, nameY: 1300, nameS: 104, igY: 1366,
        panelY: 1424, panelH: 300, stampR: 96, footY: 1798 }
    : { logoY: 58, logoS: 84, kickY: 172, titleY: 304, titleS: 104, pillY: 324, avY: 572, avR: 138, nameY: 842, nameS: 70, igY: 890,
        panelY: 926, panelH: 238, stampR: 80, footY: 1234 };

  background(ctx, W, H, rand, W / 2, L.avY);
  frame(ctx, W, H);

  // logotipo original, sem alteração
  if (logo) ctx.drawImage(logo, W / 2 - L.logoS / 2, L.logoY, L.logoS, L.logoS);

  // chamada
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.gold; ctx.font = `800 ${story ? 30 : 24}px Manrope, sans-serif`;
  spaced(ctx, 'MEU PASSAPORTE DE FÉRIAS NO 60', W / 2, L.kickY, story ? 9 : 7);
  ctx.save();
  ctx.fillStyle = C.cream; ctx.font = `400 ${L.titleS}px Anton, Impact, sans-serif`;
  ctx.shadowColor = 'rgba(179,35,43,0.85)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = story ? 8 : 6;
  spaced(ctx, 'MODO FÉRIAS', W / 2, L.titleY, story ? 4 : 3);
  ctx.restore();
  // pílula 2027
  const pillW = story ? 210 : 160, pillH = story ? 64 : 50;
  ctx.fillStyle = C.red; roundRect(ctx, W / 2 - pillW / 2, L.pillY, pillW, pillH, pillH / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,131,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = C.cream; ctx.font = `400 ${story ? 46 : 36}px Anton, Impact, sans-serif`; ctx.textBaseline = 'middle';
  spaced(ctx, '2027', W / 2, L.pillY + pillH / 2 + 2, 8);

  // avatar com anel
  avatar(ctx, foto, d.nome, W / 2, L.avY, L.avR, d.total, rand);
  badge(ctx, faseLabel(d.total), W / 2, L.avY + L.avR * 1.17 + (story ? 6 : 4), story ? 28 : 22, d.total >= 4);

  // nome e @
  ctx.textBaseline = 'alphabetic'; ctx.fillStyle = C.cream;
  const nm = (d.nome || 'Aventureiro').toUpperCase();
  fitFont(ctx, nm, 'Anton, Impact, sans-serif', 400, L.nameS, 48, W - 200);
  ctx.textAlign = 'center'; spaced(ctx, nm, W / 2, L.nameY, story ? 3 : 2);
  if (d.instagram) {
    ctx.fillStyle = C.gold; ctx.font = `700 ${story ? 40 : 32}px Manrope, sans-serif`;
    ctx.fillText('@' + d.instagram.replace(/^@/, ''), W / 2, L.igY);
  }

  // painel de carimbos (papel)
  const px = 96, pw = W - 192, py = L.panelY, ph = L.panelH;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  const pg = ctx.createLinearGradient(0, py, 0, py + ph); pg.addColorStop(0, C.paper); pg.addColorStop(1, C.paperDark);
  ctx.fillStyle = pg; roundRect(ctx, px, py, pw, ph, 26); ctx.fill();
  ctx.restore();
  ctx.save(); roundRect(ctx, px, py, pw, ph, 26); ctx.clip();
  for (let i = 0; i < 1400; i++) { ctx.fillStyle = `rgba(90,60,30,${rand() * 0.05})`; ctx.fillRect(px + rand() * pw, py + rand() * ph, 2, 2); }
  ctx.strokeStyle = 'rgba(120,80,40,0.10)'; ctx.lineWidth = 1;
  for (let y = py + 18; y < py + ph; y += 14) { ctx.beginPath(); ctx.moveTo(px, y + Math.sin(y) * 2); ctx.bezierCurveTo(px + pw / 3, y - 5, px + (2 * pw) / 3, y + 5, px + pw, y); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = 'rgba(42,23,20,0.7)'; ctx.font = `800 ${story ? 24 : 20}px Manrope, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const tLabel = d.total > 4 ? `${d.total} CARIMBOS NAS FÉRIAS` : `CARIMBOS · ${Math.min(d.total, 4)} DE 4`;
  spaced(ctx, tLabel, W / 2, py + (story ? 46 : 38), 6);

  const show = d.stamps.slice(-4);
  const sr = L.stampR, cyS = py + ph / 2 + (story ? 22 : 18), slotW = pw / 4;
  for (let i = 0; i < 4; i++) {
    const x = px + slotW * i + slotW / 2;
    if (i < show.length) {
      const size = Math.round(sr * 2.1);
      const sc = stampCanvas(show[i], size, rng(show[i].sala + i));
      ctx.save(); ctx.translate(x, cyS); ctx.rotate(((rand() - 0.5) * 28 * Math.PI) / 180);
      ctx.globalAlpha = 0.92; ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(sc, -size / 2, -size / 2);
      ctx.restore();
    } else emptySlot(ctx, x, cyS, sr, i + 1);
  }

  // rodapé
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.cream; ctx.font = `800 ${story ? 44 : 36}px Manrope, sans-serif`;
  ctx.fillText('@60minutos.escape', W / 2, L.footY);
  ctx.fillStyle = 'rgba(251,241,228,0.62)'; ctx.font = `600 ${story ? 28 : 23}px Manrope, sans-serif`;
  ctx.fillText('Pega o seu passaporte também  ✦  Férias 2027', W / 2, L.footY + (story ? 50 : 40));
  return canvas;
}

export function canvasToFile(canvas, name) {
  return new Promise((res) => canvas.toBlob((b) => res(new File([b], name, { type: 'image/png' })), 'image/png'));
}
