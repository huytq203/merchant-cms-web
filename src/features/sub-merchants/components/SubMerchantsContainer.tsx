'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { StaticQrDialog } from '@/features/static-qrs/components/StaticQrDialog';
import { STATIC_QR_ENABLED } from '@/features/static-qrs/constants/static-qr.constants';
import type { StaticQrScope } from '@/features/static-qrs/schemas';
import { getRouteTitle } from '@/app/(cms)/_layout/constants/route.constants';
import { PageHeader } from '@/components/page/PageHeader';
import { Button } from '@/components/ui/button/Button';
import { useSubMerchantActions } from '../hooks/use-sub-merchant-actions';
import { useSubMerchantDialogs } from '../hooks/use-sub-merchant-dialogs';
import { useSubMerchantListNavigation } from '../hooks/use-sub-merchant-list-navigation';
import type { SubMerchantListFilter } from '../types';
import { SubMerchantDialogs } from './SubMerchantDialogs';
import { SubMerchantFilters } from './SubMerchantFilters';
import { SubMerchantList } from './SubMerchantList';

type Props = {
  filter: SubMerchantListFilter;
  canLock: boolean;
  /** VIEW_BALANCE: hộp khóa hiện số dư doanh thu hiện tại. */
  canViewBalance?: boolean;
  /** QR tĩnh cấp Sub dùng quyền Terminal: xem/hiển thị cần VIEW_TERMINAL hoặc MANAGE_TERMINAL, tạo/đổi/tắt cần MANAGE_TERMINAL. */
  staticQr?: { canView: boolean; canManage: boolean };
  /** Master mà BE gắn Sub mới vào (Master đầu tiên của phiên); dùng để đọc ngành nghề và cờ hợp đồng riêng. */
  merchantId?: string;
};

export function SubMerchantsContainer({ filter, canLock, canViewBalance, staticQr, merchantId }: Props) {
  const dialogs = useSubMerchantDialogs();
  const [staticQrScope, setStaticQrScope] = useState<(StaticQrScope & { name: string }) | null>(null);
  const actions = useSubMerchantActions(dialogs);
  const navigation = useSubMerchantListNavigation();

  return (
    <div className="space-y-5">
      <PageHeader
        title={getRouteTitle('/sub-merchants')}
        action={
        <Button type="button" variant="solid" onClick={dialogs.openCreate}>
          <Plus size={16} aria-hidden="true" /> Thêm mới
        </Button>
        }
      />
      <SubMerchantFilters
        key={`${filter.code ?? ''}:${filter.name ?? ''}:${filter.status ?? ''}:${String(filter.hasBankAccount)}:${filter.createdFrom ?? ''}:${filter.createdTo ?? ''}`}
        defaultValues={{
          code: filter.code,
          name: filter.name,
          status: filter.status,
          hasBankAccount: filter.hasBankAccount,
          createdFrom: filter.createdFrom,
          createdTo: filter.createdTo,
        }}
        onSearch={navigation.search}
      />
      <SubMerchantList
        filter={filter}
        onPageChange={navigation.changePage}
        onViewDetail={(row) => dialogs.openFor('detail', row)}
        onEdit={(row) => dialogs.openFor('edit', row)}
        onLock={canLock ? (row) => dialogs.openFor('lock', row) : undefined}
        onUnlock={canLock ? (row) => dialogs.openFor('unlock', row) : undefined}
        // QR tĩnh tạm dừng (chốt 10/12/2026): cờ tắt thì không truyền handler nên nút tự ẩn và dialog không dựng.
        onStaticQr={STATIC_QR_ENABLED && staticQr?.canView ? (row) => setStaticQrScope({ subMerchantId: row.id, name: `Sub-merchant ${row.name}` }) : undefined}
      />
      <SubMerchantDialogs dialogs={dialogs} actions={actions} canLock={canLock} canViewBalance={canViewBalance} merchantId={merchantId} />
      {STATIC_QR_ENABLED && <StaticQrDialog scope={staticQrScope} canManage={staticQr?.canManage ?? false} onClose={() => setStaticQrScope(null)} />}
    </div>
  );
}
