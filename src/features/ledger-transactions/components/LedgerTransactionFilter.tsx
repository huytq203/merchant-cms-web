"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import type { DateRange } from "react-day-picker";
import { FilterCard } from "@/components/page/FilterCard";
import { DatePicker } from "@/components/ui/datepicker/DatePicker";
import { Input } from "@/components/ui/input/Input";
import { Select } from "@/components/ui/select/Select";
import { SubMerchantMultiFilter } from "@/features/sub-merchants/components/SubMerchantMultiFilter";
import {
  LEDGER_DIRECTION_LABELS,
  LEDGER_KEYWORD_MAX,
  LEDGER_POCKET_LABELS,
  LEDGER_TYPE_LABELS,
  toOptions,
} from "../constants/ledger-transaction.constants";
import {
  ledgerDirectionSchema,
  ledgerPocketSchema,
  ledgerTypeSchema,
  type LedgerFilterValues,
} from "../schemas/ledger-transaction.schema";
import { defaultLedgerRange, validateLedgerFilter } from "../utils/ledger-filter";

type Props = { initial: LedgerFilterValues; onSearch: (values: LedgerFilterValues) => void };

const toDay = (value: Date | undefined) => (value ? format(value, "yyyy-MM-dd") : "");
/** Ô số tiền chỉ nhận chữ số; trống = không đặt cận. */
const toAmount = (text: string) => {
  const digits = text.replace(/\D/g, "");
  return digits === "" ? undefined : Number(digits);
};

/**
 * Bộ lọc tab Giao dịch merchant (Portal): phạm vi luôn là Master/Sub của phiên; ô Sub chỉ liệt kê Sub phiên được gán.
 */
export function LedgerTransactionFilter({ initial, onSearch }: Props) {
  const [fromDate, setFromDate] = useState(initial.fromDate);
  const [toDate, setToDate] = useState(initial.toDate);
  const [subMerchantIds, setSubMerchantIds] = useState<string[]>(initial.subMerchantIds ?? []);
  const [type, setType] = useState<string>(initial.type ?? "");
  const [direction, setDirection] = useState<string>(initial.direction ?? "");
  const [pocket, setPocket] = useState<string>(initial.pocket ?? "");
  const [keyword, setKeyword] = useState(initial.keyword ?? "");
  const [minAmount, setMinAmount] = useState(initial.minAmount?.toString() ?? "");
  const [maxAmount, setMaxAmount] = useState(initial.maxAmount?.toString() ?? "");
  const [error, setError] = useState<string>();

  const submit = () => {
    const parsedType = ledgerTypeSchema.safeParse(type);
    const parsedDirection = ledgerDirectionSchema.safeParse(direction);
    const parsedPocket = ledgerPocketSchema.safeParse(pocket);
    const values: LedgerFilterValues = {
      fromDate,
      toDate,
      ...(subMerchantIds.length > 0 ? { subMerchantIds } : {}),
      ...(parsedType.success ? { type: parsedType.data } : {}),
      ...(parsedDirection.success ? { direction: parsedDirection.data } : {}),
      ...(parsedPocket.success ? { pocket: parsedPocket.data } : {}),
      ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
      minAmount: toAmount(minAmount),
      maxAmount: toAmount(maxAmount),
    };
    const invalid = validateLedgerFilter(values);
    setError(invalid);
    if (!invalid) onSearch(values);
  };
  const clear = () => {
    const range = defaultLedgerRange();
    setFromDate(range.fromDate);
    setToDate(range.toDate);
    setSubMerchantIds([]);
    setType("");
    setDirection("");
    setPocket("");
    setKeyword("");
    setMinAmount("");
    setMaxAmount("");
    setError(undefined);
    onSearch(range);
  };

  return (
    <div className="space-y-2">
      <FilterCard fieldCount={8} onSubmit={submit} onClear={clear}>
        <DatePicker
          mode="range"
          label="Thời gian"
          value={fromDate ? { from: parseISO(fromDate), to: toDate ? parseISO(toDate) : undefined } : undefined}
          onChange={(value) => {
            const range = value && !(value instanceof Date) ? (value as DateRange) : undefined;
            setFromDate(toDay(range?.from));
            setToDate(toDay(range?.to));
          }}
          placeholder="Từ ngày, đến ngày"
        />
        <SubMerchantMultiFilter value={subMerchantIds} onChange={setSubMerchantIds} />
        <Input
          label="Mã tham chiếu"
          placeholder="Mã đơn, mã GD, mã lệnh rút/hoàn…"
          value={keyword}
          maxLength={LEDGER_KEYWORD_MAX}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <Select label="Loại giao dịch" value={type} onChange={setType} options={toOptions(LEDGER_TYPE_LABELS)} placeholder="Tất cả loại" />
        <Select label="Chiều tiền" value={direction} onChange={setDirection} options={toOptions(LEDGER_DIRECTION_LABELS)} placeholder="Tất cả" />
        <Select label="Nguồn tiền" value={pocket} onChange={setPocket} options={toOptions(LEDGER_POCKET_LABELS)} placeholder="Tất cả nguồn" />
        <Input label="Số tiền từ" inputMode="numeric" placeholder="VND" value={minAmount} onChange={(event) => setMinAmount(event.target.value)} />
        <Input label="Số tiền đến" inputMode="numeric" placeholder="VND" value={maxAmount} onChange={(event) => setMaxAmount(event.target.value)} />
      </FilterCard>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
