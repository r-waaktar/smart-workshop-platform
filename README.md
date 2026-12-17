# نظام إدارة وتشغيل ورشة سيارات نموذجية وذكية (Smart Workshop Enterprise Platform)

منصة سحابية ومحلية هجينة (Hybrid Local/Cloud) لإدارة مراكز صيانة السيارات متعددة الفروع والأقسام، متوافقة مع متطلبات الفوترة الإلكترونية السعودية (**ZATCA المرحلة الثانية**) ونظام حماية البيانات الشخصية (**PDPL**).

---

## 1. البنية والمجلدات (Monorepo)
- `apps/backend-api`: خادم **NestJS** مع **Prisma ORM** و **PostgreSQL** و **Swagger (`/api/docs`)**.
- `apps/web-portal`: واجهة الويب **Next.js 14** (لوحة الإدارة، التشغيل، المحاسبة، وبوابة العميل `/customer` بدعم RTL/LTR والوضع الفاتح والداكن).
- `apps/mobile-customer`: تطبيق الجوال للعملاء **Flutter** (Android & iOS).
- `docker-compose.yml`: تشغيل **PostgreSQL 16 + Redis 7 + MinIO S3**.

---

## 2. التثبيت والتشغيل السريع

### أ. تشغيل البنية التحتية (Docker) أو استخدام Supabase
```powershell
docker compose up -d
```

### ب. إعداد وتشغيل الخادم الخلفي (`apps/backend-api`)
```powershell
cd apps/backend-api
copy .env.example .env   # حدّث DATABASE_URL و DIRECT_URL و JWT_SECRET
npm install
npx prisma db push
npx prisma db seed
npm run build
npm run start
```
- **API Base URL:** `http://localhost:4000`
- **Swagger Docs:** `http://localhost:4000/api/docs`

### ج. تشغيل بوابة الويب (`apps/web-portal`)
```powershell
cd apps/web-portal
npm install
npm run build
npm run start
```
- **لوحة الإدارة والتشغيل:** `http://localhost:3005`
- **بوابة العميل (OTP):** `http://localhost:3005/customer`

### د. تشغيل تطبيق الجوال (`apps/mobile-customer`)
```powershell
cd apps/mobile-customer
flutter pub get
flutter run
```

---

## 3. الحسابات التجريبية (كلمة المرور للجميع: `Admin@123`)
| الدور | البريد الإلكتروني |
|---|---|
| مدير النظام | `admin@smartworkshop.sa` |
| مالك الورشة | `owner@smartworkshop.sa` |
| مدير فرع الرياض | `branch1@smartworkshop.sa` |
| مستشار الخدمة | `advisor@smartworkshop.sa` |
| فني الميكانيكا | `tech1@smartworkshop.sa` |
| المحاسب الرئيسي | `accountant@smartworkshop.sa` |
| أمين المستودع | `store@smartworkshop.sa` |
| العميل (بوابة OTP) | جوال `0559988776` أو `0551234567` (رمز OTP التجريبي: `123456`) |
