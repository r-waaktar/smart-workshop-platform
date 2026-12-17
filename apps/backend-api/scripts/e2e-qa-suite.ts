import assert from "node:assert/strict";

const API = "http://localhost:4000";
const WEB = "http://localhost:3005";

async function runQa() {
  console.log("🚀 Running Comprehensive Phase 8 QA Suite...\n");

  // 1. Health & Swagger
  const health = await fetch(`${API}/api/v1/health`);
  assert.equal(health.status, 200, "Health endpoint must return 200");
  const docs = await fetch(`${API}/api/docs`);
  assert.equal(docs.status, 200, "Swagger docs must return 200");
  console.log("✅ 1. Health & Swagger API Docs: PASS");

  // 2. Auth & RBAC Negative Test
  const ownerLogin = await fetch(`${API}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "owner@smartworkshop.sa", password: "Admin@123" }),
  });
  assert.equal(ownerLogin.status, 201);
  const { accessToken: ownerToken } = await ownerLogin.json();
  const hdr = { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` };

  const techLogin = await fetch(`${API}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "tech1@smartworkshop.sa", password: "Admin@123" }),
  });
  const { accessToken: techToken } = await techLogin.json();
  const rbacDeny = await fetch(`${API}/api/v1/branches`, {
    headers: { Authorization: `Bearer ${techToken}` },
  });
  assert.equal(rbacDeny.status, 403, "Technician must get 403 on branches");
  console.log("✅ 2. Auth & RBAC Isolation (403 check): PASS");

  // 3. Branches & Departments
  const brRes = await fetch(`${API}/api/v1/branches`, { headers: hdr });
  const brData = await brRes.json();
  assert.equal(brData.branches.length, 3, "Must have 3 branches");
  assert.ok(brData.branches[0].departments.length >= 6, "Must have 6+ departments");
  console.log("✅ 3. 3 Branches & 6+ Departments: PASS");

  // 4. Accounting Trial Balance Invariant
  const stRes = await fetch(`${API}/api/v1/accounting/statements`, { headers: hdr });
  const stData = await stRes.json();
  assert.equal(stData.trialBalance.isBalanced, true, "Trial Balance must be balanced");
  assert.equal(stData.trialBalance.totalDebit, stData.trialBalance.totalCredit);
  console.log(`✅ 4. Accounting Trial Balance (${stData.trialBalance.totalDebit} == ${stData.trialBalance.totalCredit}): PASS`);

  // 5. ZATCA Phase 2 & Audit Logs
  const zatcaRes = await fetch(`${API}/api/v1/zatca/invoices`, { headers: hdr });
  const zatcaData = await zatcaRes.json();
  assert.ok(zatcaData.invoices.some((i: any) => i.zatcaStatus === "REPORTED"), "At least one ZATCA reported invoice");
  const auditRes = await fetch(`${API}/api/v1/security/audit-logs`, { headers: hdr });
  const auditData = await auditRes.json();
  assert.ok(auditData.logs.length > 0, "Audit logs must be recorded");
  console.log("✅ 5. ZATCA Phase 2 & Audit Logs: PASS");

  // 6. Customer OTP & Cross-Customer Isolation
  await fetch(`${API}/api/v1/customer-portal/otp/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "0559988776" }),
  });
  const c1Res = await fetch(`${API}/api/v1/customer-portal/otp/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "0559988776", otpCode: "123456" }),
  });
  const { accessToken: c1Token } = await c1Res.json();
  const c1Dash = await (await fetch(`${API}/api/v1/customer-portal/dashboard`, { headers: { Authorization: `Bearer ${c1Token}` } })).json();
  assert.ok(c1Dash.estimates.length > 0);

  await fetch(`${API}/api/v1/customer-portal/otp/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "0551234567" }),
  });
  const c2Res = await fetch(`${API}/api/v1/customer-portal/otp/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "0551234567", otpCode: "123456" }),
  });
  const { accessToken: c2Token } = await c2Res.json();
  const cross = await fetch(`${API}/api/v1/customer-portal/estimates/${c1Dash.estimates[0].id}/decide`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${c2Token}` },
    body: JSON.stringify({ decisions: [] }),
  });
  assert.equal(cross.status, 403, "Cross-customer access must return 403");
  console.log("✅ 6. Customer OTP & Cross-Customer Isolation (403): PASS");

  // 7. Web Portal Routes
  const w1 = await fetch(`${WEB}/`);
  const w2 = await fetch(`${WEB}/customer`);
  assert.equal(w1.status, 200);
  assert.equal(w2.status, 200);
  console.log("✅ 7. Next.js Web Portal (/ & /customer): PASS");

  console.log("\n🎉 ALL PHASE 8 QA CHECKS PASSED 100%!");
}

runQa().catch((err) => {
  console.error("❌ QA Failed:", err);
  process.exit(1);
});
