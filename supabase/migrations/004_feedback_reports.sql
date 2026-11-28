-- ============================================================================
-- Migration 004: Student Feedback & Bug Reports (feedback_reports)
-- Allows students (logged-in or guest) to submit feedback, bug reports,
-- or question/answer error reports directly to Admin.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.feedback_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    sender_name text NOT NULL DEFAULT '',
    sender_email text NOT NULL DEFAULT '',
    category text NOT NULL DEFAULT 'bug' CHECK (category IN ('bug', 'question_error', 'suggestion', 'other')),
    message text NOT NULL CHECK (char_length(trim(message)) >= 5 AND char_length(message) <= 3000),
    page_url text NOT NULL DEFAULT '',
    course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
    course_title text NOT NULL DEFAULT '',
    lesson_id uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
    lesson_title text NOT NULL DEFAULT '',
    question_ref text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved', 'ignored')),
    admin_note text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedback_status_created ON public.feedback_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON public.feedback_reports(created_at DESC);

DROP TRIGGER IF EXISTS trg_feedback_updated_at ON public.feedback_reports;
CREATE TRIGGER trg_feedback_updated_at
    BEFORE UPDATE ON public.feedback_reports
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Row Level Security
ALTER TABLE public.feedback_reports ENABLE ROW LEVEL SECURITY;

-- Anyone (student or guest) can submit a new report with status='new' and empty admin_note
DROP POLICY IF EXISTS "feedback_insert_public" ON public.feedback_reports;
CREATE POLICY "feedback_insert_public" ON public.feedback_reports
    FOR INSERT TO anon, authenticated
    WITH CHECK (
        status = 'new'
        AND admin_note = ''
        AND (user_id IS NULL OR user_id = auth.uid())
    );

-- Only Admin (or the authenticated sender for their own rows) can read reports
DROP POLICY IF EXISTS "feedback_select_admin_or_own" ON public.feedback_reports;
CREATE POLICY "feedback_select_admin_or_own" ON public.feedback_reports
    FOR SELECT TO authenticated
    USING (public.is_admin() OR user_id = auth.uid());

-- Only Admin can update status / admin_note
DROP POLICY IF EXISTS "feedback_update_admin" ON public.feedback_reports;
CREATE POLICY "feedback_update_admin" ON public.feedback_reports
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Only Admin can delete reports
DROP POLICY IF EXISTS "feedback_delete_admin" ON public.feedback_reports;
CREATE POLICY "feedback_delete_admin" ON public.feedback_reports
    FOR DELETE TO authenticated
    USING (public.is_admin());

GRANT INSERT ON public.feedback_reports TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.feedback_reports TO authenticated;
