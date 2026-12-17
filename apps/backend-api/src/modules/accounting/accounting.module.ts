import { Body, Controller, Get, Module, Param, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkOrderStatus } from "@prisma/client";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Accounting, Double-Entry Journals, Invoices & Financial Statements")
@ApiBearerAuth()
@Controller("api/v1/accounting")
export class AccountingController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("accounts")
  @RequirePermissions("accounting.view")
  async listAccounts() {
    const accounts = await this.prisma.account.findMany({
      include: { lines: true },
      orderBy: { code: "asc" },
    });
    return {
      accounts: accounts.map((a) => {
        const debit = a.lines.reduce((s, l) => s + Number(l.debit), 0);
        const credit = a.lines.reduce((s, l) => s + Number(l.credit), 0);
        return {
          id: a.id,
          code: a.code,
          nameAr: a.nameAr,
          nameEn: a.nameEn,
          type: a.type,
          debit,
          credit,
          balance: debit - credit,
        };
      }),
    };
  }

  @Get("journal-entries")
  @RequirePermissions("accounting.view")
  async listJournalEntries() {
    const entries = await this.prisma.journalEntry.findMany({
      include: {
        lines: { include: { account: { select: { code: true, nameAr: true } } } },
        branch: { select: { code: true, nameAr: true } },
      },
      orderBy: { entryDate: "desc" },
    });
    return { entries };
  }

  @Get("invoices")
  @RequirePermissions("accounting.view")
  async listInvoices() {
    const invoices = await this.prisma.invoice.findMany({
      include: {
        customer: true,
        workOrder: { include: { vehicle: true } },
        items: true,
        payments: { include: { receipt: true } },
      },
      orderBy: { issuedAt: "desc" },
    });
    return { invoices };
  }

  /**
   * Generates an Invoice from a WorkOrder and automatically posts:
   * 1) Revenue + VAT Double-Entry Journal
   * 2) COGS & Inventory Reduction Journal (if parts were issued)
   */
  @Post("invoices/from-work-order/:workOrderId")
  @RequirePermissions("accounting.create")
  async createInvoiceFromWorkOrder(
    @Param("workOrderId") workOrderId: string,
    @Req() req: any
  ) {
    const wo = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        branch: true,
        items: true,
        stockMovements: { where: { type: "OUT" } },
      },
    });
    if (!wo) throw new Error("أمر العمل غير موجود");

    const laborSubtotal = wo.items.reduce((s, i) => s + Number(i.laborFee), 0);
    const partsSubtotal = wo.items.reduce((s, i) => s + Number(i.partsFee), 0);
    const subtotal = Number((laborSubtotal + partsSubtotal).toFixed(2));
    const vatAmount = Number((subtotal * 0.15).toFixed(2));
    const totalAmount = Number((subtotal + vatAmount).toFixed(2));
    const partsCogs = Number(
      wo.stockMovements.reduce((s, m) => s + Number(m.unitCost) * m.quantity, 0).toFixed(2)
    );

    const accounts = await this.prisma.account.findMany();
    const accByCode = Object.fromEntries(accounts.map((a) => [a.code, a.id]));

    const [invCount, jeCount] = await Promise.all([
      this.prisma.invoice.count({ where: { branchId: wo.branchId } }),
      this.prisma.journalEntry.count({ where: { branchId: wo.branchId } }),
    ]);

    const invoiceNo = `${wo.branch.code}-INV-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, "0")}`;
    const entryNo = `${wo.branch.code}-JE-${new Date().getFullYear()}-${String(jeCount + 1).padStart(4, "0")}`;

    const result = await this.prisma.$transaction(
      async (tx) => {
        const invoice = await tx.invoice.create({
          data: {
            branchId: wo.branchId,
            workOrderId: wo.id,
            customerId: wo.customerId,
            invoiceNo,
            subtotal,
            vatAmount,
            totalAmount,
            status: totalAmount === 0 ? "PAID" : "UNPAID",
            zatcaQr: `ZATCA-PHASE2-${invoiceNo}-${totalAmount}`,
            items: {
              create: wo.items.map((it) => {
                const lineSub = Number(it.laborFee) + Number(it.partsFee);
                const lineVat = Number((lineSub * 0.15).toFixed(2));
                return {
                  description: it.title,
                  quantity: 1,
                  unitPrice: lineSub,
                  vatAmount: lineVat,
                  totalAmount: Number((lineSub + lineVat).toFixed(2)),
                };
              }),
            },
          },
          include: { items: true },
        });

        const journalLines: Array<{ accountId: string; debit: number; credit: number; memo: string }> = [
          {
            accountId: accByCode["1103"],
            debit: totalAmount,
            credit: 0,
            memo: `استحقاق فاتورة ${invoiceNo}`,
          },
        ];
        if (laborSubtotal > 0) {
          journalLines.push({
            accountId: accByCode["4101"],
            debit: 0,
            credit: laborSubtotal,
            memo: `إيرادات صيانة ${invoiceNo}`,
          });
        }
        if (partsSubtotal > 0) {
          journalLines.push({
            accountId: accByCode["4102"],
            debit: 0,
            credit: partsSubtotal,
            memo: `إيرادات قطع غيار ${invoiceNo}`,
          });
        }
        if (vatAmount > 0) {
          journalLines.push({
            accountId: accByCode["2102"],
            debit: 0,
            credit: vatAmount,
            memo: `ضريبة القيمة المضافة 15% ${invoiceNo}`,
          });
        }
        if (partsCogs > 0) {
          journalLines.push(
            {
              accountId: accByCode["5101"],
              debit: partsCogs,
              credit: 0,
              memo: `تكلفة قطع الغيار المباعة ${invoiceNo}`,
            },
            {
              accountId: accByCode["1104"],
              debit: 0,
              credit: partsCogs,
              memo: `تخفيض المخزون ${invoiceNo}`,
            }
          );
        }

        const journalEntry = await tx.journalEntry.create({
          data: {
            branchId: wo.branchId,
            entryNo,
            reference: invoiceNo,
            description: `قيد مبيعات وتكلفة فاتورة ${invoiceNo} (${wo.workOrderNo})`,
            lines: { create: journalLines },
          },
          include: { lines: true },
        });

        await tx.workOrder.update({
          where: { id: wo.id },
          data: { status: WorkOrderStatus.READY_FOR_DELIVERY, completedAt: new Date() },
        });

        await tx.jobStatusHistory.create({
          data: {
            workOrderId: wo.id,
            fromStatus: wo.status,
            toStatus: WorkOrderStatus.READY_FOR_DELIVERY,
            changedByName: req.user.name || "المحاسبة",
            notes: `إصدار الفاتورة ${invoiceNo} والقيد المحاسبي ${entryNo}`,
          },
        });

        return { invoice, journalEntry };
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return result;
  }

  /**
   * Records Partial or Full Payment, issues Receipt Voucher, and posts Cash/Bank Journal Entry.
   */
  @Post("payments")
  @RequirePermissions("accounting.create")
  async recordPayment(
    @Body()
    body: {
      invoiceId: string;
      amount: number;
      method: "CASH" | "TRANSFER" | "POS" | "ONLINE";
      reference?: string;
      clientMutationId?: string;
    }
  ) {
    if (body.clientMutationId) {
      const dup = await this.prisma.payment.findUnique({
        where: { clientMutationId: body.clientMutationId },
        include: { receipt: true },
      });
      if (dup) return { payment: dup, deduplicated: true };
    }

    const invoice = await this.prisma.invoice.findUnique({
      where: { id: body.invoiceId },
      include: { branch: true },
    });
    if (!invoice) throw new Error("الفاتورة غير موجودة");

    const payAmount = Number(body.amount);
    const nextPaid = Number((Number(invoice.paidAmount) + payAmount).toFixed(2));
    const nextStatus = nextPaid >= Number(invoice.totalAmount) ? "PAID" : "PARTIALLY_PAID";

    const accounts = await this.prisma.account.findMany();
    const accByCode = Object.fromEntries(accounts.map((a) => [a.code, a.id]));
    const cashOrBankCode = body.method === "CASH" ? "1101" : "1102";

    const [recCount, jeCount] = await Promise.all([
      this.prisma.receipt.count(),
      this.prisma.journalEntry.count({ where: { branchId: invoice.branchId } }),
    ]);
    const receiptNo = `${invoice.branch.code}-REC-${String(recCount + 1).padStart(4, "0")}`;
    const entryNo = `${invoice.branch.code}-JE-${new Date().getFullYear()}-${String(jeCount + 1).padStart(4, "0")}`;

    const result = await this.prisma.$transaction(
      async (tx) => {
        const payment = await tx.payment.create({
          data: {
            invoiceId: invoice.id,
            amount: payAmount,
            method: body.method,
            reference: body.reference || null,
            clientMutationId: body.clientMutationId || null,
            receipt: { create: { receiptNo } },
          },
          include: { receipt: true },
        });

        const updatedInvoice = await tx.invoice.update({
          where: { id: invoice.id },
          data: { paidAmount: nextPaid, status: nextStatus },
        });

        const journalEntry = await tx.journalEntry.create({
          data: {
            branchId: invoice.branchId,
            entryNo,
            reference: receiptNo,
            description: `قيد تحصيل (${body.method}) للفاتورة ${invoice.invoiceNo} - سند ${receiptNo}`,
            lines: {
              create: [
                { accountId: accByCode[cashOrBankCode], debit: payAmount, credit: 0, memo: receiptNo },
                { accountId: accByCode["1103"], debit: 0, credit: payAmount, memo: invoice.invoiceNo },
              ],
            },
          },
        });

        return { payment, invoice: updatedInvoice, journalEntry };
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return result;
  }

  @Get("statements")
  @RequirePermissions("accounting.view")
  async getFinancialStatements() {
    const [accounts, workOrders] = await Promise.all([
      this.prisma.account.findMany({ include: { lines: true }, orderBy: { code: "asc" } }),
      this.prisma.workOrder.findMany({
        include: {
          vehicle: true,
          customer: true,
          invoices: true,
          stockMovements: { where: { type: "OUT" } },
          commissions: true,
        },
      }),
    ]);

    const trialBalance = accounts.map((a) => {
      const debit = a.lines.reduce((s, l) => s + Number(l.debit), 0);
      const credit = a.lines.reduce((s, l) => s + Number(l.credit), 0);
      return { code: a.code, nameAr: a.nameAr, type: a.type, debit, credit, net: debit - credit };
    });

    const totalDebit = Number(trialBalance.reduce((s, t) => s + t.debit, 0).toFixed(2));
    const totalCredit = Number(trialBalance.reduce((s, t) => s + t.credit, 0).toFixed(2));

    const totalRevenue = Number(
      trialBalance
        .filter((t) => t.type === "REVENUE")
        .reduce((s, t) => s + (t.credit - t.debit), 0)
        .toFixed(2)
    );
    const totalExpenses = Number(
      trialBalance
        .filter((t) => t.type === "EXPENSE")
        .reduce((s, t) => s + (t.debit - t.credit), 0)
        .toFixed(2)
    );
    const netProfit = Number((totalRevenue - totalExpenses).toFixed(2));

    const totalAssets = Number(
      trialBalance
        .filter((t) => t.type === "ASSET")
        .reduce((s, t) => s + (t.debit - t.credit), 0)
        .toFixed(2)
    );
    const totalLiabilities = Number(
      trialBalance
        .filter((t) => t.type === "LIABILITY")
        .reduce((s, t) => s + (t.credit - t.debit), 0)
        .toFixed(2)
    );

    const vehicleProfitability = workOrders.map((wo) => {
      const revenue = wo.invoices.reduce((s, i) => s + Number(i.subtotal), 0);
      const partsCogs = wo.stockMovements.reduce((s, m) => s + Number(m.unitCost) * m.quantity, 0);
      const techComm = wo.commissions.reduce((s, c) => s + Number(c.amount), 0);
      return {
        workOrderNo: wo.workOrderNo,
        plateNumber: wo.vehicle?.plateNumber,
        customerName: wo.customer?.name,
        revenue,
        partsCogs,
        techComm,
        netProfit: Number((revenue - partsCogs - techComm).toFixed(2)),
      };
    });

    return {
      trialBalance: { rows: trialBalance, totalDebit, totalCredit, isBalanced: totalDebit === totalCredit },
      incomeStatement: { totalRevenue, totalExpenses, netProfit },
      balanceSheet: { totalAssets, totalLiabilities, equityAndNetProfit: netProfit },
      vehicleProfitability,
    };
  }
}

@Module({
  controllers: [AccountingController],
})
export class AccountingModule {}
