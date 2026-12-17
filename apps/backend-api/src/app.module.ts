import { Controller, Get, Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { PrismaModule } from "./core/prisma.module";
import { AuthRbacGuard, Public } from "./core/auth-rbac.guard";
import { AuditLogInterceptor } from "./core/audit.interceptor";
import { AuthModule } from "./modules/auth/auth.module";
import { BranchesModule } from "./modules/branches/branches.module";
import { SecurityModule } from "./modules/audit/audit.module";
import { ReceptionModule } from "./modules/reception/reception.module";
import { InspectionsModule } from "./modules/inspections/inspections.module";
import { EstimatesModule } from "./modules/estimates/estimates.module";
import { WorkOrdersModule } from "./modules/work-orders/work-orders.module";
import { InventoryModule } from "./modules/inventory/inventory.module";
import { TechniciansModule } from "./modules/technicians/technicians.module";
import { AccountingModule } from "./modules/accounting/accounting.module";
import { WarrantyModule } from "./modules/warranty/warranty.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { CustomerPortalModule } from "./modules/customer-portal/customer-portal.module";
import { ZatcaModule } from "./modules/zatca/zatca.module";
import { SyncModule } from "./modules/sync/sync.module";

@Controller("api/v1/health")
export class HealthController {
  @Public()
  @Get()
  check() {
    return { status: "ok", phase: 2, service: "smart-workshop-backend" };
  }
}

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    BranchesModule,
    SecurityModule,
    ReceptionModule,
    InspectionsModule,
    EstimatesModule,
    WorkOrdersModule,
    InventoryModule,
    TechniciansModule,
    AccountingModule,
    WarrantyModule,
    NotificationsModule,
    CustomerPortalModule,
    ZatcaModule,
    SyncModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthRbacGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor },
  ],
})
export class AppModule {}
