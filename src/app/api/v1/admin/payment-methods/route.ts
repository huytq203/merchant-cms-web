import { NextResponse } from "next/server";
import { z } from "zod";
import { hasAnyPermission } from "@/features/auth/permissions";
import { getServerSession } from "@/lib/auth/session";
import { domainErrorMessage, toDomainHttpStatus } from "@/lib/be/errors";
import { getEffectivePaymentMethods } from "@/server/modules/payment-methods/payment-method.service";

const ALLOWED_PERMISSIONS = [
  "VIEW_ORDER",
  "CREATE_ORDER",
  "VIEW_TERMINAL",
  "MANAGE_TERMINAL",
  "MANAGE_SUB_MERCHANT",
] as const;

const querySchema = z
  .object({
    merchantId: z.uuid("Merchant không hợp lệ").optional(),
    subMerchantId: z.uuid("Sub-merchant không hợp lệ").optional(),
    terminalId: z.uuid("Terminal không hợp lệ").optional(),
  })
  .refine((value) => Boolean(value.merchantId || value.subMerchantId || value.terminalId), {
    message: "Cần truyền ít nhất một phạm vi merchantId, subMerchantId hoặc terminalId",
  });

/**
 * Merchant Portal BFF: đọc danh sách phương thức thanh toán hiệu lực kèm trạng thái khả dụng/ngừng (C14).
 */
export async function GET(request: Request) {
  const user = await getServerSession();
  if (!user) return NextResponse.json({ message: "Phiên đăng nhập đã hết hạn" }, { status: 401 });
  if (!hasAnyPermission(user.permissions, [...ALLOWED_PERMISSIONS])) {
    return NextResponse.json({ message: "Bạn không có quyền xem phương thức thanh toán" }, { status: 403 });
  }
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) {
    return NextResponse.json({ message: query.error.issues[0]?.message ?? "Tham số không hợp lệ" }, { status: 400 });
  }
  const result = await getEffectivePaymentMethods(query.data);
  return result.success
    ? NextResponse.json(result.data)
    : NextResponse.json({ message: domainErrorMessage(result.error) }, { status: toDomainHttpStatus(result.error) });
}
