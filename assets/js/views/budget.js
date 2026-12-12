// แท็บงบรายเดือน: รายได้ตั้งต้น, งบ/ใช้จริง/คงเหลือ ต่อรายการ, มุมมองทั้งปีแบบ sheet
import { state, update, ensureYear, yearList, monthSheet, monthIncome, itemBudget, entriesFor, newYear } from '../store.js';
import { h, money, num, round2, MONTHS, MONTHS_FULL, be, uid, cellInput, formDialog, confirmDialog, toast, today, ym } from '../util.js';
import { ui } from '../ui.js';
import { itemEntriesDialog } from './log.js';

export default function budget(root) {
  ensureYear(ui.year);
  root.append(...[
    header(),
    ui.budgetMode === 'month' ? monthChips() : null,
    ...(ui.budgetMode === 'month' ? monthView() : yearView()),
  ].filter(Boolean));
  // เลื่อนชิปเดือนที่เลือกให้อยู่กลางจอ (มือถือเห็นไม่ครบ 12 เดือน)
  requestAnimationFrame(() => {
    const chips = root.querySelector('.chips'), on = chips?.querySelector('.chip.on');
    if (on) chips.scrollLeft = on.offsetLeft - chips.clientWidth / 2 + on.offsetWidth / 2;
  });
}

function header() {
  const years = yearList();
  return h('section', { class: 'page-head' },
    h('div', {},
      h('h1', { class: 'page-title display' }, 'งบรายเดือน'),
      h('p', { class: 'page-sub' }, ui.budgetMode === 'month' ? `${MONTHS_FULL[ui.month - 1]} ${be(ui.year)}` : `ทั้งปี ${be(ui.year)}`),
    ),
    h('div', { class: 'toolbar' },
      h('select', { 'aria-label': 'เลือกปี', style: { width: 'auto' }, onchange: e => { ui.year = Number(e.target.value); rerenderSoon(); } },
        years.map(y => h('option', { value: y, selected: y === ui.year }, `ปี ${be(y)}`))),
      h('button', { class: 'btn sm', onclick: addYear }, '+ เพิ่มปี'),
      h('div', { class: 'seg', role: 'tablist' },
        [['month', 'รายเดือน'], ['year', 'ทั้งปี']].map(([k, l]) =>
          h('button', { class: ui.budgetMode === k ? 'on' : '', role: 'tab', 'aria-selected': String(ui.budgetMode === k), onclick: () => { ui.budgetMode = k; rerenderSoon(); } }, l))),
    ),
  );
}

// เปลี่ยนเฉพาะหน้าจอ (ไม่ได้แก้ข้อมูล) → ขอให้ main วาดใหม่ผ่าน hashchange แบบไม่เปลี่ยน hash
function rerenderSoon() { window.dispatchEvent(new HashChangeEvent('hashchange')); }

function monthChips() {
  return h('div', { class: 'chips', 'data-scroll': 'chips' },
    MONTHS.map((label, i) => {
      const m = i + 1;
      const over = monthSheet(ui.year, m).rows.some(r => r.remain < 0);
      return h('button', {
        class: 'chip' + (m === ui.month ? ' on' : ''), 'aria-pressed': String(m === ui.month),
        title: over ? 'มีรายการที่ใช้เกินงบ' : '',
        onclick: () => { ui.month = m; rerenderSoon(); },
      }, label, over ? h('span', { class: 'pip', 'aria-label': 'มีรายการเกินงบ' }) : null);
    }));
}

// ---------------- รายเดือน ----------------
function monthView() {
  const y = ui.year, m = ui.month;
  const s = monthSheet(y, m);
  const inc = s.income;
  const yr = ensureYear(y);

  const incomeCard = h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('h2', { class: 'card-title' }, 'งบตั้งต้นเดือนนี้'),
      h('button', { class: 'link', onclick: () => editIncome(y) }, 'ตั้งค่ารายได้ของปี'),
    ),
    h('table', { class: 'sheet' },
      h('tbody', {},
        h('tr', {},
          h('td', {}, 'เงินเดือน', inc.salaryOverridden ? h('div', { class: 'small muted' }, `เฉพาะเดือนนี้ · ปกติ ${money(yr.income.salary)} `,
            h('button', { class: 'link', onclick: () => setIncomeMonth(y, m, 'salary', undefined) }, 'ใช้ค่าปกติ')) : null),
          h('td', { class: 'num' }, cellInput(inc.salary, v => setIncomeMonth(y, m, 'salary', v === '' ? undefined : v), { cls: inc.salaryOverridden ? 'override' : '' })),
        ),
        h('tr', {}, h('td', {}, 'ประกันสังคม', h('div', { class: 'small muted' }, ruleText(yr.income.sso))), h('td', { class: 'num minus' }, '−' + money(inc.sso))),
        h('tr', {}, h('td', {}, 'กองทุนสำรองเลี้ยงชีพ', pvdRate(y, m, yr, inc)), h('td', { class: 'num minus' }, '−' + money(inc.pvd))),
        h('tr', {}, h('td', {}, 'รายรับอื่นเดือนนี้', h('div', { class: 'small muted' }, 'เช่น โบนัส OT (ไม่บังคับ)')),
          h('td', { class: 'num' }, cellInput(inc.extra || '', v => setIncomeMonth(y, m, 'extra', v === '' ? undefined : v), { placeholder: '0' }))),
      ),
      h('tfoot', {}, h('tr', {}, h('td', {}, 'งบตั้งต้น'), h('td', { class: 'num' }, money(inc.net)))),
    ),
  );

  const stats = h('section', { class: 'stats two' },
    stat('งบตั้งต้น', money(inc.net), 'เงินเดือน − ประกันสังคม − กองทุน', 'hero'),
    stat('ตั้งงบไว้รวม', money(s.budget), s.unallocated >= 0 ? `ยังไม่ได้จัดสรร ${money(s.unallocated)}` : `ตั้งงบเกินรายได้ ${money(-s.unallocated)}`, '', s.unallocated < 0),
    stat('ใช้จริง', money(s.actual), s.budget ? `${Math.round((s.actual / s.budget) * 100)}% ของงบ` : ''),
    stat('เงินเหลือจริง', money(s.left), 'งบตั้งต้น − ใช้จริง', '', s.left < 0),
  );

  const rows = s.rows.map(r => {
    const ratio = r.budget > 0 ? r.actual / r.budget : r.actual > 0 ? 2 : 0;
    return h('tr', {},
      h('td', { class: 'sticky name' }, h('span', { class: 'clickable', onclick: () => editItem(y, r.item) }, r.item.name),
        r.remain < 0 ? [' ', h('span', { class: 'badge bad' }, '⚠ เกินงบ')] : null),
      h('td', { class: 'num' }, cellInput(r.budget, v => setItemMonth(y, r.item.id, m, v), { cls: r.overridden ? 'override' : '' })),
      h('td', { class: 'num' }, h('button', { class: 'link', 'data-key': `act-${r.item.id}`, onclick: () => itemEntriesDialog(y, m, r.item) }, money(r.actual))),
      h('td', { class: 'num ' + (r.remain < 0 ? 'neg' : r.remain > 0 ? 'pos' : '') }, money(r.remain)),
      h('td', { class: 'col-bar' }, h('div', { class: 'bar-track', title: `${Math.round(ratio * 100)}%` },
        h('div', { class: 'bar-fill' + (ratio > 1 ? ' over' : ratio >= 0.8 ? ' warn' : ''), style: { width: Math.min(ratio, 1) * 100 + '%' } }))),
    );
  });
  if (s.orphan) rows.push(h('tr', { class: 'sub' }, h('td', { class: 'sticky' }, 'รายการที่ถูกลบไปแล้ว'), h('td'), h('td', { class: 'num' }, money(s.orphan)), h('td'), h('td')));

  const sheet = h('section', { class: 'card flush' },
    h('div', { class: 'card-head' },
      h('h2', { class: 'card-title' }, `ค่าใช้จ่าย ${MONTHS_FULL[m - 1]}`),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn sm', onclick: () => addItem(y) }, '+ เพิ่มรายการ'),
        h('a', { class: 'btn sm primary', href: '#/log' }, '+ จดรายจ่าย'),
      )),
    h('div', { class: 'sheet-wrap', 'data-scroll': 'month-sheet' },
      h('table', { class: 'sheet' },
        h('thead', {}, h('tr', {}, h('th', { class: 'sticky' }, 'รายการ'), h('th', { class: 'num' }, 'งบ'), h('th', { class: 'num' }, 'ใช้จริง'), h('th', { class: 'num' }, 'คงเหลือ'), h('th', { class: 'col-bar' }, 'ใช้ไป'))),
        h('tbody', {}, rows.length ? rows : h('tr', {}, h('td', { colspan: 5 }, h('div', { class: 'empty' }, 'ยังไม่มีรายการ กด "+ เพิ่มรายการ"')))),
        h('tfoot', {}, h('tr', {},
          h('td', { class: 'sticky' }, 'รวม'),
          h('td', { class: 'num' }, money(s.budget)),
          h('td', { class: 'num' }, money(s.actual)),
          h('td', { class: 'num ' + (s.remain < 0 ? 'neg' : '') }, money(s.remain)),
          h('td', { class: 'col-bar' }))),
      )),
    h('p', { class: 'small muted', style: { padding: '0 1.1rem 1rem', margin: '.6rem 0 0' } },
      'แตะช่อง "งบ" เพื่อแก้เฉพาะเดือนนี้ (ช่องสีชมพู = ต่างจากค่าปกติ) · แตะชื่อรายการเพื่อแก้งบปกติทุกเดือน · แตะยอด "ใช้จริง" เพื่อดูและจดรายการ'),
  );

  return [h('div', { class: 'grid side' }, incomeCard, h('div', { class: 'grid' }, stats)), sheet];
}

function stat(label, value, note = '', cls = '', bad = false) {
  return h('div', { class: 'card stat ' + cls },
    h('div', { class: 'stat-label' }, label),
    h('div', { class: 'stat-value' + (bad ? ' neg' : '') }, value),
    note ? h('div', { class: 'stat-note' }, note) : null);
}

// ช่องปรับ % กองทุนสำรองฯ: แก้แล้วมีผลเฉพาะเดือนที่เลือก
function pvdRate(y, m, yr, inc) {
  const base = yr.income.pvd;
  if (base.mode === 'amount' && !inc.pvdOverridden) return h('div', { class: 'small muted' }, ruleText(base));
  const input = cellInput(inc.pvdRule.value || 0, v => {
    const val = v === '' ? undefined : Math.min(100, Math.max(0, v));
    const same = val === undefined || (base.mode === 'percent' && round2(val) === round2(base.value || 0));
    setIncomeMonth(y, m, 'pvd', same ? undefined : val);
    toast(same ? `${MONTHS_FULL[m - 1]} ใช้ค่าปกติของปีแล้ว` : `กองทุนสำรองฯ ${num(val)}% เฉพาะ${MONTHS_FULL[m - 1]}`);
  }, { cls: 'rate-input' + (inc.pvdOverridden ? ' override' : '') });
  input.setAttribute('aria-label', 'เปอร์เซ็นต์กองทุนสำรองเลี้ยงชีพของเดือนนี้');
  input.dataset.key = 'pvd-rate';
  return h('div', {},
    h('div', { class: 'rate small muted' }, input, '% ของเงินเดือน'),
    inc.pvdOverridden ? h('div', { class: 'small muted' }, `เฉพาะเดือนนี้ · ปกติ ${ruleText(base)} `,
      h('button', { class: 'link', onclick: () => setIncomeMonth(y, m, 'pvd', undefined) }, 'ใช้ค่าปกติ')) : null);
}

function ruleText(r) {
  if (!r) return '';
  if (r.mode === 'amount') return `คงที่ ${money(r.value || 0)}/เดือน`;
  return `${num(r.value || 0)}% ของเงินเดือน` + (r.cap > 0 ? ` สูงสุด ${money(r.cap)}` : '');
}

// ---------------- ทั้งปี ----------------
function yearView() {
  const y = ui.year;
  const yr = ensureYear(y);
  const sheets = Array.from({ length: 12 }, (_, i) => monthSheet(y, i + 1));
  const metric = ui.yearMetric;
  const sum = a => round2(a.reduce((s, v) => s + v, 0));
  const nowM = ym(today())[0] === y ? ym(today())[1] : 0;

  const monthHead = MONTHS.map((l, i) => h('th', { class: 'num' },
    h('button', { class: 'link', style: { fontWeight: i + 1 === nowM ? 700 : 500 }, onclick: () => { ui.month = i + 1; ui.budgetMode = 'month'; rerenderSoon(); } }, l)));

  const incomeRow = (label, pick, cls = '') => {
    const vals = sheets.map(s => pick(s.income));
    return h('tr', { class: cls }, h('td', { class: 'sticky' }, label), vals.map(v => h('td', { class: 'num' }, money(v))), h('td', { class: 'num' }, money(sum(vals))));
  };

  const itemRows = yr.items.map((item, idx) => {
    const vals = sheets.map(s => s.rows[idx]);
    return h('tr', {},
      h('td', { class: 'sticky name' }, h('span', { class: 'clickable', onclick: () => editItem(y, item) }, item.name)),
      vals.map((r, i) => {
        if (metric === 'budget') return h('td', { class: 'num' }, cellInput(r.budget, v => setItemMonth(y, item.id, i + 1, v), { cls: r.overridden ? 'override' : '' }));
        const v = metric === 'actual' ? r.actual : r.remain;
        return h('td', { class: 'num' + (metric === 'remain' && v < 0 ? ' neg' : '') },
          metric === 'actual' ? h('button', { class: 'link', onclick: () => itemEntriesDialog(y, i + 1, item) }, money(v)) : money(v));
      }),
      h('td', { class: 'num' }, money(sum(vals.map(r => metric === 'budget' ? r.budget : metric === 'actual' ? r.actual : r.remain)))),
    );
  });

  const totals = sheets.map(s => metric === 'budget' ? s.budget : metric === 'actual' ? s.actual : s.remain);
  const left = sheets.map(s => s.left);

  return [
    h('section', { class: 'card flush' },
      h('div', { class: 'card-head' },
        h('h2', { class: 'card-title' }, `ภาพรวมปี ${be(y)}`),
        h('div', { class: 'seg' }, [['budget', 'งบ'], ['actual', 'ใช้จริง'], ['remain', 'คงเหลือ']].map(([k, l]) =>
          h('button', { class: metric === k ? 'on' : '', onclick: () => { ui.yearMetric = k; rerenderSoon(); } }, l))),
      ),
      h('div', { class: 'sheet-wrap tall', 'data-scroll': 'year-sheet' },
        h('table', { class: 'sheet' },
          h('thead', {}, h('tr', {}, h('th', { class: 'sticky' }, 'รายการ'), monthHead, h('th', { class: 'num' }, 'รวมทั้งปี'))),
          h('tbody', {},
            incomeRow('เงินเดือน', i => i.salary, 'sub'),
            incomeRow('ประกันสังคม', i => -i.sso, 'sub'),
            incomeRow('กองทุนสำรองฯ', i => -i.pvd, 'sub'),
            sheets.some(s => s.income.extra) ? incomeRow('รายรับอื่น', i => i.extra, 'sub') : null,
            incomeRow('งบตั้งต้น', i => i.net, 'group'),
            itemRows,
          ),
          h('tfoot', {},
            h('tr', {}, h('td', { class: 'sticky' }, metric === 'budget' ? 'งบรวม' : metric === 'actual' ? 'ใช้จริงรวม' : 'คงเหลือจากงบ'),
              totals.map(v => h('td', { class: 'num' + (v < 0 ? ' neg' : '') }, money(v))), h('td', { class: 'num' }, money(sum(totals)))),
            h('tr', {}, h('td', { class: 'sticky' }, 'เงินเหลือจริง'),
              left.map(v => h('td', { class: 'num' + (v < 0 ? ' neg' : '') }, money(v))), h('td', { class: 'num' }, money(sum(left)))),
          ),
        )),
      h('p', { class: 'small muted', style: { padding: '0 1.1rem 1rem', margin: '.6rem 0 0' } },
        'เลือก "งบ" เพื่อแก้งบแต่ละเดือนได้ในตาราง · แตะชื่อเดือนเพื่อเปิดดูเดือนนั้น'),
    ),
  ];
}

// ---------------- การแก้ไข ----------------
function setIncomeMonth(y, m, key, v) {
  update(s => {
    const months = s.years[y].incomeMonths;
    const o = { ...(months[m] || {}) };
    if (v === undefined) delete o[key]; else o[key] = round2(v);
    if (Object.keys(o).length) months[m] = o; else delete months[m];
  });
}

function setItemMonth(y, itemId, m, v) {
  update(s => {
    const item = s.years[y].items.find(i => i.id === itemId);
    if (!item) return;
    if (v === '' || round2(v) === round2(item.budget)) delete item.months[m];
    else item.months[m] = round2(v);
  });
}

async function editIncome(y) {
  const inc = ensureYear(y).income;
  const modeOpts = [{ value: 'percent', label: 'เปอร์เซ็นต์ของเงินเดือน' }, { value: 'amount', label: 'จำนวนเงินคงที่' }];
  const v = await formDialog({
    title: `รายได้ปี ${be(y)}`,
    fields: [
      { name: 'salary', label: 'เงินเดือน (บาท/เดือน)', type: 'number', step: '0.01', min: 0, value: inc.salary, required: true },
      { name: 'ssoMode', label: 'ประกันสังคม คิดแบบ', type: 'select', options: modeOpts, value: inc.sso.mode },
      { name: 'ssoValue', label: 'ประกันสังคม (% หรือ บาท)', type: 'number', step: '0.01', min: 0, value: inc.sso.value },
      { name: 'ssoCap', label: 'ประกันสังคม สูงสุดต่อเดือน (บาท, ถ้าคิดเป็น %)', type: 'number', step: '0.01', min: 0, value: inc.sso.cap ?? '', hint: 'ปี 2569 เพดานคือ 5% ของค่าจ้างไม่เกิน 17,500 = 875 บาท ตรวจกับสลิปเงินเดือนของคุณอีกที' },
      { name: 'pvdMode', label: 'กองทุนสำรองเลี้ยงชีพ คิดแบบ', type: 'select', options: modeOpts, value: inc.pvd.mode },
      { name: 'pvdValue', label: 'กองทุนสำรองเลี้ยงชีพ (% หรือ บาท)', type: 'number', step: '0.01', min: 0, value: inc.pvd.value },
    ],
  });
  if (!v) return;
  update(s => {
    s.years[y].income = {
      salary: round2(v.salary),
      sso: { mode: v.ssoMode, value: round2(v.ssoValue), cap: v.ssoCap === '' ? 0 : round2(v.ssoCap) },
      pvd: { mode: v.pvdMode, value: round2(v.pvdValue) },
    };
  });
  toast('บันทึกรายได้แล้ว');
}

async function addItem(y) {
  const v = await formDialog({
    title: 'เพิ่มรายการค่าใช้จ่าย',
    fields: [
      { name: 'name', label: 'ชื่อรายการ', required: true, placeholder: 'เช่น บัตรเครดิต' },
      { name: 'budget', label: 'งบต่อเดือน (บาท)', type: 'number', step: '0.01', min: 0, value: '' },
    ],
    submitLabel: 'เพิ่ม',
  });
  if (!v) return;
  update(s => { s.years[y].items.push({ id: uid(), name: v.name.trim(), budget: round2(v.budget), months: {} }); });
}

async function editItem(y, item) {
  const yr = ensureYear(y);
  const idx = yr.items.findIndex(i => i.id === item.id);
  const v = await formDialog({
    title: 'แก้ไขรายการ',
    fields: [
      { name: 'name', label: 'ชื่อรายการ', value: item.name, required: true },
      { name: 'budget', label: 'งบปกติต่อเดือน (บาท)', type: 'number', step: '0.01', min: 0, value: item.budget, hint: 'ใช้กับทุกเดือนที่ไม่ได้ตั้งงบเฉพาะไว้' },
      { name: 'clear', label: 'ล้างงบเฉพาะเดือนทั้งหมด ให้ทุกเดือนใช้งบปกติ', type: 'checkbox', value: false },
      { name: 'pos', label: 'ลำดับ', type: 'select', value: 'keep', options: [
        { value: 'keep', label: 'ไม่ย้าย' }, { value: 'up', label: 'เลื่อนขึ้น' }, { value: 'down', label: 'เลื่อนลง' }, { value: 'top', label: 'ไว้บนสุด' }, { value: 'bottom', label: 'ไว้ล่างสุด' }] },
    ],
    danger: 'ลบรายการ',
  });
  if (!v) return;
  if (v === '__delete') {
    const n = state.entries.filter(e => e.itemId === item.id && e.date.startsWith(String(y))).length;
    const ok = await confirmDialog(`ลบ "${item.name}" ออกจากปี ${be(y)}?` + (n ? ` รายจ่ายที่จดไว้ในปีนี้ ${n} รายการจะถูกลบด้วย` : ''), 'ลบ');
    if (!ok) return;
    update(s => {
      s.years[y].items = s.years[y].items.filter(i => i.id !== item.id);
      s.entries = s.entries.filter(e => !(e.itemId === item.id && e.date.startsWith(String(y))));
    });
    return;
  }
  update(s => {
    const items = s.years[y].items;
    const it = items[idx];
    it.name = v.name.trim();
    it.budget = round2(v.budget);
    if (v.clear) it.months = {};
    const move = { up: idx - 1, down: idx + 1, top: 0, bottom: items.length - 1 }[v.pos];
    if (move !== undefined && move >= 0 && move < items.length && move !== idx) {
      items.splice(idx, 1);
      items.splice(move, 0, it);
    }
  });
}

async function addYear() {
  const years = yearList();
  const next = (years.length ? Math.max(...years) : ym(today())[0] - 1) + 1;
  const v = await formDialog({
    title: 'เพิ่มปีใหม่',
    fields: [
      { name: 'year', label: 'ปี (พ.ศ.)', type: 'number', value: be(next), required: true, min: 2500 },
      { name: 'copy', label: years.length ? 'คัดลอกรายได้และรายการค่าใช้จ่ายจากปีก่อนหน้า' : 'ใช้รายการเริ่มต้น', type: 'checkbox', value: true },
    ],
    submitLabel: 'เพิ่ม',
  });
  if (!v) return;
  const y = Number(v.year) - 543;
  if (!(y > 1900 && y < 2600)) return toast('ปีไม่ถูกต้อง', 'bad');
  if (state.years[y]) { ui.year = y; rerenderSoon(); return toast('มีปีนี้อยู่แล้ว'); }
  const prev = years.filter(n => n < y).sort((a, b) => b - a)[0];
  update(s => { s.years[y] = newYear(y, v.copy && prev ? s.years[prev] : null); });
  ui.year = y;
  ui.month = 1;
  toast(`เพิ่มปี ${be(y)} แล้ว`);
}

export { rerenderSoon };
