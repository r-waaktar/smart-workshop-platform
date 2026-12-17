import { Controller, Get, Injectable, Module, Param, Patch, Req, Sse } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Observable, Subject, filter, map } from "rxjs";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@Injectable()
export class NotificationsService {
  private readonly stream$ = new Subject<{ userId: string; payload: any }>();

  constructor(private readonly prisma: PrismaService) {}

  async notifyUser(userId: string, title: string, body: string, channel = "IN_APP") {
    const notif = await this.prisma.notification.create({
      data: { userId, title, body, channel },
    });
    this.stream$.next({ userId, payload: notif });
    return notif;
  }

  getUserStream(userId: string): Observable<MessageEvent> {
    return this.stream$.asObservable().pipe(
      filter((ev) => ev.userId === userId),
      map((ev) => ({ data: ev.payload }) as MessageEvent)
    );
  }
}

@ApiTags("Notifications & Real-Time Stream")
@ApiBearerAuth()
@Controller("api/v1/notifications")
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifService: NotificationsService
  ) {}

  @Get()
  async listMyNotifications(@Req() req: any) {
    const notifications = await this.prisma.notification.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return { notifications };
  }

  @Patch(":id/read")
  async markRead(@Param("id") id: string, @Req() req: any) {
    await this.prisma.notification.updateMany({
      where: { id, userId: req.user.sub },
      data: { isRead: true },
    });
    return { read: true };
  }

  @Sse("stream")
  stream(@Req() req: any): Observable<MessageEvent> {
    return this.notifService.getUserStream(req.user.sub);
  }
}

@Module({
  providers: [NotificationsService],
  controllers: [NotificationsController],
  exports: [NotificationsService],
})
export class NotificationsModule {}
