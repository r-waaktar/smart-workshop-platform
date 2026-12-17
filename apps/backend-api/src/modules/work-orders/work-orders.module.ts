import { Body, Controller, Get, Module, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkOrderStatus } from "@prisma/client";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Work Orders (12 States), Transfers & Technician Assignments")
@ApiBearerAuth()
@Controller("api/v1/work-orders")
export class WorkOrdersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions("work_orders.view")
  async listWorkOrders(
    @Query("status") status?: WorkOrderStatus,
    @Req() req?: any
  ) {
    const where: any = {};
    if (req?.user?.branchId) where.branchId = req.user.branchId;
    if (status) where.status = status;

    const workOrders = await this.prisma.workOrder.findMany({
      where,
      include: {
        branch: { select: { code: true, nameAr: true } },
        customer: { select: { id: true, name: true, phone: true } },
        vehicle: true,
        items: { include: { department: { select: { id: true, nameAr: true } } } },
        assignments: {
          include: {
            technician: {
              include: {
                employee: { include: { user: { select: { name: true } } } },
                department: { select: { nameAr: true } },
              },
            },
          },
        },
        statusHistory: {
          include: {
            fromDepartment: { select: { nameAr: true } },
            toDepartment: { select: { nameAr: true } },
          },
          orderBy: { changedAt: "desc" },
        },
        stockMovements: { include: { sparePart: { select: { nameAr: true, sku: true } } } },
        commissions: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return { workOrders };
  }

  @Patch(":id/status")
  @RequirePermissions("work_orders.edit")
  async transitionStatus(
    @Param("id") id: string,
    @Body()
    body: {
      toStatus: WorkOrderStatus;
      fromDepartmentId?: string;
      toDepartmentId?: string;
      notes?: string;
    },
    @Req() req: any
  ) {
    const wo = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!wo) throw new Error("أمر العمل غير موجود");

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextWo = await tx.workOrder.update({
        where: { id },
        data: {
          status: body.toStatus,
          startedAt:
            wo.startedAt || (body.toStatus === WorkOrderStatus.IN_REPAIR ? new Date() : null),
          completedAt:
            body.toStatus === WorkOrderStatus.READY_FOR_DELIVERY ? new Date() : wo.completedAt,
        },
      });

      await tx.jobStatusHistory.create({
        data: {
          workOrderId: id,
          fromStatus: wo.status,
          toStatus: body.toStatus,
          fromDepartmentId: body.fromDepartmentId || null,
          toDepartmentId: body.toDepartmentId || null,
          changedByName: req.user.name || "النظام",
          notes: body.notes || null,
        },
      });

      return nextWo;
    });

    return { workOrder: updated };
  }

  @Post(":id/assign")
  @RequirePermissions("work_orders.edit")
  async assignTechnician(
    @Param("id") id: string,
    @Body() body: { technicianId: string; workOrderItemId?: string; departmentId?: string }
  ) {
    const assignment = await this.prisma.workOrderAssignment.create({
      data: {
        workOrderId: id,
        technicianId: body.technicianId,
      },
    });

    if (body.workOrderItemId && body.departmentId) {
      await this.prisma.workOrderItem.update({
        where: { id: body.workOrderItemId },
        data: { departmentId: body.departmentId },
      });
    }

    return { assignment };
  }

  /**
   * Marks a WorkOrderItem as COMPLETED and automatically posts TechnicianCommission
   * based on APPROVED laborFee ONLY (excluding spare parts & VAT).
   */
  @Post(":id/complete-item")
  @RequirePermissions("work_orders.edit")
  async completeItem(
    @Param("id") workOrderId: string,
    @Body() body: { itemId: string; technicianId: string; actualMinutes?: number }
  ) {
    const item = await this.prisma.workOrderItem.findFirst({
      where: { id: body.itemId, workOrderId },
    });
    if (!item) throw new Error("بند أمر العمل غير موجود");

    const tech = await this.prisma.technician.findUnique({
      where: { id: body.technicianId },
    });
    if (!tech) throw new Error("الفني غير موجود");

    const laborBase = Number(item.laborFee);
    const rate = Number(tech.commissionRate);
    const commissionAmount = Number(((laborBase * rate) / 100).toFixed(2));

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedItem = await tx.workOrderItem.update({
        where: { id: item.id },
        data: { status: "COMPLETED" },
      });

      await tx.workOrderAssignment.updateMany({
        where: { workOrderId, technicianId: tech.id, completedAt: null },
        data: {
          completedAt: new Date(),
          actualMinutes: body.actualMinutes || 60,
        },
      });

      const commission = await tx.technicianCommission.create({
        data: {
          technicianId: tech.id,
          workOrderId,
          laborBase,
          rate,
          amount: commissionAmount,
          status: "APPROVED",
        },
      });

      return { item: updatedItem, commission };
    });

    return result;
  }
}

@Module({
  controllers: [WorkOrdersController],
})
export class WorkOrdersModule {}
