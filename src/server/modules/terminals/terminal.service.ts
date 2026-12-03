import "server-only";

import { pageSchema } from "@/lib/be/envelope";
import { merchantClient } from "@/lib/be/services";
import { ok } from "@/lib/http/result";
import type { BeResult } from "@/lib/be/client";
import { terminalOverviewSchema, type TerminalOverview } from "@/features/payment-methods/schemas";
import { terminalDetailSchema, terminalSummarySchema, type TerminalFormValues } from "@/features/terminals/schemas";
import type { TerminalDetail, TerminalListFilter, TerminalListResult } from "@/features/terminals/types";
import { toCreateTerminalRequest, toUpdateTerminalRequest } from "@/features/terminals/utils/terminal-mapper";
import { formatSubMerchantIds } from "@/features/sub-merchants/utils/sub-merchant-ids";
import { terminalPaths } from "./terminal.paths";

export async function listTerminals(filter: TerminalListFilter): Promise<BeResult<TerminalListResult>> {
  const result = await merchantClient().get({
    path: terminalPaths.list,
    schema: pageSchema(terminalSummarySchema),
    query: {
      page: filter.page,
      size: filter.pageSize,
      subMerchantIds: formatSubMerchantIds(filter.subMerchantIds),
      name: filter.name,
      status: filter.status,
      terminalType: filter.terminalType,
    },
  });
  return result.success ? ok({ rows: result.data.content, total: result.data.totalElements }) : result;
}

export const getTerminal = (id: string): Promise<BeResult<TerminalDetail>> =>
  merchantClient().get({ path: terminalPaths.detail(id), schema: terminalDetailSchema });

/** Tổng quan cấu hình đang áp dụng của Terminal (gồm trạng thái khả dụng/ngừng PTTT, C14). */
export const getTerminalOverview = (id: string): Promise<BeResult<TerminalOverview>> =>
  merchantClient().get({ path: terminalPaths.overview(id), schema: terminalOverviewSchema });

export const createTerminal = (values: TerminalFormValues): Promise<BeResult<TerminalDetail>> =>
  merchantClient().post({ path: terminalPaths.create, schema: terminalDetailSchema, body: toCreateTerminalRequest(values) });

export const updateTerminal = (id: string, values: TerminalFormValues, version: number): Promise<BeResult<TerminalDetail>> =>
  merchantClient().put({ path: terminalPaths.update(id), schema: terminalDetailSchema, body: toUpdateTerminalRequest(values, version) });

export const lockTerminal = (id: string, reason: string): Promise<BeResult<TerminalDetail>> =>
  merchantClient().post({ path: terminalPaths.lock(id), schema: terminalDetailSchema, body: { reason } });

export const unlockTerminal = (id: string, reason: string): Promise<BeResult<TerminalDetail>> =>
  merchantClient().post({ path: terminalPaths.unlock(id), schema: terminalDetailSchema, body: { reason } });
