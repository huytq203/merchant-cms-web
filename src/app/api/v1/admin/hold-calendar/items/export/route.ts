import { NextResponse } from "next/server";
import { z } from "zod";
import { domainErrorMessage, toDomainHttpStatus } from "@/lib/be/errors";
import { safeCsvDisposition } from "@/lib/be/safe-csv-disposition";
import { requirePermission } from "@/server/auth/require-permission";
import { exportHoldItems } from "@/server/modules/hold-calendar/hold-calendar.service";

const FALLBACK_FILE = "khoan-tam-giu.csv";
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ");

const querySchema = z
  .object({
    subMerchantId: z.uuid("Sub-merchant không hợp lệ").optional(),
    state: z.enum(["HOLDING", "RELEASED", "RELEASED_EARLY", "CANCELLED_BY_REFUND", "ALL"]).default("HOLDING"),
    from: day.optional(),
    to: day.optional(),
  })
  .refine((value) => !value.from || !value.to || value.to >= value.from, {
    message: "Ngày kết thúc không được trước ngày bắt đầu",
    path: ["to"],
  });

/**
 * Xuất CSV khoản tạm giữ trên Portal (TB-3, quyền VIEW_HOLD). BE lọc theo phạm vi phiên và không trả cột kỹ thuật.
 */
export async function GET(request: Request) {
  const access = await requirePermission("VIEW_HOLD");
  if (!access.ok) return access.response;
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) {
    return NextResponse.json({ message: query.error.issues[0]?.message ?? "Tham số không hợp lệ" }, { status: 400 });
  }
  const result = await exportHoldItems(query.data);
  if (!result.success) {
    return NextResponse.json({ message: domainErrorMessage(result.error) }, { status: toDomainHttpStatus(result.error) });
  }
  return new NextResponse(result.data.body, {
    status: 200,
    headers: {
      "Content-Type": result.data.contentType,
      "Content-Disposition": safeCsvDisposition(result.data.contentDisposition, FALLBACK_FILE),
      "Cache-Control": "no-store",
    },
  });
}
