'use client';

import type { ReactNode } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { Notice } from '@/components/page/Notice';
import { StoredFileCard } from '@/features/kyb/components/StoredFileCard';
import { formatBusinessCategory } from '@/features/business-categories/utils';
import { PaymentMethodAvailabilityList } from '@/features/payment-methods/components/PaymentMethodAvailabilityList';
import type { PaymentMethodStatusItem } from '@/features/payment-methods/utils/payment-method-availability';
import { Badge as TagBadge, DetailItem, DetailList, DetailModal, DetailSection } from '@/components/modal/DetailModal';
import { Badge } from '@/components/ui/badge/Badge';
import { Button } from '@/components/ui/button/Button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog/Dialog';
import { Skeleton } from '@/components/ui/skeleton/Skeleton';
import { statusBadge } from '../columns/SubMerchantColumn';
import type { SubMerchantDetail } from '../types';
import { canLock, canUnlock } from '../utils/sub-merchant-mapper';

type Props = {
  detail: SubMerchantDetail | null;
  /** C14: danh sách PTTT hiệu lực kèm trạng thái khả dụng/ngừng của Sub-merchant. */
  paymentMethods?: readonly PaymentMethodStatusItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Omitted when the outlet cannot be edited, such as a closed one; the Sửa button then disappears. */
  onEdit?: () => void;
  onLock?: () => void;
  onUnlock?: () => void;
  /** Tải lại chi tiết khi liên kết xem hợp đồng (ký có hạn) đã hết hạn. */
  onRefreshLinks?: () => void;
};

const empty = <span className="text-muted-foreground">Chưa có</span>;

function formatDateTime(value: string | null | undefined): string | undefined {
  return value ? new Date(value).toLocaleString('vi-VN') : undefined;
}

function Contact({ field }: { field: SubMerchantDetail['phone'] }) {
  if (!field.value) return empty;
  return (
    <span className="flex flex-col">
      <span>{field.value}</span>
      {field.suspended ? <Badge variant="soft-warning">Tạm dừng</Badge> : null}
      {!field.suspended && field.inherited ? <span className="text-xs font-normal text-muted-foreground">Kế thừa từ Master</span> : null}
    </span>
  );
}

function LockAction({ detail, onLock, onUnlock }: Pick<Props, 'onLock' | 'onUnlock'> & { detail: SubMerchantDetail }) {
  if (canLock(detail) && onLock) {
    return <Button type="button" variant="outline" size="sm" leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />} onClick={onLock}>Khóa Sub-merchant</Button>;
  }
  if (canUnlock(detail) && onUnlock) {
    return <Button type="button" variant="outline" size="sm" leftIcon={<Unlock className="h-4 w-4" aria-hidden="true" />} onClick={onUnlock}>Mở khóa</Button>;
  }
  return null;
}

/** Hợp đồng riêng chỉ hiện với Sub thuộc diện phải có (Master ký riêng từng Sub) hoặc đã có file. */
function ContractSection({ detail, onRefreshLinks }: Pick<Props, 'onRefreshLinks'> & { detail: SubMerchantDetail }) {
  if (!detail.contractRequired && !detail.contractFile) return null;
  return (
    <DetailSection title="Hợp đồng riêng">
      {detail.contractFile ? (
        <StoredFileCard file={detail.contractFile} onRefreshLinks={onRefreshLinks} />
      ) : (
        <Notice tone="warning">Sub-merchant chưa có hợp đồng riêng</Notice>
      )}
    </DetailSection>
  );
}

function Sections({
  detail,
  paymentMethods,
  onLock,
  onUnlock,
  onRefreshLinks,
}: Pick<Props, 'paymentMethods' | 'onLock' | 'onUnlock' | 'onRefreshLinks'> & { detail: SubMerchantDetail }): ReactNode {
  return (
    <>
      <div className="flex flex-wrap gap-2 empty:hidden">
        <LockAction detail={detail} onLock={onLock} onUnlock={onUnlock} />
      </div>
      <DetailSection title="Thông tin chung">
        <DetailList>
          <DetailItem label="Lĩnh vực kinh doanh" wide>{formatBusinessCategory(detail.businessField, detail.mccCode) || empty}</DetailItem>
        </DetailList>
      </DetailSection>
      {paymentMethods !== undefined ? (
        <DetailSection title="Phương thức thanh toán">
          <PaymentMethodAvailabilityList items={paymentMethods} />
        </DetailSection>
      ) : null}
      <ContractSection detail={detail} onRefreshLinks={onRefreshLinks} />
      <DetailSection title="Thông tin pháp lý" aside="Lấy từ Master">
        <DetailList>
          <DetailItem label="Mã số thuế"><span className="tabular-nums">{detail.taxCode || empty}</span></DetailItem>
          <DetailItem label="Tên pháp lý">{detail.legalName || empty}</DetailItem>
          <DetailItem label="Người đại diện pháp luật" wide>{detail.legalRepresentativeName || empty}</DetailItem>
        </DetailList>
      </DetailSection>
      <DetailSection title="Liên hệ">
        <DetailList>
          <DetailItem label="Số điện thoại"><Contact field={detail.phone} /></DetailItem>
          <DetailItem label="Địa chỉ"><Contact field={detail.address} /></DetailItem>
        </DetailList>
      </DetailSection>
    </>
  );
}

type LoadingProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Title of the dialog the user asked for, kept while it loads so the click visibly did something. */
  title: string;
  /** The row name, already known from the list. */
  name?: string;
  error?: string;
  onRetry?: () => void;
};

/** Shown while the Sub-merchant detail loads (or failed to load) behind Xem or Sửa. */
export function SubMerchantLoadingModal({ open, onOpenChange, title, name, error, onRetry }: LoadingProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{name ? `${name} · ` : ''}{error ? 'Không tải được thông tin.' : 'Đang tải thông tin.'}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">{error}</p>
        ) : (
          <div role="status" aria-label="Đang tải Sub-merchant" className="mt-4 grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-full" />
              </div>
            ))}
          </div>
        )}
        {error && onRetry ? (
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Đóng</Button>
            <Button type="button" variant="solid" onClick={onRetry}>Thử lại</Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

const initialsOf = (name: string) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word.charAt(0)).join('') || '?';

export function SubMerchantDetailModal({ detail, paymentMethods, open, onOpenChange, onEdit, onLock, onUnlock, onRefreshLinks }: Props) {
  if (!detail) return null;

  return (
    <DetailModal
      open={open}
      onOpenChange={onOpenChange}
      header={{
        monogramInitials: initialsOf(detail.name),
        title: detail.name,
        code: detail.code,
        statusBadge: statusBadge(detail),
        secondaryBadge: detail.isDefault ? <TagBadge tone="info">Mặc định</TagBadge> : undefined,
      }}
      sections={<Sections detail={detail} paymentMethods={paymentMethods} onLock={onLock} onUnlock={onUnlock} onRefreshLinks={onRefreshLinks} />}
      createdAt={formatDateTime(detail.createdAt)}
      updatedAt={formatDateTime(detail.updatedAt)}
      editLabel="Sửa"
      onEdit={onEdit}
    />
  );
}
