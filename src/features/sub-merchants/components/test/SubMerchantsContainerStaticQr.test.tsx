// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import { SubMerchantsContainer } from '../SubMerchantsContainer';
import type { SubMerchantRow } from '../../types';

// Cờ QR tĩnh đổi được theo từng test: mặc định tắt (chốt 10/12/2026), test "bật" mô phỏng lúc BE bật lại.
const flag = vi.hoisted(() => ({ enabled: false }));
vi.mock('@/features/static-qrs/constants/static-qr.constants', () => ({
  get STATIC_QR_ENABLED() {
    return flag.enabled;
  },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/sub-merchants',
  useSearchParams: () => new URLSearchParams(''),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

const row: SubMerchantRow = {
  id: 'one',
  code: 'SM001',
  name: 'Shop',
  status: 'ACTIVE',
  isDefault: false,
  lockSource: null,
  merchantId: 'merchant',
  merchantCode: null,
  merchantName: null,
  phone: null,
  createdAt: null,
};

function renderContainer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SubMerchantsContainer filter={{ page: 1, pageSize: 10 }} canLock staticQr={{ canView: true, canManage: true }} merchantId="merchant" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  flag.enabled = false;
  mswServer.use(http.get('/api/v1/admin/sub-merchants', () => HttpResponse.json({ rows: [row], total: 1 })));
});
afterEach(cleanup);

describe('sub-merchants container: QR tĩnh theo cờ', () => {
  it('ẩn nút QR tĩnh khi cờ tắt dù có quyền', async () => {
    renderContainer();
    expect(await screen.findByRole('button', { name: /Xem chi tiết Shop/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /QR tĩnh/ })).not.toBeInTheDocument();
  });

  it('hiện nút QR tĩnh khi cờ bật và có quyền', async () => {
    flag.enabled = true;
    renderContainer();
    expect(await screen.findByRole('button', { name: 'QR tĩnh Shop' })).toBeInTheDocument();
  });
});
