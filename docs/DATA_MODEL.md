# NextNav 数据模型

配套 [FEATURES.md](FEATURES.md)。本文件是 schema 的权威定义，改字段先改这里。

---

## 0. 通用约定

| 项 | 约定 |
|---|---|
| 数据库 | SQLite 3，单文件 `data/nextnav.db`，`journal_mode = WAL`，`foreign_keys = ON` |
| 主键 | `INTEGER PRIMARY KEY AUTOINCREMENT`。备份导入时由服务端重新映射 id |
| 时间 | **INTEGER，Unix 毫秒**（UTC）。不用文本时间，避免时区与排序问题 |
| 布尔 | INTEGER 0/1，DDL 带 `CHECK` 约束 |
| 枚举 | TEXT + `CHECK ... IN (...)`，取值在本文档列全 |
| 文本编码 | 全部 UTF-8；比较与匹配前由服务端统一转小写 |
| 删除 | 硬删除。分类删除由接口显式决定连带删除还是移动链接（见 API） |
| 迁移 | 内嵌 `migrations/0001_init.sql` 起，按文件名排序执行，`PRAGMA user_version` 记录版本号 |

---

## 1. 表定义

### 1.1 setting

键值表，存站点级配置。

```sql
CREATE TABLE setting (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

已定义的 key：

| key | 类型 | 默认 | 说明 |
|---|---|---|---|
| `site.name` | string | `NextNav` | 站点名 |
| `site.brand_text` | string | `极简个人导航系统` | 页头品牌文案 |
| `site.description` | string | `""` | 副标题 |
| `site.backgroundLight` | string | `""` | 亮色背景，CSS 色值或图片路径 |
| `site.backgroundDark` | string | `""` | 暗色背景，CSS 色值或图片路径 |
| `site.logo_path` | string | `""` | 自定义 logo 路径，空表示用文字字标 |
| `site.favicon_service_url` | string | `""` | 全局 Favicon 服务地址模板（支持 `{domain}` 占位符或前缀） |
| `favicon.allowed_domains` | string | `""` | Favicon 可访问域名白名单，逗号或换行分隔；空表示仅本站可用 |
| `link.open_in_new_tab` | bool | `true` | 点击卡片打开方式 |
| `check.interval` | string | 取自环境变量 | 最近一次生效的检测间隔，仅用于展示 |
| `api.token` | string | `""` | API 访问令牌明文，空表示未配置 |
| `secret.cookie_key` | string | 首次启动生成 | 会话 cookie 的 HMAC 密钥（32 字节随机，hex 存储） |

> `site.background` 仅在 `site.backgroundLight` 为空时作为亮色回退读取，不再写入。

> `secret.*` 在备份导出时**必须剔除**，否则导出的文件等于泄露会话密钥。

令牌格式：32 位 base62 随机字符（约 190 位熵），明文存于 `api.token`，校验时做常量时间比较。

### 1.2 admin

单行表，`CHECK (id = 1)` 从结构上保证只有一个管理员。

```sql
CREATE TABLE admin (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,   -- argon2id，格式 $argon2id$v=19$m=...,t=...,p=...$salt$hash
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
```

「是否已安装」= `SELECT COUNT(*) FROM admin` 是否为 0。安装向导只在该值为 0 时可用。

### 1.3 category

两级结构：`parent_id IS NULL` 为一级分类，非空为二级子分类。**服务端必须保证**：

- 父级自身必须是 `parent_id IS NULL`（不支持三级）
- 不能把分类设成自己的父级
- 一级分类**允许直接挂链接**（首页把它当作一个有链接的区块）

```sql
CREATE TABLE category (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  icon_path   TEXT,                                  -- 图标：相对 data/ 的路径、外部 URL、emoji 或图标名，可空
  parent_id   INTEGER REFERENCES category(id) ON DELETE CASCADE,
  sort        INTEGER NOT NULL DEFAULT 10,           -- 排序值，数字越小越靠前，相同按添加时间先后排序
  is_private  INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0,1)),
  description TEXT,                                  -- 分类描述，可空
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX idx_category_parent_sort ON category(parent_id, sort);
```

### 1.4 link

```sql
CREATE TABLE link (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id     INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
  title           TEXT    NOT NULL,
  url             TEXT    NOT NULL,
  backup_url      TEXT,
  description     TEXT,
  icon_path       TEXT,
  icon_source     TEXT CHECK (icon_source IN ('upload','fetched','placeholder')),
  icon_url        TEXT,
  sort            INTEGER NOT NULL DEFAULT 10,
  is_private      INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0,1)),
  -- 最近一次检测结果，每次检测覆盖上一次，列表页直接读取
  last_status     TEXT    NOT NULL DEFAULT 'unknown'
                          CHECK (last_status IN ('ok','warn','dead','unknown')),
  last_checked_at INTEGER,
  http_status     INTEGER,                       -- 无响应时为 NULL
  latency_ms      INTEGER,
  error_type      TEXT CHECK (error_type IN
                        ('dns','timeout','tls','http','refused','redirect','other')),
  -- 搜索索引，写入时生成，见第 3 节
  title_norm      TEXT    NOT NULL,
  host            TEXT    NOT NULL,
  search_text     TEXT    NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE INDEX idx_link_category_sort ON link(category_id, sort);
CREATE INDEX idx_link_search        ON link(search_text);
CREATE INDEX idx_link_status        ON link(last_status);
```

要点：

- **`url` 在同一分类下唯一**（`idx_link_category_url`）。同一站点可在不同分类重复收录；同分类重复写入返回 `409 duplicate_link`。
- `icon_source = 'upload'` 时 `icon_path` 必填；`'placeholder'` 表示走前端首字母渲染。
- `icon_path` 存相对 `data/` 的本地上传图标路径（如 `icons/asset/ab/cd/...`）；`icon_url` 存直接配置的外部图标链接或站内 Favicon 抓取接口（如 `/api/favicon/...`）。若同时配置优先展示本地图标。
- 检测明细统一存于 `link`；`updated_at` 仅表示用户编辑时间，检测不改写。
- `last_status` 与 `ok` 的映射：2xx / 3xx 最终落到 2xx 为 `ok`；超时、DNS、TLS、连接拒绝、4xx / 5xx、重定向过多为 `dead`；请求成功但耗时 > 5s 为 `warn`。UI 上 `warn` 用黄色角标、`dead` 用红色角标。

---

## 2. 排序（sort）

- 同一作用域内排序：分类的兄弟节点共享 `parent_id`，链接共享 `category_id`。
- 新增分类与链接时未显式指定 `sort` 则默认为 `10`。排序字段相同时按添加时间先后（`created_at ASC, id ASC`）排序。
- 支持在编辑弹窗中直接修改 `sort` 数字调整相对顺序。

---

## 3. 搜索索引

写入（新增 / 编辑）时由服务端重新计算以下字段并更新：

| 字段 | 生成规则 | 例子（标题「微信」域名 `weixin.qq.com`） |
|---|---|---|
| `title_norm` | 标题转小写、去首尾空格 | `微信` |
| `host` | URL 的 host，小写，去 `www.` | `weixin.qq.com` |
| `search_text` | 标题 + 域名 + 描述 + 分类名，全部小写，空格拼接 | `微信 weixin.qq.com 即时通讯 社交…` |

检索由前端基于 `GET /api/home` 的返回数据即时过滤，匹配标题、域名、描述与分类名，服务端不执行关键词查询；`search_text` 含分类名，分类改名时同步重算其下链接。

---

## 4. 图标存储

```
data/
  nextnav.db
  icons/
    asset/
      ab/cd/abcdef0123456789.webp   ← 文件名 = 内容 sha256 前 16 位
    favicon/
      ab/cd/<sha256(domain)>.<ext>  ← /api/favicon 的域名缓存
```

- 路径规则：`icons/asset/<hash前2位>/<hash第3-4位>/<hash16>.<ext>`，避免单目录文件过多。
- 同内容永远同路径，因此可以 `Cache-Control: public, max-age=31536000, immutable`。
- 允许类型：`png` / `jpeg` / `webp` / `ico`。**禁止 SVG**（可内嵌脚本，作为图片返回仍有风险）。
- 上传限制：单文件 ≤ 1 MB。抓取 favicon 同样走此限制，超限按失败处理。
- `icon_path` 存相对 `data/` 的路径（如 `icons/asset/ab/cd/....webp`），对外 URL 为 `/icons/asset/ab/cd/....webp`。
- 引用计数：链接、分类与 `site.logo_path` 都算引用。删除链接、清除图标或换 Logo 时，若文件引用归零则立即删除；管理端「图标管理」页展示每个文件的体积与引用来源，可删除未引用文件，`POST /api/icons/purge` 批量回收其余孤立文件。
- `/api/favicon` 缓存存放于 `icons/favicon/<sha256(domain)前2位>/<第3-4位>/<sha256(domain)>.<ext>`，不参与 `icons/asset` 的引用计数与清理，可通过 `POST /api/icons/favicon-cache/purge` 清空后重新抓取。

---

## 5. 备份文件格式

`GET /api/backup/export` 下载的 JSON：

```json
{
  "format": "nextnav-backup",
  "version": 1,
  "exportedAt": 1764000000000,
  "settings": { "site.name": "NextNav", "site.description": "" },
  "categories": [
    { "ref": "c1", "name": "开发", "parentRef": null, "sort": 1000, "isPrivate": false, "iconPath": null },
    { "ref": "c2", "name": "代码托管", "parentRef": "c1", "sort": 1000, "isPrivate": false, "iconPath": null }
  ],
  "links": [
    { "categoryRef": "c2", "title": "GitHub", "url": "https://github.com",
      "backupUrl": null, "description": "代码托管", "iconPath": null,
      "sort": 1000, "isPrivate": false }
  ]
}
```

约定：

- 分类用 `ref`/`parentRef` 表达层级，**不导出数据库 id**，避免导入到另一实例时冲突。
- `settings` 导出全部设置并剔除 `secret.*`；`site.logo_path` 随 JSON 导出但不含图片文件，导入后文件缺失则回退文字字标。
- 不导出检测结果与 `admin`；`api.token` 随 `settings` 一起导出。
- 导入 `merge` 的匹配规则：分类按「`name` + 父级」匹配，链接按「`url` + 所属分类」匹配；匹配到则更新，未匹配则新建。`replace` 先清空分类与链接再全量写入。

---

## 6. 初始数据

`IMPORT_SAMPLE_DATA` 为真时，首次启动写入 `server/internal/store/sample.go` 定义的示例分类与链接。

- 分类与链接同一事务写入，任一失败整体回滚。
- 示例数据写入后立即返回，**图标抓取异步进行**，不阻塞安装完成。

---

## 7. 迁移清单

| 版本 | 内容 |
|---|---|
| 0001_init | 上述全部表、索引、`PRAGMA user_version = 1` |
| 0002_category_description | `category` 表新增 `description TEXT` 字段，`PRAGMA user_version = 2` |
| 0003_link_unique_url | 同分类同 URL 软校验处理，`PRAGMA user_version = 3` |
| 0004_drop_pinyin | 移除拼音辅助字段，`PRAGMA user_version = 4` |
| 0005_drop_clicks | 移除点击统计字段，`PRAGMA user_version = 5` |
| 0006_favicon_cache | 新增 `favicon_cache` 缓存表，`PRAGMA user_version = 6` |
| 0007_link_icon_url | `link` 表新增独立 `icon_url TEXT` 图标链接字段，`PRAGMA user_version = 7` |
| 0008_drop_is_sample | 移除 `category` / `link` 的示例标记字段，`PRAGMA user_version = 8` |
| 0009_drop_link_check | 最近一次检测详情迁入 `link`，删除 `link_check` 表，`PRAGMA user_version = 9` |
| 0010_drop_api_token | 删除 `api_token` 表，令牌改存 `setting.api.token`，`PRAGMA user_version = 10` |
| 0011_drop_favicon_cache | Favicon 缓存改为按域名哈希落盘，删除 `favicon_cache` 表，`PRAGMA user_version = 11` |
| 0012_unify_icon_dirs | 图标路径统一到 `icons/asset` 与 `icons/favicon`，重写存量路径，`PRAGMA user_version = 12` |

后续变更一律新增 `000N_*.sql`，不改历史文件。启动时在事务内逐版本执行，失败则回滚并拒绝启动（打印到 stderr）。SQL 迁移完成后搬迁 `icons/` 根哈希目录与 `favicon-cache/` 的存量文件，搬迁可重复执行。