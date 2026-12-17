import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Module,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import * as crypto from "crypto";
import { PrismaService } from "../../core/prisma.module";
import { Public } from "../../core/auth-rbac.guard";

@ApiTags("Customer Portal & Mobile API (Strictly Isolated)")
@Controller("api/v1/customer-portal")
export class CustomerPortalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService
  ) {}

  @Public()
  @Post("otp/request")
  async requestOtp(@Body() body: { phone: string }) {
    const phone = body.phone?.trim();
    const customer = await this.prisma.customer.findUnique({ where: { phone } });
    if (!customer) {
      throw new UnauthorizedException("رقم الجوال غير مسجل لدى الورشة");
    }

    const otpCode = "123456"; // Sandbox OTP (Unifonic/Twilio ready in production)
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    let user = customer.userId
      ? await this.prisma.user.findUnique({ where: { id: customer.userId } })
      : null;

    if (!user) {
      const custRole = await this.prisma.role.findUnique({ where: { code: "CUSTOMER" } });
      user = await this.prisma.user.create({
        data: {
          name: customer.name,
          phone: customer.phone,
          email: customer.email || `cust_${customer.id}@portal.local`,
          passwordHash: await bcrypt.hash(crypto.randomBytes(16).toString("hex"), 10),
          roleId: custRole!.id,
          otpCode,
          otpExpiresAt,
        },
      });
      await this.prisma.customer.update({
        where: { id: customer.id },
        data: { userId: user.id },
      });
    } else {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { otpCode, otpExpiresAt },
      });
    }

    return { sent: true, message: "تم إرسال رمز التحقق (التجريبي: 123456)" };
  }

  @Public()
  @Post("otp/verify")
  async verifyOtp(@Body() body: { phone: string; otpCode: string }, @Req() req: any) {
    const phone = body.phone?.trim();
    const customer = await this.prisma.customer.findUnique({
      where: { phone },
      include: { user: { include: { role: true } } },
    });

    if (
      !customer?.user ||
      customer.user.otpCode !== body.otpCode ||
      !customer.user.otpExpiresAt ||
      customer.user.otpExpiresAt < new Date()
    ) {
      throw new UnauthorizedException("رمز التحقق غير صحيح أو منتهي الصلاحية");
    }

    const session = await this.prisma.userSession.create({
      data: {
        userId: customer.user.id,
        tokenHash: crypto.randomBytes(24).toString("hex"),
        deviceName: "Customer Portal / Mobile",
        ipAddress: req.ip || null,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const accessToken = await this.jwtService.signAsync({
      sub: customer.user.id,
      sid: session.id,
      customerId: customer.id,
      name: customer.name,
      roleCode: "CUSTOMER",
      permissions: [],
    });

    return {
      accessToken,
      customer: { id: customer.id, name: customer.name, phone: customer.phone },
    };
  }

  private async getCustomerOrThrow(req: any) {
    const customer = await this.prisma.customer.findFirst({
      where: { userId: req.user.sub },
    });
    if (!customer) throw new ForbiddenException("حساب العميل غير مرتبط");
    return customer;
  }

  @ApiBearerAuth()
  @Get("dashboard")
  async getDashboard(@Req() req: any) {
    const customer = await this.getCustomerOrThrow(req);

    const [vehicles, workOrders, estimates, invoices, appointments, notifications] =
      await Promise.all([
        this.prisma.vehicle.findMany({
          where: { customerId: customer.id },
          include: { warranties: true },
        }),
        this.prisma.workOrder.findMany({
          where: { customerId: customer.id },
          include: {
            branch: { select: { nameAr: true, phone: true } },
            vehicle: true,
            items: { include: { department: { select: { nameAr: true } } } },
            statusHistory: { orderBy: { changedAt: "desc" } },
            warranties: true,
          },
          orderBy: { createdAt: "desc" },
        }),
        this.prisma.estimate.findMany({
          where: { customerId: customer.id },
          include: {
            items: true,
            inspection: { include: { items: true, media: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
        this.prisma.invoice.findMany({
          where: { customerId: customer.id },
          include: { items: true, payments: { include: { receipt: true } } },
          orderBy: { issuedAt: "desc" },
        }),
        this.prisma.appointment.findMany({
          where: { customerId: customer.id },
          include: { branch: { select: { nameAr: true } }, vehicle: true },
          orderBy: { scheduledAt: "desc" },
        }),
        this.prisma.notification.findMany({
          where: { userId: req.user.sub },
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
      ]);

    return { customer, vehicles, workOrders, estimates, invoices, appointments, notifications };
  }

  @ApiBearerAuth()
  @Post("vehicles")
  async addVehicle(
    @Body() body: { plateNumber: string; vinNumber?: string; make: string; model: string; year: number; color?: string },
    @Req() req: any
  ) {
    const customer = await this.getCustomerOrThrow(req);
    const vehicle = await this.prisma.vehicle.create({
      data: {
        customerId: customer.id,
        plateNumber: body.plateNumber.trim(),
        vinNumber: body.vinNumber || null,
        make: body.make,
        model: body.model,
        year: Number(body.year) || new Date().getFullYear(),
        color: body.color || null,
      },
    });
    return { vehicle };
  }

  @ApiBearerAuth()
  @Post("appointments")
  async bookAppointment(
    @Body() body: { branchId?: string; vehicleId: string; scheduledAt: string; serviceType: string; notes?: string },
    @Req() req: any
  ) {
    const customer = await this.getCustomerOrThrow(req);
    const vehicle = await this.prisma.vehicle.findFirst({
      where: { id: body.vehicleId, customerId: customer.id },
    });
    if (!vehicle) throw new ForbiddenException("لا يمكنك حجز موعد لمركبة لا تملكها");

    let branchId = body.branchId;
    if (!branchId) {
      const main = await this.prisma.branch.findFirst({ where: { isMain: true } });
      branchId = main?.id;
    }

    const appointment = await this.prisma.appointment.create({
      data: {
        branchId: branchId!,
        customerId: customer.id,
        vehicleId: vehicle.id,
        scheduledAt: new Date(body.scheduledAt),
        serviceType: body.serviceType,
        notes: body.notes || null,
      },
    });
    return { appointment };
  }

  @ApiBearerAuth()
  @Post("estimates/:id/decide")
  async customerDecideEstimate(
    @Param("id") estimateId: string,
    @Body()
    body: {
      decisions: Array<{ estimateItemId: string; decision: "APPROVED" | "REJECTED"; reason?: string }>;
      signatureImageUrl?: string;
    },
    @Req() req: any
  ) {
    const customer = await this.getCustomerOrThrow(req);
    const estimate = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      include: { items: true },
    });

    if (!estimate || estimate.customerId !== customer.id) {
      throw new ForbiddenException("غير مصرح لك بالوصول إلى عرض السعر هذا");
    }

    await Promise.all(
      body.decisions.map((d) =>
        this.prisma.estimateItem.updateMany({
          where: { id: d.estimateItemId, estimateId: estimate.id },
          data: { approvalStatus: d.decision },
        })
      )
    );

    if (body.signatureImageUrl) {
      await this.prisma.customerSignature.create({
        data: {
          customerId: customer.id,
          entity: "Estimate",
          entityId: estimate.id,
          imageUrl: body.signatureImageUrl,
        },
      });
    }

    return { updated: true };
  }
}

@Module({
  controllers: [CustomerPortalController],
})
export class CustomerPortalModule {}
