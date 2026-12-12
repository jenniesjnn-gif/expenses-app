// Sync ข้ามอุปกรณ์ผ่าน Supabase: ข้อมูลทั้งหมดเก็บเป็น JSON 1 แถวต่อผู้ใช้
// ทำงานแบบ local-first: แก้ในเครื่องก่อนเสมอ แล้วค่อยส่งขึ้นคลาวด์
import { state, replaceState, setPushHook, isPristine } from './store.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { h, debounce } from './util.js';

const CFG_KEY = 'dream-ledger:supabase';
const SYNCED_KEY = 'dream-ledger:lastSynced';
const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let client = null;
let session = null;
let lastSynced = Number(localStorage.getItem(SYNCED_KEY)) || 0;
let status = { state: 'off', text: 'ยังไม่ได้ sync' };
const listeners = new Set();

export const SETUP_SQL = `create table if not exists public.app_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

grant select, insert, update on public.app_state to authenticated;

create policy "read own" on public.app_state for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "insert own" on public.app_state for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "update own" on public.app_state for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);`;

export function config() {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (c?.url && c?.key) return { ...c, source: 'device' };
  } catch { /* ใช้ค่าจากไฟล์ */ }
  return SUPABASE_URL && SUPABASE_KEY ? { url: SUPABASE_URL, key: SUPABASE_KEY, source: 'file' } : null;
}
export const getStatus = () => status;
export const getSession = () => session;
export const getLastSynced = () => lastSynced;
export const onStatus = fn => { listeners.add(fn); return () => listeners.delete(fn); };

function setStatus(state, text) {
  status = { state, text };
  const pill = document.getElementById('sync-pill');
  if (pill) { pill.dataset.state = state; pill.querySelector('.label').textContent = text; }
  [...listeners].forEach(l => l(status));
}

async function makeClient() {
  const c = config();
  if (!c) return null;
  const { createClient } = await import(SDK);
  return createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'dream-ledger-auth' } });
}

export async function start() {
  setPushHook(debounce(() => reconcile(), 1500));
  window.addEventListener('online', () => reconcile());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reconcile(); });
  if (!config()) return setStatus('off', 'ยังไม่ได้ sync');
  try {
    setStatus('busy', 'กำลังเชื่อมต่อ…');
    client = await makeClient();
    const { data } = await client.auth.getSession();
    session = data.session;
    client.auth.onAuthStateChange((event, s) => {
      session = s;
      if (event === 'SIGNED_IN') reconcile();
      if (event === 'SIGNED_OUT') setStatus('off', 'ออกจากระบบแล้ว');
    });
    if (session) await reconcile();
    else setStatus('off', 'ยังไม่ได้เข้าสู่ระบบ');
  } catch (e) {
    setStatus('error', 'เชื่อมต่อไม่ได้');
    console.error(e);
  }
}

export async function saveConfig(url, key) {
  localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim().replace(/\/+$/, ''), key: key.trim() }));
  location.reload();
}
export function clearConfig() {
  localStorage.removeItem(CFG_KEY);
  location.reload();
}

export async function signIn(email, password) {
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function signUp(email, password) {
  const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
  return !data.session; // true = ต้องยืนยันอีเมลก่อน
}
export async function signOut() {
  await client.auth.signOut();
  session = null;
  setStatus('off', 'ออกจากระบบแล้ว');
}

let running = false, again = false;
/** เทียบข้อมูลในเครื่องกับบนคลาวด์ แล้วดึงลงหรือส่งขึ้นตามที่ใหม่กว่า */
export async function reconcile() {
  if (!client || !session) return;
  if (!navigator.onLine) return setStatus('error', 'ออฟไลน์ · จะ sync เมื่อออนไลน์');
  if (running) { again = true; return; }
  running = true;
  setStatus('busy', 'กำลัง sync…');
  try {
    const { data: row, error } = await client.from('app_state').select('data').eq('user_id', session.user.id).maybeSingle();
    if (error) throw error;
    const remoteTs = row?.data?.updatedAt || 0;
    const localDirty = state.updatedAt > lastSynced;
    const remoteChanged = row && remoteTs > lastSynced;

    if (remoteChanged && localDirty && !isPristine() && remoteTs !== state.updatedAt) {
      const useCloud = await chooseSide(remoteTs);
      if (useCloud) takeRemote(row.data); else await push();
    } else if (remoteChanged) {
      takeRemote(row.data);
    } else if (localDirty || !row) {
      await push();
    }
    setStatus('ok', 'sync แล้ว ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    console.error(e);
    setStatus('error', /relation|does not exist|schema cache/i.test(e.message || '') ? 'ยังไม่ได้สร้างตาราง' : 'sync ไม่สำเร็จ');
  } finally {
    running = false;
    if (again) { again = false; reconcile(); }
  }
}

function takeRemote(data) {
  replaceState(data, { fromCloud: true });
  markSynced(data.updatedAt);
}
async function push() {
  const snapshot = JSON.parse(JSON.stringify(state));
  const { error } = await client.from('app_state').upsert({ user_id: session.user.id, data: snapshot, updated_at: new Date().toISOString() });
  if (error) throw error;
  markSynced(snapshot.updatedAt);
}
function markSynced(ts) {
  lastSynced = ts || 0;
  localStorage.setItem(SYNCED_KEY, String(lastSynced));
}

function chooseSide(remoteTs) {
  const fmt = ts => new Date(ts).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  const dlg = h('dialog', { class: 'dialog small' },
    h('form', { method: 'dialog' },
      h('h3', {}, 'ข้อมูลไม่ตรงกัน'),
      h('p', {}, 'ข้อมูลถูกแก้ทั้งในเครื่องนี้และบนคลาวด์ (จากอีกเครื่อง) จะเก็บชุดไหนไว้?'),
      h('p', { class: 'small muted' }, `บนคลาวด์: แก้ล่าสุด ${fmt(remoteTs)}`, h('br'), `เครื่องนี้: แก้ล่าสุด ${fmt(state.updatedAt)}`),
      h('p', { class: 'small muted' }, 'ชุดที่ไม่ได้เลือกจะถูกแทนที่ ถ้าไม่แน่ใจ ไปที่แท็บตั้งค่าแล้วสำรองข้อมูลเครื่องนี้ก่อน'),
      h('div', { class: 'actions' },
        h('button', { value: 'local', class: 'btn' }, 'ใช้ของเครื่องนี้'),
        h('span', { class: 'spacer' }),
        h('button', { value: 'cloud', class: 'btn primary' }, 'ใช้ของบนคลาวด์'))));
  dlg.addEventListener('cancel', e => e.preventDefault());
  document.body.append(dlg);
  dlg.showModal();
  return new Promise(res => dlg.addEventListener('close', () => { res(dlg.returnValue === 'cloud'); dlg.remove(); }));
}
