// เครื่องมือเล็ก ๆ ที่ทุกหน้าใช้ร่วมกัน

/** สร้าง element: h('div', {class:'x', onclick: fn}, 'text', child) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const nf = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
/** 1234.5 → "฿1,234.5" ; ค่าลบ → "-฿500" */
export const money = v => (v < 0 ? '-' : '') + '฿' + nf.format(Math.abs(round2(v)));
export const num = v => nf.format(round2(v));
export const round2 = v => Math.round((Number(v) || 0) * 100) / 100;
export function parseNum(v) {
  const n = Number(String(v ?? '').replace(/[,฿\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
}
export const pct = v => (Number.isFinite(v) ? Math.round(v * 100) : 0) + '%';

export const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const be = y => Number(y) + 543; // พ.ศ.

export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const today = () => isoDate();
export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); };
export const ym = s => [Number(s.slice(0, 4)), Number(s.slice(5, 7))];
export function dateLabel(s, withYear = false) {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ' ' + String(be(y)).slice(2) : ''}`;
}
/** วันจันทร์ของสัปดาห์ที่มีวันนั้น */
export function weekStart(s) {
  const d = parseDate(s);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return isoDate(d);
}
export const daysInMonth = (y, m) => new Date(y, m, 0).getDate();

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** แจ้งเตือนสั้น ๆ มุมจอ */
export function toast(msg, kind = '') {
  const t = h('div', { class: 'toast ' + kind, role: 'status' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 2600);
}

/** หน้าต่างฟอร์ม: fields = [{name,label,type,value,options,step,required,placeholder,hint}] คืน Promise ของค่า หรือ null */
export function formDialog({ title, fields, submitLabel = 'บันทึก', danger }) {
  return new Promise(resolve => {
    const inputs = {};
    const body = fields.map(f => {
      let input;
      if (f.type === 'select') {
        input = h('select', { name: f.name }, f.options.map(o => h('option', { value: o.value, selected: String(o.value) === String(f.value) }, o.label)));
      } else if (f.type === 'textarea') {
        input = h('textarea', { name: f.name, rows: f.rows || 6, placeholder: f.placeholder || '' });
        input.value = f.value ?? '';
      } else if (f.type === 'checkbox') {
        input = h('input', { type: 'checkbox', name: f.name, checked: !!f.value });
        inputs[f.name] = input;
        return h('label', { class: 'check' }, input, h('span', {}, f.label));
      } else {
        input = h('input', {
          type: f.type || 'text', name: f.name, value: f.value ?? '', step: f.step, min: f.min,
          required: f.required, placeholder: f.placeholder || '', inputmode: f.type === 'number' ? 'decimal' : null,
        });
      }
      inputs[f.name] = input;
      return h('label', { class: 'field' }, h('span', {}, f.label), input, f.hint ? h('small', { class: 'hint' }, f.hint) : null);
    });
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog' },
        h('h3', {}, title),
        body,
        h('div', { class: 'actions' },
          danger ? h('button', { type: 'button', class: 'btn danger ghost', onclick: () => finish('__delete') }, danger) : null,
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'btn ghost', onclick: () => finish(null) }, 'ยกเลิก'),
          h('button', { type: 'submit', class: 'btn primary' }, submitLabel),
        ),
      ),
    );
    const form = dlg.querySelector('form');
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const out = {};
      for (const [k, el] of Object.entries(inputs)) out[k] = el.type === 'checkbox' ? el.checked : el.value;
      finish(out);
    });
    dlg.addEventListener('cancel', e => { e.preventDefault(); finish(null); });
    let done = false;
    function finish(v) {
      if (done) return;
      done = true;
      dlg.close();
      dlg.remove();
      resolve(v);
    }
    document.body.append(dlg);
    dlg.showModal();
    const first = dlg.querySelector('input:not([type=checkbox]),select,textarea');
    if (first && !matchMedia('(pointer: coarse)').matches) first.focus();
  });
}

export async function confirmDialog(message, okLabel = 'ยืนยัน') {
  const dlg = h('dialog', { class: 'dialog small' },
    h('form', { method: 'dialog' },
      h('p', {}, message),
      h('div', { class: 'actions' },
        h('span', { class: 'spacer' }),
        h('button', { value: 'no', class: 'btn ghost' }, 'ยกเลิก'),
        h('button', { value: 'yes', class: 'btn primary' }, okLabel),
      )));
  document.body.append(dlg);
  dlg.showModal();
  return new Promise(res => dlg.addEventListener('close', () => { res(dlg.returnValue === 'yes'); dlg.remove(); }));
}

/** ช่องตัวเลขแบบเซลล์ใน sheet: บันทึกเมื่อกด Enter หรือออกจากช่อง */
export function cellInput(value, onCommit, { placeholder = '', cls = '' } = {}) {
  const input = h('input', { class: 'cell-input ' + cls, type: 'text', inputmode: 'decimal', value: value === '' || value == null ? '' : num(value), placeholder });
  input.addEventListener('focus', () => { input.value = value === '' || value == null ? '' : String(value); input.select(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = value ?? ''; input.blur(); } });
  input.addEventListener('blur', () => {
    const raw = input.value.trim();
    const next = raw === '' ? '' : round2(parseNum(raw));
    if (String(next) !== String(value ?? '')) onCommit(next);
    else input.value = value === '' || value == null ? '' : num(value);
  });
  return input;
}
