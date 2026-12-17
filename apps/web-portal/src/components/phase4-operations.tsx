"use client";

import { useEffect, useState } from "react";
import { Wrench, Package, Users, ArrowLeftRight, CheckCircle2, Plus } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const WO_STATES = [
  { key: "ARRIVED_RECEPTION", label: "وصلت للاستقبال" },
  { key: "UNDER_INSPECTION", label: "تحت الفحص" },
  { key: "WAITING_CUSTOMER_APPROVAL", label: "بانتظار موافقة العميل" },
  { key: "WAITING_PARTS", label: "بانتظار قطع الغيار" },
  { key: "READY_TO_START", label: "جاهزة لبدء الإصلاح" },
  { key: "IN_REPAIR", label: "تحت الإصلاح" },
  { key: "UNDER_TEST", label: "تحت الاختبار" },
  { key: "WAITING_FINAL_REVIEW", label: "بانتظار المراجعة النهائية" },
  { key: "READY_FOR_DELIVERY", label: "جاهزة للتسليم" },
  { key: "DELIVERED", label: "تم التسليم" },
];

export function Phase4Operations({ token }: { token: string }) {
  const [subTab, setSubTab] = useState<"BOARD" | "INVENTORY" | "TECHS">("BOARD");
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [parts, setParts] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);

  const [partForm, setPartForm] = useState({
    sku: "",
    nameAr: "",
    avgCost: "100",
    sellingPrice: "160",
    initialQty: "10",
  });

  const [issueForm, setIssueForm] = useState({
    workOrderId: "",
    sparePartId: "",
    quantity: "1",
  });

  async function loadAll() {
    const headers = { Authorization: `Bearer ${token}` };
    const [wRes, pRes, tRes] = await Promise.all([
      fetch(`${API}/api/v1/work-orders`, { headers }),
      fetch(`${API}/api/v1/inventory/parts`, { headers }),
      fetch(`${API}/api/v1/technicians`, { headers }),
    ]);
    if (wRes.ok) {
      const wd = await wRes.json();
      setWorkOrders(wd.workOrders || []);
      if (!issueForm.workOrderId && wd.workOrders?.[0]) {
        setIssueForm((p) => ({ ...p, workOrderId: wd.workOrders[0].id }));
      }
    }
    if (pRes.ok) {
      const pd = await pRes.json();
      setParts(pd.parts || []);
      if (!issueForm.sparePartId && pd.parts?.[0]) {
        setIssueForm((p) => ({ ...p, sparePartId: pd.parts[0].id }));
      }
    }
    if (tRes.ok) setTechnicians((await tRes.json()).technicians || []);
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function handleTransition(id: string, toStatus: string) {
    await fetch(`${API}/api/v1/work-orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ toStatus }),
    });
    loadAll();
  }

  async function handleAssign(workOrderId: string, technicianId: string) {
    await fetch(`${API}/api/v1/work-orders/${workOrderId}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ technicianId }),
    });
    loadAll();
  }

  async function handleCompleteItem(workOrderId: string, itemId: string, technicianId: string) {
    await fetch(`${API}/api/v1/work-orders/${workOrderId}/complete-item`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ itemId, technicianId, actualMinutes: 60 }),
    });
    loadAll();
  }

  async function handleCreatePart(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`${API}/api/v1/inventory/parts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        ...partForm,
        avgCost: Number(partForm.avgCost),
        sellingPrice: Number(partForm.sellingPrice),
        initialQty: Number(partForm.initialQty),
      }),
    });
    setPartForm({ sku: "", nameAr: "", avgCost: "100", sellingPrice: "160", initialQty: "10" });
    loadAll();
  }

  async function handleIssuePart(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/inventory/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...issueForm, quantity: Number(issueForm.quantity) }),
    });
    if (!res.ok) {
      alert((await res.json()).message || "فشل صرف القطعة");
      return;
    }
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setSubTab("BOARD")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "BOARD" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <Wrench className="w-4 h-4" /> لوحة التشغيل وأوامر العمل ({workOrders.length})
        </button>
        <button onClick={() => setSubTab("INVENTORY")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "INVENTORY" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <Package className="w-4 h-4" /> المستودع وقطع الغيار ({parts.length})
        </button>
        <button onClick={() => setSubTab("TECHS")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "TECHS" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <Users className="w-4 h-4" /> الفنيون والعمولات ({technicians.length})
        </button>
      </div>

      {subTab === "BOARD" && (
        <div className="space-y-4">
          {workOrders.map((wo) => (
            <div key={wo.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border dark:border-slate-800 space-y-3 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong className="text-sm">{wo.workOrderNo}</strong> — {wo.vehicle?.make} {wo.vehicle?.model} ({wo.vehicle?.plateNumber}) | العميل: {wo.customer?.name}
                </div>
                <select
                  value={wo.status}
                  onChange={(e) => handleTransition(wo.id, e.target.value)}
                  className="p-1.5 rounded-lg border dark:bg-slate-800 font-bold"
                >
                  {WO_STATES.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </div>

              {technicians.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-500 flex items-center gap-1"><ArrowLeftRight className="w-3.5 h-3.5" /> إسناد فني:</span>
                  {technicians.map((t) => (
                    <button key={t.id} onClick={() => handleAssign(wo.id, t.id)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 font-semibold">
                      {t.employee?.user?.name} ({t.commissionRate}%)
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                {(wo.items || []).map((it: any) => (
                  <div key={it.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 flex justify-between items-center">
                    <span>{it.title} — أجور: {it.laborFee} ر.س | قطع: {it.partsFee} ر.س</span>
                    {it.status !== "COMPLETED" && technicians[0] ? (
                      <button
                        onClick={() => handleCompleteItem(wo.id, it.id, technicians[0].id)}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> إنجاز واحتساب عمولة
                      </button>
                    ) : (
                      <span className="text-emerald-600 font-bold">{it.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === "INVENTORY" && (
        <div className="space-y-4">
          <form onSubmit={handleCreatePart} className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
            <input required placeholder="SKU" value={partForm.sku} onChange={(e) => setPartForm({ ...partForm, sku: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" dir="ltr" />
            <input required placeholder="اسم القطعة" value={partForm.nameAr} onChange={(e) => setPartForm({ ...partForm, nameAr: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800 sm:col-span-2" />
            <input required type="number" placeholder="التكلفة" value={partForm.avgCost} onChange={(e) => setPartForm({ ...partForm, avgCost: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" />
            <input required type="number" placeholder="سعر البيع" value={partForm.sellingPrice} onChange={(e) => setPartForm({ ...partForm, sellingPrice: e.target.value })} className="p-2 border rounded-lg dark:bg-slate-800" />
            <button type="submit" className="py-2 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center gap-1"><Plus className="w-4 h-4" /> إضافة صنف</button>
          </form>

          <form onSubmit={handleIssuePart} className="bg-purple-50 dark:bg-purple-950/30 p-4 rounded-xl border border-purple-200 dark:border-purple-800 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <select value={issueForm.workOrderId} onChange={(e) => setIssueForm({ ...issueForm, workOrderId: e.target.value })} className="p-2 border rounded-lg bg-white dark:bg-slate-800">
              {workOrders.map((w) => <option key={w.id} value={w.id}>{w.workOrderNo}</option>)}
            </select>
            <select value={issueForm.sparePartId} onChange={(e) => setIssueForm({ ...issueForm, sparePartId: e.target.value })} className="p-2 border rounded-lg bg-white dark:bg-slate-800">
              {parts.map((p) => <option key={p.id} value={p.id}>{p.nameAr} (متاح: {p.inventory?.[0]?.quantity ?? 0})</option>)}
            </select>
            <input type="number" min="1" value={issueForm.quantity} onChange={(e) => setIssueForm({ ...issueForm, quantity: e.target.value })} className="p-2 border rounded-lg bg-white dark:bg-slate-800" />
            <button type="submit" className="py-2 rounded-lg bg-purple-600 text-white font-bold">صرف لأمر العمل</button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 divide-y dark:divide-slate-800 text-xs">
            {parts.map((p) => (
              <div key={p.id} className="p-3 flex justify-between items-center">
                <div>
                  <strong>{p.nameAr}</strong> <span className="text-slate-400">({p.sku})</span>
                  <div className="text-slate-500">التكلفة: {p.avgCost} | البيع: {p.sellingPrice} ر.س</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  الرصيد: {p.inventory?.[0]?.quantity ?? 0}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "TECHS" && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 divide-y dark:divide-slate-800 text-xs">
          {technicians.map((t) => (
            <div key={t.id} className="p-4 flex justify-between items-center">
              <div>
                <strong className="text-sm">{t.employee?.user?.name}</strong> — {t.department?.nameAr}
                <div className="text-slate-500">التخصص: {t.specialty} | الراتب: {t.employee?.baseSalary} ر.س | النسبة: {t.commissionRate}%</div>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-bold">
                العمولات المكتسبة: {t.totalCommissions} ر.س
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
