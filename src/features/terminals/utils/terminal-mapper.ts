import type { TerminalFormValues } from "../schemas";
import { cascadeLockLabel, directLockLabel, terminalStatusLabels, terminalTypeLabels } from "../constants/terminal.constants";
import type { TerminalRow } from "../types";

type LockState = Pick<TerminalRow, "status" | "lockSource">;

const optionalText = (value: string): string | undefined => value.trim() || undefined;

function terminalFields(values: TerminalFormValues) {
  return {
    name: values.name.trim(),
    terminalType: values.terminalType,
    // ONLINE không có địa chỉ/tỉnh: không gửi để BE lưu null.
    ...(values.terminalType !== "ONLINE"
      ? { address: values.address.trim(), ...(values.province ? { province: values.province } : {}) }
      : {}),
    contactPerson: optionalText(values.contactPerson),
    inheritContactPhone: values.inheritContactPhone,
    ...(values.inheritContactPhone ? {} : { contactPhone: values.contactPhone.trim() }),
    note: optionalText(values.note),
  };
}

export const toCreateTerminalRequest = (values: TerminalFormValues) => ({
  subMerchantId: values.subMerchantId,
  ...terminalFields(values),
});

export const toUpdateTerminalRequest = (values: TerminalFormValues, version: number) => ({
  ...terminalFields(values),
  version,
});

export const canLockTerminal = (node: LockState): boolean => node.status === "ACTIVE";

export const canUnlockTerminal = (node: LockState): boolean =>
  node.status === "INACTIVE" && node.lockSource === "DIRECT";

export const terminalTypeLabel = (type: TerminalRow["terminalType"]): string => terminalTypeLabels[type];

export function terminalStatusLabel(node: LockState): string {
  if (node.status === "INACTIVE") return node.lockSource === "CASCADE" ? cascadeLockLabel : directLockLabel;
  return terminalStatusLabels[node.status];
}
