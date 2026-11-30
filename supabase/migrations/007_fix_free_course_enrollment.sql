-- ============================================================================
-- Migration 007: Fix is_enrolled in get_courses_catalog() & Add Free Unenroll
-- Bug: Previously, get_courses_catalog() returned is_enrolled = true for all
-- free courses (price_points = 0) and for admins even when the user had never
-- explicitly enrolled, causing all free courses to appear in "Của tôi".
-- Fix: is_enrolled now strictly reflects an actual row in public.enrollments
-- for auth.uid(). Free courses remain accessible via can_access_course(), and
-- users can explicitly enroll (via enroll_course_with_points) or leave a free
-- course (via unenroll_free_course).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_courses_catalog()
RETURNS TABLE (
    id uuid,
    slug text,
    title text,
    school text,
    description text,
    icon text,
    cover_image_url text,
    accent_color text,
    price_points integer,
    free_trial_limit integer,
    is_published boolean,
    sort_order integer,
    created_at timestamptz,
    section_count bigint,
    quiz_count bigint,
    theory_count bigint,
    total_questions bigint,
    is_enrolled boolean,
    trial_used_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        c.id,
        c.slug,
        c.title,
        c.school,
        c.description,
        c.icon,
        c.cover_image_url,
        c.accent_color,
        c.price_points,
        c.free_trial_limit,
        c.is_published,
        c.sort_order,
        c.created_at,
        (SELECT count(*) FROM public.course_sections s WHERE s.course_id = c.id) AS section_count,
        (SELECT count(*) FROM public.lessons l WHERE l.course_id = c.id AND l.type = 'quiz' AND (l.is_published = true OR public.is_admin())) AS quiz_count,
        (SELECT count(*) FROM public.lessons l WHERE l.course_id = c.id AND l.type = 'theory' AND (l.is_published = true OR public.is_admin())) AS theory_count,
        coalesce((SELECT sum(l.question_count) FROM public.lessons l WHERE l.course_id = c.id AND l.type = 'quiz' AND (l.is_published = true OR public.is_admin())), 0) AS total_questions,
        (
            auth.uid() IS NOT NULL
            AND EXISTS (
                SELECT 1
                FROM public.enrollments e
                WHERE e.course_id = c.id
                  AND e.user_id = auth.uid()
            )
        ) AS is_enrolled,
        CASE
            WHEN auth.uid() IS NULL THEN 0::bigint
            ELSE (SELECT count(*) FROM public.course_trial_usage t WHERE t.course_id = c.id AND t.user_id = auth.uid())
        END AS trial_used_count
    FROM public.courses c
    WHERE c.is_published = true OR public.is_admin()
    ORDER BY c.sort_order ASC, c.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION public.unenroll_free_course(p_course_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_deleted integer := 0;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Bạn cần đăng nhập để thực hiện thao tác này.';
    END IF;

    DELETE FROM public.enrollments
    WHERE user_id = v_uid
      AND course_id = p_course_id
      AND source = 'free';

    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    RETURN jsonb_build_object('status', CASE WHEN v_deleted > 0 THEN 'unenrolled' ELSE 'not_found' END);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_courses_catalog() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unenroll_free_course(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
