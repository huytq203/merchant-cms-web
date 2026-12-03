import { z } from "zod";

export const paymentMethodHierarchyLevelSchema = z.enum(["MASTER", "SUB", "TERMINAL", "SYSTEM_DEFAULT"]);

/**
 * Trạng thái khả dụng của một phương thức thanh toán (C14, SRS (5) FR-MER-0615-03).
 * Khi cấu hình ở cấp đó hoặc cấp trên đang "Ngừng", `available = false` và `suspendedAt` nêu cấp ngừng.
 */
export const paymentMethodAvailabilitySchema = z.object({
  method: z.string(),
  available: z.boolean(),
  suspendedAt: paymentMethodHierarchyLevelSchema.nullish(),
  reason: z.string().nullish(),
});

/** Phản hồi từ `GET /api/v1/merchant/payment-methods`. */
export const effectivePaymentMethodSchema = z.object({
  masterMerchantId: z.uuid().nullish(),
  subMerchantId: z.uuid().nullish(),
  terminalId: z.uuid().nullish(),
  source: paymentMethodHierarchyLevelSchema.nullish(),
  configured: z.boolean(),
  active: z.boolean(),
  suspendedAt: paymentMethodHierarchyLevelSchema.nullish(),
  enabledMethods: z.array(z.string()).default([]),
  acceptingMethods: z.array(z.string()).default([]),
  methodAvailability: z.array(paymentMethodAvailabilitySchema).default([]),
});

/** Một phương thức trong `GET /api/v1/merchant/terminals/{id}/overview`. */
export const terminalOverviewPaymentMethodSchema = z.object({
  code: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  source: z.string().nullish(),
  available: z.boolean(),
  suspendedAt: z.string().nullish(),
  unavailableReason: z.string().nullish(),
});

/** Khối phương thức thanh toán từ `GET /api/v1/merchant/terminals/{id}/overview` (C14). */
export const terminalOverviewSchema = z.object({
  terminalId: z.uuid(),
  paymentMethods: z.array(terminalOverviewPaymentMethodSchema).default([]),
});

export type PaymentMethodHierarchyLevel = z.infer<typeof paymentMethodHierarchyLevelSchema>;
export type PaymentMethodAvailability = z.infer<typeof paymentMethodAvailabilitySchema>;
export type EffectivePaymentMethod = z.infer<typeof effectivePaymentMethodSchema>;
export type TerminalOverviewPaymentMethod = z.infer<typeof terminalOverviewPaymentMethodSchema>;
export type TerminalOverview = z.infer<typeof terminalOverviewSchema>;
