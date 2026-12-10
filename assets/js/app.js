// จุดเริ่มต้นของแอป — เพิ่มฟีเจอร์ของระบบที่นี่
document.getElementById('year').textContent = new Date().getFullYear();
document.getElementById('build-time').textContent = new Date(document.lastModified).toLocaleString('th-TH');
