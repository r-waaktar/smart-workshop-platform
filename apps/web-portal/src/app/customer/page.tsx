"use client";

import { useState } from "react";
import { Car, Phone, KeyRound, ShieldCheck, Bell, FileText, CheckCircle2 } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function CustomerPortalPage() {
  const [phone, setPhone] = useState("0559988776");
  const [otp, setOtp] = useState("123456");
  const [otpSent, setOtpSent] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [error, setError] = useState("");

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch(`${API}/api/v1/customer-portal/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    if (!res.ok) {
      setError((await res.json()).message || "فشل إرسال الرمز");
      return;
    }
    setOtpSent(true);
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch(`${API}/api/v1/customer-portal/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, otpCode: otp }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message || "رمز غير صحيح");
      return;
    }
    setToken(data.accessToken);
    loadDashboard(data.accessToken);
  }

  async function loadDashboard(jwt: string) {
    const res = await fetch(`${API}/api/v1/customer-portal/dashboard`, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    if (res.ok) setDashboard(await res.json());
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="bg-slate-900 text-white p-5 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Car className="w-7 h-7 text-emerald-400" />
            <div>
              <h1 className="font-bold text-lg">بوابة العميل الذكية</h1>
              <p className="text-xs text-slate-400">تتبع مركبتك بالوقت الفعلي، تقارير الفحص، الموافقات، الفواتير، والضمان</p>
            </div>
          </div>
          {token && (
            <button onClick={() => { setToken(null); setDashboard(null); }} className="px-3 py-1.5 rounded-lg bg-white/10 text-xs">
              خروج
            </button>
          )}
        </header>

        {!token ? (
          <div className="max-w-md mx-auto bg-white dark:bg-slate-900 p-6 rounded-2xl border dark:border-slate-800 shadow-sm space-y-4">
            <h2 className="font-bold text-base">الدخول برقم الجوال (OTP)</h2>
            {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>}
            <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-3 text-sm">
              <div className="relative">
                <Phone className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05XXXXXXXX"
                  className="w-full pr-10 pl-3 py-2.5 rounded-xl border dark:bg-slate-800"
                  dir="ltr"
                />
              </div>
              {otpSent && (
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
                  <input
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="w-full pr-10 pl-3 py-2.5 rounded-xl border dark:bg-slate-800"
                    dir="ltr"
                  />
                </div>
              )}
              <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">
                {otpSent ? "تحقق ودخول" : "إرسال رمز التحقق"}
              </button>
            </form>
          </div>
        ) : dashboard && (
          <div className="space-y-6 text-xs">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold text-sm">أهلاً بك، {dashboard.customer?.name}</span>
              <span className="flex items-center gap-1 text-slate-500">
                <Bell className="w-4 h-4" /> {dashboard.notifications?.length || 0} إشعارات
              </span>
            </div>

            {/* Active Work Orders */}
            <div className="space-y-3">
              <h3 className="font-bold text-sm">حالة مركباتك بالوقت الفعلي</h3>
              {(dashboard.workOrders || []).map((wo: any) => (
                <div key={wo.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border dark:border-slate-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <strong className="text-sm">{wo.vehicle?.make} {wo.vehicle?.model} ({wo.vehicle?.plateNumber})</strong>
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">{wo.status}</span>
                  </div>
                  <div className="text-slate-500">أمر العمل: {wo.workOrderNo} | {wo.branch?.nameAr}</div>
                  {wo.warranties?.[0] && (
                    <div className="p-2 rounded bg-blue-50 text-blue-900 flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="w-4 h-4" /> الضمان: {wo.warranties[0].terms}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Invoices */}
            <div className="space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-1.5"><FileText className="w-4 h-4" /> الفواتير</h3>
              {(dashboard.invoices || []).map((inv: any) => (
                <div key={inv.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 flex justify-between items-center">
                  <div>
                    <strong>{inv.invoiceNo}</strong> — الإجمالي: {inv.totalAmount} ر.س (المدفوع: {inv.paidAmount} ر.س)
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {inv.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
