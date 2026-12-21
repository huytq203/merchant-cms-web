import "server-only";

import { pageSchema } from "@/lib/be/envelope";
import { merchantClient } from "@/lib/be/services";
import { ok } from "@/lib/http/result";
import type { BeResult } from "@/lib/be/client";
import {
  orderCreationOptionsSchema,
  orderResponseSchema,
  type Order,
  type OrderCreationOptions,
  type OrderFormData,
} from "@/features/orders/schemas/order.schema";
import type { OrderListFilter, OrderListResult } from "@/features/orders/types/types";
import { toOrderCreateRequest } from "@/features/orders/utils/order-mapper";
import { formatSubMerchantIds } from "@/features/sub-merchants/utils/sub-merchant-ids";
import { orderPaths } from "./order.paths";

export async function listOrders(filter: OrderListFilter): Promise<BeResult<OrderListResult>> {
  const result = await merchantClient().get({
    path: orderPaths.list,
    schema: pageSchema(orderResponseSchema),
    query: {
      page: filter.page,
      size: filter.pageSize,
      orderCode: filter.orderCode,
      status: filter.status,
      subMerchantIds: formatSubMerchantIds(filter.subMerchantIds),
      createdFrom: filter.createdFrom,
      createdTo: filter.createdTo,
    },
  });
  return result.success ? ok({ rows: result.data.content, total: result.data.totalElements }) : result;
}

export const getOrder = (id: string): Promise<BeResult<Order>> =>
  merchantClient().get({ path: orderPaths.detail(id), schema: orderResponseSchema });

export const createOrder = (values: OrderFormData, merchantId: string): Promise<BeResult<Order>> =>
  merchantClient().post({
    path: orderPaths.create,
    schema: orderResponseSchema,
    body: toOrderCreateRequest(values, merchantId),
  });

/** Ngân hàng phát hành được theo phương thức, hạn của từng ngân hàng và ngân hàng mặc định của hệ thống (21/12/2026). */
export const getOrderCreationOptions = (): Promise<BeResult<OrderCreationOptions>> =>
  merchantClient().get({ path: orderPaths.creationOptions, schema: orderCreationOptionsSchema });

/** Cancels an unpaid order; the BE asks VCB first and refuses when the bank does not confirm. No body, no OTP. */
export const cancelOrder = (id: string): Promise<BeResult<Order>> =>
  merchantClient().post({ path: orderPaths.cancel(id), schema: orderResponseSchema });

export const refreshOrderQr = (id: string): Promise<BeResult<Order>> =>
  merchantClient().post({ path: orderPaths.refreshQr(id), schema: orderResponseSchema });
