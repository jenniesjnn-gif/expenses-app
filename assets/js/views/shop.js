// แท็บร้านค้า: สรุปกำไร (วัน/สัปดาห์/เดือน), บันทึกขาย, สินค้า+สต็อก, ซื้อของเข้า, ค่าใช้จ่ายร้าน, โน้ต
import { state, update, stockOf, shopReport, productName } from '../store.js';
import { h, money, num, round2, pct, uid, today, addDays, weekStart, daysInMonth, ym, dateLabel, MONTHS_FULL, MONTHS, be, parseNum, formDialog, confirmDialog, toast } from '../util.js';
import { ui } from '../ui.js';
import { barChart, esc } from '../charts.js';

const TABS = [['summary', 'สรุปกำไร'], ['sales', 'บันทึกขาย'], ['products', 'สินค้า & สต็อก'], ['purchases', 'ซื้อของเข้า'], ['expenses', 'ค่าใช้จ่ายร้าน'], ['notes', 'โน้ต']];
const refresh = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

export default function shop(root) {
  root.append(
    h('section', { class: 'page-head' },
      h('div', {},
        h('h1', { class: 'page-title display' }, state.shop.name || 'ร้านค้า'),
        h('p', { class: 'page-sub' }, 'ต้นทุน ราคาขาย กำไร และสต็อกของร้าน ',
          h('button', { class: 'link', onclick: renameShop }, 'เปลี่ยนชื่อร้าน'))),
    ),
    h('div', { class: 'seg', role: 'tablist', 'data-scroll': 'shop-tabs' },
      TABS.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(ui.shopTab === k), class: ui.shopTab === k ? 'on' : '', onclick: () => { ui.shopTab = k; refresh(); } }, l))),
    ...({ summary, sales, products, purchases, expenses, notes }[ui.shopTab] || summary)(),
  );
}

async function renameShop() {
  const v = await formDialog({ title: 'ชื่อร้าน', fields: [{ name: 'name', label: 'ชื่อร้าน', value: state.shop.name, required: true }] });
  if (v) update(s => { s.shop.name = v.name.trim(); });
}

// ---------- ช่วงเวลา ----------
function period() {
  const d = ui.shopDate;
  if (ui.shopPeriod === 'day') return { from: d, to: d, label: dateLabel(d, true) };
  if (ui.shopPeriod === 'week') {
    const from = weekStart(d), to = addDays(from, 6);
    return { from, to, label: `${dateLabel(from)} – ${dateLabel(to, true)}` };
  }
  const [y, m] = ym(d);
  const mm = String(m).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(daysInMonth(y, m)).padStart(2, '0')}`, label: `${MONTHS_FULL[m - 1]} ${be(y)}` };
}
function stepPeriod(dir) {
  const d = ui.shopDate;
  if (ui.shopPeriod === 'day') ui.shopDate = addDays(d, dir);
  else if (ui.shopPeriod === 'week') ui.shopDate = addDays(d, 7 * dir);
  else {
    let [y, m] = ym(d); m += dir;
    if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
    ui.shopDate = `${y}-${String(m).padStart(2, '0')}-01`;
  }
  refresh();
}
function periodBar({ withPeriod = true } = {}) {
  const p = period();
  return h('div', { class: 'toolbar', style: { justifyContent: 'space-between' } },
    withPeriod ? h('div', { class: 'seg' }, [['day', 'วัน'], ['week', 'สัปดาห์'], ['month', 'เดือน']].map(([k, l]) =>
      h('button', { class: ui.shopPeriod === k ? 'on' : '', onclick: () => { ui.shopPeriod = k; refresh(); } }, l))) : null,
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn icon sm', 'aria-label': 'ก่อนหน้า', onclick: () => stepPeriod(-1) }, '‹'),
      h('strong', { style: { minWidth: '9rem', textAlign: 'center' } }, p.label),
      h('button', { class: 'btn icon sm', 'aria-label': 'ถัดไป', onclick: () => stepPeriod(1) }, '›'),
      h('button', { class: 'btn sm ghost', onclick: () => { ui.shopDate = today(); refresh(); } }, 'วันนี้')),
  );
}

function stat(label, value, note, bad, cls = '') {
  return h('div', { class: 'card stat ' + cls },
    h('div', { class: 'stat-label' }, label),
    h('div', { class: 'stat-value' + (bad ? ' neg' : '') }, value),
    note ? h('div', { class: 'stat-note' }, note) : null);
}

// ---------- สรุป ----------
function summary() {
  const p = period();
  const r = shopReport(p.from, p.to);
  const low = state.shop.products.filter(x => (Number(x.low) || 0) > 0 && stockOf(x.id) <= x.low);

  const out = [
    h('section', { class: 'card' }, periodBar()),
    h('section', { class: 'stats s5' },
      stat('ยอดขาย', money(r.revenue), `${num(r.sales.reduce((s, x) => s + x.qty, 0))} ชิ้น`, false, 'hero'),
      stat('ต้นทุนสินค้าที่ขาย', money(r.cogs)),
      stat('กำไรขั้นต้น', money(r.gross), r.revenue ? `มาร์จิ้น ${pct(r.gross / r.revenue)}` : '', r.gross < 0),
      stat('ค่าใช้จ่ายร้าน', money(r.expensesTotal)),
      stat('กำไรสุทธิ', money(r.net), 'กำไรขั้นต้น − ค่าใช้จ่ายร้าน', r.net < 0),
    ),
  ];

  if (ui.shopPeriod !== 'day') {
    const days = [];
    for (let d = p.from; d <= p.to; d = addDays(d, 1)) days.push(d);
    const groups = days.map(d => {
      const x = shopReport(d, d);
      return {
        label: ui.shopPeriod === 'week' ? ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'][days.indexOf(d)] : String(Number(d.slice(8))),
        values: [x.revenue, x.net], strong: d === today(),
        tip: `<b>${esc(dateLabel(d, true))}</b><div><i class="sw s1"></i>ยอดขาย ${money(x.revenue)}</div><div><i class="sw s2"></i>กำไรสุทธิ ${money(x.net)}</div>`,
      };
    });
    const chart = h('div', { class: 'chart' });
    out.push(h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'ยอดขายและกำไรรายวัน'),
        h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'sw s1' }), 'ยอดขาย'), h('span', {}, h('i', { class: 'sw s2' }), 'กำไรสุทธิ'))),
      chart));
    requestAnimationFrame(() => barChart(chart, { groups, series: [{ cls: 's1' }, { cls: 's2' }], ariaLabel: 'ยอดขายและกำไรสุทธิรายวัน' }));
  }

  out.push(h('div', { class: 'grid c2' },
    h('section', { class: 'card flush' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'กำไรแยกตามสินค้า')),
      r.byProduct.length ? h('div', { class: 'sheet-wrap', 'data-scroll': 'byprod' }, h('table', { class: 'sheet' },
        h('thead', {}, h('tr', {}, h('th', { class: 'sticky' }, 'สินค้า'), h('th', { class: 'num' }, 'จำนวน'), h('th', { class: 'num' }, 'ยอดขาย'), h('th', { class: 'num' }, 'ต้นทุน'), h('th', { class: 'num' }, 'กำไร'))),
        h('tbody', {}, r.byProduct.map(x => h('tr', {},
          h('td', { class: 'sticky name' }, productName(x.productId)),
          h('td', { class: 'num' }, num(x.qty)), h('td', { class: 'num' }, money(x.revenue)), h('td', { class: 'num' }, money(x.cost)),
          h('td', { class: 'num ' + (x.revenue - x.cost < 0 ? 'neg' : 'pos') }, money(x.revenue - x.cost))))),
        h('tfoot', {}, h('tr', {}, h('td', { class: 'sticky' }, 'รวม'), h('td'), h('td', { class: 'num' }, money(r.revenue)), h('td', { class: 'num' }, money(r.cogs)), h('td', { class: 'num' }, money(r.gross)))),
      )) : h('div', { class: 'empty' }, 'ยังไม่มียอดขายในช่วงนี้'),
    ),
    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'สต็อกใกล้หมด')),
      low.length ? h('div', { class: 'list' }, low.map(x => h('div', { class: 'list-item' },
        h('div', {}, h('div', { class: 'li-title' }, x.name), h('div', { class: 'li-sub' }, `แจ้งเตือนเมื่อเหลือ ≤ ${num(x.low)} ${x.unit || ''}`)),
        h('div', { class: 'li-amt' }, h('span', { class: 'badge ' + (stockOf(x.id) <= 0 ? 'bad' : 'warn') }, `เหลือ ${num(stockOf(x.id))} ${x.unit || ''}`)),
      ))) : h('div', { class: 'empty' }, state.shop.products.length ? 'สต็อกยังเพียงพอทุกรายการ' : 'ยังไม่มีสินค้า เริ่มที่แท็บ "สินค้า & สต็อก"'),
      r.bought ? h('p', { class: 'small muted' }, `ซื้อของเข้าในช่วงนี้ ${money(r.bought)} (ไม่นับเป็นค่าใช้จ่าย เพราะต้นทุนถูกนับตอนขาย)`) : null,
    ),
  ));
  return out;
}

// ---------- บันทึกขาย ----------
function productOpts() { return state.shop.products.map(p => ({ value: p.id, label: p.name })); }

async function saleDialog(sale) {
  if (!state.shop.products.length) return toast('เพิ่มสินค้าก่อนนะ', 'bad');
  const pid = sale?.productId || state.shop.products[0].id;
  const p = state.shop.products.find(x => x.id === pid);
  const v = await formDialog({
    title: sale?.id ? 'แก้ไขการขาย' : 'บันทึกการขาย',
    fields: [
      { name: 'date', label: 'วันที่', type: 'date', value: sale?.date || ui.shopDate, required: true },
      { name: 'productId', label: 'สินค้า', type: 'select', value: pid, options: productOpts() },
      { name: 'qty', label: 'จำนวน', type: 'number', step: '0.01', min: '0.01', value: sale?.qty ?? 1, required: true },
      { name: 'price', label: 'ราคาขายต่อหน่วย (เว้นว่าง = ราคาปกติของสินค้า)', type: 'number', step: '0.01', min: 0, value: sale?.id ? sale.price : '' , placeholder: p ? String(p.price) : '' },
    ],
    danger: sale?.id ? 'ลบ' : null,
  });
  if (!v) return;
  if (v === '__delete') return removeFrom('sales', sale, `ลบการขาย ${productName(sale.productId)}?`);
  const prod = state.shop.products.find(x => x.id === v.productId);
  const price = v.price === '' ? Number(prod.price) || 0 : round2(parseNum(v.price));
  update(s => {
    if (sale?.id) {
      const t = s.shop.sales.find(x => x.id === sale.id);
      const cost = t.productId === v.productId ? t.cost : Number(prod.cost) || 0;
      Object.assign(t, { date: v.date, productId: v.productId, qty: round2(parseNum(v.qty)), price, cost });
    } else {
      s.shop.sales.push({ id: uid(), date: v.date, productId: v.productId, qty: round2(parseNum(v.qty)), price, cost: Number(prod.cost) || 0 });
    }
  });
  ui.shopDate = v.date;
}

function quickSell(p) {
  update(s => s.shop.sales.push({ id: uid(), date: ui.shopDate, productId: p.id, qty: 1, price: Number(p.price) || 0, cost: Number(p.cost) || 0 }));
  toast(`ขาย ${p.name} 1 ${p.unit || 'ชิ้น'} ✦`);
}

function sales() {
  const p = period();
  const r = shopReport(p.from, p.to);
  const list = [...r.sales].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return [
    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, `ขายด่วน · ${dateLabel(ui.shopDate, true)}`),
        h('button', { class: 'btn sm primary', onclick: () => saleDialog() }, '+ บันทึกการขาย')),
      state.shop.products.length
        ? h('div', { class: 'quick' }, state.shop.products.map(x => h('button', { class: 'btn', onclick: () => quickSell(x) }, `${x.name} · ${money(x.price)}`)))
        : h('div', { class: 'empty' }, 'ยังไม่มีสินค้า เพิ่มที่แท็บ "สินค้า & สต็อก"'),
      h('p', { class: 'small muted', style: { marginBottom: 0 } }, 'แตะชื่อสินค้าเพื่อบันทึกขาย 1 หน่วยในวันที่เลือก · ขายหลายชิ้นหรือราคาพิเศษ ใช้ปุ่ม "+ บันทึกการขาย"'),
    ),
    h('section', { class: 'card' },
      periodBar(),
      h('div', { class: 'toolbar', style: { margin: '.8rem 0 .2rem', justifyContent: 'space-between' } },
        h('span', { class: 'badge info' }, `ยอดขาย ${money(r.revenue)}`), h('span', { class: 'badge good' }, `กำไรขั้นต้น ${money(r.gross)}`)),
      list.length ? h('div', { class: 'list' }, list.map(x => h('div', { class: 'list-item' },
        h('div', {}, h('div', { class: 'li-title' }, `${productName(x.productId)} × ${num(x.qty)}`),
          h('div', { class: 'li-sub' }, `${dateLabel(x.date)} · ${money(x.price)}/หน่วย · ต้นทุน ${money(x.cost)} · กำไร ${money((x.price - x.cost) * x.qty)}`)),
        h('div', { class: 'li-amt' }, money(x.qty * x.price)),
        h('div', { class: 'li-actions' }, h('button', { class: 'link', onclick: () => saleDialog(x) }, 'แก้ไข'),
          h('button', { class: 'link danger', onclick: () => removeFrom('sales', x, `ลบการขาย ${productName(x.productId)}?`) }, 'ลบ')),
      ))) : h('div', { class: 'empty' }, 'ยังไม่มีการขายในช่วงนี้'),
    ),
  ];
}

// ---------- สินค้า ----------
async function productDialog(p) {
  const v = await formDialog({
    title: p ? 'แก้ไขสินค้า' : 'เพิ่มสินค้า',
    fields: [
      { name: 'name', label: 'ชื่อสินค้า', value: p?.name, required: true },
      { name: 'unit', label: 'หน่วย', value: p?.unit ?? 'ชิ้น', placeholder: 'ชิ้น / แก้ว / กล่อง' },
      { name: 'cost', label: 'ต้นทุนต่อหน่วย (บาท)', type: 'number', step: '0.01', min: 0, value: p?.cost ?? '', required: true },
      { name: 'price', label: 'ราคาขายต่อหน่วย (บาท)', type: 'number', step: '0.01', min: 0, value: p?.price ?? '', required: true },
      { name: 'opening', label: 'สต็อกตั้งต้น', type: 'number', step: '0.01', value: p?.opening ?? 0, hint: 'จำนวนที่มีอยู่ก่อนเริ่มจด หลังจากนี้ใช้ "ซื้อของเข้า" เพื่อเพิ่มสต็อก' },
      { name: 'low', label: 'เตือนเมื่อสต็อกเหลือไม่เกิน', type: 'number', step: '0.01', min: 0, value: p?.low ?? '' },
    ],
    danger: p ? 'ลบสินค้า' : null,
  });
  if (!v) return;
  if (v === '__delete') {
    const used = state.shop.sales.some(x => x.productId === p.id) || state.shop.purchases.some(x => x.productId === p.id);
    if (!(await confirmDialog(`ลบ "${p.name}"?` + (used ? ' ประวัติการขาย/ซื้อยังอยู่ แต่จะแสดงเป็น "สินค้าที่ลบแล้ว"' : ''), 'ลบ'))) return;
    return update(s => { s.shop.products = s.shop.products.filter(x => x.id !== p.id); });
  }
  const data = { name: v.name.trim(), unit: v.unit.trim(), cost: round2(parseNum(v.cost)), price: round2(parseNum(v.price)), opening: round2(parseNum(v.opening)), low: v.low === '' ? 0 : round2(parseNum(v.low)) };
  update(s => {
    if (p) Object.assign(s.shop.products.find(x => x.id === p.id), data);
    else s.shop.products.push({ id: uid(), ...data });
  });
}

function products() {
  const list = state.shop.products;
  const value = round2(list.reduce((s, p) => s + Math.max(stockOf(p.id), 0) * (Number(p.cost) || 0), 0));
  return [
    h('section', { class: 'toolbar', style: { justifyContent: 'space-between' } },
      h('span', { class: 'badge info' }, `${list.length} สินค้า · มูลค่าสต็อก (ทุน) ${money(value)}`),
      h('button', { class: 'btn primary', onclick: () => productDialog() }, '+ เพิ่มสินค้า')),
    list.length ? h('section', { class: 'products' }, list.map(p => {
      const stock = stockOf(p.id);
      const margin = p.price > 0 ? (p.price - p.cost) / p.price : 0;
      const lowState = stock <= 0 ? 'bad' : p.low > 0 && stock <= p.low ? 'warn' : 'good';
      return h('article', { class: 'card product', tabindex: 0, onclick: () => productDialog(p), onkeydown: e => { if (e.key === 'Enter') productDialog(p); } },
        h('div', { class: 'p-name' }, p.name),
        h('div', { class: 'p-row' }, 'ต้นทุน', h('b', {}, money(p.cost))),
        h('div', { class: 'p-row' }, 'ราคาขาย', h('b', {}, money(p.price))),
        h('div', { class: 'p-row' }, 'กำไร/หน่วย', h('b', { class: p.price - p.cost < 0 ? 'neg' : 'pos' }, `${money(p.price - p.cost)} (${pct(margin)})`)),
        h('div', { class: 'p-row' }, 'คงเหลือ', h('span', { class: 'badge ' + lowState }, `${num(stock)} ${p.unit || ''}`)),
      );
    })) : h('section', { class: 'card' }, h('div', { class: 'empty' }, 'ยังไม่มีสินค้า กด "+ เพิ่มสินค้า" เพื่อเริ่ม')),
  ];
}

// ---------- ซื้อของเข้า ----------
async function purchaseDialog(x) {
  if (!state.shop.products.length) return toast('เพิ่มสินค้าก่อนนะ', 'bad');
  const pid = x?.productId || state.shop.products[0].id;
  const prod = state.shop.products.find(p => p.id === pid);
  const v = await formDialog({
    title: x ? 'แก้ไขการซื้อเข้า' : 'ซื้อของเข้าสต็อก',
    fields: [
      { name: 'date', label: 'วันที่', type: 'date', value: x?.date || ui.shopDate, required: true },
      { name: 'productId', label: 'สินค้า', type: 'select', value: pid, options: productOpts() },
      { name: 'qty', label: 'จำนวน', type: 'number', step: '0.01', min: '0.01', value: x?.qty ?? '', required: true },
      { name: 'unitCost', label: 'ต้นทุนต่อหน่วย (บาท)', type: 'number', step: '0.01', min: 0, value: x?.unitCost ?? prod?.cost ?? '', required: true },
      { name: 'setCost', label: 'อัปเดตต้นทุนของสินค้าเป็นราคานี้ (ใช้กับการขายครั้งถัดไป)', type: 'checkbox', value: !x },
    ],
    danger: x ? 'ลบ' : null,
  });
  if (!v) return;
  if (v === '__delete') return removeFrom('purchases', x, 'ลบรายการซื้อเข้านี้? สต็อกจะลดลงตาม');
  const data = { date: v.date, productId: v.productId, qty: round2(parseNum(v.qty)), unitCost: round2(parseNum(v.unitCost)) };
  update(s => {
    if (x) Object.assign(s.shop.purchases.find(p => p.id === x.id), data);
    else s.shop.purchases.push({ id: uid(), ...data });
    if (v.setCost) { const p = s.shop.products.find(p => p.id === v.productId); if (p) p.cost = data.unitCost; }
  });
}

function purchases() {
  const p = period();
  const r = shopReport(p.from, p.to);
  const list = [...r.purchases].sort((a, b) => b.date.localeCompare(a.date));
  return [h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'ซื้อของเข้าสต็อก'), h('button', { class: 'btn sm primary', onclick: () => purchaseDialog() }, '+ ซื้อเข้า')),
    periodBar(),
    h('div', { style: { margin: '.8rem 0 .2rem' } }, h('span', { class: 'badge info' }, `รวม ${money(r.bought)}`)),
    list.length ? h('div', { class: 'list' }, list.map(x => h('div', { class: 'list-item' },
      h('div', {}, h('div', { class: 'li-title' }, `${productName(x.productId)} + ${num(x.qty)}`), h('div', { class: 'li-sub' }, `${dateLabel(x.date)} · ${money(x.unitCost)}/หน่วย`)),
      h('div', { class: 'li-amt' }, money(x.qty * x.unitCost)),
      h('div', { class: 'li-actions' }, h('button', { class: 'link', onclick: () => purchaseDialog(x) }, 'แก้ไข'),
        h('button', { class: 'link danger', onclick: () => removeFrom('purchases', x, 'ลบรายการซื้อเข้านี้? สต็อกจะลดลงตาม') }, 'ลบ'))))) : h('div', { class: 'empty' }, 'ยังไม่มีการซื้อเข้าในช่วงนี้'),
  )];
}

// ---------- ค่าใช้จ่ายร้าน ----------
async function expenseDialog(x) {
  const v = await formDialog({
    title: x ? 'แก้ไขค่าใช้จ่ายร้าน' : 'ค่าใช้จ่ายร้าน',
    fields: [
      { name: 'date', label: 'วันที่', type: 'date', value: x?.date || ui.shopDate, required: true },
      { name: 'name', label: 'รายการ', value: x?.name, required: true, placeholder: 'ค่าเช่า / ค่าไฟ / ค่าแพ็กเกจ' },
      { name: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', step: '0.01', min: '0.01', value: x?.amount ?? '', required: true },
    ],
    danger: x ? 'ลบ' : null,
  });
  if (!v) return;
  if (v === '__delete') return removeFrom('expenses', x, `ลบ "${x.name}"?`);
  const data = { date: v.date, name: v.name.trim(), amount: round2(parseNum(v.amount)) };
  update(s => { if (x) Object.assign(s.shop.expenses.find(e => e.id === x.id), data); else s.shop.expenses.push({ id: uid(), ...data }); });
}

function expenses() {
  const p = period();
  const r = shopReport(p.from, p.to);
  const list = [...r.expenses].sort((a, b) => b.date.localeCompare(a.date));
  return [h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'ค่าใช้จ่ายร้าน'), h('button', { class: 'btn sm primary', onclick: () => expenseDialog() }, '+ เพิ่ม')),
    periodBar(),
    h('div', { style: { margin: '.8rem 0 .2rem' } }, h('span', { class: 'badge info' }, `รวม ${money(r.expensesTotal)}`)),
    list.length ? h('div', { class: 'list' }, list.map(x => h('div', { class: 'list-item' },
      h('div', {}, h('div', { class: 'li-title' }, x.name), h('div', { class: 'li-sub' }, dateLabel(x.date, true))),
      h('div', { class: 'li-amt' }, money(x.amount)),
      h('div', { class: 'li-actions' }, h('button', { class: 'link', onclick: () => expenseDialog(x) }, 'แก้ไข'),
        h('button', { class: 'link danger', onclick: () => removeFrom('expenses', x, `ลบ "${x.name}"?`) }, 'ลบ'))))) : h('div', { class: 'empty' }, 'ยังไม่มีค่าใช้จ่ายในช่วงนี้'),
  )];
}

// ---------- โน้ต ----------
async function noteDialog(n) {
  const v = await formDialog({
    title: n ? 'แก้ไขโน้ต' : 'โน้ตใหม่',
    fields: [
      { name: 'title', label: 'หัวข้อ', value: n?.title, required: true, placeholder: 'ไอเดียเมนู / ร้านวัตถุดิบ / แผนเปิดร้าน' },
      { name: 'body', label: 'รายละเอียด', type: 'textarea', value: n?.body, rows: 8 },
    ],
    danger: n ? 'ลบโน้ต' : null,
  });
  if (!v) return;
  if (v === '__delete') return removeFrom('notes', n, `ลบโน้ต "${n.title}"?`);
  update(s => {
    if (n) Object.assign(s.shop.notes.find(x => x.id === n.id), { title: v.title.trim(), body: v.body, updated: today() });
    else s.shop.notes.unshift({ id: uid(), title: v.title.trim(), body: v.body, updated: today() });
  });
}

function notes() {
  const list = state.shop.notes;
  return [
    h('section', { class: 'toolbar', style: { justifyContent: 'flex-end' } }, h('button', { class: 'btn primary', onclick: () => noteDialog() }, '+ โน้ตใหม่')),
    list.length ? h('section', { class: 'notes' }, list.map(n => h('article', { class: 'card note', tabindex: 0, onclick: () => noteDialog(n), onkeydown: e => { if (e.key === 'Enter') noteDialog(n); } },
      h('h4', {}, n.title), h('div', { class: 'small muted' }, dateLabel(n.updated, true)), n.body ? h('p', {}, n.body) : null)))
      : h('section', { class: 'card' }, h('div', { class: 'empty' }, 'จดไอเดียร้าน แผนงาน หรือรายชื่อร้านวัตถุดิบไว้ที่นี่')),
  ];
}

async function removeFrom(key, x, msg) {
  if (!(await confirmDialog(msg, 'ลบ'))) return;
  update(s => { s.shop[key] = s.shop[key].filter(i => i.id !== x.id); });
}
