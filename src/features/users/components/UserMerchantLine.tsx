import type { SessionMerchant } from "@/types/auth";
import type { MerchantUser } from "../schemas/user.schema";
import { merchantScopeLabel, merchantScopeNames } from "../utils/user-mapper";

/** The Merchant(s) the user manages, by name when the session knows them; nothing for a user without a Merchant. */
export function UserMerchantLine({ user, merchants }: { user: MerchantUser; merchants: SessionMerchant[] }) {
  if (user.merchantIds.length === 0) return null;
  const names = merchantScopeNames(user.merchantIds, merchants);
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      Merchant: <span className="font-medium text-foreground">{names ? names.join(", ") : merchantScopeLabel(user.merchantIds)}</span>
    </p>
  );
}
