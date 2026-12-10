// กราฟแบบ SVG ที่วาดเอง: แท่งแนวนอนตามหมวดหมู่ และแท่งคู่รายเดือน
const NS = 'http://www.w3.org/2000/svg';

function el(name, attrs = {}, text) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}

// แท่งที่ปลายข้อมูลมนมุม 4px ส่วนฐานเป็นเหลี่ยม
function hBarPath(x, y, w, h, r = 4) {
  r = Math.min(r, w, h / 2);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}
function vBarPath(x, y, w, h, r = 4) {
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

const tooltip = () => document.getElementById('tooltip');
function showTip(evt, html) {
  const t = tooltip();
  t.innerHTML = html;
  t.hidden = false;
  const pad = 14;
  const { innerWidth: W, innerHeight: H } = window;
  const r = t.getBoundingClientRect();
  let x = evt.clientX + pad, y = evt.clientY + pad;
  if (x + r.width > W - 8) x = evt.clientX - r.width - pad;
  if (y + r.height > H - 8) y = evt.clientY - r.height - pad;
  t.style.left = x + 'px';
  t.style.top = y + 'px';
}
function hideTip() { tooltip().hidden = true; }

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** rows: [{label, value, count}] เรียงจากมากไปน้อย */
export function renderCategoryBars(container, rows, fmt) {
  container.innerHTML = '';
  if (!rows.length) {
    container.innerHTML = '<div class="chart-empty">ยังไม่มีรายจ่ายในเดือนนี้</div>';
    return;
  }
  const W = Math.max(container.clientWidth, 280);
  const rowH = 30, barH = 16, labelW = 112, valueW = 120;
  const H = rows.length * rowH;
  const plotW = Math.max(W - labelW - valueW, 40);
  const max = Math.max(...rows.map(r => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);

  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': 'รายจ่ายตามหมวดหมู่: ' + rows.map(r => `${r.label} ${fmt(r.value)}`).join(', ') });

  rows.forEach((r, i) => {
    const y = i * rowH;
    const w = Math.max((r.value / max) * plotW, 2);
    const band = el('rect', { x: 0, y, width: W, height: rowH, class: 'hit hover-band', rx: 6 });
    svg.append(band);
    svg.append(el('text', { x: labelW - 10, y: y + rowH / 2 + 4, 'text-anchor': 'end', class: 'label-primary' }, r.label));
    svg.append(el('path', { d: hBarPath(labelW, y + (rowH - barH) / 2, w, barH), class: 'bar' }));
    const pct = total ? Math.round((r.value / total) * 100) : 0;
    svg.append(el('text', { x: labelW + w + 8, y: y + rowH / 2 + 4 }, `${fmt(r.value)} · ${pct}%`));

    const hit = el('rect', { x: 0, y, width: W, height: rowH, class: 'hit' });
    hit.addEventListener('mousemove', e => {
      band.classList.add('on');
      showTip(e, `<div class="tt-title">${esc(r.label)}</div>
        <div class="tt-row">${fmt(r.value)} (${pct}% ของรายจ่าย)</div>
        <div class="tt-row">${r.count} รายการ</div>`);
    });
    hit.addEventListener('mouseleave', () => { band.classList.remove('on'); hideTip(); });
    svg.append(hit);
  });
  container.append(svg);
}

function niceMax(v) {
  if (v <= 0) return 1000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}
function shortNum(v) {
  if (v >= 1e6) return (v / 1e6).toLocaleString('th-TH', { maximumFractionDigits: 1 }) + 'M';
  if (v >= 1e3) return (v / 1e3).toLocaleString('th-TH', { maximumFractionDigits: 1 }) + 'k';
  return v.toLocaleString('th-TH');
}

/** months: [{key, label, income, expense, current}] */
export function renderTrend(container, months, fmt) {
  container.innerHTML = '';
  const W = Math.max(container.clientWidth, 280);
  const H = 220, top = 10, bottom = 28, left = 44, right = 8;
  const plotH = H - top - bottom, plotW = W - left - right;
  const max = niceMax(Math.max(...months.flatMap(m => [m.income, m.expense])));
  const y = v => top + plotH - (v / max) * plotH;

  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': 'รายรับและรายจ่าย 6 เดือน: ' + months.map(m => `${m.label} รับ ${fmt(m.income)} จ่าย ${fmt(m.expense)}`).join('; ') });

  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (max / ticks) * i;
    const yy = y(v);
    if (i > 0) svg.append(el('line', { x1: left, x2: W - right, y1: yy, y2: yy, class: 'gridline' }));
    svg.append(el('text', { x: left - 6, y: yy + 4, 'text-anchor': 'end' }, shortNum(v)));
  }

  const slot = plotW / months.length;
  const barW = Math.min(22, (slot - 16) / 2);
  const gap = 2;
  months.forEach((m, i) => {
    const cx = left + slot * i + slot / 2;
    const band = el('rect', { x: cx - slot / 2 + 2, y: top, width: slot - 4, height: plotH, class: 'hit hover-band', rx: 6 });
    svg.append(band);
    const hi = plotH * (m.income / max), he = plotH * (m.expense / max);
    if (m.income > 0) svg.append(el('path', { d: vBarPath(cx - gap / 2 - barW, top + plotH - hi, barW, hi), class: 'bar-income' }));
    if (m.expense > 0) svg.append(el('path', { d: vBarPath(cx + gap / 2, top + plotH - he, barW, he), class: 'bar-expense' }));
    svg.append(el('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: m.current ? 'label-primary' : '' }, m.label));

    const hit = el('rect', { x: cx - slot / 2, y: 0, width: slot, height: H, class: 'hit' });
    hit.addEventListener('mousemove', e => {
      band.classList.add('on');
      const net = m.income - m.expense;
      showTip(e, `<div class="tt-title">${esc(m.fullLabel)}</div>
        <div class="tt-row"><i class="swatch s-income"></i>รายรับ ${fmt(m.income)}</div>
        <div class="tt-row"><i class="swatch s-expense"></i>รายจ่าย ${fmt(m.expense)}</div>
        <div class="tt-row">คงเหลือ ${fmt(net)}</div>`);
    });
    hit.addEventListener('mouseleave', () => { band.classList.remove('on'); hideTip(); });
    svg.append(hit);
  });
  svg.append(el('line', { x1: left, x2: W - right, y1: top + plotH, y2: top + plotH, class: 'baseline' }));
  container.append(svg);
}
