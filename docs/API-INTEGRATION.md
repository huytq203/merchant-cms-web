# Merchant Portal: các API đã ghép

Cập nhật: 2026-10-22. Lập bằng cách đọc code FE (`main`, `c53c332`) và đối chiếu với BE: `flex.merchant` nhánh `origin/develop` (`d16d95b`), identity `MerchantAuthController`.

**Cách FE gọi BE:** trình duyệt gọi BFF của Next.js (`/api/v1/admin/...`), BFF gọi BE (`/api/v1/merchant/...`). Các trang server (Escrow, Số dư Sub, Lịch giữ tiền, Quyết toán...) gọi BE trực tiếp từ server. Token nằm trong cookie HTTP-only, merchant luôn lấy từ phiên đăng nhập.

Mỗi bảng dưới đây chỉ gồm API mà FE đang gọi và BE đang có.

## 1. Xác thực và phiên (identity, `/api/v1/merchant/auth`)

| Method | Đường dẫn | Dùng ở |
|---|---|---|
| POST | `/login` | Đăng nhập (bước mật khẩu) |
| POST | `/login/verify-otp` | Đăng nhập (bước OTP) |
| POST | `/otp/resend` | Gửi lại OTP (đăng nhập, đặt mật khẩu) |
| POST | `/refresh` | Làm mới phiên (BFF `POST /api/v1/admin/auth/refresh`, middleware) |
| POST | `/logout` | Đăng xuất |
| POST | `/change-password` | Đổi mật khẩu (BFF `POST /api/v1/admin/auth/change-password`) |
| POST | `/forgot-password` | Quên mật khẩu (BFF `POST /api/v1/admin/auth/forgot-password`) |
| GET | `/reset-password/validate` | Kiểm tra link ở trang `/auth/set-password` |
| POST | `/reset-password` | Đặt mật khẩu, bước 1 (gửi OTP) |
| POST | `/reset-password/verify-otp` | Đặt mật khẩu, bước 2 (nhập OTP) |

Phiên: `GET /api/v1/merchant/me` (flex.merchant), đọc ở mọi trang.

## 2. Quản trị Merchant (flex.merchant, `/api/v1/merchant/...`)

Cột "BFF" là đường dẫn dưới `/api/v1/admin`; "—" nghĩa là trang server gọi thẳng BE.

### Nhóm quyền
| Method | BE | BFF |
|---|---|---|
| GET | `merchant-permissions` | `/permission-groups/catalog` |
| GET | `permission-groups` | `/permission-groups` |
| POST | `permission-groups` | `/permission-groups` |
| GET, PUT, DELETE | `permission-groups/{id}` | `/permission-groups/{id}` |
| GET | `permission-groups/{id}/users` | `/permission-groups/{id}/users` |
| POST | `permission-groups/{id}/assign-users` | `/permission-groups/{id}/assign-users` |

### Người dùng
| Method | BE `merchant-users...` | BFF `/merchant-users...` |
|---|---|---|
| GET, POST | `` | `` |
| GET, PUT | `/{id}` | `/{id}` |
| POST | `/{id}/lock` | `/{id}/lock` |
| POST | `/{id}/unlock` | `/{id}/unlock` |
| POST | `/{id}/reset-password` | `/{id}/reset-password` |
| POST | `/{id}/resend-activation` | `/{id}/resend-activation` |
| POST | `/{id}/assign-groups` | PUT `/{id}/groups` |
| POST | `/{id}/scope-proposals` | `/{id}/scope-proposals` |
| GET | `/{id}/scope-proposal` | `/{id}/scope-proposal` |
| POST | `/{id}/scope-proposal/approve` | `/{id}/scope-proposal/approve` |
| POST | `/{id}/scope-proposal/reject` | `/{id}/scope-proposal/reject` |

### Sub-merchant
| Method | BE `sub-merchants...` | BFF `/sub-merchants...` |
|---|---|---|
| GET, POST | `` | `` |
| GET, PUT | `/{id}` | `/{id}` |
| POST | `/{id}/lock` | `/{id}/lock` |
| POST | `/{id}/unlock` | `/{id}/unlock` |

### Terminal
| Method | BE `terminals...` | BFF `/terminals...` |
|---|---|---|
| GET, POST | `` (lọc: name, status, subMerchantId) | `` |
| GET, PUT | `/{id}` | `/{id}` |
| POST | `/{id}/lock` | `/{id}/lock` |
| POST | `/{id}/unlock` | `/{id}/unlock` |

### Tài khoản ngân hàng
| Method | BE | BFF `/bank-accounts...` |
|---|---|---|
| GET, POST | `bank-accounts` | `` |
| GET, PUT, DELETE | `bank-accounts/{id}` | `/{id}` |
| PUT | `bank-accounts/{id}/default` | `/{id}/default` |
| POST | `sensitive-operations/otp-challenge` | `/otp-challenge` |

### Hồ sơ KYB và ĐVCNTT
| Method | BE | BFF `/kyb...` |
|---|---|---|
| POST | `documents` | `/documents` |
| GET, PUT | `merchants/{id}` | `/merchants/{id}` |
| POST | `merchants/{id}/submit` | `/merchants/{id}/submit` |
| GET | `merchants/{id}/status-history` | `/merchants/{id}/status-history` |
| PUT | `merchants/wallets/{walletId}` | `/wallets/{id}` |
| POST | `merchants/wallets/{walletId}/submit` | `/wallets/{id}/submit` |
| GET | `merchants/wallets/{walletId}/tax-code-usage` | `/wallets/{id}/tax-code-usage` |
| POST | `sensitive-operations/otp-challenge` | `/otp-challenge` |

## 3. Giao dịch và tiền (flex.merchant)

### Đơn hàng
| Method | BE `orders...` | BFF `/orders...` |
|---|---|---|
| GET | `` (lọc: orderCode, status, subMerchantId, createdFrom, createdTo) | `` |
| POST | `` | `` |
| GET | `/{id}` | `/{id}` |
| POST | `/{id}/refresh-qr` | `/{id}/refresh-qr` |

### Rút tiền
| Method | BE `withdrawal-requests...` | BFF `/withdrawals...` |
|---|---|---|
| GET | `` (chỉ phân trang) | `` |
| GET | `/{id}` | `/{id}` |
| POST | `` | `` |

### Số dư Sub, Escrow, Lịch giữ tiền
| Method | BE | BFF |
|---|---|---|
| GET | `sub-balances/{subMerchantId}` | — |
| GET | `escrow/{masterId}` | — |
| GET | `escrow/{masterId}/contributions` | — |
| GET | `escrow/{masterId}/ledger` | — |
| GET | `hold-calendar/{subMerchantId}` (tham số `range`) | — |

### Quyết toán
| Method | BE `settlement-items...` | BFF `/settlement-items...` |
|---|---|---|
| GET | `` | `` |
| GET | `/totals` (gọi cùng lúc với danh sách) | trả về cùng `` |
| GET | `/{id}` | `/{id}` |

### Hoàn doanh thu
| Method | BE `revenue-refunds...` | BFF `/revenue-refunds...` |
|---|---|---|
| GET | `` | `` |
| POST | `` | `` |
| POST | `/otp-challenge` | `/otp-challenge` |
| POST | `/{id}/otp-challenge` | `/{id}/otp-challenge` |
| POST | `/{id}/approve` | `/{id}/approve` |

### Nhật ký hệ thống
| Method | BE | BFF |
|---|---|---|
| GET | `audit-logs` | `/audit-logs` |
| GET | `audit-logs/{id}` | `/audit-logs/{id}` |

## 4. Tổng quan (dashboard)

Không có API riêng, màn dùng lại các API danh sách ở trên:

| Vùng | API dùng |
|---|---|
| Đơn hôm nay, doanh thu 7 ngày, chờ thanh toán, biểu đồ, đơn gần nhất | `GET orders` |
| Rút tiền gần nhất | `GET withdrawal-requests` |
| Terminal hoạt động | `GET terminals` |

## Tổng số

| Nhóm | Số API |
|---|---|
| Xác thực, phiên | 11 |
| Nhóm quyền | 8 |
| Người dùng | 13 |
| Sub-merchant | 6 |
| Terminal | 6 |
| Tài khoản ngân hàng | 7 |
| KYB và ĐVCNTT | 9 |
| Đơn hàng | 4 |
| Rút tiền | 3 |
| Số dư Sub, Escrow, Lịch giữ tiền | 5 |
| Quyết toán | 3 |
| Hoàn doanh thu | 5 |
| Nhật ký hệ thống | 2 |
| **Cộng** | **82** |
