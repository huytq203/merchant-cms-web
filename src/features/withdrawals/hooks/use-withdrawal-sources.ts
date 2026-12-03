import { useQuery } from "@tanstack/react-query";
import type { PocketWithdrawalView, WithdrawalMode, WithdrawalPocket } from "../schemas/withdrawal.schema";
import { withdrawalQueries } from "../withdrawal-queries";

type SourceInputs = { subMerchantId: string; mode: WithdrawalMode; pocket: WithdrawalPocket | null };

/**
 * Nguồn số liệu của bước 1: TK nhận đang gán cho Sub (SRS v2), số dư tổng (kèm các ngăn GĐ6) và số dư của ngăn đã chọn.
 * Số dư chỉ hỏi sau khi biết TK nhận, để BE tính phí theo đúng TK.
 */
export function useWithdrawalSources({ subMerchantId, mode, pocket }: SourceInputs) {
  const receivingAccount = useQuery(withdrawalQueries.receivingAccount(subMerchantId));
  const account = receivingAccount.data?.account ?? null;
  const accountId = account?.id;
  const accountSettled = !receivingAccount.isPending;
  const overview = useQuery(withdrawalQueries.balance(subMerchantId, accountId ?? "", accountSettled));
  const pockets = (overview.data?.pockets ?? {}) as Partial<Record<WithdrawalPocket, PocketWithdrawalView>>;
  const hasPockets = Object.keys(pockets).length > 0;
  // BE cũ không tách ngăn thì chỉ có "Rút theo số tiền" toàn bộ khả dụng.
  const isCutoffMode = hasPockets && mode === "BY_CUTOFF_DATE";
  const pocketBalance = useQuery({
    ...withdrawalQueries.balance(subMerchantId, accountId ?? "", accountSettled, pocket ?? undefined),
    enabled: subMerchantId !== "" && accountSettled && hasPockets && !isCutoffMode && pocket !== null,
  });
  const balance = hasPockets && pocket ? pocketBalance : overview;
  const pocketAvailableAmount = pocket ? (pockets[pocket]?.withdrawableAmount ?? balance.data?.readyAmount ?? 0) : 0;

  return {
    receivingAccount, account, accountId, overview, pockets, hasPockets, isCutoffMode, pocketBalance, balance,
    pocketAvailableAmount, isAutomatic: Boolean(overview.data?.automaticSettlement),
  };
}

export type WithdrawalSources = ReturnType<typeof useWithdrawalSources>;
