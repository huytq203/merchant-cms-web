import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/http/api-client";
import { effectivePaymentMethodSchema, type EffectivePaymentMethod } from "./schemas";

export type PaymentMethodScope = {
  merchantId?: string;
  subMerchantId?: string;
  terminalId?: string;
};

export const PAYMENT_METHODS_ENDPOINT = "/v1/admin/payment-methods";

export const paymentMethodQueries = {
  effective: (scope: PaymentMethodScope) =>
    queryOptions({
      queryKey: ["payment-methods", "effective", scope] as const,
      queryFn: async (): Promise<EffectivePaymentMethod> =>
        effectivePaymentMethodSchema.parse(
          await apiClient.get<unknown>(PAYMENT_METHODS_ENDPOINT, {
            query: {
              ...(scope.merchantId ? { merchantId: scope.merchantId } : {}),
              ...(scope.subMerchantId ? { subMerchantId: scope.subMerchantId } : {}),
              ...(scope.terminalId ? { terminalId: scope.terminalId } : {}),
            },
          }),
        ),
      enabled: Boolean(scope.merchantId || scope.subMerchantId || scope.terminalId),
      staleTime: 30_000,
    }),
};
