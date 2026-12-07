import type { ColumnDef } from "@tanstack/react-table";
import { createIndexColumn } from "@/components/page/IndexColumn";
import { formatAmount } from "@/lib/utils/helper";
import {
  LEDGER_BUCKET_LABELS,
  LEDGER_DIRECTION_LABELS,
  LEDGER_POCKET_LABELS,
  LEDGER_TYPE_LABELS,
} from "../constants/ledger-transaction.constants";
import type { LedgerTransaction, LedgerPocket, LedgerType } from "../schemas/ledger-transaction.schema";

const META = "text-xs text-muted-foreground";

/** Giờ Việt Nam kể cả khi trình duyệt đặt múi khác: mốc ghi sổ là Instant. */
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
  timeZone: "Asia/Ho_Chi_Minh",
});

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : timeFormat.format(date);
}

function OwnerCell({ row }: { row: LedgerTransaction }) {
  const isEscrow = row.ownerType === "MASTER_ESCROW";
  const meta = [isEscrow ? row.merchantCode : row.subMerchantCode, row.merchantName].filter(Boolean).join(" · ");
  return (
    <div className="min-w-0">
      <p className="font-medium">{isEscrow ? "Ký quỹ Master" : (row.subMerchantName ?? "—")}</p>
      {meta ? <p className={META}>{meta}</p> : null}
    </div>
  );
}

/** + tiền vào, − tiền ra; chuyển ngăn không dấu vì tổng số dư không đổi. */
function AmountCell({ row }: { row: LedgerTransaction }) {
  const sign = row.direction === "CREDIT" ? "+" : row.direction === "DEBIT" ? "−" : "";
  return (
    <div className="text-right">
      <span className="font-mono tabular-nums">{sign}{formatAmount(row.amount)}</span>
      <p className={META}>{LEDGER_DIRECTION_LABELS[row.direction]}</p>
    </div>
  );
}

function BucketsCell({ row }: { row: LedgerTransaction }) {
  const entries = Object.entries(row.buckets ?? {}).filter(([, delta]) => delta !== 0);
  const pockets = (row.pockets ?? []).map((pocket) => LEDGER_POCKET_LABELS[pocket as LedgerPocket] ?? pocket);
  return (
    <div className="min-w-0 space-y-0.5 text-xs">
      {entries.map(([bucket, delta]) => (
        <p key={bucket} className="flex justify-between gap-3 whitespace-nowrap">
          <span className="text-muted-foreground">{LEDGER_BUCKET_LABELS[bucket] ?? bucket}</span>
          <span className="font-mono tabular-nums">{delta > 0 ? "+" : "−"}{formatAmount(Math.abs(delta))}</span>
        </p>
      ))}
      {pockets.length > 0 ? <p className="text-muted-foreground">{pockets.join(", ")}</p> : null}
    </div>
  );
}

/** 7 cột, chỉ đọc: #, thời gian, điểm bán, giao dịch, mã tham chiếu, số tiền, biến động từng ngăn. */
export function getLedgerTransactionColumns(page: number, pageSize: number): ColumnDef<LedgerTransaction>[] {
  return [
    createIndexColumn<LedgerTransaction>({ page, pageSize }),
    {
      id: "occurredAt",
      header: "Thời gian",
      cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{formatTime(row.original.occurredAt)}</span>,
    },
    { id: "owner", header: "Điểm bán", cell: ({ row }) => <OwnerCell row={row.original} /> },
    {
      id: "type",
      header: "Giao dịch",
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="font-medium">{row.original.label ?? "—"}</p>
          <p className={META}>{LEDGER_TYPE_LABELS[row.original.type as LedgerType] ?? row.original.type}</p>
        </div>
      ),
    },
    {
      id: "reference",
      header: "Mã tham chiếu",
      cell: ({ row }) => (
        <div className="min-w-0">
          <span className="font-mono">{row.original.referenceCode ?? "—"}</span>
          {row.original.orderCode ? <p className={META}>Đơn {row.original.orderCode}</p> : null}
        </div>
      ),
    },
    { id: "amount", header: "Số tiền", meta: { align: "right" }, cell: ({ row }) => <AmountCell row={row.original} /> },
    { id: "buckets", header: "Biến động số dư", cell: ({ row }) => <BucketsCell row={row.original} /> },
  ];
}
