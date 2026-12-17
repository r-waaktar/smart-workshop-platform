"use client";

import { useState, useEffect } from "react";
import {
  LayoutGrid,
  Settings,
  Calculator,
  Package,
  ShoppingCart,
  Receipt,
  Users,
  Briefcase,
  Wrench,
  Megaphone,
  Bell,
  HelpCircle,
  Moon,
  Sun,
  Search,
  ChevronLeft,
  Menu,
  LogIn,
  LogOut,
  Building2,
  Plus,
  Activity,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { Phase3Operations } from "@/components/phase3-operations";
import { Phase4Operations } from "@/components/phase4-operations";
import { Phase5Accounting } from "@/components/phase5-accounting";
import { Phase7ZatcaSync } from "@/components/phase7-zatca-sync";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type ActiveModule =
  | "HOME"
  | "SETTINGS"
  | "ACCOUNTING"
  | "INVENTORY"
  | "PURCHASES"
  | "SALES"
  | "HR"
  | "ADMIN"
  | "WORKSHOP"
  | "UPDATES";

export default function SmartGarageErpPage() {
  const [activeModule, setActiveModule] = useState<ActiveModule>("HOME");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menuSearch, setMenuSearch] = useState("");
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [dark, setDark] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [branches, setBranches] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [email, setEmail] = useState("owner@smartworkshop.sa");
  const [password, setPassword] = useState("Admin@123");
  const [error, setError] = useState("");
  const [newDept, setNewDept] = useState({ branchId: "", code: "", nameAr: "", nameEn: "" });

  useEffect(() => {
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  async function loadCore(jwt: string) {
    const headers = { Authorization: `Bearer ${jwt}` };
    const [bRes, rRes, lRes] = await Promise.all([
      fetch(`${API}/api/v1/branches`, { headers }),
      fetch(`${API}/api/v1/security/roles`, { headers }),
      fetch(`${API}/api/v1/security/audit-logs`, { headers }),
    ]);
    if (bRes.ok) {
      const bd = await bRes.json();
      setBranches(bd.branches || []);
      if (bd.branches?.[0]) setNewDept((p) => ({ ...p, branchId: bd.branches[0].id }));
    }
    if (rRes.ok) setRoles((await rRes.json()).roles || []);
    if (lRes.ok) setLogs((await lRes.json()).logs || []);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch(`${API}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "فشل تسجيل الدخول");
        return;
      }
      setToken(data.accessToken);
      setUser(data.user);
      loadCore(data.accessToken);
    } catch {
      setError("تعذر الاتصال بالخادم الخلفي (تأكد من تشغيل API)");
    }
  }

  async function handleAddDept(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !newDept.branchId) return;
    await fetch(`${API}/api/v1/branches/${newDept.branchId}/departments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(newDept),
    });
    setNewDept((p) => ({ ...p, code: "", nameAr: "", nameEn: "" }));
    loadCore(token);
  }

  const menuItems: Array<{ id: ActiveModule; ar: string; en: string; icon: any }> = [
    { id: "HOME", ar: "الرئيسية", en: "Home", icon: LayoutGrid },
    { id: "SETTINGS", ar: "الإعدادات العامة", en: "General Settings", icon: Settings },
    { id: "ACCOUNTING", ar: "المحاسبة", en: "Accounting", icon: Calculator },
    { id: "INVENTORY", ar: "المخزون", en: "Inventory", icon: Package },
    { id: "PURCHASES", ar: "المشتريات", en: "Purchases", icon: ShoppingCart },
    { id: "SALES", ar: "المبيعات", en: "Sales & Estimates", icon: Receipt },
    { id: "HR", ar: "الموارد البشرية", en: "Human Resources", icon: Users },
    { id: "ADMIN", ar: "الشؤون الإدارية", en: "Admin & Warranty", icon: Briefcase },
    { id: "WORKSHOP", ar: "ورشة الصيانة", en: "Auto Workshop", icon: Wrench },
  ];

  const row1Cards: Array<{ id: ActiveModule; ar: string; en: string; icon: any }> = [
    { id: "SETTINGS", ar: "الإعدادات العامة", en: "General Settings", icon: Settings },
    { id: "ACCOUNTING", ar: "المحاسبة", en: "Accounting", icon: Calculator },
    { id: "INVENTORY", ar: "المخزون", en: "Inventory", icon: Package },
    { id: "PURCHASES", ar: "المشتريات", en: "Purchases", icon: ShoppingCart },
    { id: "SALES", ar: "المبيعات", en: "Sales", icon: Receipt },
    { id: "HR", ar: "الموارد البشرية", en: "HR & Technicians", icon: Users },
  ];

  const row2Cards: Array<{ id: ActiveModule; ar: string; en: string; icon: any }> = [
    { id: "ADMIN", ar: "الشؤون الإدارية", en: "Admin Affairs", icon: Briefcase },
    { id: "WORKSHOP", ar: "ورشة صيانة السيارات", en: "Auto Repair Workshop", icon: Wrench },
    { id: "UPDATES", ar: "آخر التحديثات", en: "ZATCA & Sync", icon: Megaphone },
  ];

  const filteredMenu = menuItems.filter(
    (m) => m.ar.includes(menuSearch) || m.en.toLowerCase().includes(menuSearch.toLowerCase())
  );

  const todayFormatted = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA" : "en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  if (!token) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] dark:bg-slate-950 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="max-w-md w-full bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg space-y-5"
        >
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-red-800 text-white flex items-center justify-center mx-auto shadow-md">
              <Wrench className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">نظام الجراج الذكي</h1>
            <p className="text-[11px] tracking-widest text-slate-500 uppercase font-semibold">
              SMART GARAGE SYSTEM
            </p>
          </div>

          {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>}

          <div className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="البريد الإلكتروني"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:bg-slate-800 dark:border-slate-700 text-sm"
              dir="ltr"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة المرور"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:bg-slate-800 dark:border-slate-700 text-sm"
              dir="ltr"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-red-800 hover:bg-red-900 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
          >
            <LogIn className="w-4 h-4" /> دخول للنظام
          </button>

          <div className="pt-3 border-t dark:border-slate-800 space-y-2 text-[11px]">
            <p className="text-slate-500">حسابات سريعة (كلمة المرور: Admin@123):</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "مالك الورشة", email: "owner@smartworkshop.sa" },
                { label: "مدير النظام", email: "admin@smartworkshop.sa" },
                { label: "المحاسب", email: "accountant@smartworkshop.sa" },
                { label: "الفني", email: "tech1@smartworkshop.sa" },
              ].map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("Admin@123");
                    setError("");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-50 hover:text-red-800 font-medium"
                >
                  {acc.label}
                </button>
              ))}
            </div>
            <div className="pt-2 text-center">
              <Link href="/customer" className="text-red-800 hover:underline font-semibold">
                دخول بوابة العميل (OTP)
              </Link>
            </div>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6f9] dark:bg-slate-950 flex">
      {/* Fixed RTL/LTR Sidebar */}
      {sidebarOpen && (
        <aside className="w-64 shrink-0 bg-white dark:bg-slate-900 border-l dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <div>
            {/* Brand Logo */}
            <div className="h-16 px-4 flex items-center justify-center border-b dark:border-slate-800 gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-red-800 text-white flex items-center justify-center shadow-sm">
                <Wrench className="w-5 h-5" />
              </div>
              <div className="leading-tight">
                <div className="font-extrabold text-sm text-slate-900 dark:text-white">الجراج الذكي</div>
                <div className="text-[9px] tracking-wider text-slate-400 font-semibold">SMART GARAGE</div>
              </div>
            </div>

            {/* Sidebar Search */}
            <div className="p-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder={lang === "ar" ? "بحث في القائمة..." : "Search menu..."}
                  className="w-full pr-8 pl-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs outline-none focus:border-red-700"
                />
              </div>
            </div>

            {/* Navigation Items */}
            <nav className="px-2 space-y-0.5">
              {filteredMenu.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveModule(item.id)}
                    className={`w-full px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between transition ${
                      active
                        ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? "text-sky-600" : "text-slate-500"}`} />
                      {lang === "ar" ? item.ar : item.en}
                    </span>
                    {item.id !== "HOME" && <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-3 border-t dark:border-slate-800 text-[11px] text-slate-500 space-y-2">
            <Link
              href="/customer"
              target="_blank"
              className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200"
            >
              <span>بوابة العميل (OTP)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top White Header */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b dark:border-slate-800 px-5 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="font-bold text-base text-slate-800 dark:text-white">
              {lang === "ar" ? "لوحة التحكم" : "Dashboard"}
            </h2>
          </div>

          <div className="flex items-center gap-3 text-slate-500">
            <button
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              {lang === "ar" ? "العربية" : "English"}
            </button>
            <button onClick={() => setActiveModule("SETTINGS")} className="p-1.5 hover:text-slate-800">
              <Settings className="w-4 h-4" />
            </button>
            <button onClick={() => setDark(!dark)} className="p-1.5 hover:text-slate-800">
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button onClick={() => setActiveModule("UPDATES")} className="p-1.5 hover:text-slate-800">
              <HelpCircle className="w-4 h-4" />
            </button>
            <button onClick={() => setActiveModule("UPDATES")} className="p-1.5 hover:text-slate-800">
              <Megaphone className="w-4 h-4" />
            </button>
            <button onClick={() => setActiveModule("WORKSHOP")} className="p-1.5 hover:text-slate-800">
              <Bell className="w-4 h-4" />
            </button>

            <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-700 font-bold text-xs flex items-center justify-center">
                {user.name?.slice(0, 1) || "U"}
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 hidden sm:inline">
                {user.name}
              </span>
              <button
                onClick={() => {
                  setToken(null);
                  setUser(null);
                }}
                title="تسجيل الخروج"
                className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Body */}
        <main className="flex-1 p-6">
          {activeModule === "HOME" && (
            <div className="max-w-6xl mx-auto py-8 space-y-10">
              {/* Centered Smart Garage Emblem */}
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-2xl bg-red-800 text-white flex items-center justify-center mx-auto shadow-lg shadow-red-900/20">
                  <Wrench className="w-8 h-8" />
                </div>
                <div className="font-extrabold text-xl text-slate-800 dark:text-white">
                  نظام الجراج الذكي
                </div>
                <div className="text-[11px] tracking-[0.2em] text-slate-500 font-bold">
                  SMART GARAGE SYSTEM
                </div>
              </div>

              {/* Welcome & Date */}
              <div className="flex flex-wrap items-center gap-3 text-sm px-2">
                <span className="font-bold text-slate-800 dark:text-white">
                  {lang === "ar" ? `أهلاً ${user.name}، مرحباً بعودتك` : `Welcome back, ${user.name}`}
                </span>
                <span className="text-xs text-slate-400">{todayFormatted}</span>
              </div>

              {/* Row 1: 6 Clean Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {row1Cards.map((c) => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setActiveModule(c.id)}
                      className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition flex flex-col items-center justify-center gap-3 group"
                    >
                      <Icon className="w-6 h-6 text-red-700 group-hover:scale-110 transition" />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {lang === "ar" ? c.ar : c.en}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: 3 Centered Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
                {row2Cards.map((c) => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setActiveModule(c.id)}
                      className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition flex flex-col items-center justify-center gap-3 group"
                    >
                      <Icon className="w-6 h-6 text-red-700 group-hover:scale-110 transition" />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {lang === "ar" ? c.ar : c.en}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeModule !== "HOME" && (
            <div className="max-w-7xl mx-auto space-y-5">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setActiveModule("HOME")}
                  className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  ← العودة للرئيسية
                </button>
                <span className="text-xs text-slate-500">
                  {user.branchNameAr || "جميع الفروع"} | {user.roleNameAr}
                </span>
              </div>

              {activeModule === "WORKSHOP" && (
                <div className="space-y-6">
                  <Phase3Operations token={token} />
                  <Phase4Operations token={token} />
                </div>
              )}

              {(activeModule === "SALES" || activeModule === "PURCHASES") && (
                <Phase3Operations token={token} />
              )}

              {(activeModule === "INVENTORY" || activeModule === "HR") && (
                <Phase4Operations token={token} />
              )}

              {(activeModule === "ACCOUNTING" || activeModule === "ADMIN") && (
                <Phase5Accounting token={token} />
              )}

              {activeModule === "UPDATES" && <Phase7ZatcaSync token={token} />}

              {activeModule === "SETTINGS" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {branches.map((b) => (
                      <div key={b.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border dark:border-slate-800 space-y-3">
                        <div className="flex justify-between items-center">
                          <h3 className="font-bold flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-red-700" />
                            {lang === "ar" ? b.nameAr : b.nameEn}
                          </h3>
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">{b.code}</span>
                        </div>
                        <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                          {b.departments?.map((d: any) => (
                            <div key={d.id} className="p-1.5 rounded bg-slate-50 dark:bg-slate-800/60">
                              • {lang === "ar" ? d.nameAr : d.nameEn}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddDept} className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                    <select value={newDept.branchId} onChange={(e) => setNewDept({ ...newDept, branchId: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800">
                      {branches.map((b) => <option key={b.id} value={b.id}>{b.nameAr}</option>)}
                    </select>
                    <input required placeholder="CODE (e.g. TINTING)" value={newDept.code} onChange={(e) => setNewDept({ ...newDept, code: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" dir="ltr" />
                    <input required placeholder="اسم القسم بالعربي" value={newDept.nameAr} onChange={(e) => setNewDept({ ...newDept, nameAr: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" />
                    <input required placeholder="Department Name EN" value={newDept.nameEn} onChange={(e) => setNewDept({ ...newDept, nameEn: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" dir="ltr" />
                    <button type="submit" className="py-2 rounded-lg bg-red-800 text-white font-bold flex items-center justify-center gap-1">
                      <Plus className="w-4 h-4" /> إضافة قسم
                    </button>
                  </form>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800">
                      <h3 className="font-bold text-sm mb-3">الأدوار الوظيفية ({roles.length})</h3>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {roles.map((r) => (
                          <div key={r.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800 flex justify-between">
                            <span>{r.nameAr}</span>
                            <span className="text-slate-400">{r._count?.permissions} صلاحية</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800">
                      <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-500" /> سجل التدقيق الأمني (Audit Logs)
                      </h3>
                      <div className="space-y-1.5 text-xs max-h-60 overflow-y-auto">
                        {logs.map((l) => (
                          <div key={l.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800 flex justify-between">
                            <span>{l.action}</span>
                            <span className="text-slate-400">{l.user?.name || "System"}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
