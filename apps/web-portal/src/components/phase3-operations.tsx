"use client";

import { useEffect, useState } from "react";
import { Car, ClipboardList, FileCheck2, Plus, ThumbsUp, ThumbsDown } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export function Phase3Operations({ token }: { token: string }) {
  const [subTab, setSubTab] = useState<"RECEPTION" | "INSPECTIONS" | "ESTIMATES">("RECEPTION");
  const [checkins, setCheckins] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [estimates, setEstimates] = useState<any[]>([]);

  const [checkinForm, setCheckinForm] = useState({
    customerName: "",
    customerPhone: "",
    plateNumber: "",
    vinNumber: "",
    make: "تويوتا",
    model: "كامري",
    year: "2024",
    color: "أبيض",
    odometer: "45000",
    fuelLevel: "75%",
    complaints: "",
    preExistingDamages: "",
    belongings: "",
  });

  const [inspForm, setInspForm] = useState({
    checkinId: "",
    summary: "",
    dtcCode: "P0300",
    category: "المحرك",
    finding: "",
    severity: "HIGH",
    recommendation: "",
    estimatedCost: "450",
  });

  const [decisions, setDecisions] = useState<Record<string, "APPROVED" | "REJECTED">>({});

  async function loadAll() {
    const headers = { Authorization: `Bearer ${token}` };
    const [cRes, iRes, eRes] = await Promise.all([
      fetch(`${API}/api/v1/reception/checkins`, { headers }),
      fetch(`${API}/api/v1/inspections`, { headers }),
      fetch(`${API}/api/v1/estimates`, { headers }),
    ]);
    if (cRes.ok) {
      const cd = await cRes.json();
      setCheckins(cd.checkins || []);
      if (!inspForm.checkinId && cd.checkins?.[0]) {
        setInspForm((p) => ({ ...p, checkinId: cd.checkins[0].id }));
      }
    }
    if (iRes.ok) setInspections((await iRes.json()).inspections || []);
    if (eRes.ok) setEstimates((await eRes.json()).estimates || []);
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function handleCheckin(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`${API}/api/v1/reception/checkins`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...checkinForm, year: Number(checkinForm.year), odometer: Number(checkinForm.odometer) }),
    });
    setCheckinForm({ ...checkinForm, customerName: "", customerPhone: "", plateNumber: "", complaints: "" });
    loadAll();
  }

  async function handleCreateInspection(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`${API}/api/v1/inspections`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        checkinId: inspForm.checkinId,
        summary: inspForm.summary,
        obdPayload: { scanner: "OBD-II Pro", dtc: [inspForm.dtcCode] },
        items: [
          {
            category: inspForm.category,
            dtcCode: inspForm.dtcCode,
            finding: inspForm.finding,
            severity: inspForm.severity,
            recommendation: inspForm.recommendation,
            estimatedCost: Number(inspForm.estimatedCost),
          },
        ],
      }),
    });
    setInspForm({ ...inspForm, finding: "", recommendation: "" });
    loadAll();
  }

  async function handleGenerateEstimate(inspection: any) {
    const items = (inspection.items || []).map((it: any) => ({
      description: `${it.category}: ${it.finding}`,
      actionRequired: it.recommendation || "إصلاح واستبدال",
      partsCost: Number(it.estimatedCost) * 0.6,
      laborCost: Number(it.estimatedCost) * 0.4,
      estimatedMins: 90,
    }));
    if (items.length === 0) return;
    await fetch(`${API}/api/v1/estimates`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ inspectionId: inspection.id, items }),
    });
    setSubTab("ESTIMATES");
    loadAll();
  }

  async function handleSubmitApprovals(est: any) {
    const payload = (est.items || []).map((it: any) => ({
      estimateItemId: it.id,
      decision: decisions[it.id] || "APPROVED",
    }));
    await fetch(`${API}/api/v1/estimates/${est.id}/approve-items`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ decisions: payload }),
    });
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setSubTab("RECEPTION")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "RECEPTION" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <Car className="w-4 h-4" /> 1. الاستقبال والعملاء ({checkins.length})
        </button>
        <button onClick={() => setSubTab("INSPECTIONS")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "INSPECTIONS" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <ClipboardList className="w-4 h-4" /> 2. الفحص الإلكتروني DTC/OBD ({inspections.length})
        </button>
        <button onClick={() => setSubTab("ESTIMATES")} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${subTab === "ESTIMATES" ? "bg-blue-600 text-white" : "bg-white dark:bg-slate-900 border"}`}>
          <FileCheck2 className="w-4 h-4" /> 3. عروض الأسعار والموافقات البند-بالبند ({estimates.length})
        </button>
      </div>

      {subTab === "RECEPTION" && (
        <div className="space-y-4">
          <form onSubmit={handleCheckin} className="bg-white dark:bg-slate-900 p-5 rounded-xl border dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input required placeholder="اسم العميل *" value={checkinForm.customerName} onChange={(e) => setCheckinForm({ ...checkinForm, customerName: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <input required placeholder="رقم الجوال *" value={checkinForm.customerPhone} onChange={(e) => setCheckinForm({ ...checkinForm, customerPhone: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" dir="ltr" />
            <input required placeholder="رقم اللوحة *" value={checkinForm.plateNumber} onChange={(e) => setCheckinForm({ ...checkinForm, plateNumber: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <input placeholder="رقم الهيكل VIN" value={checkinForm.vinNumber} onChange={(e) => setCheckinForm({ ...checkinForm, vinNumber: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" dir="ltr" />
            <input required placeholder="الماركة" value={checkinForm.make} onChange={(e) => setCheckinForm({ ...checkinForm, make: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <input required placeholder="الموديل" value={checkinForm.model} onChange={(e) => setCheckinForm({ ...checkinForm, model: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <input placeholder="العداد (كم)" value={checkinForm.odometer} onChange={(e) => setCheckinForm({ ...checkinForm, odometer: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" dir="ltr" />
            <input placeholder="مستوى الوقود" value={checkinForm.fuelLevel} onChange={(e) => setCheckinForm({ ...checkinForm, fuelLevel: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <input placeholder="الأضرار الموجودة مسبقاً" value={checkinForm.preExistingDamages} onChange={(e) => setCheckinForm({ ...checkinForm, preExistingDamages: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800 sm:col-span-2" />
            <input placeholder="المقتنيات المستلمة" value={checkinForm.belongings} onChange={(e) => setCheckinForm({ ...checkinForm, belongings: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800 sm:col-span-2" />
            <textarea required rows={2} placeholder="شكوى العميل والأعطال *" value={checkinForm.complaints} onChange={(e) => setCheckinForm({ ...checkinForm, complaints: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800 sm:col-span-3" />
            <button type="submit" className="py-2.5 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center gap-1">
              <Plus className="w-4 h-4" /> تسجيل الاستقبال
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 divide-y dark:divide-slate-800">
            {checkins.map((c) => (
              <div key={c.id} className="p-4 flex flex-wrap justify-between items-center text-xs gap-2">
                <div>
                  <p className="font-bold">{c.vehicle?.make} {c.vehicle?.model} ({c.vehicle?.plateNumber}) — {c.customer?.name}</p>
                  <p className="text-slate-500">الشكوى: {c.complaints} | العداد: {c.odometer} كم</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold">
                  {c.workOrders?.[0]?.workOrderNo} ({c.workOrders?.[0]?.status})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "INSPECTIONS" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateInspection} className="bg-white dark:bg-slate-900 p-5 rounded-xl border dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <select required value={inspForm.checkinId} onChange={(e) => setInspForm({ ...inspForm, checkinId: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800 sm:col-span-2">
              <option value="">اختر بطاقة الاستقبال...</option>
              {checkins.map((c) => (
                <option key={c.id} value={c.id}>{c.vehicle?.plateNumber} — {c.customer?.name}</option>
              ))}
            </select>
            <input placeholder="كود العطل DTC" value={inspForm.dtcCode} onChange={(e) => setInspForm({ ...inspForm, dtcCode: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" dir="ltr" />
            <select value={inspForm.severity} onChange={(e) => setInspForm({ ...inspForm, severity: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800">
              <option value="LOW">خطورة منخفضة</option>
              <option value="MEDIUM">خطورة متوسطة</option>
              <option value="HIGH">خطورة عالية</option>
              <option value="CRITICAL">حرجة</option>
            </select>
            <input required placeholder="النتيجة / العطل المكتشف" value={inspForm.finding} onChange={(e) => setInspForm({ ...inspForm, finding: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800 sm:col-span-2" />
            <input placeholder="التوصية" value={inspForm.recommendation} onChange={(e) => setInspForm({ ...inspForm, recommendation: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <input type="number" placeholder="التكلفة التقديرية" value={inspForm.estimatedCost} onChange={(e) => setInspForm({ ...inspForm, estimatedCost: e.target.value })} className="p-2.5 border rounded-lg dark:bg-slate-800" />
            <button type="submit" className="sm:col-span-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold">
              حفظ تقرير الفحص وإضافة العطل
            </button>
          </form>

          <div className="space-y-3">
            {inspections.map((insp) => (
              <div key={insp.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <strong>{insp.checkin?.vehicle?.plateNumber} — {insp.checkin?.customer?.name}</strong>
                  <button onClick={() => handleGenerateEstimate(insp)} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold">
                    إنشاء عرض سعر من الفحص
                  </button>
                </div>
                {insp.items?.map((it: any) => (
                  <div key={it.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800 flex justify-between">
                    <span>[{it.dtcCode || "—"}] {it.category}: {it.finding} ({it.severity})</span>
                    <strong>{it.estimatedCost} ر.س</strong>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "ESTIMATES" && (
        <div className="space-y-4">
          {estimates.map((est) => (
            <div key={est.id} className="bg-white dark:bg-slate-900 p-5 rounded-xl border dark:border-slate-800 text-xs space-y-3">
              <div className="flex justify-between items-center">
                <div>
                  <strong className="text-sm">{est.estimateNo}</strong> — {est.customer?.name} ({est.inspection?.checkin?.vehicle?.plateNumber})
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold">{est.status}</span>
              </div>
              <div className="space-y-2">
                {est.items?.map((it: any) => (
                  <div key={it.id} className="p-3 rounded-lg border dark:border-slate-700 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <p className="font-bold">{it.description}</p>
                      <p className="text-slate-500">الإجراء: {it.actionRequired} | الإجمالي شامل الضريبة: {it.totalCost} ر.س</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDecisions({ ...decisions, [it.id]: "APPROVED" })}
                        className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${(decisions[it.id] || it.approvalStatus) === "APPROVED" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> موافقة
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisions({ ...decisions, [it.id]: "REJECTED" })}
                        className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1 ${(decisions[it.id] || it.approvalStatus) === "REJECTED" ? "bg-rose-600 text-white" : "bg-slate-100 text-slate-700"}`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" /> رفض
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button onClick={() => handleSubmitApprovals(est)} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">
                اعتماد قرارات العميل وإنشاء بنود أمر العمل المعتمدة فقط
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
