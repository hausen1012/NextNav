-- 图标文件统一到 icons/asset 与 icons/favicon 子目录。
UPDATE link
   SET icon_path = 'icons/asset/' || substr(icon_path, 7)
 WHERE icon_path LIKE 'icons/%'
   AND icon_path NOT LIKE 'icons/asset/%'
   AND icon_path NOT LIKE 'icons/favicon/%';

UPDATE category
   SET icon_path = 'icons/asset/' || substr(icon_path, 7)
 WHERE icon_path LIKE 'icons/%'
   AND icon_path NOT LIKE 'icons/asset/%'
   AND icon_path NOT LIKE 'icons/favicon/%';

UPDATE setting
   SET value = 'icons/asset/' || substr(value, 7)
 WHERE key = 'site.logo_path'
   AND value LIKE 'icons/%'
   AND value NOT LIKE 'icons/asset/%'
   AND value NOT LIKE 'icons/favicon/%';
