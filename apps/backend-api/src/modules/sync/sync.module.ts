import { Body, Controller, Get, Module, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Hybrid Local/Cloud Sync Engine")
@ApiBearerAuth()
@Controller("api/v1/sync")
export class SyncController {
  constructor(private readonly prisma: PrismaService) {}

  @Post("push")
  @RequirePermissions("work_orders.edit")
  async pushOutbox(
    @Body()
    body: {
      branchId: string;
      mutations: Array<{
        clientMutationId: string;
        entity: "PAYMENT" | "WORK_ORDER";
        operation: string;
        payload: any;
      }>;
    }
  ) {
    const results: Array<{ clientMutationId: string; status: string; deduplicated: boolean }> = [];

    for (const m of body.mutations) {
      if (m.entity === "PAYMENT") {
        const existing = await this.prisma.payment.findUnique({
          where: { clientMutationId: m.clientMutationId },
        });
        if (existing) {
          results.push({ clientMutationId: m.clientMutationId, status: "SKIPPED", deduplicated: true });
          continue;
        }
        await this.prisma.payment.create({
          data: {
            invoiceId: m.payload.invoiceId,
            amount: Number(m.payload.amount),
            method: m.payload.method || "CASH",
            clientMutationId: m.clientMutationId,
          },
        });
      }

      await this.prisma.syncOutbox.create({
        data: {
          branchId: body.branchId,
          entity: m.entity,
          entityId: m.clientMutationId,
          operation: m.operation,
          payload: m.payload,
          syncedAt: new Date(),
        },
      });

      results.push({ clientMutationId: m.clientMutationId, status: "APPLIED", deduplicated: false });
    }

    return { syncedCount: results.length, results };
  }

  @Get("pull")
  @RequirePermissions("work_orders.view")
  async pullUpdates(@Query("branchId") branchId: string, @Query("since") since?: string) {
    const sinceDate = since ? new Date(since) : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const outbox = await this.prisma.syncOutbox.findMany({
      where: { branchId, createdAt: { gte: sinceDate } },
      orderBy: { createdAt: "asc" },
    });
    return { serverTime: new Date().toISOString(), changes: outbox };
  }
}

@Module({
  controllers: [SyncController],
})
export class SyncModule {}
