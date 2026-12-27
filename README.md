# Cắt Sương

Game hành động 3D chạy trên trình duyệt: đu dây giữa thành phố đèn lồng Vân Đăng, chém vỡ lõi tinh thể của những người đá khổng lồ trước khi chúng dập tắt hải đăng. Thế giới, nhân vật, quái, hình ảnh và âm thanh đều là bản gốc, sinh hoàn toàn bằng mã.

## Chạy

```bash
npm install
npm run dev        # mở http://localhost:5188
npm run build      # đóng gói ra dist/, xem thử bằng npm run preview
```

Nên dùng Chrome hoặc Edge, bật tăng tốc phần cứng.

## Điều khiển

| Phím | Tác dụng |
| --- | --- |
| Giữ `Space` (hoặc chuột phải) | Phóng dây và đu, thả ra để bay |
| `W A S D` + chuột | Chạy, lái cú đu |
| `Shift` | Phụt hơi nước tăng tốc |
| Chuột trái | Chém, tự lao vào lõi gần |
| `E` | Móc thẳng vào lõi ở xa |
| `M` (hoặc nút loa góc trái) | Tắt / bật âm thanh |
| `Esc` / `P` | Tạm dừng |

Mẹo: thả `Space` khi dây rực sáng và có tiếng "tách" để được tính **Đúng nhịp**, bay xa hơn và hồi hơi nước. Càng nhanh thì nhát chém càng mạnh.

## Chống chóng mặt

Mục **Cài đặt → Máy quay** có ba mức:

- **Êm, chống chóng mặt** (mặc định): chân trời luôn phẳng, góc nhìn gần như cố định, không nhoè chuyển động, gần như không rung.
- **Vừa**: nghiêng và rung nhẹ.
- **Điện ảnh**: nghiêng mạnh, góc nhìn nở rộng khi tăng tốc, rung theo gió và va chạm.

Có thể chỉnh thêm **Góc nhìn** (54° đến 84°). Game tự đo tần số quét của màn hình và tự hạ độ nét khi máy không theo kịp.

## Mã nguồn

- `src/core`: dựng hình, hậu kỳ, âm thanh, điều khiển
- `src/world`: thành phố, núi, trời, phản chiếu, va chạm
- `src/player`: nhân vật, dây móc, vật lý đu, máy quay
- `src/enemies`, `src/fx`, `src/ui`, `src/game`: quái, hiệu ứng, giao diện, luật chơi

## Kiểm tra

Cần Chrome và `npm run dev` đang chạy: `npm test` (luật chơi), `npm run test:swing` (số liệu cú đu), `npm run test:comfort` (các chỉ số gây chóng mặt), `npm run test:fps` (tốc độ khung hình).
