-- Add editorial decision tracking and final camera-ready Word & PDF file fields to manuscripts
ALTER TABLE public.manuscripts
  ADD COLUMN IF NOT EXISTS editorial_decision text CHECK (editorial_decision IN ('accept', 'minor_revision', 'major_revision', 'reject')),
  ADD COLUMN IF NOT EXISTS decision_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS decision_at timestamptz,
  ADD COLUMN IF NOT EXISTS final_word_url text DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_word_name text DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_pdf_url text DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_pdf_name text DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_submitted_at timestamptz;

-- Allow assigned / invited editors (including associate_editor & section_editor) to view and manage reviews on their manuscripts
CREATE OR REPLACE FUNCTION public.check_manuscript_access_for_review(manuscript_uuid UUID, user_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.manuscripts
    WHERE id = manuscript_uuid
    AND (submitter_id = user_uuid OR editor_id = user_uuid)
  )
  OR EXISTS (
    SELECT 1 FROM public.editor_assignments
    WHERE manuscript_id = manuscript_uuid
    AND editor_id = user_uuid
  );
END;
$$;

DROP POLICY IF EXISTS "reviews_select" ON reviews;
CREATE POLICY "reviews_select" ON reviews FOR SELECT
  TO authenticated USING (
    reviewer_id = auth.uid()
    OR check_manuscript_access_for_review(manuscript_id, auth.uid())
    OR EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
      AND role IN ('admin', 'managing_editor', 'editor_in_chief', 'associate_editor', 'section_editor')
    )
  );

DROP POLICY IF EXISTS "reviews_insert_editor" ON reviews;
CREATE POLICY "reviews_insert_editor" ON reviews FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM manuscripts
      WHERE manuscripts.id = reviews.manuscript_id
      AND (
        manuscripts.editor_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM editor_assignments
          WHERE editor_assignments.manuscript_id = manuscripts.id
          AND editor_assignments.editor_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM profiles
          WHERE id = auth.uid()
          AND role IN ('admin', 'managing_editor', 'editor_in_chief')
        )
      )
    )
  );

DROP POLICY IF EXISTS "reviews_update_reviewer" ON reviews;
CREATE POLICY "reviews_update_reviewer" ON reviews FOR UPDATE
  TO authenticated USING (
    reviewer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM manuscripts
      WHERE manuscripts.id = reviews.manuscript_id
      AND (
        manuscripts.editor_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM editor_assignments
          WHERE editor_assignments.manuscript_id = manuscripts.id
          AND editor_assignments.editor_id = auth.uid()
        )
      )
    )
    OR EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
      AND role IN ('admin', 'managing_editor', 'editor_in_chief')
    )
  ) WITH CHECK (
    reviewer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM manuscripts
      WHERE manuscripts.id = reviews.manuscript_id
      AND (
        manuscripts.editor_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM editor_assignments
          WHERE editor_assignments.manuscript_id = manuscripts.id
          AND editor_assignments.editor_id = auth.uid()
        )
      )
    )
    OR EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
      AND role IN ('admin', 'managing_editor', 'editor_in_chief')
    )
  );

DROP POLICY IF EXISTS "reviews_delete_editor" ON reviews;
CREATE POLICY "reviews_delete_editor" ON reviews FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM manuscripts
      WHERE manuscripts.id = reviews.manuscript_id
      AND (
        manuscripts.editor_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM editor_assignments
          WHERE editor_assignments.manuscript_id = manuscripts.id
          AND editor_assignments.editor_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM profiles
          WHERE id = auth.uid()
          AND role IN ('admin', 'managing_editor', 'editor_in_chief')
        )
      )
    )
  );
