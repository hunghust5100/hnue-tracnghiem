-- ============================================================================
-- Migration 006: Schools Directory (public.schools)
-- Supports short name (code, e.g. HNUE), full name (name, e.g. Trường Đại học
-- Sư phạm Hà Nội), URL slug, description, and sort order.
-- Admin can create, update, and delete schools; everyone can read.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.schools (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text UNIQUE NOT NULL CHECK (char_length(trim(code)) >= 1 AND char_length(code) <= 32),
    slug text UNIQUE NOT NULL CHECK (char_length(trim(slug)) >= 1 AND char_length(slug) <= 64),
    name text NOT NULL CHECK (char_length(trim(name)) >= 1 AND char_length(name) <= 200),
    description text NOT NULL DEFAULT '',
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_schools_sort ON public.schools(sort_order ASC, code ASC);

-- Normalize code/slug/name on insert or update
CREATE OR REPLACE FUNCTION public.normalize_school_row()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.code := upper(trim(NEW.code));
    NEW.slug := lower(trim(NEW.slug));
    NEW.name := trim(NEW.name);
    NEW.description := coalesce(trim(NEW.description), '');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_schools_normalize ON public.schools;
CREATE TRIGGER trg_schools_normalize
    BEFORE INSERT OR UPDATE ON public.schools
    FOR EACH ROW EXECUTE FUNCTION public.normalize_school_row();

-- Auto-update updated_at
DROP TRIGGER IF EXISTS trg_schools_updated_at ON public.schools;
CREATE TRIGGER trg_schools_updated_at
    BEFORE UPDATE ON public.schools
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Keep courses.school in sync if admin renames a school's short code
CREATE OR REPLACE FUNCTION public.sync_courses_school_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF upper(trim(OLD.code)) IS DISTINCT FROM upper(trim(NEW.code)) THEN
        UPDATE public.courses
        SET school = NEW.code
        WHERE upper(trim(school)) = upper(trim(OLD.code));
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_schools_sync_courses ON public.schools;
CREATE TRIGGER trg_schools_sync_courses
    AFTER UPDATE OF code ON public.schools
    FOR EACH ROW EXECUTE FUNCTION public.sync_courses_school_code();

-- Row Level Security
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "schools_select_public" ON public.schools;
CREATE POLICY "schools_select_public" ON public.schools
    FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "schools_admin_all" ON public.schools;
CREATE POLICY "schools_admin_all" ON public.schools
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT ON public.schools TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.schools TO authenticated;

-- Seed default universities (HNUE & HUST)
INSERT INTO public.schools (code, slug, name, description, sort_order)
VALUES
    (
        'HNUE',
        'hnue',
        'Trường Đại học Sư phạm Hà Nội',
        'Tổng hợp khóa học và ngân hàng câu hỏi ôn thi trắc nghiệm dành cho sinh viên Trường Đại học Sư phạm Hà Nội.',
        1
    ),
    (
        'HUST',
        'hust',
        'Đại học Bách khoa Hà Nội',
        'Tổng hợp khóa học và tài liệu ôn tập dành cho sinh viên Đại học Bách khoa Hà Nội.',
        2
    )
ON CONFLICT (code) DO NOTHING;

-- Backfill any other school codes already referenced in public.courses
INSERT INTO public.schools (code, slug, name, description, sort_order)
SELECT DISTINCT
    upper(trim(c.school)) AS code,
    regexp_replace(lower(trim(c.school)), '[^a-z0-9]+', '-', 'g') AS slug,
    upper(trim(c.school)) AS name,
    '',
    10
FROM public.courses c
WHERE trim(coalesce(c.school, '')) <> ''
  AND NOT EXISTS (
      SELECT 1 FROM public.schools s WHERE upper(trim(s.code)) = upper(trim(c.school))
  )
ON CONFLICT DO NOTHING;

-- Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
