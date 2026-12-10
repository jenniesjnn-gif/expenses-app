// จัดเก็บข้อมูลใน localStorage ของเบราว์เซอร์
const KEY = 'personal-expense:v1';

export const CATEGORIES = {
  expense: ['อาหาร', 'เดินทาง', 'ที่พัก', 'บิล/สาธารณูปโภค', 'ช้อปปิ้ง', 'สุขภาพ', 'บันเทิง', 'การศึกษา', 'อื่นๆ'],
  income: ['เงินเดือน', 'รายได้เสริม', 'โบนัส', 'อื่นๆ'],
};

function empty() {
  return { version: 1, transactions: [], budget: null };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    return normalize(JSON.parse(raw));
  } catch {
    return empty();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

// ตรวจและทำความสะอาดข้อมูล (ใช้ตอนโหลดและนำเข้าไฟล์)
export function normalize(data) {
  if (!data || !Array.isArray(data.transactions)) throw new Error('รูปแบบไฟล์ไม่ถูกต้อง');
  const transactions = data.transactions
    .filter(t => t && (t.type === 'income' || t.type === 'expense')
      && Number.isFinite(Number(t.amount)) && Number(t.amount) > 0
      && /^\d{4}-\d{2}-\d{2}$/.test(t.date))
    .map(t => ({
      id: String(t.id || newId()),
      type: t.type,
      amount: Math.round(Number(t.amount) * 100) / 100,
      category: String(t.category || 'อื่นๆ'),
      date: t.date,
      note: String(t.note || '').slice(0, 120),
    }));
  const budget = Number(data.budget);
  return { version: 1, transactions, budget: budget > 0 ? budget : null };
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
