import { load, save, normalize, newId, CATEGORIES } from './storage.js';
import { renderCategoryBars, renderTrend } from './charts.js';

const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fmt = v => money.format(v);
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

let state = load();
let editingId = null;

// วันที่ตามเวลาท้องถิ่น (ไม่ใช้ toISOString ที่เป็น UTC)
function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const monthKeyOf = d => d.slice(0, 7);
function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(key, full = true) {
  const [y, m] = key.split('-').map(Number);
  return full ? `${MONTHS_FULL[m - 1]} ${y + 543}` : `${MONTHS[m - 1]} ${String(y + 543).slice(2)}`;
}
function dateLabel(d) {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${MONTHS[m - 1]}`;
}

let currentMonth = monthKeyOf(localDate());

// ---------- ฟอร์ม ----------
const form = $('tx-form');

function fillCategories(type, selected) {
  const sel = form.category;
  sel.innerHTML = '';
  for (const c of CATEGORIES[type]) sel.append(new Option(c, c));
  // เก็บหมวดที่ไม่อยู่ในรายการ (เช่น มาจากไฟล์นำเข้า) ไว้ด้วย
  if (selected && !CATEGORIES[type].includes(selected)) sel.append(new Option(selected, selected));
  if (selected) sel.value = selected;
}

function resetForm() {
  editingId = null;
  form.reset();
  form.type.value = 'expense';
  fillCategories('expense');
  // ถ้าดูเดือนอื่นอยู่ ให้ค่าเริ่มต้นเป็นวันแรกของเดือนนั้น
  const today = localDate();
  form.date.value = monthKeyOf(today) === currentMonth ? today : `${currentMonth}-01`;
  $('form-title').textContent = 'เพิ่มรายการ';
  $('submit-btn').textContent = 'บันทึก';
  $('cancel-edit').hidden = true;
}

form.addEventListener('change', e => {
  if (e.target.name === 'type') fillCategories(e.target.value);
});

form.addEventListener('submit', e => {
  e.preventDefault();
  const amount = Math.round(Number(form.amount.value) * 100) / 100;
  if (!(amount > 0)) { form.amount.focus(); return; }
  const tx = {
    id: editingId || newId(),
    type: form.type.value,
    amount,
    category: form.category.value,
    date: form.date.value,
    note: form.note.value.trim(),
  };
  if (editingId) {
    state.transactions = state.transactions.map(t => (t.id === editingId ? tx : t));
  } else {
    state.transactions.push(tx);
  }
  save(state);
  currentMonth = monthKeyOf(tx.date);
  resetForm();
  render();
  form.amount.focus();
});

$('cancel-edit').addEventListener('click', resetForm);

function startEdit(id) {
  const t = state.transactions.find(x => x.id === id);
  if (!t) return;
  editingId = id;
  form.type.value = t.type;
  fillCategories(t.type, t.category);
  form.amount.value = t.amount;
  form.date.value = t.date;
  form.note.value = t.note;
  $('form-title').textContent = 'แก้ไขรายการ';
  $('submit-btn').textContent = 'บันทึกการแก้ไข';
  $('cancel-edit').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  form.amount.focus();
}

function remove(id) {
  const t = state.transactions.find(x => x.id === id);
  if (!t) return;
  if (!confirm(`ลบรายการ "${t.category} ${fmt(t.amount)}" ?`)) return;
  state.transactions = state.transactions.filter(x => x.id !== id);
  save(state);
  if (editingId === id) resetForm();
  render();
}

// ---------- งบประมาณ ----------
$('edit-budget').addEventListener('click', () => {
  const v = prompt('งบรายจ่ายต่อเดือน (บาท) — เว้นว่างเพื่อยกเลิก', state.budget ?? '');
  if (v === null) return;
  const n = Number(String(v).replace(/,/g, ''));
  state.budget = v.trim() === '' || !(n > 0) ? null : Math.round(n * 100) / 100;
  save(state);
  render();
});

// ---------- เดือน ----------
$('prev-month').addEventListener('click', () => { currentMonth = shiftMonth(currentMonth, -1); resetForm(); render(); });
$('next-month').addEventListener('click', () => { currentMonth = shiftMonth(currentMonth, 1); resetForm(); render(); });

// ---------- ตัวกรอง ----------
$('filter-category').addEventListener('change', renderList);
$('filter-text').addEventListener('input', renderList);

// ---------- แสดงผล ----------
const inMonth = key => state.transactions.filter(t => monthKeyOf(t.date) === key);
const sum = (list, type) => list.filter(t => t.type === type).reduce((s, t) => s + t.amount, 0);

function render() {
  $('month-label').textContent = monthLabel(currentMonth);
  const list = inMonth(currentMonth);
  const income = sum(list, 'income');
  const expense = sum(list, 'expense');
  $('sum-income').textContent = fmt(income);
  $('sum-expense').textContent = fmt(expense);
  const bal = $('sum-balance');
  bal.textContent = fmt(income - expense);

  renderBudget(expense);
  renderFilterOptions(list);
  renderList();
  renderCharts(list);
}

function renderBudget(expense) {
  const b = state.budget;
  const meter = $('budget-meter'), fill = $('budget-fill'), note = $('budget-note');
  if (!b) {
    $('budget-value').textContent = 'ยังไม่ได้ตั้ง';
    meter.hidden = true;
    note.textContent = '';
    note.className = 'tile-note';
    return;
  }
  $('budget-value').textContent = fmt(b);
  meter.hidden = false;
  const pct = expense / b;
  fill.style.width = Math.min(pct, 1) * 100 + '%';
  fill.className = 'meter-fill' + (pct > 1 ? ' over' : pct >= 0.8 ? ' warn' : '');
  if (pct > 1) {
    note.textContent = `⚠ เกินงบ ${fmt(expense - b)}`;
    note.className = 'tile-note over';
  } else {
    note.textContent = `ใช้ไป ${Math.round(pct * 100)}% · เหลือ ${fmt(b - expense)}`;
    note.className = 'tile-note';
  }
}

function renderFilterOptions(list) {
  const sel = $('filter-category');
  const prev = sel.value;
  const cats = [...new Set(list.map(t => t.category))].sort((a, b) => a.localeCompare(b, 'th'));
  sel.innerHTML = '';
  sel.append(new Option('ทุกหมวดหมู่', ''));
  for (const c of cats) sel.append(new Option(c, c));
  sel.value = cats.includes(prev) ? prev : '';
}

function renderList() {
  const cat = $('filter-category').value;
  const q = $('filter-text').value.trim().toLowerCase();
  const rows = inMonth(currentMonth)
    .filter(t => (!cat || t.category === cat) && (!q || t.note.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const body = $('tx-body');
  body.innerHTML = '';
  for (const t of rows) {
    const tr = document.createElement('tr');
    const cells = [
      dateLabel(t.date),
      t.category,
      t.note || '–',
    ];
    for (const c of cells) {
      const td = document.createElement('td');
      td.textContent = c;
      tr.append(td);
    }
    const amt = document.createElement('td');
    amt.className = 'num ' + (t.type === 'income' ? 'amt-income' : 'amt-expense');
    amt.textContent = (t.type === 'income' ? '+' : '−') + fmt(t.amount);
    tr.append(amt);

    const act = document.createElement('td');
    act.className = 'row-actions';
    const edit = document.createElement('button');
    edit.type = 'button'; edit.textContent = 'แก้ไข';
    edit.addEventListener('click', () => startEdit(t.id));
    const del = document.createElement('button');
    del.type = 'button'; del.textContent = 'ลบ'; del.className = 'del';
    del.addEventListener('click', () => remove(t.id));
    act.append(edit, del);
    tr.append(act);
    body.append(tr);
  }
  const empty = $('empty-msg');
  empty.hidden = rows.length > 0;
  empty.textContent = inMonth(currentMonth).length ? 'ไม่พบรายการที่ตรงกับตัวกรอง' : 'ยังไม่มีรายการในเดือนนี้';
}

function renderCharts(list = inMonth(currentMonth)) {
  const byCat = new Map();
  for (const t of list) {
    if (t.type !== 'expense') continue;
    const r = byCat.get(t.category) || { label: t.category, value: 0, count: 0 };
    r.value += t.amount; r.count++;
    byCat.set(t.category, r);
  }
  renderCategoryBars($('cat-chart'), [...byCat.values()].sort((a, b) => b.value - a.value), fmt);

  const months = [];
  for (let i = 5; i >= 0; i--) {
    const key = shiftMonth(currentMonth, -i);
    const l = inMonth(key);
    months.push({ key, label: monthLabel(key, false), fullLabel: monthLabel(key), income: sum(l, 'income'), expense: sum(l, 'expense'), current: i === 0 });
  }
  renderTrend($('trend-chart'), months, fmt);
}

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => renderCharts(), 150);
});

// ---------- ส่งออก / นำเข้า ----------
function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('export-csv').addEventListener('click', () => {
  const q = v => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [['วันที่', 'ประเภท', 'หมวดหมู่', 'จำนวนเงิน', 'บันทึก'].map(q).join(',')];
  for (const t of [...state.transactions].sort((a, b) => a.date.localeCompare(b.date))) {
    lines.push([t.date, t.type === 'income' ? 'รายรับ' : 'รายจ่าย', t.category, t.amount, t.note].map(q).join(','));
  }
  // ใส่ BOM เพื่อให้ Excel อ่านภาษาไทยถูก
  download(`expenses-${localDate()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
});

$('export-json').addEventListener('click', () => {
  download(`expenses-backup-${localDate()}.json`, JSON.stringify(state, null, 2), 'application/json');
});

$('import-json').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = normalize(JSON.parse(await file.text()));
    if (!confirm(`นำเข้า ${data.transactions.length} รายการ? ข้อมูลปัจจุบัน (${state.transactions.length} รายการ) จะถูกแทนที่`)) return;
    state = data;
    save(state);
    resetForm();
    render();
  } catch (err) {
    alert('นำเข้าไม่สำเร็จ: ' + err.message);
  }
});

// ---------- เริ่มต้น ----------
$('year').textContent = new Date().getFullYear();
resetForm();
render();
