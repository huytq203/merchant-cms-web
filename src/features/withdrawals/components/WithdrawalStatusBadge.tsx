import { StatusBadge } from "@/components/page/StatusBadge";
import { withdrawalStatusDisplay } from "../constants/Withdrawal.constants";
import type { WithdrawalStatus } from "../types/types";

/** The exact BE status as the label (or "Đã duyệt - chờ chi" for a manual payout in waiting); its stage gives the colour. */
export function WithdrawalStatusBadge({
  status,
  awaitingManualPayout,
}: {
  status: WithdrawalStatus;
  awaitingManualPayout?: boolean;
}) {
  const { label, tone } = withdrawalStatusDisplay(status, awaitingManualPayout);
  return <StatusBadge label={label} tone={tone} />;
}
