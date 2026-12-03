import { describe, expect, it } from "vitest";
import type { WithdrawalBalance, WithdrawalCutoffPreview, WithdrawalPreview } from "../../schemas/withdrawal.schema";
import { AUTOMATIC_SETTLEMENT_BLOCKER } from "../../utils/withdrawal-limits";
import {
  resolveCutoffReview,
  resolveSingleReview,
  WITHDRAWAL_REVIEW_MESSAGES as M,
  zeroNetFiguresKey,
  type SingleReviewInput,
} from "../withdrawal-review-guards";

const balance = {
  readyAmount: 1_000_000, setoff: 0, fee: 5_500, netReceived: 994_500, zeroNet: false, escrowShortfallAfter: 0,
} as WithdrawalBalance;
const preview = {
  grossAmount: 500_000, feeAmount: 5_500, escrowSetoffAmount: 0, netPayoutAmount: 494_500,
  requiresZeroPayoutConfirmation: false, shortfallAfter: 0, pocket: "WALLET",
} as WithdrawalPreview;

const ready: SingleReviewInput = {
  needsPocket: false, hasAccount: true, blocker: null, amountError: null, isCustomAmountActive: false,
  isAmountSettling: false, preview: undefined, balance, pocket: "WALLET", hasPockets: true,
};

const messageOf = (outcome: { ok: boolean; message?: string }) => (outcome.ok ? null : outcome.message);

describe("resolveSingleReview", () => {
  it("báo đúng lý do bằng tiếng Việt thay vì im lặng", () => {
    expect(messageOf(resolveSingleReview({ ...ready, needsPocket: true }))).toBe(M.needsPocket);
    expect(messageOf(resolveSingleReview({ ...ready, hasAccount: false }))).toBe(M.noAccount);
    expect(messageOf(resolveSingleReview({ ...ready, blocker: "Đã hết số lần rút trong ngày" }))).toBe("Đã hết số lần rút trong ngày");
    expect(messageOf(resolveSingleReview({ ...ready, amountError: "Số tiền phải là số nguyên lớn hơn 0" })))
      .toBe("Số tiền phải là số nguyên lớn hơn 0");
    expect(messageOf(resolveSingleReview({ ...ready, balance: undefined }))).toBe(M.balanceNotReady);
    expect(messageOf(resolveSingleReview({ ...ready, balance: { ...balance, fee: null } as WithdrawalBalance }))).toBe(M.feeUnknown);
  });

  it("số tiền tùy chọn cần /preview đã tính cho đúng số vừa gõ", () => {
    const custom = { ...ready, isCustomAmountActive: true };
    expect(messageOf(resolveSingleReview(custom))).toBe(M.previewNotReady);
    expect(messageOf(resolveSingleReview({ ...custom, preview, isAmountSettling: true }))).toBe(M.previewNotReady);
    const outcome = resolveSingleReview({ ...custom, preview });
    expect(outcome).toMatchObject({ ok: true, value: { readyAmount: 500_000, netReceived: 494_500, withdrawalMode: "BY_AMOUNT" } });
  });

  it("rút toàn bộ khả dụng lấy số liệu từ /balance", () => {
    expect(resolveSingleReview(ready)).toMatchObject({ ok: true, value: { readyAmount: 1_000_000, pocket: "WALLET" } });
  });
});

describe("resolveCutoffReview", () => {
  const cutoff = { cutoffDate: "2026-12-03", orders: [preview] } as unknown as WithdrawalCutoffPreview;

  it("báo lý do khi chưa sang được bước xem lại", () => {
    expect(messageOf(resolveCutoffReview({ hasAccount: true, isAutomatic: true, preview: cutoff }))).toBe(AUTOMATIC_SETTLEMENT_BLOCKER);
    expect(messageOf(resolveCutoffReview({ hasAccount: false, isAutomatic: false, preview: cutoff }))).toBe(M.noAccount);
    expect(messageOf(resolveCutoffReview({ hasAccount: true, isAutomatic: false, preview: undefined }))).toBe(M.previewNotReady);
    expect(messageOf(resolveCutoffReview({ hasAccount: true, isAutomatic: false, preview: { ...cutoff, orders: [] } })))
      .toBe(M.cutoffEmpty);
    expect(resolveCutoffReview({ hasAccount: true, isAutomatic: false, preview: cutoff })).toMatchObject({ ok: true });
  });
});

describe("zeroNetFiguresKey", () => {
  // Tick "thực nhận = 0" gắn với khoá này: số liệu đổi thì khoá đổi, tick cũ không còn hiệu lực.
  it("đổi khi thực nhận hoặc số lệnh của bản xem trước đổi", () => {
    const single = { readyAmount: 100, setoff: 100, fee: 0, netReceived: 0, zeroNet: true, escrowShortfallAfter: 0, pocket: null };
    expect(zeroNetFiguresKey(single, null)).toBe(zeroNetFiguresKey({ ...single }, null));
    expect(zeroNetFiguresKey(single, null)).not.toBe(zeroNetFiguresKey({ ...single, netReceived: 5, setoff: 95 }, null));

    const cutoff = { cutoffDate: "2026-12-03", orders: [preview] } as unknown as WithdrawalCutoffPreview;
    const twoOrders = { ...cutoff, orders: [preview, { ...preview, pocket: "OTHER" }] } as WithdrawalCutoffPreview;
    const changedNet = { ...cutoff, orders: [{ ...preview, netPayoutAmount: 0 }] } as WithdrawalCutoffPreview;
    expect(zeroNetFiguresKey(null, cutoff)).not.toBe(zeroNetFiguresKey(null, twoOrders));
    expect(zeroNetFiguresKey(null, cutoff)).not.toBe(zeroNetFiguresKey(null, changedNet));
  });
});
