import { invalidIdResponse } from "@/lib/be/route-id";
import { NextResponse } from "next/server";
import { terminalUpdateSchemaFor } from "@/features/terminals/schemas";
import { domainErrorMessage, toDomainHttpStatus } from "@/lib/be/errors";
import { updateTerminal } from "@/server/modules/terminals/terminal.service";
import { requireOwnedTerminal, requireTerminalAccess } from "@/server/modules/terminals/require-terminal-access";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const access = await requireTerminalAccess("read");
  if (!access.ok) return access.response;
  const { id } = await context.params;
  const invalidId = invalidIdResponse(id);
  if (invalidId) return invalidId;
  const detail = await requireOwnedTerminal(id, access.user);
  return detail instanceof NextResponse ? detail : NextResponse.json(detail);
}

export async function PUT(request: Request, context: Context) {
  const access = await requireTerminalAccess("write");
  if (!access.ok) return access.response;
  const payload = await request.json().catch(() => null);
  const { id } = await context.params;
  const invalidId = invalidIdResponse(id);
  if (invalidId) return invalidId;
  const detail = await requireOwnedTerminal(id, access.user);
  if (detail instanceof NextResponse) return detail;
  // Kiểm body sau khi có Terminal hiện tại: Terminal cũ chưa có tỉnh chỉ bị bắt chọn tỉnh khi đổi địa chỉ/loại (C-T1),
  // và luôn bắt buộc `version` theo QT-11 (TB-7).
  const body = terminalUpdateSchemaFor(detail).safeParse(payload);
  if (!body.success) return NextResponse.json({ message: body.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }, { status: 400 });
  if (body.data.subMerchantId !== detail.subMerchantId) {
    return NextResponse.json({ message: "Không thể đổi Sub-merchant cha" }, { status: 400 });
  }
  const { version, ...values } = body.data;
  const result = await updateTerminal(id, values, version);
  if (result.success) return NextResponse.json(result.data);
  // Kèm `code` của BE để form nhận diện xung đột phiên bản QT-11 (1006) theo mã, không theo mọi 409.
  return NextResponse.json(
    { message: domainErrorMessage(result.error), code: result.error.code },
    { status: toDomainHttpStatus(result.error) },
  );
}
