import { z } from "zod";

export const orderStatusSchema = z.enum([
  "PENDING", "ACTIVE", "PAYMENT_CONFIRMED", "CREDIT_PENDING", "CREDIT_POSTING",
  "CREDIT_RECONCILIATION_REQUIRED" /* alias chuyển tiếp, gỡ sau 1 sprint: BE đã bỏ, thành CREDIT_POSTING */, "SUCCESS", "FAILED", "EXPIRED", "CANCELLED",
]);
export const paymentMethodSchema = z.enum(
  ["QR", "DOMESTIC_CARD", "INTERNATIONAL_CARD", "LINKED_WALLET", "VIRTUAL_ACCOUNT"],
  "Chọn phương thức thanh toán",
);
/**
 * Trạng thái phát hành mã thanh toán (QR/VA) của đơn, BE flex.merchant MR !184 (17/12/2026):
 * PENDING = ngân hàng chưa trả lời rõ, đơn ACTIVE nhưng chưa có QR/VA; ISSUED = đã có mã; FAILED = bị từ chối phát hành.
 */
export const issuanceStatusSchema = z.enum(["PENDING", "ISSUED", "FAILED"]);
/** Nguồn gốc đơn: UTILITY là giao dịch dịch vụ tiện ích, FlexPay tự mở và tự chốt, không có mã QR (23/12/2026). */
export const orderOriginSchema = z.enum(["DYNAMIC", "STATIC_QR", "UTILITY"]);
/** Bên chịu phí thu hộ: MERCHANT (mặc định, trừ vào tiền merchant nhận) hoặc SENDER (khách trả thêm). */
export const orderFeeBearerSchema = z.enum(["MERCHANT", "SENDER"]);
export const virtualAccountSchema = z.object({
  virtualAccId: z.string().nullish(),
  virtualAccountNo: z.string().nullish(),
  virtualAccountName: z.string().nullish(),
  qrCode: z.string().nullish(),
});

export const orderResponseSchema = z.object({
  id: z.uuid(),
  merchantId: z.uuid(),
  merchantName: z.string().nullish(),
  merchantCode: z.string().nullish(),
  subMerchantId: z.uuid().nullish(),
  subMerchantCode: z.string().nullish(),
  subMerchantName: z.string().nullish(),
  terminalId: z.uuid().nullish(),
  terminalCode: z.string().nullish(),
  terminalName: z.string().nullish(),
  acceptedPaymentMethod: z.string().nullish(),
  orderCode: z.string(),
  orderDescription: z.string().nullish(),
  netAmount: z.number().int().nullish(),
  amount: z.number().int().nonnegative(),
  currency: z.string(),
  status: orderStatusSchema,
  // Chuỗi, không enum: đơn dịch vụ tiện ích mang FLEXPAY; một giá trị lạ không được làm hỏng cả danh sách đơn.
  bankCode: z.string().nullish(),
  expiredAt: z.string().nullish(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
  virtualAccount: virtualAccountSchema.nullish(),
  qrCode: z.string().nullish(),
  qrCodeImage: z.string().nullish(),
  transactionCode: z.string().nullish(),
  feeAmount: z.number().int().nullish(),
  /** Phí gốc trước giảm, số tiền giảm và mã khuyến mãi (vắng khi đơn không áp mã giảm phí). */
  originalFeeAmount: z.number().int().nonnegative().nullish(),
  feeDiscountAmount: z.number().int().nonnegative().nullish(),
  voucherCode: z.string().nullish(),
  voucherTitle: z.string().nullish(),
  /** Bên chịu phí thu hộ (MERCHANT | SENDER); vắng hoặc lạ coi như MERCHANT để không làm hỏng đơn. */
  feeBearer: orderFeeBearerSchema.nullish().catch(undefined),
  /** Tổng tiền khách phải thanh toán (amount với MERCHANT, amount + feeAmount với SENDER). */
  payableAmount: z.number().int().nonnegative().nullish(),
  /** Tên hàng hóa/sản phẩm người tạo đơn khai báo; null hoặc vắng với đơn không khai báo (Base 6659361). */
  productName: z.string().nullish(),
  /** Thời gian khách thanh toán thành công (giờ VN, không múi giờ); null khi chưa thanh toán. */
  paidAt: z.string().nullish(),
  /**
   * Vắng (BE cũ) = ISSUED. Giá trị lạ BE thêm sau thì coi như vắng, không làm hỏng cả đơn (catch), vì đây chỉ là
   * nhãn phụ hiển thị, không quyết định nghiệp vụ.
   */
  issuanceStatus: issuanceStatusSchema.nullish().catch(undefined),
  /** Vắng (BE cũ) hoặc giá trị lạ = đơn thu hộ thường. */
  origin: orderOriginSchema.nullish().catch(undefined),
});

/**
 * Thông số form tạo đơn của Portal (chốt 21/12/2026): mỗi cặp phương thức + ngân hàng phát hành được mã thanh toán, kèm
 * hạn mặc định và việc ngân hàng có giữ hạn merchant chọn không; `defaultBank` là ngân hàng mặc định của hệ thống. Form
 * không hiện ngân hàng, chỉ dùng để biết phương thức nào tạo được đơn và hạn BE sẽ ghi.
 */
// Mã ngân hàng để chuỗi (không enum): BE thêm ngân hàng mới thì form vẫn tải được thay vì khóa cả form vì parse lỗi.
export const issuingOptionSchema = z.object({
  paymentMethod: z.string(),
  bankCode: z.string(),
  defaultValidityMinutes: z.number().int().positive(),
  merchantExpiryAllowed: z.boolean(),
});
export type IssuingOption = z.infer<typeof issuingOptionSchema>;

export const orderCreationOptionsSchema = z.object({
  defaultBank: z.string(),
  issuingOptions: z.array(issuingOptionSchema),
});
export type OrderCreationOptions = z.infer<typeof orderCreationOptionsSchema>;

export const orderFormSchema = z
  .object({
    orderCode: z.string().trim().min(1, "Nhập mã đơn hàng").max(100, "Mã đơn hàng tối đa 100 ký tự"),
    productName: z.string().trim().min(1, "Nhập tên hàng hóa/sản phẩm").max(255, "Tên hàng hóa/sản phẩm tối đa 255 ký tự"),
    orderDescription: z.string().trim().max(500, "Nội dung tối đa 500 ký tự").optional(),
    amount: z.coerce
      .number<number>("Số tiền không hợp lệ")
      .int("Số tiền phải là số nguyên")
      .min(1, "Số tiền phải lớn hơn 0")
      .max(Number.MAX_SAFE_INTEGER, "Số tiền quá lớn"),
    currency: z.literal("VND").default("VND"),
    // Không có bankCode: merchant không chọn ngân hàng nhận tiền, BE gán theo phương thức (chốt 21/12/2026).
    paymentMethod: paymentMethodSchema,
    expiryMinutes: z.coerce.number<number>().int().min(0).optional(),
    subMerchantId: z.uuid().optional(),
    terminalId: z.uuid().optional(),
    voucherCode: z.string().trim().max(50, "Mã giảm phí tối đa 50 ký tự").optional(),
    buyerPhone: z.string().trim().max(30, "Số điện thoại người mua tối đa 30 ký tự").optional(),
  })
  .superRefine((data, ctx) => {
    if (data.voucherCode && !data.buyerPhone) {
      ctx.addIssue({
        code: "custom",
        path: ["buyerPhone"],
        message: "Nhập số điện thoại người mua khi áp mã giảm phí",
      });
    }
  });

export type Order = z.infer<typeof orderResponseSchema>;
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type IssuanceStatus = z.infer<typeof issuanceStatusSchema>;
export type OrderFeeBearer = z.infer<typeof orderFeeBearerSchema>;
export type OrderFormValues = z.input<typeof orderFormSchema>;
export type OrderFormData = z.output<typeof orderFormSchema>;
