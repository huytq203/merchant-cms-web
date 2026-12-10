import type { MerchantFormValues, MerchantProfile, MerchantStagingIds } from "../types";

export function canEditMerchant(merchant: Pick<MerchantProfile, "status">) {
  return merchant.status === "DRAFT" || merchant.status === "REJECTED";
}

export function merchantToFormValues(merchant: MerchantProfile): MerchantFormValues {
  return {
    mccCode: merchant.mccCode ?? "",
    name: merchant.name ?? "",
    websiteUrl: merchant.websiteUrl ?? "",
    supportContact: merchant.supportContact ?? "",
    productDescription: merchant.productDescription ?? "",
    contractSignedWithSub: merchant.contractSignedWithSub ?? false,
  };
}

/** Body of `PUT /merchants/{id}`: blank text is dropped and `adminPassword` is never sent. Includes QT-11 `version`. */
export function toMerchantUpdate(values: MerchantFormValues, stagingIds: MerchantStagingIds, version?: number) {
  const merged = { ...values, ...stagingIds, ...(version !== undefined ? { version } : {}) };
  return Object.fromEntries(
    Object.entries(merged).filter(([, value]) => value !== "" && value !== undefined),
  );
}

/** The two conditions the ĐVCNTT form can verify from the wallet embedded in the merchant. */
export function registrationConditions(merchant: MerchantProfile) {
  const wallet = merchant.enterpriseWallet;
  return {
    kybVerified: wallet?.verificationStatus === "VERIFIED",
    // TK chỉ tự xác minh khi có lệnh rút đầu tiên thành công, mà chưa là ĐVCNTT thì chưa rút được:
    // TK đang chờ xác minh cũng đủ để mở form, nếu không merchant bị kẹt vòng lặp.
    bankLinked: wallet?.bankLinkStatus === "BANK_LINKED" || wallet?.bankLinkStatus === "BANK_PENDING_VERIFICATION",
  };
}

export function businessTypeLabel(type: string | null | undefined): string {
  if (type === "ENTERPRISE") return "Doanh nghiệp";
  if (type === "HOUSEHOLD") return "Hộ kinh doanh";
  return "";
}
