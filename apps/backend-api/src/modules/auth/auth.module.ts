import { Body, Controller, Get, Module, Post, Req, UnauthorizedException, Delete, Param } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtModule, JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import * as crypto from "crypto";
import { PrismaService } from "../../core/prisma.module";
import { Public } from "../../core/auth-rbac.guard";

@ApiTags("Auth & Sessions")
@Controller("api/v1/auth")
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService
  ) {}

  @Public()
  @Post("login")
  async login(@Body() body: { email: string; password: string; deviceName?: string }, @Req() req: any) {
    const email = body.email?.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        branch: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException("بيانات الدخول غير صحيحة أو الحساب معطل");
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException("بيانات الدخول غير صحيحة");
    }

    const permissions = user.role.permissions.map((rp) => rp.permission.code);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash: crypto.randomBytes(24).toString("hex"),
        deviceName: body.deviceName || "Web Browser",
        ipAddress: req.ip || null,
        userAgent: req.headers["user-agent"] || null,
        expiresAt,
      },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      sid: session.id,
      email: user.email,
      name: user.name,
      roleCode: user.role.code,
      roleNameAr: user.role.nameAr,
      branchId: user.branchId,
      branchNameAr: user.branch?.nameAr || null,
      permissions,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roleCode: user.role.code,
        roleNameAr: user.role.nameAr,
        branchId: user.branchId,
        branchNameAr: user.branch?.nameAr || null,
        permissions,
      },
    };
  }

  @ApiBearerAuth()
  @Get("me")
  async me(@Req() req: any) {
    return { user: req.user };
  }

  @ApiBearerAuth()
  @Get("sessions")
  async sessions(@Req() req: any) {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId: req.user.sub, revokedAt: null },
      orderBy: { createdAt: "desc" },
    });
    return { sessions };
  }

  @ApiBearerAuth()
  @Delete("sessions/:id")
  async revokeSession(@Param("id") id: string, @Req() req: any) {
    await this.prisma.userSession.updateMany({
      where: { id, userId: req.user.sub },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }
}

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || "smart-workshop-enterprise-jwt-secret-2026-saudi",
      signOptions: { expiresIn: "7d" },
    }),
  ],
  controllers: [AuthController],
})
export class AuthModule {}
