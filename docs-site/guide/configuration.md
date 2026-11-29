# 配置

配置通过环境变量传入。管理员凭据仅在账号不存在时用于初始化，初始化后修改环境变量不会重置账号。

## 运行配置

| 变量 | 默认值 | 说明 |
|---|---|---|
| `HOST` | 空 | 后端监听地址 |
| `PORT` | `8787`（容器内 `3000`） | 后端监听端口 |
| `DATA_DIR` | `./data` | 数据目录 |
| `CHECK_INTERVAL` | `1d` | 链接检测频率，支持 `6h`、`1d`、`off` |
| `ADMIN_USERNAME` | `admin` | 初始管理员用户名（1–32 字符） |
| `ADMIN_PASSWORD` | `admin123` | 初始管理员密码（至少 8 位） |
| `IMPORT_SAMPLE_DATA` | `false` | 首次启动是否导入示例数据，`1` / `true` / `yes` 为真 |
| `DEBUG` | 关 | 设为 `1` 输出调试日志 |
| `LOG_FORMAT` | 文本 | 设为 `json` 输出 JSON 格式日志 |

## 开发与容器配置

| 变量 | 默认值 | 说明 |
|---|---|---|
| `WEB_HOST` | `0.0.0.0` | Vite 开发服务器监听地址 |
| `WEB_PORT` | `5173` | Vite 开发服务器端口 |
| `HOST_PORT` | `3000` | Compose 映射的宿主机端口 |

正式部署必须显式设置 `ADMIN_PASSWORD` 为强密码。
