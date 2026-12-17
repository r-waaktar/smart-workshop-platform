import { Body, Controller, Get, Module, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Branches & Departments")
@ApiBearerAuth()
@Controller("api/v1/branches")
export class BranchesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions("branches.view")
  async listBranches() {
    const branches = await this.prisma.branch.findMany({
      include: {
        departments: { orderBy: { sortOrder: "asc" } },
        _count: { select: { employees: true, workOrders: true } },
      },
      orderBy: { code: "asc" },
    });
    return { branches };
  }

  @Post(":branchId/departments")
  @RequirePermissions("branches.create")
  async addDepartment(
    @Param("branchId") branchId: string,
    @Body() body: { code: string; nameAr: string; nameEn: string; sortOrder?: number }
  ) {
    const department = await this.prisma.department.create({
      data: {
        branchId,
        code: body.code.toUpperCase(),
        nameAr: body.nameAr,
        nameEn: body.nameEn,
        sortOrder: body.sortOrder ?? 99,
      },
    });
    return { department };
  }
}

@Module({
  controllers: [BranchesController],
})
export class BranchesModule {}
