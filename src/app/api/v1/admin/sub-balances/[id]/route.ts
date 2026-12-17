import { invalidIdResponse } from "@/lib/be/route-id";
import { requirePermission } from "@/server/auth/require-permission";
import { toSubBalanceResponse } from "@/server/modules/sub-balances/sub-balance-response";
import { getSubBalance } from "@/server/modules/sub-balances/sub-balance.service";

type Context = { params: Promise<{ id: string }> };

/**
 * Live balance of one Sub, for the lock dialog (SRS "Khóa Sub-Merchant" mục 3: số dư doanh thu tại lúc mở hộp).
 * VIEW_BALANCE is the permission the BE checks; the BE also scopes the Sub to the session (404 outside it).
 */
export async function GET(_request: Request, context: Context) {
  const access = await requirePermission("VIEW_BALANCE");
  if (!access.ok) return access.response;
  const { id } = await context.params;
  const invalid = invalidIdResponse(id);
  if (invalid) return invalid;
  return toSubBalanceResponse(await getSubBalance(id));
}
