import { format } from 'date-fns';

export function formatAmount(amount: number) {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' vnđ';
}

/** `+1.330.200 vnđ` / `−2.000.000 vnđ` with a real minus sign (U+2212); zero carries no sign. */
export function formatSignedAmount(amount: number): string {
  if (amount > 0) return `+${formatAmount(amount)}`;
  if (amount < 0) return `−${formatAmount(-amount)}`;
  return formatAmount(0);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), 'dd/MM/yyyy HH:mm:ss');
  } catch {
    return dateStr;
  }
}

export function maskPhone(phone: string) {
  if (phone.length <= 6) return phone;
  return phone.slice(0, 3) + '****' + phone.slice(-3);
}
