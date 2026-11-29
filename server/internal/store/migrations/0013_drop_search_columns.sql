-- Drop unused precomputed search columns
DROP INDEX IF EXISTS idx_link_search;
ALTER TABLE link DROP COLUMN search_text;
ALTER TABLE link DROP COLUMN title_norm;
