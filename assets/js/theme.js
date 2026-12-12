// ธีมสว่าง / มืด: เก็บค่าที่เลือกไว้ในเครื่องนี้ ("auto" = ตามระบบ)
const KEY = 'dream-ledger:theme';
const media = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set();

export function pref() {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}
export function current() {
  const p = pref();
  return p === 'auto' ? (media.matches ? 'dark' : 'light') : p;
}
function apply() {
  const t = current();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#070d1a' : '#f6f8fb');
  const btn = document.getElementById('theme-btn');
  if (btn) {
    const next = t === 'dark' ? 'สว่าง' : 'มืด';
    btn.title = btn.ariaLabel = `เปลี่ยนเป็นธีม${next}`;
    btn.dataset.mode = t;
  }
  [...listeners].forEach(l => l(t));
}
export function setPref(p) {
  if (p === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p);
  apply();
}
export function toggle() { setPref(current() === 'dark' ? 'light' : 'dark'); }
export function onTheme(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function start() {
  media.addEventListener('change', () => { if (pref() === 'auto') apply(); });
  document.getElementById('theme-btn')?.addEventListener('click', toggle);
  apply();
}
