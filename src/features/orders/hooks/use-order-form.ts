import { useState, type FormEvent } from "react";
import { orderFormSchema, type OrderFormData } from "../schemas/order.schema";
import { generateOrderCode } from "../utils/order-code";
import type { IssuingOption } from "../schemas/order.schema";
import { submittedExpiryMinutes } from "../utils/order-expiry";

export type OrderFormFields = {
  subMerchantId: string;
  terminalId: string;
  orderCode: string;
  amount: string;
  /** Rỗng = chưa chọn hoặc vừa bị xóa vì đổi Sub/Terminal; form điền lại theo cấu hình mới (`pickPaymentMethod`). */
  paymentMethod: string;
  expiryMinutes: string;
  productName: string;
  orderDescription: string;
  voucherCode: string;
  buyerPhone: string;
};

const SUB_REQUIRED = "Chọn Sub-merchant nhận tiền";
const METHOD_REQUIRED = "Chưa có phương thức thanh toán khả dụng cho đơn này";

export type OrderFormErrors = Partial<Record<keyof OrderFormFields, string>>;

/**
 * Chốt 18/12/2026: không chọn sẵn Sub (kể cả Sub mặc định), người dùng chọn Sub trước rồi mới điền phần còn lại.
 * Chốt 21/12/2026: không có "Ngân hàng nhận tiền"; merchant không chọn ngân hàng, BE gán theo phương thức.
 */
const BLANK: OrderFormFields = {
  subMerchantId: "",
  terminalId: "",
  orderCode: "",
  amount: "",
  paymentMethod: "",
  expiryMinutes: "0",
  productName: "",
  orderDescription: "",
  voucherCode: "",
  buyerPhone: "",
};

/**
 * Đổi Sub thì Terminal và phương thức thuộc Sub cũ không còn đúng; đổi Terminal thì phương thức theo Terminal mới.
 * Xóa chúng để form điền lại theo cấu hình của lựa chọn mới.
 */
function dependentsReset(field: keyof OrderFormFields): Partial<OrderFormFields> {
  if (field === "subMerchantId") return { terminalId: "", paymentMethod: "" };
  if (field === "terminalId") return { paymentMethod: "" };
  return {};
}

function toSchemaInput(values: OrderFormFields) {
  return {
    orderCode: values.orderCode,
    productName: values.productName,
    orderDescription: values.orderDescription,
    amount: values.amount,
    paymentMethod: values.paymentMethod || undefined,
    expiryMinutes: values.expiryMinutes,
    ...(values.subMerchantId ? { subMerchantId: values.subMerchantId } : {}),
    ...(values.terminalId ? { terminalId: values.terminalId } : {}),
    voucherCode: values.voucherCode,
    buyerPhone: values.buyerPhone,
  };
}

export function useOrderForm(onSubmit: (values: OrderFormData) => Promise<void>) {
  const [values, setValues] = useState<OrderFormFields>(BLANK);
  const [errors, setErrors] = useState<OrderFormErrors>({});

  const change = <K extends keyof OrderFormFields>(field: K, value: OrderFormFields[K]) => {
    setValues((current) => ({ ...current, [field]: value, ...dependentsReset(field) }));
    setErrors((current) => ({
      ...current,
      [field]: undefined,
      ...(field === "voucherCode" ? { buyerPhone: undefined } : {}),
    }));
  };

  const generateCode = () => change("orderCode", generateOrderCode());

  /**
   * @param shown phương thức đang hiển thị (lựa chọn của người dùng, hoặc giá trị form tự điền lại theo cấu hình hiệu
   *   lực khi người dùng chưa chọn) và quy tắc hạn của ngân hàng BE sẽ gán cho phương thức đó.
   */
  const submit = (event: FormEvent, shown: { paymentMethod: string; issuing: IssuingOption | undefined }) => {
    const { paymentMethod } = shown;
    event.preventDefault();
    // Mọi đơn cần biết Sub trước: Sub quyết định Terminal và phương thức nào dùng được.
    if (!values.subMerchantId) {
      setErrors({ subMerchantId: SUB_REQUIRED });
      return;
    }
    // Nút "Tạo đơn hàng" đã khóa khi chưa có phương thức, nhưng Enter trong ô nhập vẫn gửi form.
    if (!paymentMethod) {
      setErrors({ paymentMethod: METHOD_REQUIRED });
      return;
    }
    // Ngân hàng giữ hạn cố định (QR Vietcombank) thì không gửi hạn, để hạn chọn lúc trước không đi theo (chốt 21/12/2026).
    const expiryMinutes = submittedExpiryMinutes(shown.issuing, values.expiryMinutes);
    const parsed = orderFormSchema.safeParse(toSchemaInput({ ...values, paymentMethod, expiryMinutes }));
    if (!parsed.success) {
      const next: OrderFormErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !(field in next)) next[field as keyof OrderFormFields] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    void onSubmit(parsed.data);
  };

  return { values, errors, change, generateCode, submit };
}
