// แท็บภาพรวม: เดือนนี้ ปีนี้ และร้านค้า ในหน้าเดียว
import { state, ensureYear, monthSheet, shopReport } from '../store.js';
import { h, money, round2, MONTHS, MONTHS_FULL, be, today, ym, daysInMonth } from '../util.js';
import { ui } from '../ui.js';
import { barChart, esc } from '../charts.js';

export default function overview(root) {
  const [y, m] = ym(today());
  ensureYear(y);
  const s = monthSheet(y, m);
  const mm = String(m).padStart(2, '0');
  const shop = shopReport(`${y}-${mm}-01`, `${y}-${mm}-${daysInMonth(y, m)}`);
  const shopToday = shopReport(today(), today());
  const months = Array.from({ length: 12 }, (_, i) => monthSheet(y, i + 1));
  const yearNet = round2(months.reduce((a, x) => a + x.income.net, 0));
  const yearActual = round2(months.reduce((a, x) => a + x.actual, 0));
  const dayOfMonth = Number(today().slice(8));
  const perDay = s.left > 0 ? s.left / (daysInMonth(y, m) - dayOfMonth + 1) : 0;

  const watch = s.rows
    .filter(r => r.budget > 0 || r.actual > 0)
    .map(r => ({ ...r, ratio: r.budget > 0 ? r.actual / r.budget : 2 }))
    .filter(r => r.ratio >= 0.8)
    .sort((a, b) => b.ratio - a.ratio);

  const chart = h('div', { class: 'chart' });

  root.append(
    h('section', { class: 'page-head' },
      h('div', {},
        h('h1', { class: 'page-title display' }, greeting()),
        h('p', { class: 'page-sub' }, `${Number(today().slice(8))} ${MONTHS_FULL[m - 1]} ${be(y)}`)),
      h('div', { class: 'toolbar' },
        h('a', { class: 'btn primary', href: '#/log' }, '+ จดรายจ่าย'),
        h('a', { class: 'btn', href: '#/shop', onclick: () => { ui.shopTab = 'sales'; } }, 'บันทึกขาย')),
    ),
    h('section', { class: 'stats' },
      stat('งบตั้งต้นเดือนนี้', money(s.income.net), 'เงินเดือน − ประกันสังคม − กองทุน', false, 'hero'),
      stat('ใช้จริงเดือนนี้', money(s.actual), s.budget ? `${Math.round((s.actual / s.budget) * 100)}% ของงบที่ตั้งไว้` : 'ยังไม่ได้ตั้งงบ'),
      stat('เงินเหลือจริง', money(s.left), perDay > 0 ? `ใช้ได้อีกวันละ ~${money(Math.floor(perDay))}` : s.left < 0 ? 'ใช้เกินรายได้แล้ว' : '', s.left < 0),
      stat('ร้าน: กำไรสุทธิเดือนนี้', money(shop.net), `วันนี้ขายได้ ${money(shopToday.revenue)}`, shop.net < 0),
    ),
    h('div', { class: 'grid side' },
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'รายการที่ต้องระวัง'), h('a', { class: 'link', href: '#/budget', onclick: () => { ui.year = y; ui.month = m; ui.budgetMode = 'month'; } }, 'ดูงบเดือนนี้')),
        watch.length ? h('div', { class: 'list' }, watch.map(r => h('div', { class: 'list-item' },
          h('div', {}, h('div', { class: 'li-title' }, r.item.name), h('div', { class: 'li-sub' }, `ใช้ ${money(r.actual)} จากงบ ${money(r.budget)}`)),
          h('div', { class: 'li-amt' }, r.remain < 0
            ? h('span', { class: 'badge bad' }, `⚠ เกิน ${money(-r.remain)}`)
            : h('span', { class: 'badge warn' }, `เหลือ ${money(r.remain)}`)),
        ))) : h('div', { class: 'empty' }, 'ทุกรายการยังอยู่ในงบ เก่งมาก'),
      ),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, `ปี ${be(y)}`),
          h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'sw s1' }), 'งบตั้งต้น'), h('span', {}, h('i', { class: 'sw s2' }), 'ใช้จริง'))),
        chart,
        h('div', { class: 'toolbar', style: { marginTop: '.6rem', justifyContent: 'space-between' } },
          h('span', { class: 'small muted' }, `ทั้งปี: ตั้งต้น ${money(yearNet)} · ใช้จริง ${money(yearActual)}`),
          h('span', { class: 'badge ' + (yearNet - yearActual < 0 ? 'bad' : 'good') }, `เหลือ ${money(yearNet - yearActual)}`)),
      ),
    ),
  );

  requestAnimationFrame(() => barChart(chart, {
    groups: months.map((x, i) => ({
      label: MONTHS[i], strong: i + 1 === m, values: [x.income.net, x.actual],
      tip: `<b>${MONTHS_FULL[i]} ${be(y)}</b><div><i class="sw s1"></i>งบตั้งต้น ${money(x.income.net)}</div><div><i class="sw s2"></i>ใช้จริง ${money(x.actual)}</div><div>เหลือ ${esc(money(x.left))}</div>`,
    })),
    series: [{ cls: 's1' }, { cls: 's2' }],
    ariaLabel: `งบตั้งต้นและใช้จริงรายเดือน ปี ${be(y)}`,
  }));
}

function greeting() {
  const hr = new Date().getHours();
  const hi = hr < 12 ? 'อรุณสวัสดิ์' : hr < 18 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนค่ำ';
  const name = (state.profile?.name || '').trim();
  return name ? `${hi} ${name}` : hi;
}

function stat(label, value, note, bad, cls = '') {
  return h('div', { class: 'card stat ' + cls },
    h('div', { class: 'stat-label' }, label),
    h('div', { class: 'stat-value' + (bad ? ' neg' : '') }, value),
    note ? h('div', { class: 'stat-note' }, note) : null);
}
