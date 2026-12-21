"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button/Button";
import { DialogBody, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog/Dialog";
import { Notice } from "@/components/page/Notice";
import { Select } from "@/components/ui/select/Select";
import { useSubMerchantOptions } from "@/features/sub-merchants/hooks/use-sub-merchant-options";
import { useDuplicateOrder } from "../hooks/use-duplicate-order";
import { useNow } from "../hooks/use-now";
import { useOrderExpiry } from "../hooks/use-order-expiry";
import { useOrderForm } from "../hooks/use-order-form";
import { useOrderPaymentMethods } from "../hooks/use-order-payment-methods";
import { useTerminalOptions } from "../hooks/use-terminal-options";
import type { OrderFormData } from "../schemas/order.schema";
import { parseExpiredAt } from "../utils/order-mapper";
import { systemIssuingOption } from "../utils/order-issuing";
import { pickPaymentMethod } from "../utils/order-payment-methods";
import { OrderDetailFields } from "./OrderDetailFields";
import { OrderPaymentMethodField } from "./OrderPaymentMethodField";
import { OrderPreview } from "./OrderPreview";
import { SubRequiredFieldset } from "./SubRequiredFieldset";

type Props = {
  onCancel: () => void;
  onSubmit: (values: OrderFormData) => Promise<void>;
  isSubmitting: boolean;
  error?: string;
  serverErrors: Record<string, string>;
};

export function OrderFormBody({ onCancel, onSubmit, isSubmitting, error, serverErrors }: Props) {
  const subMerchants = useSubMerchantOptions();
  const subs = subMerchants.data ?? [];
  const form = useOrderForm(onSubmit);
  const now = useNow(true);
  const [checkedCode, setCheckedCode] = useState("");
  const { order: duplicate, checkFailed: duplicateCheckFailed } = useDuplicateOrder(checkedCode);
  // Chốt 18/12/2026: không chọn sẵn Sub; chưa chọn Sub thì mọi trường còn lại khóa (SubRequiredFieldset).
  const subMerchantId = form.values.subMerchantId;
  const locked = !subMerchantId;
  // Terminals are listed only for this Sub, so a Terminal can never be picked before its Sub is known.
  const terminals = useTerminalOptions(subMerchantId);
  const terminalOptions = terminals.data ?? [];
  // Lỗi tải Terminal không được hiện như "không có Terminal": phương thức của đơn có thể phụ thuộc Terminal.
  const terminalHint = locked
    ? undefined
    : terminals.isPending
      ? "Đang tải danh sách Terminal..."
      : terminalOptions.length === 0 && !terminals.isError
        ? "Chưa có Terminal đang hoạt động."
        : undefined;
  // Phương thức theo cấu hình hiệu lực Terminal → Sub → Master; đổi Sub/Terminal thì giá trị bị xóa và điền lại ở đây.
  const methods = useOrderPaymentMethods(subMerchantId, form.values.terminalId);
  const paymentMethod = pickPaymentMethod(form.values.paymentMethod, methods.options);
  // Chốt 21/12/2026: merchant không chọn ngân hàng nhận tiền; hạn hiển thị theo ngân hàng BE sẽ gán cho phương thức.
  const issuing = systemIssuingOption(methods.issuing, paymentMethod);
  const canSubmit = !locked && paymentMethod !== "" && !terminals.isError;
  const errors: Record<string, string | undefined> = { ...serverErrors, ...form.errors };
  const amount = Number(form.values.amount);
  const expiry = useOrderExpiry(issuing, form.values.expiryMinutes, now);

  return (
    <form
      onSubmit={(event) => {
        // Nút đã khóa khi Terminal lỗi, nhưng Enter trong ô nhập vẫn gửi form: phương thức có thể thuộc cấu hình Terminal.
        if (terminals.isError) {
          event.preventDefault();
          return;
        }
        form.submit(event, { paymentMethod, issuing });
      }}
      className="flex min-h-0 flex-1 flex-col gap-4"
    >
      <DialogHeader className="mb-0">
        <DialogTitle>Tạo đơn hàng thanh toán</DialogTitle>
        <p className="text-sm text-muted-foreground">Tạo xong, hệ thống sinh mã QR để khách thanh toán.</p>
      </DialogHeader>
      <DialogBody className="-mx-1 space-y-4 px-1 pb-1">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Select
            label="Sub-merchant nhận tiền"
            value={subMerchantId}
            onChange={(value) => form.change("subMerchantId", value)}
            options={subs.map((sub) => ({
              value: sub.id,
              label: `${sub.code} — ${sub.name}${sub.isDefault ? " (mặc định)" : ""}`,
            }))}
            placeholder="Chọn Sub-merchant"
            clearable={false}
            description={
              subMerchants.isSuccess && subs.length === 0 ? "Chưa có Sub-merchant nào trong phạm vi của bạn." : undefined
            }
            error={errors.subMerchantId ?? (subMerchants.isError ? "Không tải được danh sách Sub-merchant." : undefined)}
          />
        </div>
        <SubRequiredFieldset locked={locked} label="Thông tin đơn hàng">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Select
              label="Terminal"
              value={form.values.terminalId}
              onChange={(value) => form.change("terminalId", value)}
              options={terminalOptions}
              placeholder="Không gắn Terminal"
              disabled={terminalOptions.length === 0}
              description={terminalHint}
              error={errors.terminalId ?? (terminals.isError ? "Không tải được danh sách Terminal, vui lòng thử lại." : undefined)}
            />
            <OrderPaymentMethodField
              methods={methods}
              value={paymentMethod}
              onChange={(value) => form.change("paymentMethod", value)}
              error={errors.paymentMethod ?? methods.loadError}
            />
            <OrderDetailFields form={form} errors={errors} onOrderCodeBlur={setCheckedCode} expiry={expiry} />
          </div>
          {methods.blockedReason ? <Notice tone="warning">{methods.blockedReason}</Notice> : null}
          {/* Mã đã có đơn chưa thanh toán: gửi lại đúng thông tin thì BE trả lại chính đơn đó nên hạn là hạn của đơn cũ. */}
          <OrderPreview amount={amount} expiresAt={duplicate ? parseExpiredAt(duplicate.expiredAt) : expiry.expiresAt} />
          {duplicateCheckFailed ? (
            <Notice tone="warning">
              Không kiểm tra được mã đơn trùng. Nếu mã này đã có đơn chưa thanh toán, hạn thanh toán có thể khác hiển thị.
            </Notice>
          ) : null}
          {duplicate ? (
            <Notice tone="warning">
              <b>Mã này đã có.</b> Đơn {duplicate.orderCode} chưa thanh toán: gửi lại đúng thông tin sẽ mở lại chính đơn
              đó với mã thanh toán và hạn cũ; khác thông tin thì không tạo được, hãy dùng mã đơn khác.
            </Notice>
          ) : null}
        </SubRequiredFieldset>
      </DialogBody>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <DialogFooter className="items-center border-t border-border pt-4">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" variant="solid" isLoading={isSubmitting} disabled={!canSubmit}>
          Tạo đơn hàng
        </Button>
      </DialogFooter>
    </form>
  );
}
