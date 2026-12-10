# ระบบค่าใช้จ่ายส่วนตัว

บันทึกรายรับ-รายจ่าย แยกหมวดหมู่ ตั้งงบรายเดือน ดูกราฟสรุป และส่งออก CSV / สำรองเป็น JSON ได้ ข้อมูลเก็บใน localStorage ของเบราว์เซอร์ (ไม่มีเซิร์ฟเวอร์)

โครงเว็บแบบ static (HTML/CSS/JS) deploy อัตโนมัติไปที่ GitHub Pages ทุกครั้งที่ push ขึ้น branch `main`

## โครงสร้าง

```
index.html               หน้าหลัก
assets/css/style.css     สไตล์
assets/js/app.js         ฟอร์ม รายการ สรุป และส่งออก/นำเข้า
assets/js/charts.js      กราฟ SVG
assets/js/storage.js     จัดเก็บข้อมูลใน localStorage
.github/workflows/       GitHub Actions สำหรับ deploy
```

## รันบนเครื่อง

```
npx serve .
```

## Deploy

push ขึ้น `main` แล้ว workflow **Deploy to GitHub Pages** จะ deploy ให้เอง
