import { NextResponse } from "next/server";
import { withdrawalCutoffCreateBodySchema } from "@/features/withdrawals/schemas/withdrawal.schema";
import { createWithdrawalsByCutoffDate } from "@/server/modules/withdrawals/withdrawal.service";
import {
  beErrorResponse,
  requireSubMerchantScope,
  requireWithdrawalAccess,
} from "@/server/modules/withdrawals/require-withdrawal-access";

/**
 * C1 (FR-MER-WITHDRAW-01/02/04): tạo đồng thời 1–2 lệnh tách nguồn trong 1 transaction atomic bằng 1 OTP.
 * Trả 201 Created cùng danh sách lệnh vừa tạo.
 */
export async function POST(request: Request) {
  const access = await requireWithdrawalAccess("CREATE_WITHDRAWAL");
  if (!access.ok) return access.response;
  const body = withdrawalCutoffCreateBodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ message: body.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const denied = requireSubMerchantScope(access.user, body.data.subMerchantId);
  if (denied) return denied;
  const result = await createWithdrawalsByCutoffDate(body.data);
  return result.success ? NextResponse.json(result.data, { status: 201 }) : beErrorResponse(result.error);
}
