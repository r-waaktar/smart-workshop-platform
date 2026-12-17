"use client";

import { useEffect, useState } from "react";
import { BookOpen, Receipt, BarChart3, ShieldCheck, CreditCard } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export function Phase5Accounting({ token }: { token: string }) {
  const [subTab, setSubTab] = useState<"INVOICES" | "JOURNALS" | "STATEMENTS" | "WARRANTY">("INVOICES");
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [statements, setStatements] = useState<any>(null);
  const [warranties, setWarranties] = useState<any[]>([]);

  async function loadAll() {
    const headers = { Authorization: `Bearer ${token}` };
    const [wRes, iRes, jRes, sRes, waRes] = await Promise.all([
      fetch(`${API}/api/v1/work-orders`, { headers }),
      fetch(`${API}/api/v1/accounting/invoices`, { headers }),
      fetch(`${API}/api/v1/accounting/journal-entries`, { headers }),
      fetch(`${API}/api/v1/accounting/statements`, { headers }),
      fetch(`${API}/api/v1/warranties`, { headers }),
    ]);
    if (wRes.ok) setWorkOrders((await wRes.json()).workOrders || []);
    if (iRes.ok) setInvoices((await iRes.json()).invoices || []);
    if (jRes.ok) setEntries((await jRes.json()).entries || []);
    if (sRes.ok) setStatements(await sRes.json());
    if (waRes.ok) setWarranties((await waRes.json()).warranties || []);
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function handleGenerateInvoice(workOrderId: string) {
    await fetch(`${API}/api/v1/accounting/invoices/from-work-order/${workOrderId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    loadAll();
  }

  async function handlePay(invoice: any, method: "CASH" | "POS" | "TRANSFER", partial = false) {
    const remaining = Number(invoice.totalAmount) - Number(invoice.paidAmount);
    if (remaining <= 0) return;
    let amount = remaining;
    if (partial) {
      const val = prompt(`المتبقي ${remaining} ر.س — أدخل مبلغ السداد الجزئي:`, String(Math.round(remaining / 2)));
      if (!val || Number(val) <= 0) return;
      amount = Math.min(remaining, Number(val));
    }
    await fetch(`${API}/api/v1/accounting/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ invoiceId: invoice.id, amount, method }),
    });
    loadAll();
  }

  async function handleActivateWarranty(workOrderId: string) {
    await fetch(`${API}/api/v1/warranties`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ workOrderId, days: 90, kmLimit: 5000 }),
    });
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setSubTab("INVOICES")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "INVOICES" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <Receipt className="w-4 h-4" /> الفواتير والتحصيل ({invoices.length})
        </button>
        <button onClick={() => setSubTab("JOURNALS")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "JOURNALS" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <BookOpen className="w-4 h-4" /> القيود اليومية التلقائية ({entries.length})
        </button>
        <button onClick={() => setSubTab("STATEMENTS")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "STATEMENTS" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <BarChart3 className="w-4 h-4" /> القوائم المالية وربحية السيارات
        </button>
        <button onClick={() => setSubTab("WARRANTY")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "WARRANTY" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <ShieldCheck className="w-4 h-4" /> الضمان وما بعد البيع ({warranties.length})
        </button>
      </div>

      {subTab === "INVOICES" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 space-y-2 text-xs">
            <h3 className="font-bold">إصدار فاتورة وقيد محاسبي تلقائي من أمر عمل</h3>
            <div className="flex flex-wrap gap-2">
              {workOrders.map((w) => (
                <button
                  key={w.id}
                  onClick={() => handleGenerateInvoice(w.id)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 font-bold"
                >
                  فوترة {w.workOrderNo} ({w.vehicle?.plateNumber})
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 divide-y dark:divide-slate-800 text-xs">
            {invoices.map((inv) => (
              <div key={inv.id} className="p-4 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <strong className="text-sm">{inv.invoiceNo}</strong> — {inv.customer?.name} ({inv.workOrder?.vehicle?.plateNumber})
                  <div className="text-slate-500">
                    الإجمالي: {inv.totalAmount} ر.س | المدفوع: {inv.paidAmount} ر.س | الحالة: <strong>{inv.status}</strong>
                  </div>
                </div>
                {inv.status !== "PAID" && (
                  <div className="flex flex-wrap gap-1.5">
                    <button onClick={() => handlePay(inv, "CASH")} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold flex items-center gap-1"><CreditCard className="w-3.5 h-3.5" /> نقداً</button>
                    <button onClick={() => handlePay(inv, "POS")} className="px-2.5 py-1 rounded bg-blue-600 text-white font-bold">شبكة POS</button>
                    <button onClick={() => handlePay(inv, "CASH", true)} className="px-2.5 py-1 rounded bg-amber-600 text-white font-bold">سداد جزئي</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "JOURNALS" && (
        <div className="space-y-3">
          {entries.map((je) => (
            <div key={je.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 text-xs space-y-2">
              <div className="flex justify-between font-bold">
                <span>{je.entryNo} — {je.description}</span>
                <span className="text-emerald-600">قيد متوازن ومُرحّل</span>
              </div>
              <div className="divide-y dark:divide-slate-800">
                {je.lines?.map((l: any) => (
                  <div key={l.id} className="py-1 flex justify-between">
                    <span>{l.account?.code} - {l.account?.nameAr}</span>
                    <span>مدين: {l.debit} | دائن: {l.credit}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === "STATEMENTS" && statements && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800">
              <p className="text-slate-500">قائمة الدخل — الإيرادات</p>
              <p className="text-xl font-extrabold text-emerald-600">{statements.incomeStatement?.totalRevenue} ر.س</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800">
              <p className="text-slate-500">قائمة الدخل — المصروفات والتكاليف</p>
              <p className="text-xl font-extrabold text-rose-600">{statements.incomeStatement?.totalExpenses} ر.س</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800">
              <p className="text-slate-500">صافي الربح</p>
              <p className="text-xl font-extrabold text-blue-600">{statements.incomeStatement?.netProfit} ر.س</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 space-y-2">
            <div className="flex justify-between font-bold text-sm">
              <span>ميزان المراجعة (Trial Balance)</span>
              <span className={statements.trialBalance?.isBalanced ? "text-emerald-600" : "text-rose-600"}>
                {statements.trialBalance?.isBalanced ? "✅ متوازن (مدين = دائن)" : "❌ غير متوازن"}
              </span>
            </div>
            {statements.trialBalance?.rows?.map((r: any) => (
              <div key={r.code} className="flex justify-between py-1 border-b dark:border-slate-800">
                <span>{r.code} — {r.nameAr}</span>
                <span>مدين: {r.debit} | دائن: {r.credit}</span>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 space-y-2">
            <h3 className="font-bold text-sm">ربحية كل سيارة (أمر عمل)</h3>
            {statements.vehicleProfitability?.map((vp: any) => (
              <div key={vp.workOrderNo} className="flex justify-between py-1.5 border-b dark:border-slate-800">
                <span>{vp.workOrderNo} ({vp.plateNumber}) — {vp.customerName}</span>
                <span>إيراد: {vp.revenue} | تكلفة قطع: {vp.partsCogs} | عمولة: {vp.techComm} | <strong>صافي: {vp.netProfit} ر.س</strong></span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "WARRANTY" && (
        <div className="space-y-4 text-xs">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 flex flex-wrap gap-2 items-center">
            <span className="font-bold">تسليم وتفعيل ضمان 90 يوماً:</span>
            {workOrders.map((w) => (
              <button key={w.id} onClick={() => handleActivateWarranty(w.id)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">
                تسليم وتفعيل ضمان {w.workOrderNo}
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 divide-y dark:divide-slate-800">
            {warranties.map((wa) => (
              <div key={wa.id} className="p-4 flex justify-between items-center">
                <div>
                  <strong>{wa.workOrder?.workOrderNo}</strong> — {wa.vehicle?.plateNumber} ({wa.vehicle?.customer?.name})
                  <div className="text-slate-500">{wa.terms}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  {wa.days} يوم / {wa.kmLimit} كم
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
