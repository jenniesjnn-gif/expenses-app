import { onChange } from './store.js';
import { debounce } from './util.js';
import * as sync from './sync.js';
import * as theme from './theme.js';
import * as profile from './profile.js';
import * as dropdown from './dropdown.js';
import overview from './views/overview.js';
import budget from './views/budget.js';
import log from './views/log.js';
import shop from './views/shop.js';
import settings from './views/settings.js';

const views = { overview, budget, log, shop, settings };
const root = document.getElementById('view');
let current = null;

function route() {
  const name = (location.hash.match(/^#\/(\w+)/) || [])[1];
  return views[name] ? name : 'overview';
}

/** วาดหน้าใหม่ โดยคงตำแหน่งเลื่อนของตารางและช่องที่กำลังโฟกัสไว้ */
function render({ reset = false } = {}) {
  const name = route();
  const scrolls = {};
  root.querySelectorAll('[data-scroll]').forEach(el => { scrolls[el.dataset.scroll] = [el.scrollLeft, el.scrollTop]; });
  const focusKey = document.activeElement?.dataset?.key;

  root.replaceChildren();
  views[name](root, rerender);

  if (!reset) {
    root.querySelectorAll('[data-scroll]').forEach(el => {
      const s = scrolls[el.dataset.scroll];
      if (s) { el.scrollLeft = s[0]; el.scrollTop = s[1]; }
    });
    if (focusKey) root.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus();
  }
  document.querySelectorAll('.sheet-tabs a').forEach(a => {
    const on = a.dataset.tab === name;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  current = name;
}
const rerender = () => render();

window.addEventListener('hashchange', () => {
  const changed = route() !== current;
  render({ reset: changed });
  if (changed) window.scrollTo({ top: 0 });
});
onChange(debounce(() => render(), 30));
// วาดกราฟใหม่เมื่อความกว้างเปลี่ยน (หมุนจอ) เท่านั้น: มือถือยิง resize ตอนแถบ URL ยุบด้วย
let lastWidth = innerWidth;
window.addEventListener('resize', debounce(() => {
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  if (!root.contains(document.activeElement) || document.activeElement === root) render();
}, 200));

if (!location.hash) history.replaceState(null, '', '#/overview');
theme.start();
dropdown.start();
render({ reset: true });
profile.start();
sync.start();
document.getElementById('sync-pill').addEventListener('click', () => { location.hash = '#/settings'; });
