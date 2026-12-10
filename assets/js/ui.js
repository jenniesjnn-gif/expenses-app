// สถานะหน้าจอที่ใช้ร่วมกันหลายแท็บ (ไม่ได้บันทึกลงข้อมูล)
import { today, ym } from './util.js';

const [y, m] = ym(today());
export const ui = {
  year: y,
  month: m,
  budgetMode: 'month', // month | year
  yearMetric: 'remain', // budget | actual | remain
  shopTab: 'summary',
  shopPeriod: 'day', // day | week | month
  shopDate: today(),
};
