"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw, FileCode2 } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export function Phase7ZatcaSync({ token }: { token: string }) {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [syncMsg, setSyncMsg] = useState("");

  async function loadZatca() {
    const res = await fetch(`${API}/api/v1/zatca/invoices`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setInvoices((await res.json()).invoices || []);
  }

  useEffect(() => {
    loadZatca();
  }, [token]);

  async function handleSubmitZatca(id: string) {
    await fetch(`${API}/api/v1/zatca/submit/${id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    loadZatca();
  }

  async function handleCreditNote(id: string) {
    await fetch(`${API}/api/v1/zatca/credit-note/${id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    loadZatca();
  }

  async function handleTestSync() {
    const bRes = await fetch(`${API}/api/v1/branches`, { headers: { Authorization: `Bearer ${token}` } });
    const branchId = (await bRes.json()).branches?.[0]?.id;
    const res = await fetch(`${API}/api/v1/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        branchId,
        mutations: [
          {
            clientMutationId: `sync-test-${Date.now()}`,
            entity: "WORK_ORDER",
            operation: "HEARTBEAT_SYNC",
            payload: { note: "اختبار المزامنة الهجينة" },
          },
        ],
      }),
    });
    const d = await res.json();
    setSyncMsg(`تمت المزامنة: ${d.syncedCount} عملية (${d.results?.[0]?.status})`);
  }

  return (
    <div className="space-y-6 text-xs">
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-blue-600" />
            المزامنة الهجينة (المحلي ↔ السحابي) مع منع التكرار
          </h3>
          {syncMsg && <p className="text-emerald-600 font-bold mt-1">{syncMsg}</p>}
        </div>
        <button onClick={handleTestSync} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">
          تشغيل اختبار مزامنة Outbox
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 divide-y dark:divide-slate-800">
        <div className="p-4 font-bold text-sm flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-emerald-600" />
          الفوترة الإلكترونية السعودية — المرحلة الثانية (ZATCA UBL 2.1 + ECDSA + PIH)
        </div>
        {invoices.map((inv) => (
          <div key={inv.id} className="p-4 flex flex-wrap justify-between items-center gap-3">
            <div>
              <strong className="text-sm">{inv.invoiceNo}</strong> ({inv.invoiceType}) — {inv.totalAmount} ر.س
              <div className="text-slate-500 font-mono text-[11px]">
                UUID: {inv.zatcaUuid || "—"} | Hash: {inv.zatcaHash ? inv.zatcaHash.slice(0, 20) + "..." : "—"}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {inv.zatcaStatus}
              </span>
              {inv.zatcaStatus === "PENDING" && (
                <button onClick={() => handleSubmitZatca(inv.id)} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold">
                  توقيع وإرسال لـ ZATCA
                </button>
              )}
              {inv.invoiceType !== "CREDIT_NOTE" && (
                <button onClick={() => handleCreditNote(inv.id)} className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold">
                  إصدار إشعار دائن
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
