# NextNav

自托管的个人网站导航站。单用户管理、公开可读、开箱即用。

后端 Go（单二进制，`go:embed` 内嵌前端）+ SQLite，前端 React + Tailwind。

## 开发

需要 Go 1.23+ 与 Node 22+。

最省事：一条命令搞定。

```powershell
.\dev.ps1              # 开发模式：Go 后端 + Vite 热更新
.\dev.ps1 build        # 构建并在单端口运行（前端内嵌进二进制）
.\dev.ps1 test         # 跑全部测试
```

```bash
./dev.sh               # Git Bash / macOS / Linux 等价物
./dev.sh build
./dev.sh test
```

首次运行会自动 `npm ci`。默认后端 `:8787`、前端 `:5173`，打开 http://localhost:5173 。
可用环境变量覆盖：`PORT`、`WEB_PORT`、`DATA_DIR`。

> Windows 上 PowerShell 必须能加载 `dev.ps1`。若提示"禁止运行脚本"，用
> `powershell -ExecutionPolicy Bypass -File .\dev.ps1` 执行一次即可。

### 手动启动（调试单个进程时）

```bash
# 后端
cd server && go run ./cmd/nextnav

# 前端（另一个终端）
cd web && npm run dev
```

## 构建

```bash
make build      # 前端构建 → 内嵌 → bin/nextnav
make test       # Go + 前端测试
```

## 浏览器扩展

`extension/` 是 Chrome / Edge / Firefox 扩展，通过 API 令牌连接自建站点，支持收藏当前页、工具栏搜索与右键收藏。

```bash
cd extension
npm install
npm run dev      # 启动带热更新的调试浏览器
npm run build    # 产物在 .output/chrome-mv3
```

安装：打开 `chrome://extensions`，开启开发者模式，选择「加载已解压的扩展程序」并指向 `.output/chrome-mv3`。

配置：管理端「设置 → 账户安全」生成 API 访问令牌，填入扩展设置页的服务地址与令牌后保存；保存时浏览器会申请该域名的访问权限。

## 部署

### Docker Compose 本地构建

```bash
cp .env.example .env   # 可选，调整端口与首次启动参数
docker compose up -d --build
```

### 预构建镜像运行（GHCR / Docker Hub）

```bash
# 使用 GitHub Container Registry（稳定版镜像）
docker run -d \
  --name nextnav \
  --restart unless-stopped \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  ghcr.io/hausen1012/nextnav:latest
```

镜像同时提供 `vX.Y.Z` 与 `X.Y` 版本标签，生产环境建议固定版本号。

数据保存在 `./data`：数据库在 `./data/db`，上传图标在 `./data/icons`。日志只写 stdout，由 Docker 日志驱动收集。

反向代理与 HTTPS 不在本项目范围内；需要的话在容器前面自行加一层。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `8787`（容器内 `3000`） | 监听端口 |
| `DATA_DIR` | `./data` | 数据目录 |
| `ADMIN_USERNAME` | `admin` | 首次启动初始化的管理员用户名（1–32 字符） |
| `ADMIN_PASSWORD` | `admin123` | 首次启动初始化的管理员密码（至少 8 位） |
| `IMPORT_SAMPLE_DATA` | `false` | 首次启动是否导入示例数据，设为 `true` 开启 |

## 文档

完整文档站：https://hausen1012.github.io/NextNav/

本地预览：

```bash
cd docs-site
npm install
npm run docs:dev
```

内容涵盖功能说明、数据模型、API 契约、部署与配置。

## 功能概览

前台支持分类浏览、链接卡片与快捷菜单、即时搜索、暗色模式、二维码与 PWA 离线访问；管理端涵盖概览看板、两级分类、链接与图标管理、站点/网络/账户设置、数据备份与系统维护。完整行为说明见[文档站](https://hausen1012.github.io/NextNav/features.html)。