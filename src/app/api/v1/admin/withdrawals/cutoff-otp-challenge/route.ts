import { NextResponse } from "next/server";
import { withdrawalCutoffOtpBodySchema } from "@/features/withdrawals/schemas/withdrawal.schema";
import { requestWithdrawalCutoffOtp } from "@/server/modules/withdrawals/withdrawal.service";
import {
  beErrorResponse,
  requireSubMerchantScope,
  requireWithdrawalAccess,
} from "@/server/modules/withdrawals/require-withdrawal-access";

/**
 * C1 (FR-MER-WITHDRAW-02/04): phát 1 mã OTP duy nhất gắn với (Sub, ngày chốt, walletAmount, otherAmount)
 * cho thao tác "Rút đến ngày" tách 1–2 lệnh.
 */
export async function POST(request: Request) {
  const access = await requireWithdrawalAccess("CREATE_WITHDRAWAL");
  if (!access.ok) return access.response;
  const body = withdrawalCutoffOtpBodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ message: body.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const denied = requireSubMerchantScope(access.user, body.data.subMerchantId);
  if (denied) return denied;
  const result = await requestWithdrawalCutoffOtp(body.data);
  return result.success ? NextResponse.json(result.data) : beErrorResponse(result.error);
}
