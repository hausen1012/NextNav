# 快速开始

开发时前端由 Vite 提供热更新，并通过代理访问 Go 后端；正式运行时前端由单个 Go 二进制内嵌提供。

## 环境要求

- Go 1.23+
- Node 22+

## 一键启动

Windows（PowerShell）：

```powershell
.\dev.ps1
```

Git Bash / macOS / Linux：

```bash
./dev.sh
```

脚本首次运行会自动执行 `npm ci`，随后启动后端 `:8787` 与前端 `:5173`。打开 `http://localhost:5173` 。

| 命令 | 作用 |
|---|---|
| `.\dev.ps1 build` / `./dev.sh build` | 构建前端、内嵌进二进制并在单端口运行 |
| `.\dev.ps1 test` / `./dev.sh test` | 运行 Go 与前端全部测试 |

> Windows 若提示无法加载 `dev.ps1`，执行一次 `powershell -ExecutionPolicy Bypass -File .\dev.ps1` 即可。

## 手动启动

分别启动两个进程：

```bash
# 后端
cd server && go run ./cmd/nextnav

# 前端（另一个终端）
cd web && npm run dev
```

## 首次登录

首次启动会初始化管理员账号，默认用户名 `admin`、密码 `admin123`。正式部署前请通过环境变量设置强密码，详见[配置](./configuration.md)。
