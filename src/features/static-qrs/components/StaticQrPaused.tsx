/** Thông báo khi tính năng QR tĩnh đang tạm dừng (cờ `STATIC_QR_ENABLED` tắt, chốt 10/12/2026). */
export function StaticQrPaused() {
  return (
    <section className="grid place-items-center py-24" aria-labelledby="static-qr-paused-title">
      <div className="max-w-md text-center">
        <h1 id="static-qr-paused-title" className="text-2xl font-semibold tracking-tight text-foreground">
          Tính năng mã QR tĩnh đang tạm dừng
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Vui lòng dùng màn hình hiển thị QR theo đơn hàng để khách thanh toán.
        </p>
      </div>
    </section>
  );
}
