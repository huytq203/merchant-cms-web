import { NextResponse } from "next/server";
import { requirePermission } from "@/server/auth/require-permission";
import { beErrorResponse } from "@/server/modules/orders/require-order-access";
import { listLedgerTransactions } from "@/server/modules/ledger-transactions/ledger-transaction.service";
import { parseLedgerSearchParams } from "@/features/ledger-transactions/utils/ledger-filter";

/**
 * Tab "Giao dịch merchant" (sổ phụ). Bộ lọc được đọc lại bằng cùng hàm của trang: giá trị lạ bị bỏ, khoảng ngày thiếu
 * thì về 7 ngày gần nhất. Phạm vi Master/Sub do BE tự giới hạn theo phiên (Sub ngoài phạm vi bị bỏ).
 */
export async function GET(request: Request) {
  const access = await requirePermission("VIEW_TRANSACTION");
  if (!access.ok) return access.response;
  const filter = parseLedgerSearchParams(Object.fromEntries(new URL(request.url).searchParams));
  const result = await listLedgerTransactions(filter);
  return result.success ? NextResponse.json(result.data) : beErrorResponse(result.error);
}
