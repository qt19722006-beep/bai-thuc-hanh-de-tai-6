# Bài thực hành Đề tài 06 - Hệ thống giám sát cảm biến IoT

**Sinh viên thực hiện:** Nguyễn Quang Thắng

Hệ thống tiếp nhận dữ liệu từ nhiều cảm biến IoT giả lập, đưa qua hàng đợi RabbitMQ để xử lý bất đồng bộ, lưu trữ dữ liệu vào PostgreSQL, kiểm tra ngưỡng cảnh báo và đẩy thông báo gần thời gian thực (WebSocket) tới Dashboard giám sát.

## 1. Kiến trúc hệ thống

```text
Sensor Clients (Simulator) -> Sensor API -> RabbitMQ (iot.events) -> Monitor Worker -> PostgreSQL
                                                 |
                                                 +-> Notification Service (WebSocket) -> Dashboard Client
```

### Luồng hoạt động
1. **Sensor Clients (`sensor-simulator`)**: Giả lập 5 cảm biến IoT (`TEMP-01`, `HUM-01`, `GAS-01`, `VOLT-01`, `VIB-01`), tự động đăng ký thông tin và gửi dữ liệu đo định kỳ kèm các đợt vượt ngưỡng mô phỏng.
2. **Sensor API (`sensor-api`)**: Tiếp nhận HTTP REST API, xác thực dữ liệu cảm biến, phát thông điệp `sensor.reading.received` lên RabbitMQ exchange `iot.events`, và cung cấp API tra cứu dữ liệu mới nhất / lịch sử theo khoảng thời gian.
3. **Monitor Worker (`monitor-worker`)**: Tiêu thụ hàng đợi `sensor.readings.queue`, đối chiếu giá trị đo với ngưỡng cấu hình (`threshold`, `minThreshold`), lưu bản ghi đo và cảnh báo vào PostgreSQL, đồng thời phát sự kiện `sensor.reading.processed` và `sensor.alert.triggered` trở lại RabbitMQ.
4. **Notification Service (`notification-service`)**: Tiêu thụ các sự kiện đã xử lý & sự kiện cảnh báo từ RabbitMQ và phát realtime qua WebSocket tới tất cả Dashboard Client đang kết nối.
5. **Dashboard Client (`dashboard-client`)**: Giao diện web hiển thị trạng thái cảm biến theo thời gian thực, thông báo cảnh báo tức thì, biểu đồ lịch sử, bộ lọc theo thời gian và biểu mẫu gửi dữ liệu / đăng ký cảm biến trực tiếp.

## 2. Chức năng đã triển khai

1. Đăng ký thông tin cảm biến (`POST /sensors`)
2. Tiếp nhận dữ liệu đo từ nhiều cảm biến giả lập (`POST /sensors/{id}/readings`)
3. Đưa dữ liệu đo vào hàng đợi RabbitMQ để xử lý (`sensor.readings.queue`)
4. Worker lưu trữ vào PostgreSQL và kiểm tra dữ liệu theo ngưỡng cảnh báo
5. Phát sự kiện khi có giá trị vượt ngưỡng (`sensor.alert.triggered`)
6. Gửi cảnh báo & cập nhật trạng thái realtime qua WebSocket đến Dashboard Client
7. Tra cứu dữ liệu gần nhất của từng cảm biến (`GET /sensors/{id}/readings/latest`)
8. Tra cứu lịch sử dữ liệu theo khoảng thời gian (`GET /sensors/{id}/readings?from=...&to=...`)

## 3. Cấu trúc thư mục

```text
bai-thuc-hanh-de-tai-6/
├── docker-compose.yml
├── .env.example
├── infra/
│   └── postgres/
│       └── init.sql
├── packages/
│   └── shared/                 # Config RabbitMQ, threshold evaluator, validator, PostgreSQL repo
├── services/
│   ├── sensor-api/             # REST API (port 3001)
│   ├── monitor-worker/         # RabbitMQ consumer + threshold checker + DB writer
│   ├── notification-service/   # RabbitMQ consumer + WebSocket server (port 4001)
│   ├── dashboard-client/       # Web Dashboard UI (port 3000)
│   └── sensor-simulator/       # Bộ giả lập nhiều cảm biến IoT
└── tests/                      # Unit & end-to-end pipeline tests (node --test)
```

## 4. Hướng dẫn chạy bằng Docker Compose

Yêu cầu: đã cài đặt Docker & Docker Compose.

```bash
docker compose up --build -d
```

Sau khi các container khởi động hoàn tất:
- **Dashboard giám sát**: http://localhost:3000
- **Sensor API**: http://localhost:3001
- **Notification WebSocket**: `ws://localhost:4001`
- **RabbitMQ Management UI**: http://localhost:15672 (tài khoản mặc định: `iot_user` / `iot_password`)

Xem log toàn hệ thống:
```bash
docker compose logs -f
```

Dừng và xóa volume dữ liệu:
```bash
docker compose down -v
```

## 5. Cài đặt & chạy kiểm thử (Local)

Yêu cầu: Node.js `>= 20`.

```bash
npm install
npm test
```

Nếu chạy từng service riêng lẻ ngoài Docker (khi đã có PostgreSQL và RabbitMQ chạy local theo `.env`):
```bash
npm run start:api
npm run start:worker
npm run start:notifier
npm run start:dashboard
npm run start:simulator
```

## 6. API tối thiểu & ví dụ sử dụng

| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/sensors` | Đăng ký hoặc cập nhật thông tin cảm biến |
| `POST` | `/sensors/{id}/readings` | Tiếp nhận dữ liệu đo và đẩy vào RabbitMQ |
| `GET` | `/sensors` | Danh sách cảm biến kèm bản ghi đo gần nhất |
| `GET` | `/sensors/{id}/readings/latest` | Tra cứu dữ liệu đo gần nhất của cảm biến |
| `GET` | `/sensors/{id}/readings?from=...&to=...&limit=100&alertOnly=false` | Tra cứu lịch sử theo khoảng thời gian |
| `PATCH` | `/sensors/{id}` | Cập nhật ngưỡng cảnh báo |
| `GET` | `/alerts` | Danh sách cảnh báo gần đây |

### Ví dụ `curl`

Đăng ký cảm biến:
```bash
curl -X POST http://localhost:3001/sensors \
  -H "Content-Type: application/json" \
  -d '{
    "id": "TEMP-01",
    "name": "Nhiệt độ phòng server",
    "type": "temperature",
    "unit": "°C",
    "location": "Phòng Server Tầng 2",
    "threshold": 35,
    "minThreshold": 12
  }'
```

Gửi dữ liệu đo (vượt ngưỡng `35°C` để kích hoạt cảnh báo):
```bash
curl -X POST http://localhost:3001/sensors/TEMP-01/readings \
  -H "Content-Type: application/json" \
  -d '{"value": 41.8}'
```

Tra cứu dữ liệu gần nhất:
```bash
curl http://localhost:3001/sensors/TEMP-01/readings/latest
```

Tra cứu lịch sử theo khoảng thời gian:
```bash
curl "http://localhost:3001/sensors/TEMP-01/readings?from=2026-01-01T00:00:00Z&to=2026-12-31T23:59:59Z&limit=50"
```
