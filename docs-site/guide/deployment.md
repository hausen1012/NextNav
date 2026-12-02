# 部署

## 单二进制

```bash
make build      # 前端构建 → 内嵌 → bin/nextnav
./bin/nextnav
```

默认监听 `:8787`，可用 `PORT` 覆盖。更新检查与管理端的仓库、文档链接由构建参数 `REPO`（`owner/name`）决定，默认 `hausen1012/NextNav`；其他仓库用 `make build REPO=owner/name`，Docker 构建时传 `--build-arg REPO=owner/name` 覆盖。

## Docker Compose

```bash
cp .env.example .env
docker compose up -d --build
```

宿主机端口由 `HOST_PORT` 控制，默认 `3000`；容器内固定 `PORT=3000`、`DATA_DIR=/app/data`。

## 预构建镜像

```bash
docker run -d \
  --name nextnav \
  --restart unless-stopped \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  ghcr.io/hausen1012/nextnav:latest
```

镜像同时提供 `vX.Y.Z` 与 `X.Y` 版本标签，生产环境建议固定版本号。

## 数据目录

数据库位于 `DATA_DIR/db`，上传图标位于 `DATA_DIR/icons`（`DATA_DIR` 默认 `./data`，容器内 `/app/data`）。备份与恢复通过管理端的导出、导入完成。日志只写 stdout，由 Docker 日志驱动收集。

反向代理与 HTTPS 不在项目范围内，按需在容器前自行配置。
