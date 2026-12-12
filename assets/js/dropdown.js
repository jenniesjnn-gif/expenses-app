// dropdown ของเว็บเอง: แทนหน้าต่างตัวเลือกของ browser ให้เข้าธีม
// ยังเก็บ <select> ตัวจริงไว้ (ซ่อน) เพื่อให้ฟอร์มและโค้ดเดิมอ่านค่าได้เหมือนเดิม
let open = null; // { wrap, select, btn, list, active }

const CHECK = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>';

function label(select) {
  const o = select.options[select.selectedIndex];
  return o ? o.textContent : '';
}

function enhance(select) {
  if (select.dataset.dd || select.multiple) return;
  select.dataset.dd = '1';
  const wrap = document.createElement('span');
  wrap.className = 'dd';
  if (select.style.width === 'auto') wrap.classList.add('dd-inline');
  if (select.style.marginBottom) { wrap.style.marginBottom = select.style.marginBottom; select.style.marginBottom = ''; }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  if (select.getAttribute('aria-label')) btn.setAttribute('aria-label', select.getAttribute('aria-label'));
  // ย้าย data-key ไปที่ปุ่ม (ใช้คืนโฟกัสหลังวาดหน้าใหม่)
  if (select.dataset.key) { btn.dataset.key = select.dataset.key; delete select.dataset.key; }
  btn.disabled = select.disabled;
  const text = document.createElement('span');
  text.className = 'dd-text';
  text.textContent = label(select);
  btn.append(text);

  select.parentNode.insertBefore(wrap, select);
  wrap.append(btn, select); // ปุ่มมาก่อน: กดที่ข้อความ label แล้วจะเปิด dropdown
  select.classList.add('dd-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.addEventListener('change', () => { text.textContent = label(select); });

  btn.addEventListener('click', () => (open?.select === select ? close() : show(select, btn, wrap)));
  btn.addEventListener('keydown', e => {
    if (open?.select === select) return listKey(e);
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(select, btn, wrap); }
  });
}

function show(select, btn, wrap) {
  close();
  const host = btn.closest('dialog') || document.body; // ใน dialog ต้องวางไว้ใน dialog ไม่งั้นโดนบัง
  const list = document.createElement('div');
  list.className = 'dd-list';
  list.setAttribute('role', 'listbox');
  [...select.options].forEach((o, i) => {
    const item = document.createElement('div');
    item.className = 'dd-opt' + (i === select.selectedIndex ? ' on' : '') + (o.disabled ? ' disabled' : '');
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(i === select.selectedIndex));
    item.dataset.i = i;
    item.innerHTML = `<span class="dd-check">${CHECK}</span>`;
    item.append(document.createTextNode(o.textContent));
    item.addEventListener('click', () => { if (!o.disabled) pick(i); });
    item.addEventListener('mousemove', () => setActive(i));
    list.append(item);
  });
  host.append(list);
  open = { wrap, select, btn, list, active: Math.max(0, select.selectedIndex) };
  btn.setAttribute('aria-expanded', 'true');
  wrap.classList.add('open');
  place();
  setActive(open.active, true);
}

function place() {
  if (!open) return;
  const { btn, list } = open;
  const r = btn.getBoundingClientRect();
  const vw = innerWidth, vh = innerHeight;
  const width = Math.max(r.width, 180);
  list.style.width = width + 'px';
  list.style.left = Math.min(Math.max(8, r.left), vw - width - 8) + 'px';
  const below = vh - r.bottom - 12, above = r.top - 12;
  const want = Math.min(list.scrollHeight, 320);
  if (below >= Math.min(want, 200) || below >= above) {
    list.style.top = (r.bottom + 6) + 'px'; list.style.bottom = '';
    list.style.maxHeight = Math.max(120, Math.min(320, below)) + 'px';
  } else {
    list.style.top = ''; list.style.bottom = (vh - r.top + 6) + 'px';
    list.style.maxHeight = Math.max(120, Math.min(320, above)) + 'px';
  }
}

function setActive(i, scroll) {
  if (!open) return;
  open.active = i;
  open.list.querySelectorAll('.dd-opt').forEach(el => el.classList.toggle('active', Number(el.dataset.i) === i));
  if (scroll) open.list.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' });
}

function pick(i) {
  const { select, btn } = open;
  close();
  if (select.selectedIndex !== i) {
    select.selectedIndex = i;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (btn.isConnected) btn.focus();
}

function listKey(e) {
  const n = open.select.options.length;
  const step = d => { let i = open.active; for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!open.select.options[i].disabled) break; } setActive(i, true); };
  if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
  else if (e.key === 'Home') { e.preventDefault(); setActive(0, true); }
  else if (e.key === 'End') { e.preventDefault(); setActive(n - 1, true); }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(open.active); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const b = open.btn; close(); b.focus(); }
  else if (e.key === 'Tab') close();
  else if (e.key.length === 1) {
    const ch = e.key.toLowerCase();
    const opts = [...open.select.options];
    const from = open.active + 1;
    const hit = [...opts.slice(from), ...opts.slice(0, from)].find(o => o.textContent.trim().toLowerCase().startsWith(ch));
    if (hit) setActive(hit.index, true);
  }
}

export function close() {
  if (!open) return;
  open.list.remove();
  open.btn.setAttribute('aria-expanded', 'false');
  open.wrap.classList.remove('open');
  open = null;
}

function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.tagName === 'SELECT') enhance(root);
  else root.querySelectorAll?.('select:not([data-dd])').forEach(enhance);
}

export function start() {
  scan(document.body);
  new MutationObserver(muts => {
    for (const m of muts) m.addedNodes.forEach(scan);
    if (open && !open.btn.isConnected) close();
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('pointerdown', e => {
    if (open && !open.list.contains(e.target) && !open.btn.contains(e.target)) close();
  }, true);
  addEventListener('scroll', e => { if (open && !open.list.contains(e.target)) close(); }, true);
  addEventListener('resize', () => close());
  addEventListener('hashchange', () => close());
}
