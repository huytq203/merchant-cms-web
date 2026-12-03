"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs/Tabs";
import { WITHDRAWAL_MODE_LABELS } from "../constants/Withdrawal.constants";
import { withdrawalModeSchema, type WithdrawalMode } from "../schemas/withdrawal.schema";

type Props = { mode: WithdrawalMode; onChange: (next: WithdrawalMode) => void };

/** C1: chọn hình thức rút "Rút theo số tiền" (1 nguồn) hoặc "Rút đến ngày" (tách 1–2 nguồn). */
export function WithdrawalModeTabs({ mode, onChange }: Props) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">Hình thức rút tiền</p>
      <Tabs
        value={mode}
        onValueChange={(next) => {
          // Tabs trả chuỗi tự do: chỉ nhận đúng giá trị enum của BE.
          const parsed = withdrawalModeSchema.safeParse(next);
          if (parsed.success) onChange(parsed.data);
        }}
      >
        <TabsList aria-label="Hình thức rút tiền">
          <TabsTrigger value="BY_AMOUNT">{WITHDRAWAL_MODE_LABELS.BY_AMOUNT}</TabsTrigger>
          <TabsTrigger value="BY_CUTOFF_DATE">{WITHDRAWAL_MODE_LABELS.BY_CUTOFF_DATE}</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}
