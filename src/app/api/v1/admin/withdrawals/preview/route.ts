import { NextResponse } from "next/server";
import { z } from "zod";
import { withdrawalModeSchema, withdrawalPocketSchema } from "@/features/withdrawals/schemas/withdrawal.schema";
import { getWithdrawalPreview } from "@/server/modules/withdrawals/withdrawal.service";
import {
  beErrorResponse,
  requireSubMerchantScope,
  requireWithdrawalAccess,
} from "@/server/modules/withdrawals/require-withdrawal-access";

const previewQuerySchema = z.object({
  subMerchantId: z.uuid(),
  withdrawalMode: withdrawalModeSchema.optional(),
  cutoffDate: z.iso.date().optional(),
  amount: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
  pocket: withdrawalPocketSchema.optional(),
  bankAccountId: z.uuid().optional(),
});

/**
 * C1 + C2: xem trước 1 lệnh rút (`BY_AMOUNT` hoặc `BY_CUTOFF_DATE` 1 nguồn).
 * Kiểm tra quyền `VIEW_WITHDRAWAL` và phạm vi Sub của phiên trước khi chuyển tiếp sang BE.
 */
export async function GET(request: Request) {
  const access = await requireWithdrawalAccess("VIEW_WITHDRAWAL");
  if (!access.ok) return access.response;
  const query = previewQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return NextResponse.json({ message: "Tham số không hợp lệ" }, { status: 400 });
  const denied = requireSubMerchantScope(access.user, query.data.subMerchantId);
  if (denied) return denied;
  const result = await getWithdrawalPreview(query.data);
  return result.success ? NextResponse.json(result.data) : beErrorResponse(result.error);
}
