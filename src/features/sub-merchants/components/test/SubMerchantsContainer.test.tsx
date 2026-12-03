// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { mswServer } from '@/test/msw';
import { SubMerchantsContainer } from '../SubMerchantsContainer';
import type { SubMerchantDetail, SubMerchantRow } from '../../types';

const push = vi.fn();
let currentSearch = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/sub-merchants',
  useSearchParams: () => new URLSearchParams(currentSearch),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
const filter = { page: 1, pageSize: 10 };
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
const ownField = { source: null, inherited: false, suspended: false };
const detail: SubMerchantDetail = {
  ...row,
  merchantId: 'merchant',
  businessField: 'Retail',
  legalName: 'Shop Ltd',
  taxCode: '123',
  legalRepresentativeName: 'Owner',
  taxCodeEditable: false,
  phone: { value: '123', ...ownField },
  address: { value: 'Addr', ...ownField },
  updatedAt: null,
  // QT-11: BE luôn trả `version`; form chốt số này lúc nạp và gửi lại khi Lưu.
  version: 4,
};
const base = '/api/v1/admin/sub-merchants';
function renderContainer(data?: { rows: SubMerchantRow[]; total: number }, canLock = true, merchantId?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (data) mswServer.use(http.get(base, () => HttpResponse.json(data)));
  return render(<QueryClientProvider client={client}><SubMerchantsContainer filter={filter} canLock={canLock} merchantId={merchantId} /></QueryClientProvider>);
}
const categories = [{ mccCode: '5812', name: 'Nhà hàng, ăn uống' }, { mccCode: '5411', name: 'Siêu thị, tạp hóa' }];
beforeEach(() => mswServer.use(
  http.get(base, () => HttpResponse.json({ rows: [row], total: 1 })),
  http.get('/api/v1/admin/business-categories', () => HttpResponse.json(categories)),
));
afterEach(() => { cleanup(); push.mockClear(); vi.clearAllMocks(); currentSearch = ''; });

describe('sub merchants container', () => {
  it('hides lock and unlock when the session lacks LOCK_SUB_MERCHANT but keeps edit', async () => {
    renderContainer({ rows: [row, { ...row, id: 'two', code: 'SM002', name: 'Locked', status: 'INACTIVE', lockSource: 'DIRECT' }], total: 2 }, false);
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sửa Shop/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Khóa|Mở khóa/ })).not.toBeInTheDocument();
  });


  it('shows loading, error, empty, and data states', async () => {
    mswServer.use(http.get(base, () => new Promise(() => {})));
    const loading = renderContainer();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    loading.unmount();
    mswServer.use(http.get(base, () => HttpResponse.json({ message: 'Không thể tải danh sách' }, { status: 500 })));
    const error = renderContainer();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách');
    error.unmount();
    const empty = renderContainer({ rows: [], total: 0 });
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    empty.unmount();
    renderContainer({ rows: [row], total: 1 });
    expect(await screen.findByText('SM001')).toBeInTheDocument();
  });

  it('creates a sub merchant and closes the form with a success toast', async () => {
    let body: unknown;
    mswServer.use(http.post(base, async ({ request }) => { body = await request.json(); return HttpResponse.json(detail); }));
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
    await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
    await waitFor(() => expect(body).toMatchObject({ name: 'New shop' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalled();
  });

  it('keeps the created sub merchant and surfaces the settlement bank account warning as a warning, not an error', async () => {
    const warning = 'Master chưa có tài khoản nhận doanh thu mặc định. Sub-merchant này chưa tạo được lệnh rút.';
    mswServer.use(http.post(base, () => HttpResponse.json({ ...detail, settlementBankAccountId: null, settlementBankAccountWarning: warning })));
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
    await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(warning);
  });

  it('does not warn when the created sub merchant can already withdraw', async () => {
    mswServer.use(http.post(base, () => HttpResponse.json({ ...detail, settlementBankAccountId: '99999999-9999-4999-8999-999999999999', settlementBankAccountWarning: null })));
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
    await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('loads detail for viewing and editing, then sends an update', async () => {
    let body: unknown;
    mswServer.use(http.get(`${base}/one`, () => HttpResponse.json(detail)));
    mswServer.use(http.put(`${base}/one`, async ({ request }) => { body = await request.json(); return HttpResponse.json(detail); }));
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết Shop' }));
    expect(await screen.findByText('Shop Ltd')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa Shop' }));
    expect(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ })).toHaveValue('Shop');
    await userEvent.clear(screen.getByRole('textbox', { name: /Tên Sub-merchant/ }));
    await userEvent.type(screen.getByRole('textbox', { name: /Tên Sub-merchant/ }), 'Edited shop');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(body).toMatchObject({ name: 'Edited shop', version: 4 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  async function openEdit() {
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa Shop' }));
    return screen.findByRole('textbox', { name: /Tên Sub-merchant/ });
  }

  it('blocks saving without calling the BE when the detail came without a version (QT-11)', async () => {
    let called = false;
    mswServer.use(
      http.get(`${base}/one`, () => HttpResponse.json({ ...detail, version: undefined })),
      http.put(`${base}/one`, () => { called = true; return HttpResponse.json(detail); }),
    );
    expect(await openEdit()).toHaveValue('Shop');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được dữ liệu mới nhất, vui lòng tải lại');
    expect(called).toBe(false);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('reloads the form with the latest detail after a 1006 conflict, then saves with the new version (QT-11)', async () => {
    const versions: unknown[] = [];
    let reads = 0;
    mswServer.use(
      http.get(`${base}/one`, () => {
        reads += 1;
        // Từ lần đọc thứ hai: bản người khác vừa lưu, tên mới và version 5.
        return HttpResponse.json(reads === 1 ? detail : { ...detail, name: 'Shop người khác sửa', version: 5 });
      }),
      http.put(`${base}/one`, async ({ request }) => {
        versions.push(((await request.json()) as { version?: unknown }).version);
        return versions.length === 1
          ? HttpResponse.json({ message: 'Dữ liệu đã được người khác thay đổi.', code: 'CONCURRENT_MODIFICATION' }, { status: 409 })
          : HttpResponse.json({ ...detail, version: 6 });
      }),
    );
    expect(await openEdit()).toHaveValue('Shop');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Dữ liệu đã được người khác cập nhật, đã tải lại bản mới');
    expect(screen.getByRole('textbox', { name: /Tên Sub-merchant/ })).toHaveValue('Shop người khác sửa');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(versions).toEqual([4, 5]));
  });

  it('validates the lock reason, sends a valid reason, and keeps a server error visible', async () => {
    let reason: unknown;
    mswServer.use(http.post(`${base}/one/lock`, async ({ request }) => { reason = await request.json(); return HttpResponse.json({ message: 'Xung đột trạng thái' }, { status: 409 }); }));
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(await screen.findByRole('button', { name: 'Khóa Shop' }));
    await userEvent.type(await screen.findByRole('textbox', { name: /Lý do/ }), 'short');
    expect(screen.getByRole('button', { name: 'Khóa Sub-merchant' })).toBeDisabled();
    expect(screen.getByText('Lý do phải từ 10 đến 500 ký tự')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: /Lý do/ }), ' but now valid');
    await userEvent.click(screen.getByRole('button', { name: 'Khóa Sub-merchant' }));
    await waitFor(() => expect(reason).toEqual({ reason: 'short but now valid' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Xung đột trạng thái');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('searches by code, name and status and goes back to page 1', async () => {
    currentSearch = 'page=3&pageSize=20';
    renderContainer({ rows: [row], total: 1 });
    await screen.findByText('SM001');
    await userEvent.type(screen.getByRole('textbox', { name: 'Mã Sub-merchant' }), 'SM0');
    await userEvent.type(screen.getByRole('textbox', { name: 'Tên Sub-merchant' }), 'Halo');
    await userEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
    expect(push).toHaveBeenCalledWith('/sub-merchants?page=1&pageSize=20&code=SM0&name=Halo');
  });

  it('keeps the active filters in the URL when the page changes', async () => {
    currentSearch = 'code=SM0&status=ACTIVE';
    renderContainer({ rows: [row], total: 30 });
    await userEvent.click(await screen.findByRole('button', { name: /Next|Trang sau/i }));
    expect(push).toHaveBeenCalledWith('/sub-merchants?code=SM0&status=ACTIVE&page=2&pageSize=10');
  });

  it('updates the URL when the page changes', async () => {
    renderContainer({ rows: [row], total: 30 });
    await userEvent.click(await screen.findByRole('button', { name: /Next|Trang sau/i }));
    expect(push).toHaveBeenCalledWith('/sub-merchants?page=2&pageSize=10');
  });

  it('keeps the form open and shows the server error when saving fails', async () => {
    mswServer.use(http.post(base, () => HttpResponse.json({ message: 'Tên Sub-merchant đã tồn tại' }, { status: 409 })));
    renderContainer({ rows: [row], total: 1 });
    await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
    await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tên Sub-merchant đã tồn tại');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  describe('ngành nghề và hợp đồng riêng', () => {
    const masterId = '11111111-1111-4111-8111-111111111111';
    const stagingId = '33333333-3333-4333-8333-333333333333';
    const pdf = () => new File(['pdf'], 'hop-dong-sub.pdf', { type: 'application/pdf' });
    const serveMaster = (profile: object) => mswServer.use(
      http.get(`/api/v1/admin/kyb/merchants/${masterId}`, () => HttpResponse.json({ id: masterId, status: 'ACTIVE', ...profile })),
    );

    it('preselects the Master industry on create and sends it as mccCode', async () => {
      let body: unknown;
      serveMaster({ mccCode: '5812', contractSignedWithSub: false });
      mswServer.use(http.post(base, async ({ request }) => { body = await request.json(); return HttpResponse.json(detail); }));
      renderContainer({ rows: [row], total: 1 }, true, masterId);
      await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
      await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
      await waitFor(() => expect(screen.getByRole('combobox', { name: /Lĩnh vực kinh doanh/ })).toHaveTextContent('Nhà hàng, ăn uống (MCC 5812)'));
      await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
      await waitFor(() => expect(body).toMatchObject({ name: 'New shop', mccCode: '5812' }));
      expect(body).not.toHaveProperty('businessField');
    });

    it('blocks a new Sub without a contract when the Master signs contracts per Sub, then sends the staging id', async () => {
      let body: unknown;
      serveMaster({ mccCode: '5812', contractSignedWithSub: true });
      mswServer.use(
        http.post('/api/v1/admin/kyb/documents', () => HttpResponse.json({ stagingId }, { status: 201 })),
        http.post(base, async ({ request }) => { body = await request.json(); return HttpResponse.json(detail); }),
      );
      renderContainer({ rows: [row], total: 1 }, true, masterId);
      await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
      await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
      const upload = await screen.findByLabelText(/Hợp đồng riêng của Sub-merchant \*/);
      await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
      expect(await screen.findByText(/vui lòng đính kèm hợp đồng của Sub-merchant/)).toBeInTheDocument();
      expect(body).toBeUndefined();
      await userEvent.upload(upload, pdf());
      await waitFor(() => expect(screen.queryByText(/vui lòng đính kèm hợp đồng/)).not.toBeInTheDocument());
      await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
      await waitFor(() => expect(body).toMatchObject({ name: 'New shop', contractStagingId: stagingId }));
    });

    it('keeps the contract upload optional when the Master profile cannot be read and shows the BE 5205 message', async () => {
      const message = 'Merchant ký hợp đồng riêng với từng Sub-merchant, vui lòng đính kèm hợp đồng của Sub-merchant';
      mswServer.use(
        http.get(`/api/v1/admin/kyb/merchants/${masterId}`, () => HttpResponse.json({ message: 'Lỗi' }, { status: 500 })),
        http.post(base, () => HttpResponse.json({ message }, { status: 400 })),
      );
      renderContainer({ rows: [row], total: 1 }, true, masterId);
      await userEvent.click(screen.getByRole('button', { name: /Thêm mới/ }));
      await userEvent.type(await screen.findByRole('textbox', { name: /Tên Sub-merchant/ }), 'New shop');
      expect(await screen.findByLabelText('Hợp đồng riêng của Sub-merchant')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Thêm Sub-merchant' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });
});
