-- ============================================================================
-- Migration 002: Free Trial Access per Course (free_trial_limit)
-- Admin can set how many quizzes/lessons a user can try for free on paid courses
-- ============================================================================

-- 1. Add free_trial_limit column to courses
ALTER TABLE public.courses
    ADD COLUMN IF NOT EXISTS free_trial_limit integer NOT NULL DEFAULT 0 CHECK (free_trial_limit >= 0);

-- 2. Track per-user trial usage per course/lesson
CREATE TABLE IF NOT EXISTS public.course_trial_usage (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, course_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_trial_usage_user_course ON public.course_trial_usage(user_id, course_id);

ALTER TABLE public.course_trial_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trial_usage_select_own_or_admin" ON public.course_trial_usage;
CREATE POLICY "trial_usage_select_own_or_admin" ON public.course_trial_usage
    FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "trial_usage_admin_all" ON public.course_trial_usage;
CREATE POLICY "trial_usage_admin_all" ON public.course_trial_usage
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 3. Lesson-level access helper (allows full course access OR unlocked trial lesson)
CREATE OR REPLACE FUNCTION public.can_access_lesson(p_lesson_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.lessons l
        WHERE l.id = p_lesson_id
          AND (
              public.is_admin()
              OR (l.is_published = true AND public.can_access_course(l.course_id))
              OR (
                  l.is_published = true
                  AND auth.uid() IS NOT NULL
                  AND EXISTS (
                      SELECT 1
                      FROM public.course_trial_usage t
                      WHERE t.user_id = auth.uid()
                        AND t.lesson_id = l.id
                  )
              )
          )
    );
$$;

-- 4. Update RLS policies on lessons and questions to use can_access_lesson
DROP POLICY IF EXISTS "lessons_select_accessible" ON public.lessons;
CREATE POLICY "lessons_select_accessible" ON public.lessons
    FOR SELECT USING (public.can_access_lesson(id));

DROP POLICY IF EXISTS "questions_select_accessible" ON public.questions;
CREATE POLICY "questions_select_accessible" ON public.questions
    FOR SELECT USING (public.can_access_lesson(lesson_id));

-- 5. Atomic RPC to consume a trial slot for a specific lesson (idempotent per lesson)
CREATE OR REPLACE FUNCTION public.use_course_trial(p_lesson_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_lesson public.lessons%ROWTYPE;
    v_course public.courses%ROWTYPE;
    v_used integer;
BEGIN
    SELECT * INTO v_lesson FROM public.lessons WHERE id = p_lesson_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy bài học hoặc đề thi.';
    END IF;

    SELECT * INTO v_course FROM public.courses WHERE id = v_lesson.course_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy khóa học.';
    END IF;

    -- Already has full access (free course, enrolled, or admin)
    IF public.can_access_course(v_course.id) THEN
        RETURN jsonb_build_object(
            'allowed', true,
            'mode', 'full',
            'used', 0,
            'limit', v_course.free_trial_limit
        );
    END IF;

    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Vui lòng đăng nhập Google để sử dụng lượt học thử miễn phí.';
    END IF;

    IF v_course.free_trial_limit <= 0 THEN
        RAISE EXCEPTION 'Khóa học này không áp dụng học thử. Vui lòng mở khóa bằng Point.';
    END IF;

    -- Already unlocked this specific lesson via trial earlier (do not double charge)
    IF EXISTS (
        SELECT 1 FROM public.course_trial_usage
        WHERE user_id = v_uid AND course_id = v_course.id AND lesson_id = v_lesson.id
    ) THEN
        SELECT count(*) INTO v_used
        FROM public.course_trial_usage
        WHERE user_id = v_uid AND course_id = v_course.id;

        RETURN jsonb_build_object(
            'allowed', true,
            'mode', 'trial_revisit',
            'used', v_used,
            'limit', v_course.free_trial_limit,
            'remaining', greatest(0, v_course.free_trial_limit - v_used)
        );
    END IF;

    -- Lock user profile to avoid concurrent trial race condition
    PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;

    SELECT count(*) INTO v_used
    FROM public.course_trial_usage
    WHERE user_id = v_uid AND course_id = v_course.id;

    IF v_used >= v_course.free_trial_limit THEN
        RAISE EXCEPTION 'Bạn đã dùng hết %/% lượt học thử của khóa học này. Hãy mở khóa toàn bộ khóa học bằng Point.', v_used, v_course.free_trial_limit;
    END IF;

    INSERT INTO public.course_trial_usage (user_id, course_id, lesson_id)
    VALUES (v_uid, v_course.id, v_lesson.id)
    ON CONFLICT (user_id, course_id, lesson_id) DO NOTHING;

    v_used := v_used + 1;

    RETURN jsonb_build_object(
        'allowed', true,
        'mode', 'trial_new',
        'used', v_used,
        'limit', v_course.free_trial_limit,
        'remaining', greatest(0, v_course.free_trial_limit - v_used)
    );
END;
$$;

-- 6. Update get_courses_catalog() to include free_trial_limit & trial_used_count
DROP FUNCTION IF EXISTS public.get_courses_catalog();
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
            public.is_admin()
            OR c.price_points = 0
            OR (
                auth.uid() IS NOT NULL
                AND EXISTS (SELECT 1 FROM public.enrollments e WHERE e.course_id = c.id AND e.user_id = auth.uid())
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

-- 7. Helper RPC to fetch user's already-unlocked trial lesson IDs for a course
CREATE OR REPLACE FUNCTION public.get_course_trial_lessons(p_course_id uuid)
RETURNS TABLE (lesson_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT t.lesson_id
    FROM public.course_trial_usage t
    WHERE t.course_id = p_course_id
      AND t.user_id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.use_course_trial(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_courses_catalog() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_trial_lessons(uuid) TO authenticated;
