"use client";

import { useState, useEffect } from "react";
import { Building2, ShieldCheck, Moon, Sun, Languages, LogIn, Plus, LogOut, Activity } from "lucide-react";
import { Phase3Operations } from "@/components/phase3-operations";
import { Phase4Operations } from "@/components/phase4-operations";
import { Phase5Accounting } from "@/components/phase5-accounting";
import { Phase7ZatcaSync } from "@/components/phase7-zatca-sync";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function EnterprisePhase2Page() {
  const [mainTab, setMainTab] = useState<"CORE" | "PHASE3" | "PHASE4" | "PHASE5" | "PHASE7">("PHASE7");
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
      setError("تعذر الاتصال بالخادم الخلفي (تأكد من تشغيل API على المنفذ 4000)");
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

  return (
    <div className="min-h-screen">
      <header className="bg-slate-900 text-white px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Building2 className="w-6 h-6 text-blue-400" />
          <div>
            <h1 className="font-bold text-base">
              {lang === "ar" ? "منصة الورشة الذكية — المرحلة الثانية" : "Smart Workshop Enterprise — Phase 2"}
            </h1>
            <p className="text-xs text-slate-400">
              {lang === "ar" ? "الفروع الثلاثة، الصلاحيات، المصادقة، وسجل التدقيق" : "3 Branches, RBAC, Auth & Audit Logs"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs flex items-center gap-1">
            <Languages className="w-4 h-4" /> {lang === "ar" ? "EN" : "AR"}
          </button>
          <button onClick={() => setDark(!dark)} className="p-2 rounded-lg bg-white/10 hover:bg-white/20">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {token && (
            <button onClick={() => { setToken(null); setUser(null); }} className="px-3 py-1.5 rounded-lg bg-rose-600/30 text-rose-200 text-xs flex items-center gap-1">
              <LogOut className="w-4 h-4" /> {lang === "ar" ? "خروج" : "Logout"}
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {!token ? (
          <form onSubmit={handleLogin} className="max-w-md mx-auto mt-12 bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              {lang === "ar" ? "تسجيل الدخول الموحد (NestJS + JWT)" : "Enterprise Login"}
            </h2>
            {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>}
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 text-sm" dir="ltr" />
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 text-sm" dir="ltr" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2">
              <LogIn className="w-4 h-4" /> {lang === "ar" ? "دخول" : "Sign In"}
            </button>
            <div className="pt-2 border-t dark:border-slate-800 space-y-1.5 text-[11px]">
              <p className="text-slate-500">حسابات سريعة (Admin@123):</p>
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
                    onClick={() => { setEmail(acc.email); setPassword("Admin@123"); setError(""); }}
                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-blue-50"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        ) : (
          <div className="space-y-6">
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span><strong>{user.name}</strong> — {user.roleNameAr} ({user.permissions?.length || 0} صلاحية)</span>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setMainTab("PHASE7")} className={`px-3 py-1.5 rounded-lg font-bold ${mainTab === "PHASE7" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-800"}`}>
                  ZATCA والمزامنة الهجينة
                </button>
                <button onClick={() => setMainTab("PHASE5")} className={`px-3 py-1.5 rounded-lg font-bold ${mainTab === "PHASE5" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-800"}`}>
                  المحاسبة والقوائم والضمان
                </button>
                <button onClick={() => setMainTab("PHASE4")} className={`px-3 py-1.5 rounded-lg font-bold ${mainTab === "PHASE4" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-800"}`}>
                  أوامر العمل والمخزون والفنيون
                </button>
                <button onClick={() => setMainTab("PHASE3")} className={`px-3 py-1.5 rounded-lg font-bold ${mainTab === "PHASE3" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-800"}`}>
                  الاستقبال والفحص وعروض الأسعار
                </button>
                <button onClick={() => setMainTab("CORE")} className={`px-3 py-1.5 rounded-lg font-bold ${mainTab === "CORE" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-800"}`}>
                  الفروع والصلاحيات والتدقيق
                </button>
              </div>
            </div>

            {mainTab === "PHASE7" ? (
              <Phase7ZatcaSync token={token} />
            ) : mainTab === "PHASE5" ? (
              <Phase5Accounting token={token} />
            ) : mainTab === "PHASE4" ? (
              <Phase4Operations token={token} />
            ) : mainTab === "PHASE3" ? (
              <Phase3Operations token={token} />
            ) : (
            <div className="space-y-6">

            {/* 3 Branches & Departments */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {branches.map((b) => (
                <div key={b.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold">{lang === "ar" ? b.nameAr : b.nameEn}</h3>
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

            {/* Add Dynamic Department */}
            <form onSubmit={handleAddDept} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
              <select value={newDept.branchId} onChange={(e) => setNewDept({ ...newDept, branchId: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.nameAr}</option>)}
              </select>
              <input required placeholder="CODE (e.g. TINTING)" value={newDept.code} onChange={(e) => setNewDept({ ...newDept, code: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" dir="ltr" />
              <input required placeholder="اسم القسم بالعربي" value={newDept.nameAr} onChange={(e) => setNewDept({ ...newDept, nameAr: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" />
              <input required placeholder="Department Name EN" value={newDept.nameEn} onChange={(e) => setNewDept({ ...newDept, nameEn: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" dir="ltr" />
              <button type="submit" className="py-2 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center gap-1">
                <Plus className="w-4 h-4" /> إضافة قسم ديناميكي
              </button>
            </form>

            {/* Roles & Audit Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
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

              <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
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
  );
}
