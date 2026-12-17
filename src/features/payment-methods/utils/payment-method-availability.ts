import type { EffectivePaymentMethod, TerminalOverviewPaymentMethod } from "../schemas";

export type PaymentMethodOption = { value: string; label: string };

export type PaymentMethodStatusItem = {
  code: string;
  label: string;
  available: boolean;
  suspendedAt: string | null;
  suspendedLevelLabel: string | null;
  reason: string | null;
};

/** Nhãn theo SRS Quản trị merchant v2 §2.6.16 bản 17/12/2026 ("Ví điện tử", thêm "Thẻ/tài khoản liên kết"). */
const PAYMENT_METHOD_LABELS: Record<string, string> = {
  QR: "QR Code",
  DOMESTIC_CARD: "Thẻ nội địa",
  INTERNATIONAL_CARD: "Thẻ quốc tế",
  LINKED_WALLET: "Ví điện tử",
  VIRTUAL_ACCOUNT: "Tài khoản định danh",
  FLEXPAY_WALLET: "Ví FlexPay",
  LINKED_BANK: "Thẻ/tài khoản liên kết",
};

const LEVEL_LABELS: Record<string, string> = {
  MASTER: "Master",
  SUB: "Sub-merchant",
  TERMINAL: "Terminal",
  SYSTEM_DEFAULT: "Hệ thống",
};

export const UNAVAILABLE_LABEL = "Tạm thời không khả dụng";

export function paymentMethodLabel(code: string): string {
  return PAYMENT_METHOD_LABELS[code] ?? code;
}

export function suspendedLevelLabel(level: string | null | undefined): string | null {
  if (!level) return null;
  return LEVEL_LABELS[level] ?? level;
}

/** Câu giải thích tiếng Việt khi phương thức bị ngừng: ưu tiên câu BE trả nguyên văn. */
export function buildUnavailableReason(reason: string | null | undefined, suspendedAt: string | null | undefined): string {
  if (reason && reason.trim().length > 0) return reason.trim();
  const level = suspendedLevelLabel(suspendedAt);
  return level
    ? `${UNAVAILABLE_LABEL} do hình thức thanh toán đang bị ngừng ở cấp ${level}`
    : UNAVAILABLE_LABEL;
}

/**
 * Chuẩn hóa `GET /api/v1/merchant/payment-methods` thành danh sách hiển thị đầy đủ (C14):
 * giữ đủ mọi phương thức trong `methodAvailability` / `enabledMethods`, không ẩn phương thức bị ngừng.
 */
export function fromEffectivePaymentMethods(config: EffectivePaymentMethod): PaymentMethodStatusItem[] {
  if (config.methodAvailability.length > 0) {
    return config.methodAvailability.map((entry) => ({
      code: entry.method,
      label: paymentMethodLabel(entry.method),
      available: entry.available,
      suspendedAt: entry.suspendedAt ?? null,
      suspendedLevelLabel: suspendedLevelLabel(entry.suspendedAt),
      reason: entry.available ? null : buildUnavailableReason(entry.reason, entry.suspendedAt),
    }));
  }
  return config.enabledMethods.map((method) => {
    const available = config.active && config.acceptingMethods.includes(method);
    const suspendedAt = available ? null : (config.suspendedAt ?? config.source ?? null);
    return {
      code: method,
      label: paymentMethodLabel(method),
      available,
      suspendedAt,
      suspendedLevelLabel: suspendedLevelLabel(suspendedAt),
      reason: available ? null : buildUnavailableReason(null, suspendedAt),
    };
  });
}

/**
 * Chuẩn hóa `paymentMethods[]` từ `GET /api/v1/merchant/terminals/{id}/overview` (C14):
 * giữ đủ mọi phương thức `enabled === true` kể cả khi `available === false`.
 */
export function fromTerminalOverviewMethods(items: readonly TerminalOverviewPaymentMethod[]): PaymentMethodStatusItem[] {
  return items
    .filter((item) => item.enabled)
    .map((item) => ({
      code: item.code,
      label: item.label || paymentMethodLabel(item.code),
      available: item.available,
      suspendedAt: item.suspendedAt ?? null,
      suspendedLevelLabel: suspendedLevelLabel(item.suspendedAt),
      reason: item.available ? null : buildUnavailableReason(item.unavailableReason, item.suspendedAt),
    }));
}

/** Trả về thông tin ngừng nếu phương thức đang chọn tạm thời không khả dụng (C14), ngược lại null. */
export function findUnavailableMethod(
  method: string,
  config: EffectivePaymentMethod | null | undefined,
): PaymentMethodStatusItem | null {
  if (!config) return null;
  const item = fromEffectivePaymentMethods(config).find((entry) => entry.code === method);
  return item && !item.available ? item : null;
}

/**
 * Giữ đủ danh sách lựa chọn phương thức thanh toán trên form tạo đơn (C14); phương thức bị ngừng
 * được gắn nhãn rõ "Tạm thời không khả dụng" kèm cấp ngừng (Master / Sub-merchant).
 */
export function annotatePaymentMethodOptions(
  options: readonly PaymentMethodOption[],
  config: EffectivePaymentMethod | null | undefined,
): PaymentMethodOption[] {
  if (!config) return [...options];
  const byCode = new Map(fromEffectivePaymentMethods(config).map((item) => [item.code, item]));
  return options.map((option) => {
    const status = byCode.get(option.value);
    if (!status || status.available) return option;
    const suffix = status.suspendedLevelLabel
      ? `${UNAVAILABLE_LABEL} — cấp ${status.suspendedLevelLabel}`
      : UNAVAILABLE_LABEL;
    return { value: option.value, label: `${option.label} (${suffix})` };
  });
}
