// แท็บตั้งค่า: sync คลาวด์, สำรอง/นำเข้า, ติดตั้งเป็นแอป
import { state, exportJSON, importJSON, productName } from '../store.js';
import { h, download, today, toast, confirmDialog } from '../util.js';
import * as sync from '../sync.js';
import * as theme from '../theme.js';

let unsub = null;

export default function settings(root) {
  // อัปเดตหน้าเมื่อสถานะ sync เปลี่ยน
  unsub?.();
  unsub = sync.onStatus(() => {
    // วาดใหม่หลังจบรอบแจ้งเตือน (วาดทันทีจะสมัคร listener ซ้ำระหว่างวนลูป)
    setTimeout(() => { if (location.hash.startsWith('#/settings')) window.dispatchEvent(new HashChangeEvent('hashchange')); }, 0);
  });

  root.append(
    h('section', { class: 'page-head' }, h('div', {},
      h('h1', { class: 'page-title display' }, 'ตั้งค่า'),
      h('p', { class: 'page-sub' }, 'ธีม sync ข้ามอุปกรณ์ สำรองข้อมูล และติดตั้งเป็นแอป'))),
    themeCard(),
    syncCard(),
    h('div', { class: 'grid c2' }, backupCard(), installCard()),
  );
}

function themeCard() {
  const opts = [['auto', 'ตามเครื่อง'], ['light', 'สว่าง'], ['dark', 'มืด']];
  const seg = h('div', { class: 'seg' }, ...opts.map(([v, label]) => h('button', {
    type: 'button', class: theme.pref() === v ? 'on' : '',
    onclick: () => {
      theme.setPref(v);
      seg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', opts[i][0] === v));
    },
  }, label)));
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'ธีม'), seg),
    h('p', { class: 'small muted', style: 'margin:0' }, 'ตามเครื่อง = สลับสว่าง/มืดตามการตั้งค่าของมือถือหรือคอม · กดปุ่มพระจันทร์/พระอาทิตย์มุมขวาบนเพื่อสลับเร็ว ๆ ได้'));
}

function syncCard() {
  const cfg = sync.config();
  const session = sync.getSession();
  const st = sync.getStatus();
  const head = h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Sync ข้ามอุปกรณ์'),
    h('span', { class: 'badge ' + ({ ok: 'good', error: 'bad', busy: 'info' }[st.state] || 'warn') }, st.text));

  if (!cfg) return h('section', { class: 'card' }, head, setupGuide());

  if (!session) {
    const email = h('input', { type: 'email', autocomplete: 'email', required: true, placeholder: 'อีเมล' });
    const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true, minlength: 6, placeholder: 'รหัสผ่าน (อย่างน้อย 6 ตัว)' });
    const run = async (fn, label) => {
      if (!email.reportValidity() || !pw.reportValidity()) return;
      try {
        const needConfirm = await fn(email.value.trim(), pw.value);
        toast(needConfirm ? 'ส่งอีเมลยืนยันแล้ว เปิดลิงก์ในอีเมลแล้วกลับมาเข้าสู่ระบบ' : `${label}สำเร็จ`);
      } catch (e) {
        toast(e.message || 'ไม่สำเร็จ', 'bad');
      }
    };
    return h('section', { class: 'card' }, head,
      h('p', { class: 'muted small' }, 'เข้าสู่ระบบด้วยบัญชีเดียวกันในทุกเครื่อง (มือถือ, iPad) ข้อมูลจะตรงกันอัตโนมัติ'),
      h('form', { onsubmit: e => { e.preventDefault(); run(sync.signIn, 'เข้าสู่ระบบ'); } },
        h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'อีเมล'), email), h('label', { class: 'field' }, h('span', {}, 'รหัสผ่าน'), pw)),
        h('div', { class: 'form-actions' },
          h('button', { type: 'submit', class: 'btn primary' }, 'เข้าสู่ระบบ'),
          h('button', { type: 'button', class: 'btn', onclick: () => run(sync.signUp, 'สมัคร') }, 'สมัครบัญชีใหม่'),
          cfg.source === 'device' ? h('button', { type: 'button', class: 'link', onclick: sync.clearConfig }, 'เปลี่ยนการเชื่อมต่อ Supabase') : null)),
    );
  }

  const last = sync.getLastSynced();
  return h('section', { class: 'card' }, head,
    h('div', { class: 'list' },
      h('div', { class: 'list-item' }, h('div', {}, h('div', { class: 'li-title' }, session.user.email), h('div', { class: 'li-sub' }, 'บัญชีที่ใช้ sync')), h('span')),
      h('div', { class: 'list-item' }, h('div', {}, h('div', { class: 'li-title' }, 'sync ล่าสุด'),
        h('div', { class: 'li-sub' }, last ? new Date(last).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : 'ยังไม่เคย')), h('span')),
    ),
    h('p', { class: 'small muted' }, 'ทุกครั้งที่แก้ข้อมูล แอปจะส่งขึ้นคลาวด์เองภายในไม่กี่วินาที และดึงของใหม่ทุกครั้งที่กลับมาเปิดแอป'),
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', onclick: () => sync.reconcile() }, '⟳ sync ตอนนี้'),
      h('button', { class: 'btn', onclick: async () => { if (await confirmDialog('ออกจากระบบ? ข้อมูลในเครื่องนี้ยังอยู่', 'ออกจากระบบ')) sync.signOut(); } }, 'ออกจากระบบ')),
  );
}

function setupGuide() {
  const url = h('input', { type: 'url', required: true, placeholder: 'https://xxxx.supabase.co' });
  const key = h('input', { type: 'text', required: true, placeholder: 'sb_publishable_… หรือ anon key', autocomplete: 'off', spellcheck: 'false' });
  return h('div', {},
    h('p', { class: 'muted small' }, 'ตอนนี้ข้อมูลอยู่ในเครื่องนี้เท่านั้น ตั้งค่าครั้งเดียวเพื่อให้มือถือกับ iPad เห็นข้อมูลเดียวกัน (ฟรี)'),
    h('ol', { class: 'steps' },
      h('li', {}, 'สมัครและสร้างโปรเจกต์ที่ ', h('a', { href: 'https://supabase.com/dashboard', target: '_blank', rel: 'noopener' }, 'supabase.com'), ' (เลือก region Singapore จะเร็วสุด)'),
      h('li', {}, 'ไปที่ SQL Editor วางโค้ดด้านล่าง แล้วกด Run'),
      h('li', {}, 'ไปที่ Project Settings → API Keys คัดลอก Project URL และ Publishable key (หรือ anon public key)'),
      h('li', {}, 'กรอกสองค่านั้นด้านล่าง แล้วสมัครบัญชีด้วยอีเมลของคุณ'),
    ),
    h('pre', { class: 'code' }, sync.SETUP_SQL),
    h('div', { class: 'form-actions', style: { margin: '.6rem 0 1rem' } },
      h('button', { class: 'btn sm', onclick: async () => { await navigator.clipboard.writeText(sync.SETUP_SQL); toast('คัดลอก SQL แล้ว'); } }, 'คัดลอก SQL')),
    h('form', { onsubmit: e => { e.preventDefault(); sync.saveConfig(url.value, key.value); } },
      h('label', { class: 'field' }, h('span', {}, 'Project URL'), url),
      h('label', { class: 'field' }, h('span', {}, 'Publishable key / anon key'), key, h('small', { class: 'hint' }, 'ห้ามใช้ secret / service_role key')),
      h('button', { type: 'submit', class: 'btn primary' }, 'เชื่อมต่อ')),
  );
}

function backupCard() {
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const text = await f.text();
      JSON.parse(text);
      if (!(await confirmDialog('นำเข้าไฟล์นี้? ข้อมูลทั้งหมดในแอปจะถูกแทนที่ด้วยข้อมูลจากไฟล์', 'นำเข้า'))) return;
      importJSON(text);
      toast('นำเข้าข้อมูลแล้ว');
    } catch (err) {
      toast('นำเข้าไม่สำเร็จ: ' + err.message, 'bad');
    }
  } });
  const csv = rows => '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'สำรองข้อมูล')),
    h('p', { class: 'small muted' }, 'ไฟล์ JSON ใช้ย้ายหรือกู้ข้อมูลทั้งหมด · ไฟล์ CSV เปิดใน Excel / Google Sheets ได้'),
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', onclick: () => download(`dreamy-ledger-${today()}.json`, exportJSON(), 'application/json') }, 'สำรองทั้งหมด (JSON)'),
      h('button', { class: 'btn', onclick: () => file.click() }, 'นำเข้า JSON'), file,
      h('button', { class: 'btn', onclick: () => {
        const names = {};
        for (const yr of Object.values(state.years)) for (const i of yr.items) names[i.id] = i.name;
        download(`รายจ่าย-${today()}.csv`, csv([['วันที่', 'รายการ', 'จำนวนเงิน', 'โน้ต'], ...[...state.entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => [e.date, names[e.itemId] || '', e.amount, e.note])]), 'text/csv;charset=utf-8');
      } }, 'รายจ่าย (CSV)'),
      h('button', { class: 'btn', onclick: () => {
        download(`ยอดขาย-${today()}.csv`, csv([['วันที่', 'สินค้า', 'จำนวน', 'ราคาขาย/หน่วย', 'ต้นทุน/หน่วย', 'ยอดขาย', 'กำไร'], ...[...state.shop.sales].sort((a, b) => a.date.localeCompare(b.date)).map(x => [x.date, productName(x.productId), x.qty, x.price, x.cost, x.qty * x.price, x.qty * (x.price - x.cost)])]), 'text/csv;charset=utf-8');
      } }, 'ยอดขายร้าน (CSV)'),
    ),
  );
}

function installCard() {
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'ติดตั้งเป็นแอป')),
    h('ol', { class: 'steps' },
      h('li', {}, 'iPhone / iPad: เปิดใน Safari → ปุ่มแชร์ ⬆ → "เพิ่มไปยังหน้าจอโฮม"'),
      h('li', {}, 'Android: เปิดใน Chrome → เมนู ⋮ → "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"'),
    ),
    h('p', { class: 'small muted' }, 'เปิดจากไอคอนจะได้หน้าจอเต็มเหมือนแอปจริง'),
  );
}
