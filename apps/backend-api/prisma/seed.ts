import { PrismaClient, PermissionAction } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const BRANCHES = [
  { code: "BR1", nameAr: "فرع الرياض - المخرج 17", nameEn: "Riyadh Exit 17", city: "الرياض", phone: "0114455667", vatNumber: "310245678900003", crNumber: "1010554433", isMain: true },
  { code: "BR2", nameAr: "فرع جدة - الصناعية", nameEn: "Jeddah Industrial", city: "جدة", phone: "0126677889", vatNumber: "310245678900003", crNumber: "4030887766", isMain: false },
  { code: "BR3", nameAr: "فرع الدمام - الخضرية", nameEn: "Dammam Khadariya", city: "الدمام", phone: "0138899001", vatNumber: "310245678900003", crNumber: "2050112233", isMain: false },
];

const DEPARTMENTS = [
  { code: "DIAGNOSTICS", nameAr: "فحص السيارات والتشخيص الإلكتروني", nameEn: "Diagnostics & OBD", sortOrder: 1 },
  { code: "MECHANICS", nameAr: "الميكانيكا", nameEn: "Mechanics", sortOrder: 2 },
  { code: "ELECTRICAL", nameAr: "كهرباء السيارات", nameEn: "Electrical", sortOrder: 3 },
  { code: "AC", nameAr: "التكييف والتبريد", nameEn: "AC & Cooling", sortOrder: 4 },
  { code: "TRANSMISSION", nameAr: "الجيرات وناقل الحركة", nameEn: "Transmission & Gearbox", sortOrder: 5 },
  { code: "BODYWORK", nameAr: "السمكرة وإصلاح الهياكل", nameEn: "Bodywork & Paint", sortOrder: 6 },
];

const ROLES = [
  { code: "SYSTEM_ADMIN", nameAr: "مدير النظام", nameEn: "System Admin" },
  { code: "WORKSHOP_OWNER", nameAr: "مالك الورشة", nameEn: "Workshop Owner" },
  { code: "GENERAL_MANAGER", nameAr: "المدير العام", nameEn: "General Manager" },
  { code: "BRANCH_MANAGER", nameAr: "مدير الفرع", nameEn: "Branch Manager" },
  { code: "RECEPTION_MANAGER", nameAr: "مدير الاستقبال", nameEn: "Reception Manager" },
  { code: "SERVICE_ADVISOR", nameAr: "مستشار الخدمة", nameEn: "Service Advisor" },
  { code: "DEPARTMENT_MANAGER", nameAr: "مدير القسم", nameEn: "Department Manager" },
  { code: "TECHNICIAN", nameAr: "الفني", nameEn: "Technician" },
  { code: "STOREKEEPER", nameAr: "أمين المستودع", nameEn: "Storekeeper" },
  { code: "ACCOUNTANT", nameAr: "المحاسب", nameEn: "Accountant" },
  { code: "PROCUREMENT_OFFICER", nameAr: "مسؤول المشتريات", nameEn: "Procurement Officer" },
  { code: "CUSTOMER_SERVICE", nameAr: "خدمة العملاء", nameEn: "Customer Service" },
  { code: "CUSTOMER", nameAr: "العميل", nameEn: "Customer" },
];

const MODULES = [
  "branches",
  "reception",
  "inspections",
  "estimates",
  "work_orders",
  "inventory",
  "accounting",
  "zatca",
  "reports",
  "audit",
];

const ACCOUNTS = [
  { code: "1101", nameAr: "الصندوق النقدي", nameEn: "Cash on Hand", type: "ASSET" },
  { code: "1102", nameAr: "البنك - الحساب الجاري", nameEn: "Bank Account", type: "ASSET" },
  { code: "1103", nameAr: "ذمم العملاء المدينة", nameEn: "Accounts Receivable", type: "ASSET" },
  { code: "1104", nameAr: "مخزون قطع الغيار", nameEn: "Spare Parts Inventory", type: "ASSET" },
  { code: "2101", nameAr: "ذمم الموردين الدائنة", nameEn: "Accounts Payable", type: "LIABILITY" },
  { code: "2102", nameAr: "ضريبة القيمة المضافة المستحقة (15%)", nameEn: "VAT Payable", type: "LIABILITY" },
  { code: "2103", nameAr: "عمولات الفنيين المستحقة", nameEn: "Technician Commissions Payable", type: "LIABILITY" },
  { code: "4101", nameAr: "إيرادات خدمات الصيانة", nameEn: "Maintenance Labor Revenue", type: "REVENUE" },
  { code: "4102", nameAr: "إيرادات مبيعات قطع الغيار", nameEn: "Spare Parts Revenue", type: "REVENUE" },
  { code: "5101", nameAr: "تكلفة قطع الغيار المباعة (COGS)", nameEn: "Cost of Goods Sold", type: "EXPENSE" },
  { code: "5102", nameAr: "مصروف عمولات الفنيين", nameEn: "Technician Commission Expense", type: "EXPENSE" },
  { code: "5103", nameAr: "مصروفات تشغيلية وإدارية", nameEn: "Operating Expenses", type: "EXPENSE" },
];

async function main() {
  console.log("🌱 Seeding Smart Workshop Enterprise Platform (Phase 2)...");

  // 1. Permissions
  const actions: PermissionAction[] = [
    PermissionAction.VIEW,
    PermissionAction.CREATE,
    PermissionAction.EDIT,
    PermissionAction.DELETE,
    PermissionAction.APPROVE,
    PermissionAction.PRINT,
    PermissionAction.EXPORT,
  ];
  const permInputs: Array<{ code: string; module: string; action: PermissionAction; nameAr: string }> = [];
  for (const mod of MODULES) {
    for (const action of actions) {
      permInputs.push({
        code: `${mod}.${action.toLowerCase()}`,
        module: mod,
        action,
        nameAr: `${mod} - ${action}`,
      });
    }
  }
  await prisma.permission.createMany({ data: permInputs, skipDuplicates: true });
  const allPerms = await prisma.permission.findMany({ select: { id: true } });
  const allPermIds = allPerms.map((p) => p.id);

  // 2. Roles
  const roleMap: Record<string, string> = {};
  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: {},
      create: r,
    });
    roleMap[r.code] = role.id;
  }

  // Grant all permissions to SYSTEM_ADMIN & WORKSHOP_OWNER & GENERAL_MANAGER in batch
  const rpRows: Array<{ roleId: string; permissionId: string }> = [];
  for (const topRole of ["SYSTEM_ADMIN", "WORKSHOP_OWNER", "GENERAL_MANAGER"]) {
    for (const permId of allPermIds) {
      rpRows.push({ roleId: roleMap[topRole], permissionId: permId });
    }
  }
  await prisma.rolePermission.createMany({
    data: rpRows,
    skipDuplicates: true,
  });

  // 3. Branches + 6 Departments each
  const branchMap: Record<string, string> = {};
  const mainDepts: Record<string, string> = {};
  for (const b of BRANCHES) {
    const branch = await prisma.branch.upsert({
      where: { code: b.code },
      update: {},
      create: b,
    });
    branchMap[b.code] = branch.id;

    for (const d of DEPARTMENTS) {
      const dept = await prisma.department.upsert({
        where: { branchId_code: { branchId: branch.id, code: d.code } },
        update: {},
        create: { branchId: branch.id, ...d },
      });
      if (b.code === "BR1") mainDepts[d.code] = dept.id;
    }
  }

  // 4. Chart of Accounts
  for (const acc of ACCOUNTS) {
    await prisma.account.upsert({
      where: { code: acc.code },
      update: {},
      create: acc,
    });
  }

  // 5. Demo Users
  const passwordHash = await bcrypt.hash("Admin@123", 10);
  const usersToSeed = [
    { email: "admin@smartworkshop.sa", name: "مدير النظام", phone: "0500000001", role: "SYSTEM_ADMIN", branch: "BR1" },
    { email: "owner@smartworkshop.sa", name: "مالك الورشة", phone: "0500000002", role: "WORKSHOP_OWNER", branch: "BR1" },
    { email: "branch1@smartworkshop.sa", name: "مدير فرع الرياض", phone: "0500000003", role: "BRANCH_MANAGER", branch: "BR1" },
    { email: "advisor@smartworkshop.sa", name: "مستشار الخدمة", phone: "0500000004", role: "SERVICE_ADVISOR", branch: "BR1" },
    { email: "tech1@smartworkshop.sa", name: "فني الميكانيكا الأول", phone: "0500000005", role: "TECHNICIAN", branch: "BR1", dept: "MECHANICS" },
    { email: "accountant@smartworkshop.sa", name: "المحاسب الرئيسي", phone: "0500000006", role: "ACCOUNTANT", branch: "BR1" },
    { email: "store@smartworkshop.sa", name: "أمين المستودع", phone: "0500000007", role: "STOREKEEPER", branch: "BR1" },
    { email: "customer@smartworkshop.sa", name: "عميل تجريبي", phone: "0551234567", role: "CUSTOMER", branch: null },
  ];

  for (const u of usersToSeed) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        name: u.name,
        email: u.email,
        phone: u.phone,
        passwordHash,
        roleId: roleMap[u.role],
        branchId: u.branch ? branchMap[u.branch] : null,
      },
    });

    if (u.role === "TECHNICIAN" && u.branch && u.dept) {
      const emp = await prisma.employee.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          branchId: branchMap[u.branch],
          departmentId: mainDepts[u.dept],
          jobTitleAr: "فني ميكانيكا",
          baseSalary: 3500,
        },
      });
      await prisma.technician.upsert({
        where: { employeeId: emp.id },
        update: {},
        create: {
          employeeId: emp.id,
          departmentId: mainDepts[u.dept],
          specialty: "ميكانيكا عامة وتشخيص",
          commissionRate: 25,
        },
      });
    }

    if (u.role === "CUSTOMER") {
      await prisma.customer.upsert({
        where: { phone: u.phone },
        update: {},
        create: {
          userId: user.id,
          name: u.name,
          phone: u.phone,
          email: u.email,
        },
      });
    }
  }

  console.log("✅ Phase 2 Seed completed (3 Branches, 6 Depts/Branch, 13 Roles, 70 Permissions, 12 COA Accounts, 8 Users)!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
