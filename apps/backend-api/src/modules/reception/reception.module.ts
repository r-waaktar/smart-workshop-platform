import { Body, Controller, Get, Module, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkOrderStatus } from "@prisma/client";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Reception, Customers & Vehicles")
@ApiBearerAuth()
@Controller("api/v1/reception")
export class ReceptionController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("customers")
  @RequirePermissions("reception.view")
  async listCustomers() {
    const customers = await this.prisma.customer.findMany({
      include: {
        vehicles: true,
        _count: { select: { workOrders: true, invoices: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return { customers };
  }

  @Get("checkins")
  @RequirePermissions("reception.view")
  async listCheckins(@Req() req: any) {
    const branchFilter = req.user.branchId ? { branchId: req.user.branchId } : {};
    const checkins = await this.prisma.vehicleCheckin.findMany({
      where: branchFilter,
      include: {
        branch: { select: { code: true, nameAr: true } },
        customer: true,
        vehicle: true,
        workOrders: { select: { id: true, workOrderNo: true, status: true } },
        inspections: { select: { id: true, createdAt: true } },
      },
      orderBy: { checkedInAt: "desc" },
    });
    return { checkins };
  }

  @Post("checkins")
  @RequirePermissions("reception.create")
  async createCheckin(
    @Body()
    body: {
      branchId?: string;
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      plateNumber: string;
      vinNumber?: string;
      make: string;
      model: string;
      year: number;
      color?: string;
      odometer: number;
      fuelLevel: string;
      complaints: string;
      preExistingDamages?: string;
      belongings?: string;
      expectedDeliveryAt?: string;
      attachmentUrls?: string[];
    },
    @Req() req: any
  ) {
    let branchId = body.branchId || req.user.branchId;
    if (!branchId) {
      const mainBranch = await this.prisma.branch.findFirst({ where: { isMain: true } });
      branchId = mainBranch?.id;
    }

    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new Error("الفرع غير موجود");

    const customer = await this.prisma.customer.upsert({
      where: { phone: body.customerPhone.trim() },
      update: { name: body.customerName, email: body.customerEmail || undefined },
      create: {
        name: body.customerName,
        phone: body.customerPhone.trim(),
        email: body.customerEmail || null,
      },
    });

    let vehicle = await this.prisma.vehicle.findFirst({
      where: { customerId: customer.id, plateNumber: body.plateNumber.trim() },
    });

    if (!vehicle) {
      vehicle = await this.prisma.vehicle.create({
        data: {
          customerId: customer.id,
          plateNumber: body.plateNumber.trim(),
          vinNumber: body.vinNumber?.trim() || null,
          make: body.make,
          model: body.model,
          year: Number(body.year) || new Date().getFullYear(),
          color: body.color || null,
        },
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const checkin = await tx.vehicleCheckin.create({
        data: {
          branchId: branch.id,
          customerId: customer.id,
          vehicleId: vehicle.id,
          odometer: Number(body.odometer || 0),
          fuelLevel: body.fuelLevel || "50%",
          complaints: body.complaints,
          preExistingDamages: body.preExistingDamages || null,
          belongings: body.belongings || null,
          expectedDeliveryAt: body.expectedDeliveryAt ? new Date(body.expectedDeliveryAt) : null,
          ...(Array.isArray(body.attachmentUrls) && body.attachmentUrls.length > 0
            ? {
                attachments: {
                  create: body.attachmentUrls.map((url) => ({
                    url,
                    mimeType: "image/jpeg",
                  })),
                },
              }
            : {}),
        },
      });

      const woCount = await tx.workOrder.count({ where: { branchId: branch.id } });
      const workOrderNo = `${branch.code}-WO-${new Date().getFullYear()}-${String(woCount + 1).padStart(4, "0")}`;

      const workOrder = await tx.workOrder.create({
        data: {
          branchId: branch.id,
          workOrderNo,
          customerId: customer.id,
          vehicleId: vehicle.id,
          checkinId: checkin.id,
          status: WorkOrderStatus.ARRIVED_RECEPTION,
          expectedFinishAt: body.expectedDeliveryAt ? new Date(body.expectedDeliveryAt) : null,
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: WorkOrderStatus.ARRIVED_RECEPTION,
              changedByName: req.user.name || "الاستقبال",
              notes: "استقبال المركبة وإصدار سند الاستلام",
            },
          },
        },
      });

      return { checkin, workOrder, customer, vehicle };
    });

    return result;
  }

  @Get("appointments")
  @RequirePermissions("reception.view")
  async listAppointments() {
    const appointments = await this.prisma.appointment.findMany({
      include: { customer: true, vehicle: true, branch: true },
      orderBy: { scheduledAt: "asc" },
    });
    return { appointments };
  }

  @Post("appointments")
  @RequirePermissions("reception.create")
  async createAppointment(
    @Body()
    body: {
      branchId: string;
      customerId: string;
      vehicleId: string;
      scheduledAt: string;
      serviceType: string;
      notes?: string;
    }
  ) {
    const appointment = await this.prisma.appointment.create({
      data: {
        branchId: body.branchId,
        customerId: body.customerId,
        vehicleId: body.vehicleId,
        scheduledAt: new Date(body.scheduledAt),
        serviceType: body.serviceType,
        notes: body.notes || null,
      },
    });
    return { appointment };
  }
}

@Module({
  controllers: [ReceptionController],
})
export class ReceptionModule {}
