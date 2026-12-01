-- Allow authenticated readers to view authors and publication metadata for published manuscripts on ArticleDetailPage
DROP POLICY IF EXISTS "ma_select_published" ON manuscript_authors;
CREATE POLICY "ma_select_published" ON manuscript_authors FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM manuscripts
      WHERE manuscripts.id = manuscript_authors.manuscript_id
      AND manuscripts.status = 'published'
    )
  );

DROP POLICY IF EXISTS "manuscripts_select_published" ON manuscripts;
CREATE POLICY "manuscripts_select_published" ON manuscripts FOR SELECT
  TO authenticated USING (status = 'published');
