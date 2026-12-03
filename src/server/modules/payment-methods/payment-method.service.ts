import "server-only";

import type { BeResult } from "@/lib/be/client";
import { merchantClient } from "@/lib/be/services";
import { effectivePaymentMethodSchema, type EffectivePaymentMethod } from "@/features/payment-methods/schemas";
import type { PaymentMethodScope } from "@/features/payment-methods/payment-method-queries";

const PAYMENT_METHODS_PATH = "/api/v1/merchant/payment-methods";

/**
 * Đọc phương thức thanh toán hiệu lực kèm trạng thái khả dụng/ngừng (C14, SRS (5) FR-MER-0615-03).
 * BE kiểm phạm vi Master/Sub/Terminal theo phiên người dùng.
 */
export function getEffectivePaymentMethods(scope: PaymentMethodScope): Promise<BeResult<EffectivePaymentMethod>> {
  return merchantClient().get({
    path: PAYMENT_METHODS_PATH,
    schema: effectivePaymentMethodSchema,
    query: {
      merchantId: scope.merchantId,
      subMerchantId: scope.subMerchantId,
      terminalId: scope.terminalId,
    },
  });
}
