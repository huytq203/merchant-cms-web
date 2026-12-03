import { NextResponse } from "next/server";
import { z } from "zod";
import { getWithdrawalCutoffPreview } from "@/server/modules/withdrawals/withdrawal.service";
import {
  beErrorResponse,
  requireSubMerchantScope,
  requireWithdrawalAccess,
} from "@/server/modules/withdrawals/require-withdrawal-access";

const cutoffPreviewQuerySchema = z.object({
  subMerchantId: z.uuid(),
  cutoffDate: z.iso.date().optional(),
  bankAccountId: z.uuid().optional(),
});

/**
 * C1 (FR-MER-WITHDRAW-01/02): xem trước "Rút đến ngày" tách sẵn 0, 1 hoặc 2 lệnh theo nguồn
 * (`WALLET` trước, `OTHER` sau, cấn trừ ký quỹ nối tiếp) kèm các nguồn bị bỏ qua (`skippedPockets`).
 */
export async function GET(request: Request) {
  const access = await requireWithdrawalAccess("VIEW_WITHDRAWAL");
  if (!access.ok) return access.response;
  const query = cutoffPreviewQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return NextResponse.json({ message: "Tham số không hợp lệ" }, { status: 400 });
  const denied = requireSubMerchantScope(access.user, query.data.subMerchantId);
  if (denied) return denied;
  const result = await getWithdrawalCutoffPreview(query.data);
  return result.success ? NextResponse.json(result.data) : beErrorResponse(result.error);
}
