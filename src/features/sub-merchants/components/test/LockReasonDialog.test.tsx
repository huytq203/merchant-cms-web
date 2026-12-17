// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import { DialogActive } from '../DialogActive';
import { DialogUnActive } from '../DialogUnActive';
afterEach(cleanup);
const SUB_ID = '11111111-1111-4111-8111-111111111111';
const target = { id: SUB_ID, code: 'MC01-S002', name: 'Cửa hàng Quận 1' };
function renderLock(canViewBalance: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DialogActive open onOpenChange={vi.fn()} onConfirm={vi.fn()} target={target} canViewBalance={canViewBalance} />
    </QueryClientProvider>,
  );
}
it('shows the live revenue balance of the outlet to a user allowed to view balances (SRS mục 3)', async () => {
  mswServer.use(http.get(`/api/v1/admin/sub-balances/${SUB_ID}`, () => HttpResponse.json({ subMerchantId: SUB_ID, revenueBalance: 1500000 })));
  renderLock(true);
  expect(await screen.findByText('1.500.000 vnđ')).toBeInTheDocument();
  expect(screen.getByText('Số dư doanh thu hiện tại')).toBeInTheDocument();
});
it('still lets the lock go ahead when the balance cannot be read', async () => {
  mswServer.use(http.get(`/api/v1/admin/sub-balances/${SUB_ID}`, () => HttpResponse.json({ message: 'Lỗi' }, { status: 503 })));
  renderLock(true);
  expect(await screen.findByText('Chưa tải được')).toBeInTheDocument();
  await userEvent.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Tạm ngừng kinh doanh');
  expect(screen.getByRole('button', { name: 'Khóa Sub-merchant' })).toBeEnabled();
});
it('asks for no balance without the balance permission', () => {
  renderLock(false);
  expect(screen.queryByText('Số dư doanh thu hiện tại')).not.toBeInTheDocument();
});
it('disables confirmation and shows validation errors outside 10 to 500 characters', async () => {
  render(<DialogActive open onOpenChange={vi.fn()} onConfirm={vi.fn()} />);
  const reason = screen.getByRole('textbox', { name: /Lý do/ });
  await userEvent.type(reason, 'short');
  expect(screen.getByRole('button', { name: 'Khóa Sub-merchant' })).toBeDisabled();
  expect(screen.getByText('Lý do phải từ 10 đến 500 ký tự')).toBeInTheDocument();
  await userEvent.clear(reason);
  fireEvent.change(reason, { target: { value: 'a'.repeat(501) } });
  expect(screen.getByRole('button', { name: 'Khóa Sub-merchant' })).toBeDisabled();
});
it('submits a valid reason', async () => {
  const onConfirm = vi.fn();
  render(<DialogActive open onOpenChange={vi.fn()} onConfirm={onConfirm} />);
  await userEvent.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Reason that is valid');
  await userEvent.click(screen.getByRole('button', { name: 'Khóa Sub-merchant' }));
  expect(onConfirm).toHaveBeenCalledWith('Reason that is valid');
});
it('keeps a backend error visible without closing', () => {
  const onOpenChange = vi.fn();
  render(<DialogActive open onOpenChange={onOpenChange} onConfirm={vi.fn()} error="Lý do không hợp lệ" />);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Lý do không hợp lệ');
  expect(onOpenChange).not.toHaveBeenCalled();
});
it('names the outlet being locked, uses the SRS title and warning, and says its terminals are locked too', () => {
  render(<DialogActive open onOpenChange={vi.fn()} onConfirm={vi.fn()} target={{ id: SUB_ID, code: 'MC01-S002', name: 'Cửa hàng Quận 1' }} />);
  expect(screen.getByRole('heading', { name: 'Khóa Sub-Merchant' })).toBeInTheDocument();
  expect(screen.getByText('Cửa hàng Quận 1')).toBeInTheDocument();
  expect(screen.getByText('MC01-S002')).toBeInTheDocument();
  expect(screen.getByRole('note')).toHaveTextContent('Hành động này sẽ làm gián đoạn việc thanh toán tại điểm bán. Các giao dịch đang diễn ra có thể bị hủy.');
  expect(screen.getByText(/terminal trực thuộc bị khóa theo/)).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Nhập lý do khóa..')).toBeInTheDocument();
});
it('counts the reason against the 500 character limit', async () => {
  render(<DialogActive open onOpenChange={vi.fn()} onConfirm={vi.fn()} />);
  await userEvent.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Tạm ngừng');
  expect(screen.getByText('9/500')).toBeInTheDocument();
});
it('uses a plain confirm button and no terminal warning when unlocking', async () => {
  const onConfirm = vi.fn();
  render(<DialogUnActive open onOpenChange={vi.fn()} onConfirm={onConfirm} target={{ id: SUB_ID, code: 'MC01-S002', name: 'Cửa hàng Quận 1' }} />);
  expect(screen.queryByRole('note')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Mở khóa Sub-Merchant' })).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Nhập lý do mở khóa..')).toBeInTheDocument();
  await userEvent.type(screen.getByRole('textbox', { name: /Lý do mở khóa/ }), 'Đã mở cửa trở lại');
  await userEvent.click(screen.getByRole('button', { name: 'Mở khóa' }));
  expect(onConfirm).toHaveBeenCalledWith('Đã mở cửa trở lại');
});
