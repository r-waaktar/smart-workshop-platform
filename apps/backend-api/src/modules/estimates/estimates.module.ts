import { Body, Controller, Get, Module, Param, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkOrderStatus } from "@prisma/client";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Estimates & Itemized Customer Approvals")
@ApiBearerAuth()
@Controller("api/v1/estimates")
export class EstimatesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions("estimates.view")
  async listEstimates() {
    const estimates = await this.prisma.estimate.findMany({
      include: {
        customer: true,
        inspection: {
          include: {
            checkin: { include: { vehicle: true } },
            media: true,
          },
        },
        items: {
          include: { approvals: true },
        },
        workOrders: {
          include: { items: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return { estimates };
  }

  @Post()
  @RequirePermissions("estimates.create")
  async createEstimate(
    @Body()
    body: {
      inspectionId: string;
      validDays?: number;
      items: Array<{
        description: string;
        actionRequired: string;
        partsCost: number;
        laborCost: number;
        estimatedMins?: number;
      }>;
    },
    @Req() req: any
  ) {
    const inspection = await this.prisma.vehicleInspection.findUnique({
      where: { id: body.inspectionId },
      include: { checkin: true },
    });
    if (!inspection) throw new Error("سجل الفحص غير موجود");

    const vatRate = 0.15;
    let subtotal = 0;
    let vatAmount = 0;

    const preparedItems = body.items.map((it) => {
      const parts = Number(it.partsCost || 0);
      const labor = Number(it.laborCost || 0);
      const lineSub = parts + labor;
      const lineVat = Number((lineSub * vatRate).toFixed(2));
      const lineTotal = Number((lineSub + lineVat).toFixed(2));
      subtotal += lineSub;
      vatAmount += lineVat;
      return {
        description: it.description,
        actionRequired: it.actionRequired,
        partsCost: parts,
        laborCost: labor,
        vatAmount: lineVat,
        totalCost: lineTotal,
        estimatedMins: Number(it.estimatedMins || 60),
      };
    });

    const totalAmount = Number((subtotal + vatAmount).toFixed(2));
    const estCount = await this.prisma.estimate.count();
    const estimateNo = `EST-${new Date().getFullYear()}-${String(estCount + 1).padStart(4, "0")}`;

    const result = await this.prisma.$transaction(async (tx) => {
      const estimate = await tx.estimate.create({
        data: {
          inspectionId: inspection.id,
          customerId: inspection.checkin.customerId,
          estimateNo,
          validUntil: new Date(Date.now() + (body.validDays || 7) * 86400000),
          subtotal,
          vatAmount,
          totalAmount,
          status: "SENT",
          items: { create: preparedItems },
        },
        include: { items: true },
      });

      const wo = await tx.workOrder.findFirst({ where: { checkinId: inspection.checkinId } });
      if (wo) {
        await tx.workOrder.update({
          where: { id: wo.id },
          data: {
            estimateId: estimate.id,
            status: WorkOrderStatus.WAITING_CUSTOMER_APPROVAL,
          },
        });
        await tx.jobStatusHistory.create({
          data: {
            workOrderId: wo.id,
            fromStatus: wo.status,
            toStatus: WorkOrderStatus.WAITING_CUSTOMER_APPROVAL,
            changedByName: req.user.name || "مستشار الخدمة",
            notes: `إرسال عرض السعر ${estimateNo} لاعتماد العميل`,
          },
        });
      }

      return estimate;
    });

    return { estimate: result };
  }

  /**
   * Itemized Customer Approval/Rejection:
   * - Records APPROVED or REJECTED for EACH item individually with timestamp & approver identity.
   * - Saves Customer Digital Signature.
   * - Creates WorkOrderItems ONLY for APPROVED items (rejected items stay recorded for future reference).
   */
  @Post(":id/approve-items")
  @RequirePermissions("estimates.approve")
  async approveItems(
    @Param("id") estimateId: string,
    @Body()
    body: {
      decisions: Array<{ estimateItemId: string; decision: "APPROVED" | "REJECTED"; reason?: string }>;
      signatureImageUrl?: string;
    },
    @Req() req: any
  ) {
    const estimate = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      include: { items: true, inspection: true },
    });
    if (!estimate) throw new Error("عرض السعر غير موجود");

    const approvedIds = new Set(
      body.decisions.filter((d) => d.decision === "APPROVED").map((d) => d.estimateItemId)
    );

    const result = await this.prisma.$transaction(
      async (tx) => {
        await Promise.all(
          body.decisions.map((d) =>
            tx.estimateItem.update({
              where: { id: d.estimateItemId },
              data: { approvalStatus: d.decision },
            })
          )
        );
        await tx.customerApproval.createMany({
          data: body.decisions.map((d) => ({
            estimateItemId: d.estimateItemId,
            decision: d.decision,
            reason: d.reason || null,
            approvedBy: req.user.name || req.user.email,
          })),
        });

      if (body.signatureImageUrl) {
        await tx.customerSignature.create({
          data: {
            customerId: estimate.customerId,
            entity: "Estimate",
            entityId: estimate.id,
            imageUrl: body.signatureImageUrl,
          },
        });
      }

      const approvedItems = estimate.items.filter((i) => approvedIds.has(i.id));
      const allRejected = approvedItems.length === 0;
      const nextEstimateStatus = allRejected
        ? "REJECTED"
        : approvedItems.length === estimate.items.length
        ? "APPROVED_FULL"
        : "APPROVED_PARTIAL";

      const updatedEst = await tx.estimate.update({
        where: { id: estimate.id },
        data: { status: nextEstimateStatus },
      });

      const wo = await tx.workOrder.findFirst({
        where: { OR: [{ estimateId: estimate.id }, { checkinId: estimate.inspection.checkinId }] },
      });

      if (wo) {
        await tx.workOrderItem.deleteMany({ where: { workOrderId: wo.id } });
        if (approvedItems.length > 0) {
          await tx.workOrderItem.createMany({
            data: approvedItems.map((ai) => ({
              workOrderId: wo.id,
              title: `${ai.description} (${ai.actionRequired})`,
              laborFee: ai.laborCost,
              partsFee: ai.partsCost,
              status: "PENDING",
            })),
          });
        }

        const nextWoStatus = allRejected
          ? WorkOrderStatus.CANCELLED
          : WorkOrderStatus.READY_TO_START;

        await tx.workOrder.update({
          where: { id: wo.id },
          data: { status: nextWoStatus, estimateId: estimate.id },
        });

        await tx.jobStatusHistory.create({
          data: {
            workOrderId: wo.id,
            fromStatus: wo.status,
            toStatus: nextWoStatus,
            changedByName: req.user.name || "العميل",
            notes: `اعتماد ${approvedItems.length} من أصل ${estimate.items.length} بنود`,
          },
        });
      }

        return {
          estimate: updatedEst,
          approvedCount: approvedItems.length,
          rejectedCount: estimate.items.length - approvedItems.length,
        };
      },
      { maxWait: 10000, timeout: 20000 }
    );

    return result;
  }
}

@Module({
  controllers: [EstimatesController],
})
export class EstimatesModule {}
