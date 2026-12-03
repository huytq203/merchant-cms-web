"use client";

import { Button } from "@/components/ui/button/Button";
import { Input } from "@/components/ui/input/Input";
import { formatAmount } from "@/lib/utils/helper";

type Props = {
  /** Chuỗi người dùng đang gõ; null = đang rút toàn bộ khả dụng của nguồn đã chọn. */
  customAmountInput: string | null;
  availableAmount: number;
  error: string | null;
  onChange: (value: string) => void;
  onFillMax: () => void;
};

/**
 * C1 (SRS 5 FR-MER-WITHDRAW-03): ô nhập số tiền rút trong hình thức "Rút theo số tiền".
 * Mặc định điền tối đa khả dụng của nguồn đã chọn; người dùng có thể sửa xuống số nhỏ hơn hoặc bấm "Rút tối đa".
 */
export function WithdrawalAmountField({ customAmountInput, availableAmount, error, onChange, onFillMax }: Props) {
  const displayValue = customAmountInput ?? (availableAmount > 0 ? String(availableAmount) : "");
  const isAtMax = customAmountInput === null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label="Số tiền muốn rút (VND)"
            inputMode="numeric"
            placeholder="Nhập số tiền cần rút"
            value={displayValue}
            error={error ?? undefined}
            description={`Khả dụng tối đa của nguồn đã chọn: ${formatAmount(availableAmount)}`}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mb-6 shrink-0"
          disabled={isAtMax || availableAmount <= 0}
          onClick={onFillMax}
        >
          Rút tối đa
        </Button>
      </div>
    </div>
  );
}
