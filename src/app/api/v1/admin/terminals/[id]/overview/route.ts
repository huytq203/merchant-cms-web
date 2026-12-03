import { NextResponse } from "next/server";
import { domainErrorMessage, toDomainHttpStatus } from "@/lib/be/errors";
import { invalidIdResponse } from "@/lib/be/route-id";
import { getTerminalOverview } from "@/server/modules/terminals/terminal.service";
import { requireOwnedTerminal, requireTerminalAccess } from "@/server/modules/terminals/require-terminal-access";

type Context = { params: Promise<{ id: string }> };

/**
 * Tổng quan Terminal (C14): trả cấu hình PTTT đang áp dụng kèm trạng thái khả dụng/ngừng.
 */
export async function GET(_request: Request, context: Context) {
  const access = await requireTerminalAccess("read");
  if (!access.ok) return access.response;
  const { id } = await context.params;
  const invalidId = invalidIdResponse(id);
  if (invalidId) return invalidId;
  const detail = await requireOwnedTerminal(id, access.user);
  if (detail instanceof NextResponse) return detail;
  const result = await getTerminalOverview(id);
  return result.success
    ? NextResponse.json(result.data)
    : NextResponse.json({ message: domainErrorMessage(result.error) }, { status: toDomainHttpStatus(result.error) });
}
