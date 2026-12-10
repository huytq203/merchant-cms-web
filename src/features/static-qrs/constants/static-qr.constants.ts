/**
 * Cờ hiện tính năng mã QR tĩnh ví FlexPay trên Portal.
 *
 * Chốt 10/12/2026: đợt 1 bỏ hẳn QR tĩnh, chỉ còn QR động (QR theo đơn, màn "Hiển thị cho khách" của đơn
 * vẫn chạy). Code QR tĩnh được giữ nguyên, chỉ ẩn bằng cờ này. BE tắt cùng lúc bằng
 * `merchant.wallet-payment.static-qr.enabled=false` (mọi `/static-qrs*` trả 409 mã 6345).
 * Bật lại: đổi thành `true` khi BE bật cờ tương ứng.
 */
export const STATIC_QR_ENABLED: boolean = false;
