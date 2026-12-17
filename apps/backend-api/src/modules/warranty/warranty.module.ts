import { Body, Controller, Get, Module, Param, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkOrderStatus } from "@prisma/client";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Warranties & After-Sales Claims")
@ApiBearerAuth()
@Controller("api/v1/warranties")
export class WarrantyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions("work_orders.view")
  async listWarranties() {
    const warranties = await this.prisma.warranty.findMany({
      include: {
        vehicle: { include: { customer: { select: { name: true, phone: true } } } },
        workOrder: { select: { workOrderNo: true, status: true } },
        claims: true,
      },
      orderBy: { startsAt: "desc" },
    });
    return { warranties };
  }

  @Post()
  @RequirePermissions("work_orders.edit")
  async activateWarranty(
    @Body() body: { workOrderId: string; days?: number; kmLimit?: number; terms?: string },
    @Req() req: any
  ) {
    const wo = await this.prisma.workOrder.findUnique({ where: { id: body.workOrderId } });
    if (!wo) throw new Error("أمر العمل غير موجود");

    const days = Number(body.days || 30);
    const endsAt = new Date(Date.now() + days * 86400000);

    const warranty = await this.prisma.$transaction(async (tx) => {
      const created = await tx.warranty.create({
        data: {
          workOrderId: wo.id,
          vehicleId: wo.vehicleId,
          days,
          kmLimit: Number(body.kmLimit || 2000),
          endsAt,
          terms: body.terms || `ضمان ${days} يوماً أو ${body.kmLimit || 2000} كم على الإصلاح والقطع`,
        },
      });

      await tx.workOrder.update({
        where: { id: wo.id },
        data: { status: WorkOrderStatus.DELIVERED },
      });

      await tx.jobStatusHistory.create({
        data: {
          workOrderId: wo.id,
          fromStatus: wo.status,
          toStatus: WorkOrderStatus.DELIVERED,
          changedByName: req.user.name || "التسليم",
          notes: `تسليم السيارة وتفعيل الضمان لمدة ${days} يوماً`,
        },
      });

      return created;
    });

    return { warranty };
  }

  @Post(":id/claims")
  @RequirePermissions("work_orders.edit")
  async createClaim(@Param("id") warrantyId: string, @Body() body: { issue: string }) {
    const claim = await this.prisma.warrantyClaim.create({
      data: {
        warrantyId,
        issue: body.issue,
      },
    });
    return { claim };
  }
}

@Module({
  controllers: [WarrantyController],
})
export class WarrantyModule {}
