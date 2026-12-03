import { useState } from "react";
import type { WithdrawalMode, WithdrawalPocket } from "../schemas/withdrawal.schema";
import {
  todayIsoDate,
  type WithdrawalFormErrors,
  type WithdrawalFormFields,
  type WithdrawalSubChoice,
} from "./use-withdrawal-create-helpers";

/**
 * Giá trị người dùng nhập ở bước 1: Sub, ghi chú, hình thức rút, ngày chốt, nguồn tiền và số tiền tùy chọn.
 * Chỉ giữ state; quy tắc reset khi đổi lựa chọn nằm ở `useWithdrawalFormActions`.
 */
export function useWithdrawalFormInputs(subChoices: readonly WithdrawalSubChoice[]) {
  // Người dùng chỉ được gán 1 Sub thì chọn sẵn Sub đó.
  const [values, setValues] = useState<WithdrawalFormFields>(() => ({
    subMerchantId: subChoices.length === 1 ? (subChoices[0]?.id ?? "") : "",
    reason: "",
  }));
  const [errors, setErrors] = useState<WithdrawalFormErrors>({});
  const [mode, setMode] = useState<WithdrawalMode>("BY_AMOUNT");
  const [cutoffDate, setCutoffDate] = useState<string>(() => todayIsoDate());
  const [pocket, setPocket] = useState<WithdrawalPocket | null>(null);
  // null = rút toàn bộ khả dụng của ngăn đang chọn (dùng số liệu pocketBalance); khác null = người dùng đang nhập số tiền tùy chọn.
  const [customAmountInput, setCustomAmountInput] = useState<string | null>(null);

  return {
    values, setValues, errors, setErrors, mode, setMode, cutoffDate, setCutoffDate,
    pocket, setPocket, customAmountInput, setCustomAmountInput,
  };
}

export type WithdrawalFormInputs = ReturnType<typeof useWithdrawalFormInputs>;
