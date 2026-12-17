import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from "@nestjs/common";
import { Observable, tap } from "rxjs";
import { PrismaService } from "./prisma.module";

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const method = req.method;

    if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      return next.handle();
    }

    return next.handle().pipe(
      tap(async (responseBody) => {
        try {
          await this.prisma.auditLog.create({
            data: {
              branchId: req.user?.branchId || null,
              userId: req.user?.sub || null,
              action: `${method} ${req.route?.path || req.url}`,
              entity: req.url.split("/")[3] || "system",
              entityId: responseBody?.id || null,
              afterData: method === "DELETE" ? undefined : req.body,
              ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || null,
            },
          });
        } catch {
          // Non-blocking audit write
        }
      })
    );
  }
}
