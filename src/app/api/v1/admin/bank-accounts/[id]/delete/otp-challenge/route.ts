import { NextResponse } from "next/server";
import { invalidIdResponse } from "@/lib/be/route-id";
import { requestBankDeleteOtp } from "@/server/modules/bank-accounts/bank-account.service";
import {
  bankErrorResponse,
  requireBankAccountAccess,
  requireOwnedBankAccount,
} from "@/server/modules/bank-accounts/require-bank-account-access";

type Context = { params: Promise<{ id: string }> };

/**
 * B5 (03/12/2026, QT-07): xin OTP xoá một TK ngân hàng. Mã gắn với đúng TK này (BE `POST /{id}/delete/otp-challenge`);
 * chỉ TK thuộc Master của phiên, người dùng có quyền quản lý TK.
 */
export async function POST(_request: Request, context: Context) {
  const access = await requireBankAccountAccess("write");
  if (!access.ok) return access.response;
  const { id } = await context.params;
  const invalidId = invalidIdResponse(id);
  if (invalidId) return invalidId;
  const account = await requireOwnedBankAccount(id, access.user);
  if (account instanceof NextResponse) return account;
  const result = await requestBankDeleteOtp(id);
  return result.success ? NextResponse.json(result.data) : bankErrorResponse(result.error);
}
