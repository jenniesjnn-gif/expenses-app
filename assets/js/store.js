// สถานะทั้งหมดของแอป: เก็บใน localStorage และแจ้งให้ sync ส่งขึ้นคลาวด์
import { uid, round2, ym, today } from './util.js';

const KEY = 'dream-ledger:v2';
const listeners = new Set();
let pushHook = null;

// ค่าใช้จ่ายประจำ: งบเริ่มต้นของทุกเดือน (เดือนไหนอยากปรับ แก้เฉพาะเดือนนั้นได้)
const DEFAULT_ITEMS = [
  ['บัตรเครดิต (UOB)', 1500], ['บัตรเครดิต (SCB)', 1500], ['ค่า Shopee', 1000], ['ค่าเน็ต', 600], ['อื่นๆ', 0],
];
// รายการเริ่มต้นชุดเก่า: ใช้ตอนย้ายข้อมูลเดิม
const OLD_DEFAULTS = { 'บัตรเครดิต': 3000, 'ค่าที่พัก': 0, 'ค่าอาหาร': 0, 'ค่าเดินทาง': 0, 'ค่าโทรศัพท์/อินเทอร์เน็ต': 0, 'ค่าน้ำ-ไฟ': 0, 'เงินออม': 0, 'อื่น ๆ': 0 };
const bare = n => String(n || '').replace(/\s+/g, '').toLowerCase();

/**
 * ย้ายข้อมูลเดิมมาใช้รายการประจำชุดใหม่ (ทำครั้งเดียว ทำซ้ำได้ไม่เสียหาย)
 * - รายการที่ชื่อตรงกันใช้ของเดิม (บันทึกรายจ่ายไม่หาย)
 * - ลบเฉพาะรายการเริ่มต้นชุดเก่าที่ยังไม่เคยแตะ (ไม่มีรายจ่าย ไม่ได้แก้งบ)
 * - รายการที่สร้างเองหรือมีรายจ่ายแล้ว เก็บไว้ต่อท้าย
 */
function applyFixedItems(s) {
  if (s.fixedItems === 1) return s;
  for (const [y, yr] of Object.entries(s.years || {})) {
    const items = Array.isArray(yr.items) ? yr.items : [];
    const used = new Set(s.entries.filter(e => String(e.date).startsWith(y + '-')).map(e => e.itemId));
    const fixed = DEFAULT_ITEMS.map(([name, budget]) => {
      const old = items.find(i => bare(i.name) === bare(name));
      return old ? { ...old, name } : { id: uid(), name, budget, months: {} };
    });
    const taken = new Set(fixed.map(i => i.id));
    const rest = items.filter(i => {
      if (taken.has(i.id)) return false;
      const oldDefault = Object.keys(OLD_DEFAULTS).find(n => bare(n) === bare(i.name));
      const untouched = oldDefault !== undefined && Number(i.budget || 0) === OLD_DEFAULTS[oldDefault]
        && !Object.keys(i.months || {}).length && !used.has(i.id);
      return !untouched;
    });
    yr.items = [...fixed, ...rest];
  }
  s.fixedItems = 1;
  return s;
}

function emptyState() {
  return {
    version: 2,
    fixedItems: 1,
    updatedAt: 0,
    years: {},
    entries: [],
    shop: { name: 'ร้านของฉัน', products: [], sales: [], purchases: [], expenses: [], notes: [] },
  };
}

export function newYear(year, from) {
  if (from) {
    return {
      income: structuredClone(from.income),
      incomeMonths: {},
      items: from.items.map(i => ({ id: i.id, name: i.name, budget: i.budget, months: {} })),
    };
  }
  return {
    income: {
      salary: 0,
      sso: { mode: 'percent', value: 5, cap: 875 },
      pvd: { mode: 'percent', value: 3 },
    },
    incomeMonths: {}, // { "1": { salary: 32000 } } ทับค่าเริ่มต้นเฉพาะเดือน
    items: DEFAULT_ITEMS.map(([name, budget]) => ({ id: uid(), name, budget, months: {} })),
  };
}

function normalize(s) {
  const base = emptyState();
  if (!s || typeof s !== 'object' || s.version !== 2) throw new Error('ไฟล์ไม่ใช่ข้อมูลของแอปนี้');
  return applyFixedItems({
    ...base,
    ...s,
    shop: { ...base.shop, ...(s.shop || {}) },
    years: s.years || {},
    entries: Array.isArray(s.entries) ? s.entries : [],
    fixedItems: s.fixedItems, // ใช้ค่าจากข้อมูลจริง ไม่ใช่จากค่าเริ่มต้น
  });
}

export let state = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : emptyState();
  } catch {
    return emptyState();
  }
})();

export function ensureYear(y) {
  y = String(y);
  if (!state.years[y]) {
    const prev = Object.keys(state.years).map(Number).filter(n => n < Number(y)).sort((a, b) => b - a)[0];
    state.years[y] = newYear(y, prev ? state.years[prev] : null);
    // สร้างปีอัตโนมัติไม่นับเป็นการแก้ไข (จะได้ไม่ทับข้อมูลบนคลาวด์)
    localStorage.setItem(KEY, JSON.stringify(state));
  }
  return state.years[y];
}

export const yearList = () => Object.keys(state.years).map(Number).sort((a, b) => a - b);

/** แก้ข้อมูลแล้วบันทึก: update(s => { s.entries.push(...) }) */
export function update(fn) {
  fn(state);
  persist();
}
function persist() {
  state.updatedAt = Date.now();
  localStorage.setItem(KEY, JSON.stringify(state));
  if (pushHook) pushHook();
  [...listeners].forEach(l => l());
}
/** ยังไม่เคยบันทึกอะไรเลย (เครื่องใหม่) */
export const isPristine = () => !state.updatedAt;
export function replaceState(next, { fromCloud = false } = {}) {
  state = normalize(next);
  if (fromCloud) {
    localStorage.setItem(KEY, JSON.stringify(state));
    [...listeners].forEach(l => l());
  } else {
    persist();
  }
}
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const setPushHook = fn => { pushHook = fn; };
export const exportJSON = () => JSON.stringify(state, null, 2);
export const importJSON = text => replaceState(JSON.parse(text));

// ---------- งบรายเดือน ----------
function deduction(rule, salary) {
  if (!rule || !salary) return 0;
  if (rule.mode === 'amount') return round2(rule.value || 0);
  let v = salary * (Number(rule.value) || 0) / 100;
  if (rule.cap > 0) v = Math.min(v, rule.cap);
  return round2(v);
}

export function monthIncome(y, m) {
  const yr = ensureYear(y);
  const over = yr.incomeMonths[m] || {};
  const salary = over.salary !== undefined && over.salary !== '' ? Number(over.salary) : Number(yr.income.salary) || 0;
  const sso = deduction(yr.income.sso, salary);
  // % กองทุนสำรองฯ ตั้งแยกเฉพาะเดือนได้ (incomeMonths[m].pvd) ไม่งั้นใช้ค่าของทั้งปี
  const pvdOver = over.pvd !== undefined && over.pvd !== '';
  const pvdRule = pvdOver ? { mode: 'percent', value: Number(over.pvd) } : yr.income.pvd;
  const pvd = deduction(pvdRule, salary);
  const extra = Number(over.extra) || 0;
  return { salary, sso, pvd, extra, net: round2(salary - sso - pvd + extra), salaryOverridden: over.salary !== undefined && over.salary !== '', pvdRule, pvdOverridden: pvdOver };
}

export function itemBudget(item, m) {
  const v = item.months?.[m];
  return v !== undefined && v !== '' ? Number(v) : Number(item.budget) || 0;
}

export function entriesFor(y, m, itemId) {
  const prefix = `${y}-${String(m).padStart(2, '0')}`;
  return state.entries.filter(e => e.date.startsWith(prefix) && (!itemId || e.itemId === itemId));
}

export function monthSheet(y, m) {
  const yr = ensureYear(y);
  const entries = entriesFor(y, m);
  const rows = yr.items.map(item => {
    const budget = itemBudget(item, m);
    const actual = round2(entries.filter(e => e.itemId === item.id).reduce((s, e) => s + e.amount, 0));
    return { item, budget, actual, remain: round2(budget - actual), overridden: item.months?.[m] !== undefined && item.months[m] !== '' };
  });
  const known = new Set(yr.items.map(i => i.id));
  const orphan = round2(entries.filter(e => !known.has(e.itemId)).reduce((s, e) => s + e.amount, 0));
  const income = monthIncome(y, m);
  const budget = round2(rows.reduce((s, r) => s + r.budget, 0));
  const actual = round2(rows.reduce((s, r) => s + r.actual, 0) + orphan);
  return { income, rows, orphan, budget, actual, remain: round2(budget - actual), left: round2(income.net - actual), unallocated: round2(income.net - budget) };
}

// ---------- ร้านค้า ----------
export function stockOf(productId) {
  const p = state.shop.products.find(x => x.id === productId);
  if (!p) return 0;
  const inQty = state.shop.purchases.filter(x => x.productId === productId).reduce((s, x) => s + x.qty, 0);
  const outQty = state.shop.sales.filter(x => x.productId === productId).reduce((s, x) => s + x.qty, 0);
  return round2((Number(p.opening) || 0) + inQty - outQty);
}

export function shopReport(from, to) {
  const inRange = x => x.date >= from && x.date <= to;
  const sales = state.shop.sales.filter(inRange);
  const expenses = state.shop.expenses.filter(inRange);
  const purchases = state.shop.purchases.filter(inRange);
  const revenue = round2(sales.reduce((s, x) => s + x.qty * x.price, 0));
  const cogs = round2(sales.reduce((s, x) => s + x.qty * x.cost, 0));
  const exp = round2(expenses.reduce((s, x) => s + x.amount, 0));
  const bought = round2(purchases.reduce((s, x) => s + x.qty * x.unitCost, 0));
  const byProduct = new Map();
  for (const x of sales) {
    const r = byProduct.get(x.productId) || { productId: x.productId, qty: 0, revenue: 0, cost: 0 };
    r.qty += x.qty; r.revenue += x.qty * x.price; r.cost += x.qty * x.cost;
    byProduct.set(x.productId, r);
  }
  return {
    sales, expenses, purchases, revenue, cogs, gross: round2(revenue - cogs), expensesTotal: exp,
    net: round2(revenue - cogs - exp), bought, byProduct: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue),
  };
}

export const productName = id => state.shop.products.find(p => p.id === id)?.name ?? '(สินค้าที่ลบแล้ว)';

// ให้มีปีปัจจุบันเสมอ
ensureYear(ym(today())[0]);
