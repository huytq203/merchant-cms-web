"use client";

import { Wand2 } from "lucide-react";
import { Input } from "@/components/ui/input/Input";
import { Select } from "@/components/ui/select/Select";
import type { useOrderExpiry } from "../hooks/use-order-expiry";
import type { useOrderForm } from "../hooks/use-order-form";

type Props = {
  form: ReturnType<typeof useOrderForm>;
  errors: Record<string, string | undefined>;
  /** Mã đơn vừa rời ô nhập, để kiểm trùng với đơn chưa thanh toán. */
  onOrderCodeBlur: (orderCode: string) => void;
  expiry: ReturnType<typeof useOrderExpiry>;
};

const groupDigits = (digits: string) => (digits ? new Intl.NumberFormat("vi-VN").format(Number(digits)) : "");

/** Các trường nội dung của đơn (mã, số tiền, hạn, nội dung), tách khỏi phần chọn Sub/Terminal/phương thức. */
export function OrderDetailFields({ form, errors, onOrderCodeBlur, expiry }: Props) {
  return (
    <>
      <Input
        label="Mã đơn hàng"
        placeholder="Ví dụ: DH0001"
        required
        maxLength={100}
        value={form.values.orderCode}
        onChange={(event) => form.change("orderCode", event.target.value)}
        onBlur={(event) => onOrderCodeBlur(event.target.value)}
        endIcon={
          <button
            type="button"
            onClick={form.generateCode}
            aria-label="Tạo mã đơn tự động"
            title="Tạo mã đơn tự động"
            className="rounded-sm p-1 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Wand2 size={16} aria-hidden="true" />
          </button>
        }
        error={errors.orderCode}
      />
      <Input
        label="Số tiền (VND)"
        placeholder="Ví dụ: 1.500.000"
        required
        inputMode="numeric"
        value={groupDigits(form.values.amount)}
        onChange={(event) => form.change("amount", event.target.value.replace(/\D/g, ""))}
        error={errors.amount}
      />
      {expiry.fixedText ? (
        // Ngân hàng giữ hạn cố định (QR Vietcombank): hiện hạn thật thay cho ô chọn (chốt 21/12/2026).
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Hết hạn sau</p>
          <p className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
            {expiry.fixedText}
          </p>
        </div>
      ) : (
        <Select
          label="Hết hạn sau"
          placeholder="Chọn thời gian"
          value={form.values.expiryMinutes}
          onChange={(value) => form.change("expiryMinutes", value)}
          options={expiry.options}
          clearable={false}
          error={errors.expiryMinutes}
        />
      )}
      <Input
        label="Hàng hóa / Sản phẩm"
        placeholder="Nhập tên hàng hóa hoặc sản phẩm"
        maxLength={255}
        required
        value={form.values.productName}
        onChange={(event) => form.change("productName", event.target.value)}
        error={errors.productName}
      />
      <Input
        label="Nội dung thanh toán"
        placeholder="Ví dụ: Thanh toán đơn hàng DH0001"
        maxLength={500}
        value={form.values.orderDescription}
        onChange={(event) => form.change("orderDescription", event.target.value)}
        error={errors.orderDescription}
      />
      <Input
        label="Mã giảm phí"
        placeholder="Ví dụ: GIAMPHI50"
        maxLength={50}
        value={form.values.voucherCode}
        onChange={(event) => form.change("voucherCode", event.target.value)}
        error={errors.voucherCode}
      />
      <Input
        label="SĐT người mua"
        placeholder="Ví dụ: 0912345678"
        inputMode="tel"
        maxLength={30}
        required={form.values.voucherCode.trim().length > 0}
        value={form.values.buyerPhone}
        onChange={(event) => form.change("buyerPhone", event.target.value)}
        description={form.values.voucherCode.trim() ? "Bắt buộc khi áp mã giảm phí" : "Cần nhập khi áp mã giảm phí"}
        error={errors.buyerPhone}
      />
    </>
  );
}
