import { NextResponse } from "next/server";
import { z } from "zod";
import { walletDraftSchema } from "@/features/kyb/schemas/enterprise-wallet.schema";
import { sensitiveOtpSchema } from "@/lib/schemas/sensitive-otp";
import { invalidIdResponse } from "@/lib/be/route-id";
import { updateWallet } from "@/server/modules/kyb/kyb.service";
import {
  requireKybWriteAccess,
  requireOwnedWallet,
  toRouteResponse,
} from "@/server/modules/kyb/require-kyb-access";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: Context) {
  const access = await requireKybWriteAccess();
  if (!access.ok) return access.response;
  const { id } = await context.params;
  const invalidId = invalidIdResponse(id);
  if (invalidId) return invalidId;
  const body = walletDraftSchema
    .extend({
      version: z.number("Thiếu phiên bản dữ liệu (version)").int().nonnegative(),
      otp: sensitiveOtpSchema.optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message ?? "Dữ liệu không hợp lệ";
    return NextResponse.json({ message }, { status: 400 });
  }
  const notOwned = await requireOwnedWallet(id, access.user);
  if (notOwned) return notOwned;
  const { otp, ...values } = body.data;
  return toRouteResponse(await updateWallet(id, values, otp));
}
