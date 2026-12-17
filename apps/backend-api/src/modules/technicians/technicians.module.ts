import { Controller, Get, Module } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Technicians & Commissions")
@ApiBearerAuth()
@Controller("api/v1/technicians")
export class TechniciansController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions("work_orders.view")
  async listTechnicians() {
    const technicians = await this.prisma.technician.findMany({
      include: {
        department: { select: { id: true, nameAr: true, nameEn: true } },
        employee: {
          include: {
            user: { select: { id: true, name: true, email: true, phone: true } },
            branch: { select: { code: true, nameAr: true } },
          },
        },
        assignments: {
          include: { workOrder: { select: { workOrderNo: true, status: true } } },
        },
        commissions: true,
      },
    });

    return {
      technicians: technicians.map((t) => ({
        ...t,
        totalCommissions: t.commissions.reduce((s, c) => s + Number(c.amount), 0),
      })),
    };
  }
}

@Module({
  controllers: [TechniciansController],
})
export class TechniciansModule {}
