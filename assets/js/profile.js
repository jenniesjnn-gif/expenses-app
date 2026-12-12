// โปรไฟล์มุมขวาบน: ชื่อ รูปประจำตัว (อีโมจิ) และบัญชีที่ใช้ sync
import { state, update, onChange } from './store.js';
import { h, toast, confirmDialog } from './util.js';
import * as sync from './sync.js';

const AVATARS = ['', '🌸', '🌙', '⭐', '🐱', '🐰', '🐻', '🦊', '🍓', '🍵', '🌈', '💎'];
const PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';

const profile = () => state.profile || {};
const email = () => sync.getSession()?.user?.email || '';
export const displayName = () => (profile().name || '').trim();

/** วาดรูปประจำตัว: อีโมจิ > ตัวอักษรแรกของชื่อ/อีเมล > ไอคอนคน */
function avatarEl(size = '') {
  const p = profile();
  const el = h('span', { class: 'avatar ' + size, 'aria-hidden': 'true' });
  const letter = (displayName() || email()).trim().charAt(0).toUpperCase();
  if (p.avatar) el.textContent = p.avatar;
  else if (letter) el.textContent = letter;
  else el.innerHTML = PERSON;
  return el;
}

function paintButton() {
  const btn = document.getElementById('profile-btn');
  if (!btn) return;
  btn.replaceChildren(avatarEl());
  const name = displayName() || email();
  btn.title = btn.ariaLabel = name ? `โปรไฟล์: ${name}` : 'โปรไฟล์ของฉัน';
  btn.dataset.sync = sync.getStatus()?.state || 'off';
}

function openProfile() {
  let picked = profile().avatar || '';
  const nameInput = h('input', { type: 'text', name: 'name', value: profile().name || '', placeholder: 'ชื่อเล่น เช่น เจน', maxlength: 40, autocomplete: 'nickname' });
  const preview = h('div', { class: 'profile-preview' });
  const paintPreview = () => {
    const saved = state.profile;
    state.profile = { ...(saved || {}), name: nameInput.value, avatar: picked }; // วาดตัวอย่างชั่วคราว
    preview.replaceChildren(avatarEl('lg'));
    state.profile = saved;
  };
  nameInput.addEventListener('input', paintPreview);
  const picks = h('div', { class: 'avatar-picks' }, AVATARS.map(a => {
    const b = h('button', { type: 'button', class: 'avatar-pick' + (a === picked ? ' on' : ''), 'aria-label': a || 'ตัวอักษรแรกของชื่อ' }, a || 'ก');
    b.addEventListener('click', () => {
      picked = a;
      picks.querySelectorAll('.avatar-pick').forEach(x => x.classList.toggle('on', x === b));
      paintPreview();
    });
    return b;
  }));
  paintPreview();

  const st = sync.getStatus() || {};
  const mail = email();
  const dlg = h('dialog', { class: 'dialog small profile-dialog' });
  const close = () => { dlg.close(); dlg.remove(); };
  const form = h('form', { method: 'dialog' },
    h('div', { class: 'profile-head' }, preview, h('div', { class: 'profile-id' },
      h('div', { class: 'profile-mail' }, mail || 'ยังไม่ได้เข้าสู่ระบบ'),
      h('div', { class: 'small muted' }, mail ? (st.text || 'เข้าสู่ระบบแล้ว') : 'เข้าสู่ระบบเพื่อ sync ข้อมูลข้ามเครื่อง'))),
    h('label', { class: 'field' }, h('span', {}, 'ชื่อที่แสดง'), nameInput),
    h('div', { class: 'field' }, h('span', {}, 'รูปประจำตัว'), picks),
    h('div', { class: 'actions' },
      mail
        ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
            if (!(await confirmDialog('ออกจากระบบ? ข้อมูลยังอยู่ในเครื่องนี้ แต่จะไม่ sync จนกว่าจะเข้าสู่ระบบอีกครั้ง', 'ออกจากระบบ'))) return;
            await sync.signOut(); close(); paintButton(); toast('ออกจากระบบแล้ว');
          } }, 'ออกจากระบบ')
        : h('button', { type: 'button', class: 'btn ghost', onclick: () => { close(); location.hash = '#/settings'; } }, 'เข้าสู่ระบบ'),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn ghost', onclick: close }, 'ปิด'),
      h('button', { type: 'submit', class: 'btn primary' }, 'บันทึก'),
    ),
  );
  form.addEventListener('submit', e => {
    e.preventDefault();
    update(s => { s.profile = { name: nameInput.value.trim(), avatar: picked }; });
    close(); toast('บันทึกโปรไฟล์แล้ว');
  });
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dlg.append(h('h3', {}, 'โปรไฟล์ของฉัน'), form);
  document.body.append(dlg);
  dlg.showModal();
}

export function start() {
  document.getElementById('profile-btn')?.addEventListener('click', openProfile);
  onChange(paintButton);
  sync.onStatus(() => setTimeout(paintButton, 0));
  paintButton();
}
