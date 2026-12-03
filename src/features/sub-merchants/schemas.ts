import { z } from "zod";
import { inheritedFieldSchema, lockSourceSchema, subMerchantStatusSchema } from "@/lib/be/node-schemas";
import { storedFileSchema } from "@/features/kyb/schemas/enterprise-wallet.schema";

export { inheritedFieldSchema, lockSourceSchema, subMerchantStatusSchema } from "@/lib/be/node-schemas";

/**
 * Summary row from `GET /api/v1/merchant/sub-merchants` (and the admin list, same shape plus extras).
 * The merchant DTO is a Lombok bean with `private boolean isDefault`, which Jackson serialises as
 * `default`; the admin record keeps `isDefault`. Accept both and expose one `isDefault`.
 */
export const subMerchantSummarySchema = z
  .object({
    id: z.uuid(),
    code: z.string(),
    name: z.string(),
    status: subMerchantStatusSchema,
    isDefault: z.boolean().optional(),
    default: z.boolean().optional(),
    lockSource: lockSourceSchema.nullish(),
    merchantId: z.uuid().nullish(),
    merchantCode: z.string().nullish(),
    merchantName: z.string().nullish(),
    phone: inheritedFieldSchema(z.string()).nullish(),
    createdAt: z.string().nullish(),
    /** Overview columns of the Portal list (BE `MerchantSubMerchantSummaryResponse`); absent on an older BE and in the admin shape. */
    businessField: z.string().nullish(),
    /** Mã MCC của Sub (BE mới); `businessField` là tên ngành chuẩn tương ứng. */
    mccCode: z.string().nullish(),
    terminalCount: z.number().int().nullish(),
    /** Always POS / ONLINE / QR when present. */
    terminalCountByType: z.record(z.string(), z.number().int()).nullish(),
    /**
     * TK đang gán cho Sub (SRS v2, 18/11/2026: mỗi Sub đúng 1 TK, số TK đã che ở BE); null = Sub chưa gán TK.
     * `locked` = TK bị Admin khóa: Sub không rút được tới khi mở khóa hoặc gán TK khác.
     */
    settlementBankAccount: z
      .object({
        id: z.uuid().nullish(),
        bankCode: z.string(),
        maskedAccountNo: z.string().nullish(),
        accountStatus: z.enum(["PENDING_VERIFICATION", "VERIFIED", "LOCKED"]).nullish(),
        locked: z.boolean().nullish(),
      })
      .nullish(),
    /** Gross revenue of the last 7 days from the settlement lines (VND, before fees and refunds). */
    revenue7d: z.number().nullish(),
  })
  .transform(({ default: legacyDefault, isDefault, ...rest }) => ({
    ...rest,
    isDefault: isDefault ?? legacyDefault ?? false,
  }));

/** `MerchantSubMerchantDetailResponse`: a record, so the key is `isDefault`; createdBy/updatedBy are not sent. */
export const subMerchantDetailSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  businessField: z.string().nullish(),
  /** Mã MCC trong danh mục ngành nghề; BE đặt `businessField` = tên ngành chuẩn của mã này. Sub cũ nhập tay có thể null. */
  mccCode: z.string().nullish(),
  /**
   * true khi Master bật "Ký hợp đồng riêng với Sub-merchant": Sub phải có hợp đồng riêng. BE cũ không gửi trường này,
   * coi như không bắt buộc.
   */
  contractRequired: z.boolean().optional(),
  /** Hợp đồng riêng của Sub; `url` (liên kết ký có hạn) chỉ có ở `GET .../sub-merchants/{id}`. */
  contractFile: storedFileSchema.nullish(),
  status: subMerchantStatusSchema,
  isDefault: z.boolean(),
  lockSource: lockSourceSchema.nullish(),
  merchantId: z.uuid(),
  merchantCode: z.string().nullish(),
  merchantName: z.string().nullish(),
  legalName: z.string().nullish(),
  taxCode: z.string().nullish(),
  legalRepresentativeName: z.string().nullish(),
  taxCodeEditable: z.boolean(),
  phone: inheritedFieldSchema(z.string()),
  address: inheritedFieldSchema(z.string()),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
  /** Only a create response carries these; a later read returns null for both. */
  settlementBankAccountId: z.uuid().nullish(),
  settlementBankAccountWarning: z.string().nullish(),
  /** Phiên bản khóa lạc quan QT-11 (TB-7): gửi lại khi PUT cập nhật Sub-merchant. */
  version: z.number().int().nonnegative().optional(),
});

export const subMerchantFilterSchema = z.object({
  code: z.string().max(100).optional(),
  name: z.string().max(100).optional(),
  status: subMerchantStatusSchema.optional(),
  hasBankAccount: z.boolean().optional(),
  createdFrom: z.string().optional(),
  createdTo: z.string().optional(),
});

export const subMerchantFormSchema = z
  .object({
    name: z.string().trim().min(1, "Tên Sub-merchant là bắt buộc").max(255, "Tối đa 255 ký tự"),
    /** Mã MCC chọn từ danh mục. Rỗng khi tạo ⇒ BE lấy ngành của Master; mã ngoài danh mục BE trả 400 (4314). */
    mccCode: z.string().trim().max(10, "MCC tối đa 10 ký tự").optional(),
    /**
     * stagingId của hợp đồng riêng đã tải lên trước qua `/documents`; rỗng = không đính kèm. Việc bắt buộc phụ thuộc
     * hồ sơ Master nên form tự kiểm, không nằm trong schema.
     */
    contractStagingId: z.union([z.literal(""), z.uuid("Mã tệp hợp đồng không hợp lệ")]).optional(),
    inheritPhone: z.boolean(),
    phone: z.string().trim().max(15, "Tối đa 15 ký tự"),
    inheritAddress: z.boolean(),
    address: z.string().trim().max(500, "Tối đa 500 ký tự"),
  })
  .superRefine((value, ctx) => {
    if (!value.inheritPhone && value.phone === "") {
      ctx.addIssue({ code: "custom", path: ["phone"], message: "Nhập số điện thoại hoặc chọn kế thừa" });
    }
    if (!value.inheritAddress && value.address === "") {
      ctx.addIssue({ code: "custom", path: ["address"], message: "Nhập địa chỉ hoặc chọn kế thừa" });
    }
  });

/** Thân PUT cập nhật Sub-merchant: bắt buộc kèm `version` theo QT-11 (TB-7). */
export const subMerchantUpdateSchema = subMerchantFormSchema.and(
  z.object({ version: z.number("Thiếu phiên bản dữ liệu (version)").int().nonnegative() }),
);

export type SubMerchantFilterValues = z.infer<typeof subMerchantFilterSchema>;
export type SubMerchantFormValues = z.infer<typeof subMerchantFormSchema>;
