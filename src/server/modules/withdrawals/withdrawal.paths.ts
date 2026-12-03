// Merchant Portal endpoints (`/api/v1/merchant/withdrawal-requests`): scoped by the session, list/detail/create only.
// BE list takes pagination, transactionCode, status (several, comma separated), subMerchantIds (comma separated), createdFrom and createdTo; the account number in responses is already masked by BE.
// Create takes { bankAccountId, amount, idempotencyKey, sensitiveOtp, reason?, confirmZeroNet? }: BE reads merchant, bank and holder from the stored account and checks the scope.
// Per Sub only: balance needs `subMerchantId`, `amount` must equal the balance `readyAmount`, and a Master account is refused.
const MERCHANT = "/api/v1/merchant/withdrawal-requests";

export const withdrawalPaths = {
  list: MERCHANT,
  detail: (id: string) => `${MERCHANT}/${encodeURIComponent(id)}`,
  create: MERCHANT,
  balance: `${MERCHANT}/balance`,
  otpChallenge: `${MERCHANT}/otp-challenge`,
  // C1 + C2: xem trước 1 lệnh, xem trước rút đến ngày tách 0-2 nguồn, OTP và tạo atomic 1-2 lệnh.
  preview: `${MERCHANT}/preview`,
  cutoffPreview: `${MERCHANT}/cutoff-preview`,
  cutoffOtpChallenge: `${MERCHANT}/cutoff-otp-challenge`,
  createByCutoffDate: `${MERCHANT}/by-cutoff-date`,
} as const;
