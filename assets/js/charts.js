// กราฟ SVG: แท่งรายช่วง 1–2 ชุดข้อมูล รองรับค่าติดลบ พร้อม tooltip
const NS = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, text) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}
// ปลายข้อมูลมน 4px ฐานเหลี่ยม (ขึ้นหรือลงจาก baseline)
function bar(x, base, w, hgt, r = 4) {
  const up = hgt >= 0;
  const hh = Math.abs(hgt);
  r = Math.min(r, hh, w / 2);
  if (up) {
    const y = base - hh;
    return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
  }
  const y = base + hh;
  return `M${x},${base}V${y - r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y - r}V${base}Z`;
}
function nice(v) {
  if (v <= 0) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function short(v) {
  const a = Math.abs(v);
  const t = (v, d) => String(Math.round(v * 10) / 10) + d; // 37.5 → "37.5k", 10 → "10k"
  const s = a >= 1e6 ? t(a / 1e6, 'M') : a >= 1e3 ? t(a / 1e3, 'k') : String(Math.round(a));
  return (v < 0 ? '-' : '') + s;
}

let tipEl;
function tip(evt, html) {
  tipEl ||= document.getElementById('tooltip');
  tipEl.innerHTML = html;
  tipEl.hidden = false;
  const r = tipEl.getBoundingClientRect();
  const p = 14;
  let x = evt.clientX + p, y = evt.clientY + p;
  if (x + r.width > innerWidth - 8) x = evt.clientX - r.width - p;
  if (y + r.height > innerHeight - 8) y = evt.clientY - r.height - p;
  tipEl.style.left = Math.max(8, x) + 'px';
  tipEl.style.top = Math.max(8, y) + 'px';
}
const untip = () => { if (tipEl) tipEl.hidden = true; };
window.addEventListener('scroll', untip, { passive: true });

/**
 * groups: [{label, values:[number, number?], tip: html, strong?: bool}]
 * series: [{name, cls}]  cls = 's1' | 's2'
 */
export function barChart(container, { groups, series, height = 220, ariaLabel }) {
  container.innerHTML = '';
  const W = Math.max(container.clientWidth, 260);
  const H = height, top = 12, bottom = 26, left = 46, right = 6;
  const all = groups.flatMap(g => g.values);
  // ระยะห่างเส้นแกนเท่ากัน และมี 0 เป็นเส้นหนึ่งเสมอ
  const max = Math.max(0, ...all), min = Math.min(0, ...all);
  const step = nice((max - min) / 4) || 1000;
  const hi = Math.ceil(max / step) * step || step, lo = Math.floor(min / step) * step;
  const span = hi - lo || 1;
  const plotH = H - top - bottom, plotW = W - left - right;
  const y = v => top + ((hi - v) / span) * plotH;
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': ariaLabel || '' });

  const ticks = Math.round(span / step);
  for (let i = 0; i <= ticks; i++) {
    const v = lo + step * i;
    const yy = y(v);
    if (Math.abs(v) > 1e-9) svg.append(el('line', { x1: left, x2: W - right, y1: yy, y2: yy, class: 'gridline' }));
    svg.append(el('text', { x: left - 6, y: yy + 4, 'text-anchor': 'end' }, short(v)));
  }
  const slot = plotW / groups.length;
  const n = series.length;
  const gap = 2;
  const bw = Math.max(3, Math.min(20, (slot * 0.7 - gap * (n - 1)) / n));
  const base = y(0);
  const every = Math.ceil(groups.length / Math.max(1, Math.floor(plotW / 34)));

  groups.forEach((g, i) => {
    const cx = left + slot * i + slot / 2;
    const band = el('rect', { x: cx - slot / 2 + 1, y: top, width: Math.max(slot - 2, 1), height: plotH, rx: 6, class: 'band' });
    svg.append(band);
    const total = n * bw + (n - 1) * gap;
    g.values.forEach((v, k) => {
      if (!v) return;
      const x = cx - total / 2 + k * (bw + gap);
      svg.append(el('path', { d: bar(x, base, bw, base - y(v)), class: 'mark ' + series[k].cls }));
    });
    if (i % every === 0) svg.append(el('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: g.strong ? 'strong' : '' }, g.label));
    const hit = el('rect', { x: cx - slot / 2, y: 0, width: slot, height: H, class: 'hit' });
    const show = e => { band.classList.add('on'); tip(e, g.tip); };
    hit.addEventListener('mousemove', show);
    hit.addEventListener('click', show);
    hit.addEventListener('mouseleave', () => { band.classList.remove('on'); untip(); });
    svg.append(hit);
  });
  svg.append(el('line', { x1: left, x2: W - right, y1: base, y2: base, class: 'baseline' }));
  container.append(svg);
}

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
