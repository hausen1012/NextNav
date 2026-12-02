-- 链接级打开方式：1 新标签页，0 当前标签页，NULL 跟随站点全局设置。
ALTER TABLE link ADD COLUMN open_in_new_tab INTEGER CHECK (open_in_new_tab IN (0, 1));
