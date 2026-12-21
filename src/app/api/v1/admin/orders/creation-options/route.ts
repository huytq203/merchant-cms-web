import { NextResponse } from "next/server";
import { getOrderCreationOptions } from "@/server/modules/orders/order.service";
import { beErrorResponse, requireOrderAccess } from "@/server/modules/orders/require-order-access";

/** Thời hạn mã thanh toán cho form tạo đơn; chỉ người tạo được đơn mới cần nên dùng cùng quyền với tạo đơn. */
export async function GET() {
  const access = await requireOrderAccess("CREATE_ORDER");
  if (!access.ok) return access.response;
  const result = await getOrderCreationOptions();
  return result.success ? NextResponse.json(result.data) : beErrorResponse(result.error);
}
