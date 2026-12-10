// แท็บบันทึกจ่าย: จดรายจ่ายทีละรายการ แล้วระบบรวมเข้าช่อง "ใช้จริง" ของงบ
import { state, update, ensureYear, entriesFor } from '../store.js';
import { h, money, round2, MONTHS_FULL, be, uid, today, ym, dateLabel, formDialog, confirmDialog, toast, parseNum } from '../util.js';
import { ui } from '../ui.js';

let draft = { date: today(), itemId: '', amount: '', note: '' };
let filterItem = '';

export default function log(root) {
  root.append(
    h('section', { class: 'page-head' },
      h('div', {},
        h('h1', { class: 'page-title display' }, 'บันทึกจ่าย'),
        h('p', { class: 'page-sub' }, 'จดทุกครั้งที่จ่าย ยอดจะไปรวมในช่อง "ใช้จริง" ของงบรายเดือนเอง')),
    ),
    h('div', { class: 'grid side' }, entryForm(), monthList()),
  );
}

function itemOptions(y) {
  return ensureYear(y).items.map(i => ({ value: i.id, label: i.name }));
}

function entryForm() {
  const y = ym(draft.date)[0];
  const opts = itemOptions(y);
  if (!opts.some(o => o.value === draft.itemId)) draft.itemId = opts[0]?.value || '';

  const form = h('form', { autocomplete: 'off' },
    h('label', { class: 'field' }, h('span', {}, 'วันที่'),
      h('input', { type: 'date', name: 'date', value: draft.date, required: true, onchange: e => { draft.date = e.target.value || today(); refresh(); } })),
    h('label', { class: 'field' }, h('span', {}, 'รายการ'),
      opts.length
        ? h('select', { name: 'item', 'data-key': 'log-item', onchange: e => { draft.itemId = e.target.value; } }, opts.map(o => h('option', { value: o.value, selected: o.value === draft.itemId }, o.label)))
        : h('div', { class: 'small muted' }, `ปี ${be(y)} ยังไม่มีรายการ ไปเพิ่มที่แท็บงบรายเดือนก่อน`)),
    h('label', { class: 'field' }, h('span', {}, 'จำนวนเงิน (บาท)'),
      h('input', { type: 'number', name: 'amount', step: '0.01', min: '0.01', inputmode: 'decimal', required: true, value: draft.amount, 'data-key': 'log-amount', oninput: e => { draft.amount = e.target.value; } })),
    h('label', { class: 'field' }, h('span', {}, 'โน้ต'),
      h('input', { type: 'text', name: 'note', maxlength: 140, placeholder: 'เช่น ข้าวเย็นกับเพื่อน', value: draft.note, oninput: e => { draft.note = e.target.value; } })),
    h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'btn primary', disabled: !opts.length }, '✦ บันทึก')),
  );
  form.addEventListener('submit', e => {
    e.preventDefault();
    const amount = round2(parseNum(draft.amount));
    if (!(amount > 0) || !draft.itemId) return;
    update(s => s.entries.push({ id: uid(), date: draft.date, itemId: draft.itemId, amount, note: draft.note.trim() }));
    [ui.year, ui.month] = ym(draft.date);
    draft = { ...draft, amount: '', note: '' };
    toast(`บันทึก ${money(amount)} แล้ว ✦`);
    // โฟกัสช่องเงินต่อ จะได้จดหลายรายการติดกัน
    setTimeout(() => document.querySelector('[data-key="log-amount"]')?.focus(), 60);
  });
  return h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'จดรายจ่าย')), form);
}

function refresh() { window.dispatchEvent(new HashChangeEvent('hashchange')); }

function shiftMonth(d) {
  let m = ui.month + d, y = ui.year;
  if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  ui.month = m; ui.year = y;
  refresh();
}

function monthList() {
  const y = ui.year, m = ui.month;
  const yr = ensureYear(y);
  const names = Object.fromEntries(yr.items.map(i => [i.id, i.name]));
  const all = entriesFor(y, m);
  const list = all.filter(e => !filterItem || e.itemId === filterItem).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const total = round2(list.reduce((s, e) => s + e.amount, 0));

  const body = [];
  let lastDate = '';
  for (const e of list) {
    if (e.date !== lastDate) {
      lastDate = e.date;
      const dayTotal = round2(list.filter(x => x.date === e.date).reduce((s, x) => s + x.amount, 0));
      body.push(h('div', { class: 'day-head' }, h('span', {}, dateLabel(e.date)), h('span', {}, money(dayTotal))));
    }
    body.push(entryRow(e, names));
  }

  return h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn icon sm', 'aria-label': 'เดือนก่อน', onclick: () => shiftMonth(-1) }, '‹'),
        h('h2', { class: 'card-title', style: { minWidth: '8.5rem', justifyContent: 'center' } }, `${MONTHS_FULL[m - 1]} ${be(y)}`),
        h('button', { class: 'btn icon sm', 'aria-label': 'เดือนถัดไป', onclick: () => shiftMonth(1) }, '›')),
      h('span', { class: 'badge info' }, `รวม ${money(total)}`),
    ),
    h('select', { 'aria-label': 'กรองตามรายการ', style: { marginBottom: '.25rem' }, onchange: e => { filterItem = e.target.value; refresh(); } },
      h('option', { value: '' }, 'ทุกรายการ'),
      yr.items.map(i => h('option', { value: i.id, selected: i.id === filterItem }, i.name))),
    body.length ? h('div', { class: 'list' }, body) : h('div', { class: 'empty' }, all.length ? 'ไม่มีรายการที่ตรงกับตัวกรอง' : 'เดือนนี้ยังไม่ได้จดอะไรเลย'),
  );
}

function entryRow(e, names) {
  return h('div', { class: 'list-item' },
    h('div', {}, h('div', { class: 'li-title' }, names[e.itemId] ?? '(รายการที่ลบแล้ว)'), e.note ? h('div', { class: 'li-sub' }, e.note) : null),
    h('div', { class: 'li-amt' }, money(e.amount)),
    h('div', { class: 'li-actions' },
      h('button', { class: 'link', onclick: () => editEntry(e) }, 'แก้ไข'),
      h('button', { class: 'link danger', onclick: () => deleteEntry(e) }, 'ลบ')),
  );
}

export async function editEntry(e) {
  const y = ym(e.date)[0];
  const v = await formDialog({
    title: 'แก้ไขรายจ่าย',
    fields: [
      { name: 'date', label: 'วันที่', type: 'date', value: e.date, required: true },
      { name: 'itemId', label: 'รายการ', type: 'select', value: e.itemId, options: itemOptions(y) },
      { name: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', step: '0.01', min: '0.01', value: e.amount, required: true },
      { name: 'note', label: 'โน้ต', value: e.note },
    ],
    danger: 'ลบ',
  });
  if (!v) return false;
  if (v === '__delete') return deleteEntry(e);
  update(s => {
    const t = s.entries.find(x => x.id === e.id);
    if (!t) return;
    Object.assign(t, { date: v.date, itemId: v.itemId, amount: round2(parseNum(v.amount)), note: v.note.trim() });
  });
  return true;
}

export async function deleteEntry(e) {
  if (!(await confirmDialog(`ลบรายจ่าย ${money(e.amount)} วันที่ ${dateLabel(e.date, true)}?`, 'ลบ'))) return false;
  update(s => { s.entries = s.entries.filter(x => x.id !== e.id); });
  return true;
}

/** หน้าต่างดู/จดรายจ่ายของรายการหนึ่งในเดือนหนึ่ง (เปิดจากแท็บงบ) */
export function itemEntriesDialog(y, m, item) {
  const dlg = h('dialog', { class: 'dialog' });
  const mm = String(m).padStart(2, '0');
  const t = today();
  const defDate = t.startsWith(`${y}-${mm}`) ? t : `${y}-${mm}-01`;

  function draw() {
    const list = entriesFor(y, m, item.id).sort((a, b) => b.date.localeCompare(a.date));
    const total = round2(list.reduce((s, e) => s + e.amount, 0));
    const amount = h('input', { type: 'number', step: '0.01', min: '0.01', inputmode: 'decimal', required: true, placeholder: 'จำนวนเงิน' });
    const date = h('input', { type: 'date', value: defDate, required: true, min: `${y}-${mm}-01`, max: `${y}-${mm}-31` });
    const note = h('input', { type: 'text', placeholder: 'โน้ต (ไม่บังคับ)', maxlength: 140 });
    const form = h('form', {},
      h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'จำนวนเงิน'), amount), h('label', { class: 'field' }, h('span', {}, 'วันที่'), date)),
      h('label', { class: 'field' }, h('span', {}, 'โน้ต'), note),
      h('div', { class: 'actions' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, 'ปิด'), h('button', { type: 'submit', class: 'btn primary' }, '+ จดรายจ่าย')),
    );
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      const a = round2(parseNum(amount.value));
      if (!(a > 0)) return;
      update(s => s.entries.push({ id: uid(), date: date.value, itemId: item.id, amount: a, note: note.value.trim() }));
      draw();
    });
    dlg.replaceChildren(
      h('h3', {}, item.name),
      h('p', { class: 'muted small', style: { marginTop: '-.6rem' } }, `${MONTHS_FULL[m - 1]} ${be(y)} · ใช้จริงรวม ${money(total)}`),
      list.length ? h('div', { class: 'list', style: { marginBottom: '1rem' } }, list.map(e => h('div', { class: 'list-item' },
        h('div', {}, h('div', { class: 'li-title' }, dateLabel(e.date)), e.note ? h('div', { class: 'li-sub' }, e.note) : null),
        h('div', { class: 'li-amt' }, money(e.amount)),
        h('div', { class: 'li-actions' },
          h('button', { class: 'link', onclick: async () => { dlg.close(); await editEntry(e); } }, 'แก้ไข'),
          h('button', { class: 'link danger', onclick: async () => { if (await deleteEntry(e)) draw(); } }, 'ลบ')),
      ))) : h('div', { class: 'empty' }, 'ยังไม่มีรายจ่ายของรายการนี้ในเดือนนี้'),
      form,
    );
  }
  draw();
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
