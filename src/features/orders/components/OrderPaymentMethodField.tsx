"use client";

import { Select } from "@/components/ui/select/Select";
import type { OrderPaymentMethods } from "../hooks/use-order-payment-methods";

type Props = {
  methods: OrderPaymentMethods;
  /** Phương thức đang hiển thị (đã điền lại theo cấu hình khi người dùng chưa chọn). */
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

/**
 * Chọn phương thức thanh toán của đơn. Danh sách chỉ gồm phương thức khả dụng theo cấu hình hiệu lực
 * Terminal → Sub → Master và tạo được đơn; dòng mô tả nói cấu hình đang lấy từ cấp nào.
 */
export function OrderPaymentMethodField({ methods, value, onChange, error }: Props) {
  return (
    <Select
      label="Phương thức thanh toán"
      placeholder={methods.isLoading ? "Đang tải phương thức..." : "Chọn phương thức"}
      value={value}
      onChange={onChange}
      options={methods.options}
      clearable={false}
      disabled={methods.options.length === 0}
      description={methods.description}
      error={error}
    />
  );
}
