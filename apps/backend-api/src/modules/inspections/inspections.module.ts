import { Body, Controller, Get, Module, Param, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkOrderStatus } from "@prisma/client";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Vehicle Inspections & Diagnostics (DTC / OBD)")
@ApiBearerAuth()
@Controller("api/v1/inspections")
export class InspectionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions("inspections.view")
  async listInspections() {
    const inspections = await this.prisma.vehicleInspection.findMany({
      include: {
        checkin: {
          include: {
            customer: true,
            vehicle: true,
            workOrders: { select: { id: true, workOrderNo: true, status: true } },
          },
        },
        items: true,
        media: true,
        estimates: { select: { id: true, estimateNo: true, status: true, totalAmount: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return { inspections };
  }

  @Post()
  @RequirePermissions("inspections.create")
  async createInspection(
    @Body()
    body: {
      checkinId: string;
      summary?: string;
      obdPayload?: any;
      items?: Array<{
        category: string;
        dtcCode?: string;
        finding: string;
        severity?: string;
        recommendation?: string;
        estimatedCost?: number;
      }>;
    },
    @Req() req: any
  ) {
    const inspection = await this.prisma.$transaction(async (tx) => {
      const created = await tx.vehicleInspection.create({
        data: {
          checkinId: body.checkinId,
          summary: body.summary || null,
          obdPayload: body.obdPayload || {},
          ...(Array.isArray(body.items) && body.items.length > 0
            ? {
                items: {
                  create: body.items.map((it) => ({
                    category: it.category,
                    dtcCode: it.dtcCode || null,
                    finding: it.finding,
                    severity: it.severity || "MEDIUM",
                    recommendation: it.recommendation || null,
                    estimatedCost: Number(it.estimatedCost || 0),
                  })),
                },
              }
            : {}),
        },
        include: { items: true },
      });

      const wo = await tx.workOrder.findFirst({ where: { checkinId: body.checkinId } });
      if (wo) {
        await tx.workOrder.update({
          where: { id: wo.id },
          data: { status: WorkOrderStatus.UNDER_INSPECTION },
        });
        await tx.jobStatusHistory.create({
          data: {
            workOrderId: wo.id,
            fromStatus: wo.status,
            toStatus: WorkOrderStatus.UNDER_INSPECTION,
            changedByName: req.user.name || "قسم الفحص",
            notes: "بدء الفحص الإلكتروني والتشخيص",
          },
        });
      }

      return created;
    });

    return { inspection };
  }

  @Post(":id/items")
  @RequirePermissions("inspections.create")
  async addItem(
    @Param("id") inspectionId: string,
    @Body()
    body: {
      category: string;
      dtcCode?: string;
      finding: string;
      severity?: string;
      recommendation?: string;
      estimatedCost?: number;
    }
  ) {
    const item = await this.prisma.inspectionItem.create({
      data: {
        inspectionId,
        category: body.category,
        dtcCode: body.dtcCode || null,
        finding: body.finding,
        severity: body.severity || "MEDIUM",
        recommendation: body.recommendation || null,
        estimatedCost: Number(body.estimatedCost || 0),
      },
    });
    return { item };
  }

  @Post(":id/media")
  @RequirePermissions("inspections.create")
  async addMedia(
    @Param("id") inspectionId: string,
    @Body() body: { mediaType?: string; url: string; caption?: string }
  ) {
    const media = await this.prisma.inspectionMedia.create({
      data: {
        inspectionId,
        mediaType: body.mediaType || "IMAGE",
        url: body.url,
        caption: body.caption || null,
      },
    });
    return { media };
  }
}

@Module({
  controllers: [InspectionsController],
})
export class InspectionsModule {}
