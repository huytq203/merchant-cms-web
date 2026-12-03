"use client";

import type { ReactNode } from "react";
import { Notice } from "@/components/page/Notice";
import { Button } from "@/components/ui/button/Button";
import { Checkbox } from "@/components/ui/checkbox/Checkbox";
import { bankDisplayName } from "@/features/bank-accounts/utils/bank-mapper";
import { formatAmount } from "@/lib/utils/helper";
import { EMPTY_VALUE, WITHDRAWAL_MODE_LABELS } from "../constants/Withdrawal.constants";
import type { WithdrawalCreateFlow } from "../hooks/use-withdrawal-create-flow";
import { zeroNetExplanation } from "../utils/withdrawal-limits";
import { pocketSourceLabel } from "../utils/withdrawal-mapper";
import { CutoffOrderCard, SkippedPocketsNotice } from "./WithdrawalCutoffPreviewPanel";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

/**
 * Bước 2: xem lại toàn bộ số liệu trước khi phát OTP.
 * - Thứ tự C2: Số tiền rút (G) → Phí rút (F tính trên G) → Cấn trừ ký quỹ (Q) → Thực nhận (B).
 * - Chế độ "Rút đến ngày": liệt kê 1–2 lệnh tách nguồn và xác nhận 1 OTP tạo đồng thời.
 * - Khi thực nhận = 0: bắt buộc tick checkbox xác nhận riêng trước khi gửi OTP.
 */
export function WithdrawalNewStep2({ flow }: { flow: WithdrawalCreateFlow }) {
  const {
    values, account: selectedBank, statement, cutoffStatement,
    otpFailure, isRequestingCode, zeroNetRequired, zeroNetAccepted,
  } = flow;
  const bankText = selectedBank
    ? `${bankDisplayName(selectedBank.bankCode)} ${selectedBank.accountNumberMasked}`
    : EMPTY_VALUE;

  if (!statement && !cutoffStatement) return null;

  const zeroNetMessage = statement
    ? zeroNetExplanation(statement)
    : "Có lệnh có số tiền thực nhận bằng 0: toàn bộ khoản rút bị trừ phí hoặc cấn trừ ký quỹ, bạn sẽ không nhận được tiền về tài khoản cho lệnh đó.";

  return (
    <div className="mt-2 space-y-4">
      {cutoffStatement ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-secondary px-4 py-3">
            <p className="text-sm text-muted-foreground">
              {WITHDRAWAL_MODE_LABELS.BY_CUTOFF_DATE} ({cutoffStatement.cutoffDate}) · {cutoffStatement.totalOrderCount} lệnh
            </p>
            <p className="font-mono text-2xl font-bold tabular-nums text-brand-ink">
              {formatAmount(cutoffStatement.totalGrossAmount)}
            </p>
            <p className="text-sm text-muted-foreground">
              {cutoffStatement.orders.length > 1
                ? "Hệ thống tách 2 lệnh theo nguồn (cấn trừ ký quỹ nối tiếp) và xác thực bằng 1 mã OTP."
                : "Xác thực bằng 1 mã OTP để tạo lệnh rút đến ngày đã chọn."}
            </p>
          </div>
          <div className="space-y-2">
            {cutoffStatement.orders.map((order, index) => (
              <CutoffOrderCard key={order.pocket ?? index} order={order} index={index} />
            ))}
          </div>
          <SkippedPocketsNotice skipped={cutoffStatement.skippedPockets} />
        </div>
      ) : statement ? (
        <div className="rounded-xl border border-border bg-secondary px-4 py-3">
          <p className="text-sm text-muted-foreground">Số tiền rút</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-brand-ink">{formatAmount(statement.readyAmount)}</p>
          {/* Thứ tự C2: phí F tính trên G trước, sau đó cấn trừ ký quỹ Q = min(H, G − F), cuối cùng thực nhận B. */}
          <p className="text-sm text-muted-foreground">
            Thực nhận <b>{formatAmount(statement.netReceived)}</b> sau phí rút {formatAmount(statement.fee)} và cấn trừ ký quỹ {formatAmount(statement.setoff)}.
          </p>
        </div>
      ) : null}

      <dl>
        {statement?.withdrawalMode ? <Row label="Hình thức rút">{WITHDRAWAL_MODE_LABELS[statement.withdrawalMode]}</Row> : null}
        {statement?.pocket ? <Row label="Nguồn tiền">{pocketSourceLabel(statement.pocket)}</Row> : null}
        <Row label="Tài khoản nhận">{bankText}</Row>
        <Row label="Chủ tài khoản">{selectedBank?.accountName ?? EMPTY_VALUE}</Row>
        <Row label="Ghi chú">{values.reason.trim() || EMPTY_VALUE}</Row>
      </dl>

      {zeroNetRequired ? (
        <Notice tone="warning">
          <p>{zeroNetMessage}</p>
          <div className="mt-2">
            <Checkbox
              label="Tôi hiểu và vẫn muốn gửi yêu cầu"
              checked={zeroNetAccepted}
              onCheckedChange={(checked) => flow.acceptZeroNet(checked === true)}
            />
          </div>
        </Notice>
      ) : null}

      {statement?.pocket ? (
        <p className="text-sm text-muted-foreground">Cấn trừ ký quỹ tính lại khi tạo lệnh, theo số ký quỹ còn thiếu lúc đó.</p>
      ) : null}
      <Notice tone="info">
        Yêu cầu ở trạng thái <b>Chờ duyệt</b> cho đến khi người có thẩm quyền của Flexpay duyệt. Bạn theo dõi trạng thái trong danh sách.
      </Notice>
      {otpFailure ? <Notice tone="danger">{otpFailure}</Notice> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={flow.back} disabled={isRequestingCode}>
          Quay lại
        </Button>
        <Button
          type="button"
          variant="solid"
          isLoading={isRequestingCode}
          disabled={zeroNetRequired && !zeroNetAccepted}
          onClick={() => void flow.sendCode()}
        >
          Tiếp tục
        </Button>
      </div>
    </div>
  );
}
