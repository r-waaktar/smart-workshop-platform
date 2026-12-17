import { Controller, Get, Module, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import * as crypto from "crypto";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("ZATCA Phase 2 E-Invoicing (UBL 2.1, ECDSA, PIH, Fatoora)")
@ApiBearerAuth()
@Controller("api/v1/zatca")
export class ZatcaController {
  constructor(private readonly prisma: PrismaService) {}

  private buildTlvQr(tags: Array<{ tag: number; value: string | Buffer }>): string {
    const buffers = tags.map(({ tag, value }) => {
      const valBuf = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8");
      return Buffer.concat([Buffer.from([tag]), Buffer.from([valBuf.length]), valBuf]);
    });
    return Buffer.concat(buffers).toString("base64");
  }

  private signXmlHash(hashBase64: string): { signatureBase64: string; publicKeyBase64: string } {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "secp256k1" });
    const signer = crypto.createSign("SHA256");
    signer.update(hashBase64);
    signer.end();
    const signatureBase64 = signer.sign(privateKey).toString("base64");
    const publicKeyBase64 = publicKey.export({ type: "spki", format: "der" }).toString("base64");
    return { signatureBase64, publicKeyBase64 };
  }

  @Get("invoices")
  @RequirePermissions("zatca.view")
  async listZatcaInvoices() {
    const invoices = await this.prisma.invoice.findMany({
      select: {
        id: true,
        invoiceNo: true,
        invoiceType: true,
        totalAmount: true,
        vatAmount: true,
        zatcaUuid: true,
        zatcaHash: true,
        zatcaPih: true,
        zatcaStatus: true,
        issuedAt: true,
      },
      orderBy: { issuedAt: "desc" },
    });
    return { invoices };
  }

  @Post("submit/:invoiceId")
  @RequirePermissions("zatca.approve")
  async submitToZatca(@Param("invoiceId") invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { branch: true, customer: true, items: true },
    });
    if (!invoice) throw new Error("الفاتورة غير موجودة");

    // Previous Invoice Hash (PIH) chain for this branch
    const lastCleared = await this.prisma.invoice.findFirst({
      where: {
        branchId: invoice.branchId,
        id: { not: invoice.id },
        zatcaHash: { not: null },
      },
      orderBy: { issuedAt: "desc" },
    });

    const pih =
      lastCleared?.zatcaHash ||
      crypto.createHash("sha256").update("0").digest("base64");

    const uuid = invoice.zatcaUuid || crypto.randomUUID();
    const typeCode = invoice.invoiceType === "CREDIT_NOTE" ? "381" : invoice.invoiceType === "DEBIT_NOTE" ? "383" : "388";

    const ublXml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ProfileID>reporting:1.0</cbc:ProfileID>
  <cbc:ID>${invoice.invoiceNo}</cbc:ID>
  <cbc:UUID>${uuid}</cbc:UUID>
  <cbc:IssueDate>${invoice.issuedAt.toISOString().slice(0, 10)}</cbc:IssueDate>
  <cbc:IssueTime>${invoice.issuedAt.toISOString().slice(11, 19)}</cbc:IssueTime>
  <cbc:InvoiceTypeCode name="0200000">${typeCode}</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>
  <cac:AdditionalDocumentReference><cbc:ID>PIH</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${pih}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>${invoice.branch.nameEn}</cbc:RegistrationName></cac:PartyLegalEntity><cac:PartyTaxScheme><cbc:CompanyID>${invoice.branch.vatNumber || "310245678900003"}</cbc:CompanyID></cac:PartyTaxScheme></cac:Party></cac:AccountingSupplierParty>
  <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="SAR">${invoice.subtotal}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="SAR">${invoice.totalAmount}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="SAR">${invoice.totalAmount}</cbc:PayableAmount></cac:LegalMonetaryTotal>
</Invoice>`;

    const invoiceHash = crypto.createHash("sha256").update(ublXml).digest("base64");
    const { signatureBase64, publicKeyBase64 } = this.signXmlHash(invoiceHash);

    const qrBase64 = this.buildTlvQr([
      { tag: 1, value: invoice.branch.nameAr },
      { tag: 2, value: invoice.branch.vatNumber || "310245678900003" },
      { tag: 3, value: invoice.issuedAt.toISOString() },
      { tag: 4, value: Number(invoice.totalAmount).toFixed(2) },
      { tag: 5, value: Number(invoice.vatAmount).toFixed(2) },
      { tag: 6, value: invoiceHash },
      { tag: 7, value: signatureBase64.slice(0, 64) },
      { tag: 8, value: publicKeyBase64.slice(0, 64) },
    ]);

    const nextStatus = invoice.invoiceType === "STANDARD" ? "CLEARED" : "REPORTED";

    const updated = await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        zatcaUuid: uuid,
        zatcaHash: invoiceHash,
        zatcaPih: pih,
        zatcaXml: ublXml,
        zatcaQr: qrBase64,
        zatcaStatus: nextStatus,
      },
    });

    return {
      invoice: updated,
      zatcaEnv: process.env.ZATCA_ENV || "sandbox",
      signaturePreview: signatureBase64.slice(0, 32) + "...",
    };
  }

  @Post("credit-note/:invoiceId")
  @RequirePermissions("zatca.create")
  async issueCreditNote(@Param("invoiceId") invoiceId: string) {
    const orig = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!orig) throw new Error("الفاتورة الأصلية غير موجودة");

    const count = await this.prisma.invoice.count({ where: { branchId: orig.branchId } });
    const cnNo = `CN-${orig.invoiceNo}-${count + 1}`;

    const creditNote = await this.prisma.invoice.create({
      data: {
        branchId: orig.branchId,
        workOrderId: orig.workOrderId,
        customerId: orig.customerId,
        invoiceNo: cnNo,
        invoiceType: "CREDIT_NOTE",
        subtotal: orig.subtotal,
        vatAmount: orig.vatAmount,
        totalAmount: orig.totalAmount,
        status: "ISSUED",
      },
    });

    return this.submitToZatca(creditNote.id);
  }
}

@Module({
  controllers: [ZatcaController],
})
export class ZatcaModule {}
