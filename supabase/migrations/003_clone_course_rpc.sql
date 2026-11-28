-- ============================================================================
-- Migration 003: Atomic Deep-Clone Course RPC (clone_course)
-- Allows Admin to copy any course (including all sections, lessons, theory
-- content, and questions) into a brand-new independent course in the same
-- or a different university (school).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.clone_course(
    p_source_course_id uuid,
    p_new_title text,
    p_new_slug text,
    p_new_school text,
    p_new_price_points integer DEFAULT NULL,
    p_new_free_trial_limit integer DEFAULT NULL,
    p_new_is_published boolean DEFAULT true,
    p_new_description text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_src public.courses%ROWTYPE;
    v_new_course_id uuid;
    v_title text;
    v_slug text;
    v_school text;
    v_price integer;
    v_trial integer;
    v_desc text;
    v_sort integer;
    v_sec record;
    v_new_sec_id uuid;
    v_sec_map jsonb := '{}'::jsonb;
    v_les record;
    v_mapped_sec_id uuid;
    v_new_les_id uuid;
    v_sections_copied integer := 0;
    v_lessons_copied integer := 0;
    v_questions_copied integer := 0;
    v_q_batch integer := 0;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Chỉ quản trị viên mới có quyền sao chép khóa học.';
    END IF;

    SELECT * INTO v_src FROM public.courses WHERE id = p_source_course_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy khóa học nguồn để sao chép.';
    END IF;

    v_title := trim(coalesce(p_new_title, ''));
    IF v_title = '' THEN
        v_title := v_src.title || ' (Bản sao)';
    END IF;

    v_slug := lower(trim(coalesce(p_new_slug, '')));
    IF v_slug = '' THEN
        RAISE EXCEPTION 'Đường dẫn (slug) không được để trống.';
    END IF;

    IF EXISTS (SELECT 1 FROM public.courses WHERE slug = v_slug) THEN
        RAISE EXCEPTION 'Đường dẫn (slug) "%" đã tồn tại. Vui lòng chọn đường dẫn khác.', v_slug;
    END IF;

    v_school := upper(trim(coalesce(p_new_school, '')));
    IF v_school = '' THEN
        v_school := v_src.school;
    END IF;

    v_price := greatest(0, coalesce(p_new_price_points, v_src.price_points, 0));
    v_trial := greatest(0, coalesce(p_new_free_trial_limit, v_src.free_trial_limit, 0));
    v_desc := coalesce(p_new_description, v_src.description);
    v_sort := coalesce((SELECT max(sort_order) + 1 FROM public.courses), 1);

    -- 1. Create new independent course
    INSERT INTO public.courses (
        slug,
        title,
        school,
        description,
        icon,
        cover_image_url,
        accent_color,
        price_points,
        free_trial_limit,
        is_published,
        sort_order
    )
    VALUES (
        v_slug,
        v_title,
        v_school,
        v_desc,
        v_src.icon,
        v_src.cover_image_url,
        v_src.accent_color,
        v_price,
        v_trial,
        coalesce(p_new_is_published, true),
        v_sort
    )
    RETURNING id INTO v_new_course_id;

    -- 2. Clone sections preserving sort order
    FOR v_sec IN
        SELECT *
        FROM public.course_sections
        WHERE course_id = p_source_course_id
        ORDER BY sort_order ASC, created_at ASC
    LOOP
        INSERT INTO public.course_sections (course_id, title, description, sort_order)
        VALUES (v_new_course_id, v_sec.title, v_sec.description, v_sec.sort_order)
        RETURNING id INTO v_new_sec_id;

        v_sec_map := jsonb_set(v_sec_map, ARRAY[v_sec.id::text], to_jsonb(v_new_sec_id::text));
        v_sections_copied := v_sections_copied + 1;
    END LOOP;

    -- 3. Clone lessons (quiz & theory) + all questions for each lesson
    FOR v_les IN
        SELECT *
        FROM public.lessons
        WHERE course_id = p_source_course_id
        ORDER BY sort_order ASC, created_at ASC
    LOOP
        v_mapped_sec_id := CASE
            WHEN v_les.section_id IS NOT NULL AND (v_sec_map ? v_les.section_id::text)
                THEN (v_sec_map ->> v_les.section_id::text)::uuid
            ELSE NULL
        END;

        INSERT INTO public.lessons (
            course_id,
            section_id,
            type,
            title,
            description,
            icon,
            theory_content,
            question_count,
            sort_order,
            is_published
        )
        VALUES (
            v_new_course_id,
            v_mapped_sec_id,
            v_les.type,
            v_les.title,
            v_les.description,
            v_les.icon,
            v_les.theory_content,
            0,
            v_les.sort_order,
            v_les.is_published
        )
        RETURNING id INTO v_new_les_id;

        v_lessons_copied := v_lessons_copied + 1;

        IF v_les.type = 'quiz' THEN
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
            )
            SELECT
                v_new_les_id,
                q.sort_order,
                q.question_type,
                q.question_text,
                q.image_url,
                q.options,
                q.fill_answer,
                q.explanation,
                q.explanation_image_url
            FROM public.questions q
            WHERE q.lesson_id = v_les.id
            ORDER BY q.sort_order ASC, q.created_at ASC;

            GET DIAGNOSTICS v_q_batch = ROW_COUNT;
            v_questions_copied := v_questions_copied + v_q_batch;
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'id', v_new_course_id,
        'slug', v_slug,
        'title', v_title,
        'school', v_school,
        'sections_copied', v_sections_copied,
        'lessons_copied', v_lessons_copied,
        'questions_copied', v_questions_copied
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.clone_course(uuid, text, text, text, integer, integer, boolean, text) TO authenticated;
