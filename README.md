# ระบบค่าใช้จ่าย

โครงเว็บแบบ static (HTML/CSS/JS) deploy อัตโนมัติไปที่ GitHub Pages ทุกครั้งที่ push ขึ้น branch `main`

## โครงสร้าง

```
index.html               หน้าหลัก
assets/css/style.css     สไตล์
assets/js/app.js         โค้ดของแอป
.github/workflows/       GitHub Actions สำหรับ deploy
```

## รันบนเครื่อง

```
npx serve .
```

## Deploy

push ขึ้น `main` แล้ว workflow **Deploy to GitHub Pages** จะ deploy ให้เอง
