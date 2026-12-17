import { Controller, Get, Module } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Roles & Audit Logs")
@ApiBearerAuth()
@Controller("api/v1/security")
export class SecurityController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("roles")
  @RequirePermissions("audit.view")
  async listRoles() {
    const roles = await this.prisma.role.findMany({
      include: { _count: { select: { users: true, permissions: true } } },
    });
    return { roles };
  }

  @Get("audit-logs")
  @RequirePermissions("audit.view")
  async listAuditLogs() {
    const logs = await this.prisma.auditLog.findMany({
      take: 50,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
    });
    return { logs };
  }
}

@Module({
  controllers: [SecurityController],
})
export class SecurityModule {}
