# เว็บ To Do List แบบแยกออกมา (ล็อกอินด้วยชื่อผู้ใช้ + รหัสผ่าน)

เว็บนี้เปิดจาก GitHub Pages ได้เลย ไม่ต้องเข้า Claude แต่ต้องล็อกอินก่อน และ **ไม่มีหน้าสมัครสมาชิก**
บัญชีสร้างได้เฉพาะเจ้าของใน Firebase Console เท่านั้น

## ความปลอดภัย (ควรรู้)
- โค้ดเว็บบน GitHub Pages เป็นสาธารณะ แต่ **ข้อมูลไม่อยู่ในโค้ด** ข้อมูลอยู่ใน Firebase และ Firestore Rules อนุญาตให้อ่าน/เขียนได้เฉพาะ User UID ของเจ้าของ
- ค่าใน `src/firebase-config.js` (apiKey ฯลฯ) ไม่ใช่ความลับ ใส่ใน GitHub ได้ ความปลอดภัยอยู่ที่ Rules กับรหัสผ่าน
- **ห้ามใส่รหัสผ่านลงในโค้ดหรือ GitHub** รหัสผ่านตั้งใน Firebase เท่านั้น
- ตั้งรหัสผ่านยาว ๆ (12 ตัวขึ้นไป) เพราะนี่เป็นด่านเดียวของเว็บ
- กด "ออกจากระบบ" ท้ายหน้า เมื่อใช้เครื่องที่ไม่ใช่ของตัวเอง (จะล้างข้อมูลที่ค้างในเครื่องด้วย)

## ขั้นตอนตั้งค่า (ทำครั้งเดียว ฟรี)
1. เข้า https://console.firebase.google.com แล้วกด **Add project** (ปิด Google Analytics ได้)
2. เมนู **Build > Authentication > Get started > Sign-in method** เปิด **Email/Password**
3. ใน **Authentication > Settings > User actions** เอาติ๊กออกที่ **Enable create (sign up)** เพื่อปิดการสมัครเอง
4. ใน **Authentication > Users > Add user** ใส่อีเมล `ชื่อผู้ใช้@todolist.app` (เช่น `ana@todolist.app`) และตั้งรหัสผ่าน
   - ตอนล็อกอินพิมพ์แค่ **ชื่อผู้ใช้** (เช่น `ana`) เว็บจะเติม `@todolist.app` ให้เอง
   - คัดลอกค่า **User UID** ของบัญชีนี้ไว้
5. **Build > Firestore Database > Create database** เลือกภูมิภาค `asia-southeast1` (สิงคโปร์) โหมด production
6. แท็บ **Rules** วางเนื้อหาจากไฟล์ `firestore.rules` แล้วแทน `PUT_YOUR_UID_HERE` ด้วย User UID แล้วกด **Publish**
7. **Project settings > Your apps > ไอคอน `</>` (Web)** ลงทะเบียนแอป แล้วคัดลอก `firebaseConfig` มาใส่ใน `src/firebase-config.js`
8. **Authentication > Settings > Authorized domains** กด Add domain ใส่ `lilalida90-tech.github.io`
9. บน GitHub: **Settings > Pages > Source = GitHub Actions** แล้ว merge โค้ดเข้า `main` เว็บจะขึ้นที่
   `https://lilalida90-tech.github.io/blank-app/todo/`

## ย้ายข้อมูลจากเว็บใน Claude มาเว็บใหม่
1. เว็บใน Claude: หมวด **สำรองข้อมูล > ดาวน์โหลดไฟล์สำรอง**
2. เว็บใหม่: ล็อกอิน แล้วไปหมวด **สำรองข้อมูล > นำเข้าไฟล์ > ยืนยันกู้คืน**
   (รูปที่แนบไว้ในเว็บเดิมไม่ติดไปกับไฟล์สำรอง ต้องแนบใหม่)

## เพลง
กดแผ่นเสียงมุมขวา > ปุ่มรายการ > วางลิงก์เพลย์ลิสต์ YouTube เพลย์ลิสต์ตั้งเป็น "สาธารณะ" หรือ "ไม่แสดงในรายการ" จะเล่นได้เลยโดยไม่ต้องล็อกอิน Gmail

## ตัดต่อคลิป (คอนเทนต์ > ตัดต่อคลิป)
- รูป/วิดีโอที่เลือกเก็บใน IndexedDB ของเครื่องนั้น ไม่ขึ้น Firebase และถูกลบเมื่อออกจากระบบ
- AI จัดหมวด/ค้นรูป คือโมเดล CLIP ทำงานในเบราว์เซอร์ โหลดไฟล์โมเดลจาก huggingface.co ครั้งแรกราว 165 MB
- เพิ่มคำค้นภาษาไทยได้ที่ `src/lib/cutwords.js`

## หมายเหตุ
- ฟอนต์ Mashmellow รุ่นเดโมไม่ถูกแจกบนเว็บสาธารณะ เว็บนี้ใช้ฟอนต์ Itim แทน ถ้าซื้อฟอนต์รุ่นเต็มแล้ว ให้ถามผู้ช่วยปรับให้ได้
- รูปที่แนบเก็บเป็นรูปย่อใน Firestore (ไม่ต้องเปิด Storage ที่ต้องผูกบัตร) แผนฟรีจุได้ประมาณหลายร้อยรูป
- ทดสอบในเครื่อง: `npm run build:web` ผลลัพธ์อยู่ที่ `dist-web`
