-- ============================================================================
-- HNUE & HUST Online Exam & Course Platform - Initial Schema
-- Project: sialanjahpdhsvvpzdxy
-- Admin email: nguyenhung99787@gmail.com
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. PROFILES (1-to-1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text UNIQUE NOT NULL,
    full_name text NOT NULL DEFAULT '',
    avatar_url text NOT NULL DEFAULT '',
    role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
    points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. COURSES
CREATE TABLE IF NOT EXISTS public.courses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text UNIQUE NOT NULL,
    title text NOT NULL,
    school text NOT NULL DEFAULT 'HNUE',
    description text NOT NULL DEFAULT '',
    icon text NOT NULL DEFAULT '📚',
    cover_image_url text,
    accent_color text NOT NULL DEFAULT '#1d4ed8',
    price_points integer NOT NULL DEFAULT 0 CHECK (price_points >= 0),
    is_published boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. COURSE SECTIONS (Folders / Chapters)
CREATE TABLE IF NOT EXISTS public.course_sections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_course_sections_course ON public.course_sections(course_id, sort_order);

-- 4. LESSONS (Quizzes & Theory Articles)
CREATE TABLE IF NOT EXISTS public.lessons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    section_id uuid REFERENCES public.course_sections(id) ON DELETE SET NULL,
    type text NOT NULL CHECK (type IN ('quiz', 'theory')),
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    icon text NOT NULL DEFAULT '📝',
    theory_content text NOT NULL DEFAULT '',
    question_count integer NOT NULL DEFAULT 0,
    sort_order integer NOT NULL DEFAULT 0,
    is_published boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lessons_course_section ON public.lessons(course_id, section_id, sort_order);

-- 5. QUESTIONS (Belong to quiz lessons)
CREATE TABLE IF NOT EXISTS public.questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
    sort_order integer NOT NULL DEFAULT 0,
    question_type text NOT NULL DEFAULT 'single' CHECK (question_type IN ('single', 'multiple', 'truefalse', 'fill')),
    question_text text NOT NULL,
    image_url text,
    options jsonb NOT NULL DEFAULT '[]'::jsonb,
    fill_answer text NOT NULL DEFAULT '',
    explanation text NOT NULL DEFAULT '',
    explanation_image_url text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_lesson ON public.questions(lesson_id, sort_order);

-- 6. ENROLLMENTS
CREATE TABLE IF NOT EXISTS public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    source text NOT NULL DEFAULT 'purchase' CHECK (source IN ('free', 'purchase', 'admin_grant')),
    points_paid integer NOT NULL DEFAULT 0,
    granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_user ON public.enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON public.enrollments(course_id);

-- 7. POINT TRANSACTIONS
CREATE TABLE IF NOT EXISTS public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount integer NOT NULL,
    balance_after integer NOT NULL,
    type text NOT NULL CHECK (type IN ('admin_add', 'admin_deduct', 'course_purchase')),
    course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
    note text NOT NULL DEFAULT '',
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_point_tx_user ON public.point_transactions(user_id, created_at DESC);

-- 8. QUIZ ATTEMPTS (Cloud history + wrong question bank per user & course)
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    lesson_id uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
    title text NOT NULL,
    score_10 numeric(4,2) NOT NULL DEFAULT 0,
    correct_count integer NOT NULL DEFAULT 0,
    total_count integer NOT NULL DEFAULT 0,
    wrong_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_course ON public.quiz_attempts(user_id, course_id, created_at DESC);

-- ============================================================================
-- TRIGGERS: updated_at, question_count sync, auth.users -> profiles sync
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_courses_updated_at ON public.courses;
CREATE TRIGGER trg_courses_updated_at
    BEFORE UPDATE ON public.courses
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_lessons_updated_at ON public.lessons;
CREATE TRIGGER trg_lessons_updated_at
    BEFORE UPDATE ON public.lessons
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.sync_lesson_question_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.lessons
        SET question_count = (SELECT count(*) FROM public.questions WHERE lesson_id = NEW.lesson_id)
        WHERE id = NEW.lesson_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.lessons
        SET question_count = (SELECT count(*) FROM public.questions WHERE lesson_id = OLD.lesson_id)
        WHERE id = OLD.lesson_id;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' AND OLD.lesson_id IS DISTINCT FROM NEW.lesson_id THEN
        UPDATE public.lessons
        SET question_count = (SELECT count(*) FROM public.questions WHERE lesson_id = OLD.lesson_id)
        WHERE id = OLD.lesson_id;
        UPDATE public.lessons
        SET question_count = (SELECT count(*) FROM public.questions WHERE lesson_id = NEW.lesson_id)
        WHERE id = NEW.lesson_id;
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_question_count ON public.questions;
CREATE TRIGGER trg_sync_question_count
    AFTER INSERT OR DELETE OR UPDATE OF lesson_id ON public.questions
    FOR EACH ROW EXECUTE FUNCTION public.sync_lesson_question_count();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text;
    v_name text;
    v_avatar text;
    v_role text;
BEGIN
    v_email := lower(coalesce(NEW.email, ''));
    v_name := coalesce(
        NEW.raw_user_meta_data ->> 'full_name',
        NEW.raw_user_meta_data ->> 'name',
        split_part(v_email, '@', 1)
    );
    v_avatar := coalesce(
        NEW.raw_user_meta_data ->> 'avatar_url',
        NEW.raw_user_meta_data ->> 'picture',
        ''
    );
    v_role := CASE WHEN v_email = 'nguyenhung99787@gmail.com' THEN 'admin' ELSE 'student' END;

    INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
    VALUES (NEW.id, v_email, v_name, v_avatar, v_role)
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = CASE WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END,
        avatar_url = CASE WHEN EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE public.profiles.avatar_url END,
        role = CASE WHEN EXCLUDED.email = 'nguyenhung99787@gmail.com' THEN 'admin' ELSE public.profiles.role END;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- SECURITY HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND (role = 'admin' OR lower(email) = 'nguyenhung99787@gmail.com')
    );
$$;

CREATE OR REPLACE FUNCTION public.can_access_course(p_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.courses c
        WHERE c.id = p_course_id
          AND (
              public.is_admin()
              OR (c.is_published = true AND c.price_points = 0)
              OR (
                  c.is_published = true
                  AND auth.uid() IS NOT NULL
                  AND EXISTS (
                      SELECT 1
                      FROM public.enrollments e
                      WHERE e.course_id = c.id
                        AND e.user_id = auth.uid()
                  )
              )
          )
    );
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
    FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only" ON public.profiles
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- COURSES
DROP POLICY IF EXISTS "courses_select_published_or_admin" ON public.courses;
CREATE POLICY "courses_select_published_or_admin" ON public.courses
    FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "courses_admin_all" ON public.courses;
CREATE POLICY "courses_admin_all" ON public.courses
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- COURSE SECTIONS
DROP POLICY IF EXISTS "sections_select_published_or_admin" ON public.course_sections;
CREATE POLICY "sections_select_published_or_admin" ON public.course_sections
    FOR SELECT USING (
        public.is_admin()
        OR EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.is_published = true)
    );

DROP POLICY IF EXISTS "sections_admin_all" ON public.course_sections;
CREATE POLICY "sections_admin_all" ON public.course_sections
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- LESSONS (Content protected by can_access_course)
DROP POLICY IF EXISTS "lessons_select_accessible" ON public.lessons;
CREATE POLICY "lessons_select_accessible" ON public.lessons
    FOR SELECT USING (
        public.is_admin()
        OR (is_published = true AND public.can_access_course(course_id))
    );

DROP POLICY IF EXISTS "lessons_admin_all" ON public.lessons;
CREATE POLICY "lessons_admin_all" ON public.lessons
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- QUESTIONS (Protected by can_access_course)
DROP POLICY IF EXISTS "questions_select_accessible" ON public.questions;
CREATE POLICY "questions_select_accessible" ON public.questions
    FOR SELECT USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.lessons l
            WHERE l.id = lesson_id
              AND l.is_published = true
              AND public.can_access_course(l.course_id)
        )
    );

DROP POLICY IF EXISTS "questions_admin_all" ON public.questions;
CREATE POLICY "questions_admin_all" ON public.questions
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ENROLLMENTS
DROP POLICY IF EXISTS "enrollments_select_own_or_admin" ON public.enrollments;
CREATE POLICY "enrollments_select_own_or_admin" ON public.enrollments
    FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "enrollments_admin_all" ON public.enrollments;
CREATE POLICY "enrollments_admin_all" ON public.enrollments
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- POINT TRANSACTIONS
DROP POLICY IF EXISTS "point_tx_select_own_or_admin" ON public.point_transactions;
CREATE POLICY "point_tx_select_own_or_admin" ON public.point_transactions
    FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "point_tx_admin_all" ON public.point_transactions;
CREATE POLICY "point_tx_admin_all" ON public.point_transactions
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- QUIZ ATTEMPTS
DROP POLICY IF EXISTS "attempts_own_all" ON public.quiz_attempts;
CREATE POLICY "attempts_own_all" ON public.quiz_attempts
    FOR ALL USING (user_id = auth.uid() OR public.is_admin())
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- ============================================================================
-- RPC FUNCTIONS (Public Catalog, Outline, Atomic Enrollment, Admin Actions)
-- ============================================================================

-- 1. Public Course Catalog with Aggregated Stats (No paid content leaked)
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
    is_published boolean,
    sort_order integer,
    created_at timestamptz,
    section_count bigint,
    quiz_count bigint,
    theory_count bigint,
    total_questions bigint,
    is_enrolled boolean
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
        ) AS is_enrolled
    FROM public.courses c
    WHERE c.is_published = true OR public.is_admin()
    ORDER BY c.sort_order ASC, c.created_at ASC;
$$;

-- 2. Public Course Outline (Metadata only, NEVER exposes theory_content or questions)
CREATE OR REPLACE FUNCTION public.get_course_outline(p_course_id uuid)
RETURNS TABLE (
    id uuid,
    course_id uuid,
    section_id uuid,
    type text,
    title text,
    description text,
    icon text,
    question_count integer,
    sort_order integer,
    is_published boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        l.id,
        l.course_id,
        l.section_id,
        l.type,
        l.title,
        l.description,
        l.icon,
        l.question_count,
        l.sort_order,
        l.is_published
    FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.course_id = p_course_id
      AND (c.is_published = true OR public.is_admin())
      AND (l.is_published = true OR public.is_admin())
    ORDER BY l.sort_order ASC, l.created_at ASC;
$$;

-- 3. Atomic Course Unlock / Purchase with Points
CREATE OR REPLACE FUNCTION public.enroll_course_with_points(p_course_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_course public.courses%ROWTYPE;
    v_profile public.profiles%ROWTYPE;
    v_new_balance integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Bạn cần đăng nhập để mở khóa khóa học này.';
    END IF;

    SELECT * INTO v_course FROM public.courses WHERE id = p_course_id AND (is_published = true OR public.is_admin());
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy khóa học.';
    END IF;

    IF EXISTS (SELECT 1 FROM public.enrollments WHERE user_id = v_uid AND course_id = p_course_id) THEN
        SELECT points INTO v_new_balance FROM public.profiles WHERE id = v_uid;
        RETURN jsonb_build_object('status', 'already_enrolled', 'points', v_new_balance);
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy hồ sơ người dùng.';
    END IF;

    IF v_course.price_points = 0 THEN
        INSERT INTO public.enrollments (user_id, course_id, source, points_paid)
        VALUES (v_uid, p_course_id, 'free', 0);
        RETURN jsonb_build_object('status', 'enrolled', 'points', v_profile.points);
    END IF;

    IF v_profile.points < v_course.price_points THEN
        RAISE EXCEPTION 'Số dư Point không đủ (cần % Point, hiện có % Point).', v_course.price_points, v_profile.points;
    END IF;

    v_new_balance := v_profile.points - v_course.price_points;

    UPDATE public.profiles SET points = v_new_balance WHERE id = v_uid;

    INSERT INTO public.enrollments (user_id, course_id, source, points_paid)
    VALUES (v_uid, p_course_id, 'purchase', v_course.price_points);

    INSERT INTO public.point_transactions (user_id, amount, balance_after, type, course_id, note, created_by)
    VALUES (v_uid, -v_course.price_points, v_new_balance, 'course_purchase', p_course_id, 'Mở khóa khóa học: ' || v_course.title, v_uid);

    RETURN jsonb_build_object('status', 'enrolled', 'points', v_new_balance);
END;
$$;

-- 4. Admin: Adjust User Points (+/-)
CREATE OR REPLACE FUNCTION public.admin_adjust_points(p_user_id uuid, p_amount integer, p_note text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin_id uuid := auth.uid();
    v_profile public.profiles%ROWTYPE;
    v_new_balance integer;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Chỉ tài khoản Admin mới có quyền thực hiện thao tác này.';
    END IF;

    IF p_amount = 0 THEN
        RAISE EXCEPTION 'Số Point thay đổi phải khác 0.';
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy người dùng.';
    END IF;

    v_new_balance := v_profile.points + p_amount;
    IF v_new_balance < 0 THEN
        RAISE EXCEPTION 'Số dư sau khi trừ không thể nhỏ hơn 0 (hiện có % Point).', v_profile.points;
    END IF;

    UPDATE public.profiles SET points = v_new_balance WHERE id = p_user_id;

    INSERT INTO public.point_transactions (user_id, amount, balance_after, type, note, created_by)
    VALUES (
        p_user_id,
        p_amount,
        v_new_balance,
        CASE WHEN p_amount > 0 THEN 'admin_add' ELSE 'admin_deduct' END,
        coalesce(nullif(trim(p_note), ''), CASE WHEN p_amount > 0 THEN 'Admin cộng điểm' ELSE 'Admin trừ điểm' END),
        v_admin_id
    );

    RETURN jsonb_build_object('user_id', p_user_id, 'points', v_new_balance);
END;
$$;

-- 5. Admin: Grant Course Access Manually (no point deduction)
CREATE OR REPLACE FUNCTION public.admin_grant_course(p_user_id uuid, p_course_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Chỉ tài khoản Admin mới có quyền thực hiện thao tác này.';
    END IF;

    INSERT INTO public.enrollments (user_id, course_id, source, points_paid, granted_by)
    VALUES (p_user_id, p_course_id, 'admin_grant', 0, auth.uid())
    ON CONFLICT (user_id, course_id) DO NOTHING;

    RETURN jsonb_build_object('status', 'granted');
END;
$$;

-- 6. Admin: Revoke Course Access
CREATE OR REPLACE FUNCTION public.admin_revoke_course(p_user_id uuid, p_course_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Chỉ tài khoản Admin mới có quyền thực hiện thao tác này.';
    END IF;

    DELETE FROM public.enrollments
    WHERE user_id = p_user_id AND course_id = p_course_id;

    RETURN jsonb_build_object('status', 'revoked');
END;
$$;

-- 7. Admin: Bulk Replace Questions for a Quiz Lesson (Transactional)
CREATE OR REPLACE FUNCTION public.admin_replace_lesson_questions(p_lesson_id uuid, p_questions jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item jsonb;
    v_idx integer := 0;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Chỉ tài khoản Admin mới có quyền thực hiện thao tác này.';
    END IF;

    DELETE FROM public.questions WHERE lesson_id = p_lesson_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(coalesce(p_questions, '[]'::jsonb))
    LOOP
        v_idx := v_idx + 1;
        INSERT INTO public.questions (
            lesson_id,
            sort_order,
            question_type,
            question_text,
            image_url,
            options,
            fill_answer,
            explanation,
            explanation_image_url
        ) VALUES (
            p_lesson_id,
            v_idx,
            coalesce(v_item ->> 'question_type', 'single'),
            coalesce(v_item ->> 'question_text', ''),
            nullif(coalesce(v_item ->> 'image_url', ''), ''),
            coalesce(v_item -> 'options', '[]'::jsonb),
            coalesce(v_item ->> 'fill_answer', ''),
            coalesce(v_item ->> 'explanation', ''),
            nullif(coalesce(v_item ->> 'explanation_image_url', ''), '')
        );
    END LOOP;

    UPDATE public.lessons SET question_count = v_idx WHERE id = p_lesson_id;
    RETURN v_idx;
END;
$$;

-- Grant EXECUTE permissions on RPCs
GRANT EXECUTE ON FUNCTION public.get_courses_catalog() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_outline(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_course_with_points(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_points(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grant_course(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_course(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_replace_lesson_questions(uuid, jsonb) TO authenticated;

-- ============================================================================
-- STORAGE BUCKET FOR COMPRESSED IMAGES (course-media)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'course-media',
    'course-media',
    true,
    2097152, -- 2 MB max per compressed image
    ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "course_media_public_read" ON storage.objects;
CREATE POLICY "course_media_public_read" ON storage.objects
    FOR SELECT USING (bucket_id = 'course-media');

DROP POLICY IF EXISTS "course_media_admin_insert" ON storage.objects;
CREATE POLICY "course_media_admin_insert" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'course-media' AND public.is_admin());

DROP POLICY IF EXISTS "course_media_admin_update" ON storage.objects;
CREATE POLICY "course_media_admin_update" ON storage.objects
    FOR UPDATE USING (bucket_id = 'course-media' AND public.is_admin());

DROP POLICY IF EXISTS "course_media_admin_delete" ON storage.objects;
CREATE POLICY "course_media_admin_delete" ON storage.objects
    FOR DELETE USING (bucket_id = 'course-media' AND public.is_admin());
