import "server-only";

import { pageSchema } from "@/lib/be/envelope";
import { merchantClient } from "@/lib/be/services";
import { ok } from "@/lib/http/result";
import type { BeResult } from "@/lib/be/client";
import { formatSubMerchantIds } from "@/features/sub-merchants/utils/sub-merchant-ids";
import {
  ledgerTransactionSchema,
  type LedgerListFilter,
  type LedgerListResult,
} from "@/features/ledger-transactions/schemas/ledger-transaction.schema";

/**
 * BE `GET /api/v1/merchant/ledger-transactions` (quyền VIEW_TRANSACTION): lệnh sổ phụ của đúng các Master/Sub phiên được
 * gán — BE tự giới hạn theo phiên nên không gửi merchantId. `page` của BE bắt đầu từ 1.
 */
const LEDGER_PATH = "/api/v1/merchant/ledger-transactions";

export async function listLedgerTransactions(filter: LedgerListFilter): Promise<BeResult<LedgerListResult>> {
  const result = await merchantClient().get({
    path: LEDGER_PATH,
    schema: pageSchema(ledgerTransactionSchema),
    query: {
      page: filter.page,
      size: filter.pageSize,
      fromDate: filter.fromDate,
      toDate: filter.toDate,
      subMerchantIds: formatSubMerchantIds(filter.subMerchantIds),
      types: filter.type,
      direction: filter.direction,
      pocket: filter.pocket,
      keyword: filter.keyword,
      minAmount: filter.minAmount,
      maxAmount: filter.maxAmount,
    },
  });
  return result.success ? ok({ rows: result.data.content, total: result.data.totalElements }) : result;
}
