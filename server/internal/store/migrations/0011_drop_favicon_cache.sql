-- Favicon 缓存改为按域名哈希落盘，删除 domain -> icon_path 映射表
DROP TABLE IF EXISTS favicon_cache;
