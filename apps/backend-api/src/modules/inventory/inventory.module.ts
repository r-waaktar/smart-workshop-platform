import { Body, Controller, Get, Module, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../core/prisma.module";
import { RequirePermissions } from "../../core/auth-rbac.guard";

@ApiTags("Inventory, Spare Parts, Suppliers & Stock Movements")
@ApiBearerAuth()
@Controller("api/v1/inventory")
export class InventoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("parts")
  @RequirePermissions("inventory.view")
  async listParts(@Req() req: any) {
    const parts = await this.prisma.sparePart.findMany({
      include: {
        inventory: {
          where: req.user.branchId ? { branchId: req.user.branchId } : {},
          include: { branch: { select: { code: true, nameAr: true } } },
        },
        stockMovements: {
          take: 5,
          orderBy: { createdAt: "desc" },
          include: { workOrder: { select: { workOrderNo: true } } },
        },
      },
      orderBy: { nameAr: "asc" },
    });
    return { parts };
  }

  @Post("parts")
  @RequirePermissions("inventory.create")
  async createPart(
    @Body()
    body: {
      sku: string;
      barcode?: string;
      partNumber?: string;
      manufacturer?: string;
      nameAr: string;
      nameEn?: string;
      avgCost: number;
      sellingPrice: number;
      minStock?: number;
      branchId?: string;
      location?: string;
      initialQty?: number;
    },
    @Req() req: any
  ) {
    let branchId = body.branchId || req.user.branchId;
    if (!branchId) {
      const main = await this.prisma.branch.findFirst({ where: { isMain: true } });
      branchId = main?.id;
    }

    const part = await this.prisma.$transaction(async (tx) => {
      const created = await tx.sparePart.create({
        data: {
          sku: body.sku.trim(),
          barcode: body.barcode || null,
          partNumber: body.partNumber || null,
          manufacturer: body.manufacturer || null,
          nameAr: body.nameAr,
          nameEn: body.nameEn || null,
          avgCost: Number(body.avgCost),
          sellingPrice: Number(body.sellingPrice),
          minStock: Number(body.minStock || 3),
        },
      });

      if (branchId) {
        const qty = Number(body.initialQty || 0);
        await tx.inventory.create({
          data: {
            branchId,
            sparePartId: created.id,
            location: body.location || "A-01",
            quantity: qty,
          },
        });
        if (qty > 0) {
          await tx.stockMovement.create({
            data: {
              sparePartId: created.id,
              type: "IN",
              quantity: qty,
              unitCost: Number(body.avgCost),
              notes: "رصيد افتتاحي للمستودع",
            },
          });
        }
      }

      return created;
    });

    return { part };
  }

  @Post("issue")
  @RequirePermissions("inventory.edit")
  async issuePartToWorkOrder(
    @Body() body: { branchId?: string; workOrderId: string; sparePartId: string; quantity: number; notes?: string },
    @Req() req: any
  ) {
    const qty = Number(body.quantity || 1);
    const wo = await this.prisma.workOrder.findUnique({ where: { id: body.workOrderId } });
    if (!wo) throw new Error("أمر العمل غير موجود");

    const branchId = body.branchId || wo.branchId || req.user.branchId;
    const inv = await this.prisma.inventory.findUnique({
      where: { branchId_sparePartId: { branchId, sparePartId: body.sparePartId } },
      include: { sparePart: true },
    });

    if (!inv || inv.quantity < qty) {
      throw new Error("الرصيد المتاح في المستودع غير كافٍ للصرف");
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedInv = await tx.inventory.update({
        where: { id: inv.id },
        data: { quantity: { decrement: qty } },
      });

      const movement = await tx.stockMovement.create({
        data: {
          sparePartId: body.sparePartId,
          workOrderId: wo.id,
          type: "OUT",
          quantity: qty,
          unitCost: inv.sparePart.avgCost,
          notes: body.notes || `صرف قطعة غيار لأمر العمل ${wo.workOrderNo}`,
        },
      });

      const partsFee = Number(inv.sparePart.sellingPrice) * qty;
      const woItem = await tx.workOrderItem.create({
        data: {
          workOrderId: wo.id,
          title: `قطعة غيار: ${inv.sparePart.nameAr} (×${qty})`,
          laborFee: 0,
          partsFee,
          status: "COMPLETED",
        },
      });

      return { inventory: updatedInv, movement, workOrderItem: woItem };
    });

    return result;
  }

  @Post("return")
  @RequirePermissions("inventory.edit")
  async returnPartFromWorkOrder(
    @Body() body: { branchId?: string; workOrderId: string; sparePartId: string; quantity: number; notes?: string }
  ) {
    const qty = Number(body.quantity || 1);
    const wo = await this.prisma.workOrder.findUnique({ where: { id: body.workOrderId } });
    if (!wo) throw new Error("أمر العمل غير موجود");

    const branchId = body.branchId || wo.branchId;
    const part = await this.prisma.sparePart.findUnique({ where: { id: body.sparePartId } });
    if (!part) throw new Error("الصنف غير موجود");

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedInv = await tx.inventory.update({
        where: { branchId_sparePartId: { branchId, sparePartId: body.sparePartId } },
        data: { quantity: { increment: qty } },
      });

      const movement = await tx.stockMovement.create({
        data: {
          sparePartId: body.sparePartId,
          workOrderId: wo.id,
          type: "RETURN",
          quantity: qty,
          unitCost: part.avgCost,
          notes: body.notes || `مرتجع قطعة غير مستخدمة من ${wo.workOrderNo}`,
        },
      });

      return { inventory: updatedInv, movement };
    });

    return result;
  }
}

@Module({
  controllers: [InventoryController],
})
export class InventoryModule {}
