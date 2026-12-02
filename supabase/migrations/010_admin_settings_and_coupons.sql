-- ============================================================================
-- Migration 010: Admin Site Settings, Welcome Bonus Points & Coupons
-- Features:
--   1. public.site_settings (welcome_bonus_points, global_discount_percent,
--      global_promo_enabled, global_promo_text, featured_coupon_code)
--   2. public.coupons + public.coupon_redemptions (all courses or 1 course)
--   3. Updated handle_new_user() to grant configurable welcome_bonus_points
--   4. preview_course_checkout() & updated enroll_course_with_points()
-- ============================================================================

-- 1. SITE SETTINGS (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.site_settings (
    id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    welcome_bonus_points integer NOT NULL DEFAULT 0 CHECK (welcome_bonus_points >= 0),
    global_discount_percent integer NOT NULL DEFAULT 0 CHECK (global_discount_percent >= 0 AND global_discount_percent <= 100),
    global_promo_enabled boolean NOT NULL DEFAULT false,
    global_promo_text text NOT NULL DEFAULT '',
    featured_coupon_code text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
    BEFORE UPDATE ON public.site_settings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.site_settings (
    id, welcome_bonus_points, global_discount_percent,
    global_promo_enabled, global_promo_text, featured_coupon_code
)
VALUES (1, 0, 0, false, '', '')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "site_settings_select_public" ON public.site_settings;
CREATE POLICY "site_settings_select_public" ON public.site_settings
    FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "site_settings_admin_all" ON public.site_settings;
CREATE POLICY "site_settings_admin_all" ON public.site_settings
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.site_settings TO authenticated;

-- 2. COUPONS TABLE
CREATE TABLE IF NOT EXISTS public.coupons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL,
    description text NOT NULL DEFAULT '',
    discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'fixed')),
    discount_value integer NOT NULL CHECK (discount_value > 0),
    max_discount_points integer CHECK (max_discount_points IS NULL OR max_discount_points >= 0),
    scope text NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'course')),
    course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,
    min_price_points integer NOT NULL DEFAULT 0 CHECK (min_price_points >= 0),
    max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
    used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    per_user_limit integer NOT NULL DEFAULT 1 CHECK (per_user_limit >= 1),
    expires_at timestamptz,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT coupons_code_length CHECK (char_length(trim(code)) BETWEEN 2 AND 40),
    CONSTRAINT coupons_percent_max CHECK (discount_type <> 'percent' OR discount_value <= 100),
    CONSTRAINT coupons_scope_course CHECK (scope = 'all' OR course_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_coupons_code_upper ON public.coupons (upper(trim(code)));
CREATE INDEX IF NOT EXISTS idx_coupons_active ON public.coupons (is_active, created_at DESC);

CREATE OR REPLACE FUNCTION public.normalize_coupon_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.code := upper(regexp_replace(trim(coalesce(NEW.code, '')), '\s+', '', 'g'));
    IF NEW.scope = 'all' THEN
        NEW.course_id := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_coupons_normalize ON public.coupons;
CREATE TRIGGER trg_coupons_normalize
    BEFORE INSERT OR UPDATE ON public.coupons
    FOR EACH ROW EXECUTE FUNCTION public.normalize_coupon_fields();

DROP TRIGGER IF EXISTS trg_coupons_updated_at ON public.coupons;
CREATE TRIGGER trg_coupons_updated_at
    BEFORE UPDATE ON public.coupons
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coupons_admin_all" ON public.coupons;
CREATE POLICY "coupons_admin_all" ON public.coupons
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;

-- 3. COUPON REDEMPTIONS TABLE
CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    original_price integer NOT NULL DEFAULT 0,
    discount_amount integer NOT NULL DEFAULT 0,
    final_price integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_user ON public.coupon_redemptions (coupon_id, user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON public.coupon_redemptions (coupon_id, created_at DESC);

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coupon_redemptions_select_own_or_admin" ON public.coupon_redemptions;
CREATE POLICY "coupon_redemptions_select_own_or_admin" ON public.coupon_redemptions
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "coupon_redemptions_admin_all" ON public.coupon_redemptions;
CREATE POLICY "coupon_redemptions_admin_all" ON public.coupon_redemptions
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupon_redemptions TO authenticated;

-- 4. ALLOW 'welcome_bonus' IN point_transactions.type CHECK CONSTRAINT
DO $$
DECLARE
    v_con_name text;
BEGIN
    SELECT con.conname INTO v_con_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'point_transactions'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%type%'
    LIMIT 1;

    IF v_con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.point_transactions DROP CONSTRAINT %I', v_con_name);
    END IF;

    ALTER TABLE public.point_transactions
        ADD CONSTRAINT point_transactions_type_check
        CHECK (type IN ('admin_add', 'admin_deduct', 'course_purchase', 'welcome_bonus'));
END $$;

-- 5. UPDATE handle_new_user() TO AWARD CONFIGURED welcome_bonus_points ONCE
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
    v_existed boolean := false;
    v_bonus integer := 0;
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

    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) INTO v_existed;

    IF NOT v_existed THEN
        SELECT coalesce(welcome_bonus_points, 0)
        INTO v_bonus
        FROM public.site_settings
        WHERE id = 1;
        v_bonus := greatest(0, coalesce(v_bonus, 0));

        INSERT INTO public.profiles (id, email, full_name, avatar_url, role, points)
        VALUES (NEW.id, v_email, v_name, v_avatar, v_role, v_bonus)
        ON CONFLICT (id) DO NOTHING;

        IF v_bonus > 0 THEN
            INSERT INTO public.point_transactions (user_id, amount, balance_after, type, note, created_by)
            VALUES (
                NEW.id,
                v_bonus,
                v_bonus,
                'welcome_bonus',
                'Quà tặng Point khi tạo tài khoản mới',
                NEW.id
            );
        END IF;
    ELSE
        UPDATE public.profiles
        SET
            email = v_email,
            full_name = CASE WHEN public.profiles.full_name = '' THEN v_name ELSE public.profiles.full_name END,
            avatar_url = CASE WHEN v_avatar <> '' THEN v_avatar ELSE public.profiles.avatar_url END,
            role = CASE WHEN v_email = 'nguyenhung99787@gmail.com' THEN 'admin' ELSE public.profiles.role END
        WHERE id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

-- 6. SAFE CHECKOUT PREVIEW RPC (Global discount + Coupon validation)
CREATE OR REPLACE FUNCTION public.preview_course_checkout(
    p_course_id uuid,
    p_coupon_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_course public.courses%ROWTYPE;
    v_settings public.site_settings%ROWTYPE;
    v_global_pct integer := 0;
    v_global_discount integer := 0;
    v_subtotal integer := 0;
    v_clean_code text := upper(regexp_replace(trim(coalesce(p_coupon_code, '')), '\s+', '', 'g'));
    v_coupon public.coupons%ROWTYPE;
    v_user_used integer := 0;
    v_coupon_discount integer := 0;
    v_final integer := 0;
BEGIN
    SELECT * INTO v_course
    FROM public.courses
    WHERE id = p_course_id AND (is_published = true OR public.is_admin());

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', false,
            'error_message', 'Không tìm thấy khóa học.'
        );
    END IF;

    IF v_course.price_points <= 0 THEN
        RETURN jsonb_build_object(
            'valid', true,
            'original_price', 0,
            'global_discount_percent', 0,
            'global_discount_amount', 0,
            'subtotal', 0,
            'coupon_valid', false,
            'coupon_code', '',
            'coupon_discount_amount', 0,
            'coupon_description', '',
            'final_price', 0,
            'error_message', ''
        );
    END IF;

    SELECT * INTO v_settings FROM public.site_settings WHERE id = 1;
    v_global_pct := greatest(0, least(100, coalesce(v_settings.global_discount_percent, 0)));
    v_global_discount := least(
        v_course.price_points,
        round((v_course.price_points::numeric * v_global_pct) / 100.0)::integer
    );
    v_subtotal := greatest(0, v_course.price_points - v_global_discount);

    IF v_clean_code = '' THEN
        RETURN jsonb_build_object(
            'valid', true,
            'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct,
            'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal,
            'coupon_valid', false,
            'coupon_code', '',
            'coupon_discount_amount', 0,
            'coupon_description', '',
            'final_price', v_subtotal,
            'error_message', ''
        );
    END IF;

    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE upper(trim(code)) = v_clean_code
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', false,
            'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct,
            'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal,
            'coupon_valid', false,
            'coupon_code', v_clean_code,
            'coupon_discount_amount', 0,
            'coupon_description', '',
            'final_price', v_subtotal,
            'error_message', 'Mã giảm giá không tồn tại.'
        );
    END IF;

    IF NOT v_coupon.is_active THEN
        RETURN jsonb_build_object(
            'valid', false, 'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct, 'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal, 'coupon_valid', false, 'coupon_code', v_coupon.code,
            'coupon_discount_amount', 0, 'coupon_description', v_coupon.description,
            'final_price', v_subtotal, 'error_message', 'Mã giảm giá hiện đang tạm ngưng.'
        );
    END IF;

    IF v_coupon.expires_at IS NOT NULL AND now() > v_coupon.expires_at THEN
        RETURN jsonb_build_object(
            'valid', false, 'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct, 'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal, 'coupon_valid', false, 'coupon_code', v_coupon.code,
            'coupon_discount_amount', 0, 'coupon_description', v_coupon.description,
            'final_price', v_subtotal, 'error_message', 'Mã giảm giá đã hết hạn sử dụng.'
        );
    END IF;

    IF v_coupon.scope = 'course' AND v_coupon.course_id IS DISTINCT FROM p_course_id THEN
        RETURN jsonb_build_object(
            'valid', false, 'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct, 'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal, 'coupon_valid', false, 'coupon_code', v_coupon.code,
            'coupon_discount_amount', 0, 'coupon_description', v_coupon.description,
            'final_price', v_subtotal, 'error_message', 'Mã giảm giá này không áp dụng cho khóa học này.'
        );
    END IF;

    IF v_course.price_points < v_coupon.min_price_points THEN
        RETURN jsonb_build_object(
            'valid', false, 'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct, 'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal, 'coupon_valid', false, 'coupon_code', v_coupon.code,
            'coupon_discount_amount', 0, 'coupon_description', v_coupon.description,
            'final_price', v_subtotal,
            'error_message', format('Mã áp dụng cho khóa học từ %s Point trở lên.', v_coupon.min_price_points)
        );
    END IF;

    IF v_coupon.max_uses IS NOT NULL AND v_coupon.used_count >= v_coupon.max_uses THEN
        RETURN jsonb_build_object(
            'valid', false, 'original_price', v_course.price_points,
            'global_discount_percent', v_global_pct, 'global_discount_amount', v_global_discount,
            'subtotal', v_subtotal, 'coupon_valid', false, 'coupon_code', v_coupon.code,
            'coupon_discount_amount', 0, 'coupon_description', v_coupon.description,
            'final_price', v_subtotal, 'error_message', 'Mã giảm giá đã hết lượt sử dụng.'
        );
    END IF;

    IF v_uid IS NOT NULL THEN
        SELECT count(*) INTO v_user_used
        FROM public.coupon_redemptions
        WHERE coupon_id = v_coupon.id AND user_id = v_uid;

        IF v_user_used >= v_coupon.per_user_limit THEN
            RETURN jsonb_build_object(
                'valid', false, 'original_price', v_course.price_points,
                'global_discount_percent', v_global_pct, 'global_discount_amount', v_global_discount,
                'subtotal', v_subtotal, 'coupon_valid', false, 'coupon_code', v_coupon.code,
                'coupon_discount_amount', 0, 'coupon_description', v_coupon.description,
                'final_price', v_subtotal, 'error_message', 'Bạn đã dùng hết lượt cho mã giảm giá này.'
            );
        END IF;
    END IF;

    IF v_coupon.discount_type = 'percent' THEN
        v_coupon_discount := round((v_subtotal::numeric * v_coupon.discount_value) / 100.0)::integer;
        IF v_coupon.max_discount_points IS NOT NULL AND v_coupon.max_discount_points > 0 THEN
            v_coupon_discount := least(v_coupon_discount, v_coupon.max_discount_points);
        END IF;
        v_coupon_discount := least(v_subtotal, greatest(0, v_coupon_discount));
    ELSE
        v_coupon_discount := least(v_subtotal, greatest(0, v_coupon.discount_value));
    END IF;

    v_final := greatest(0, v_subtotal - v_coupon_discount);

    RETURN jsonb_build_object(
        'valid', true,
        'original_price', v_course.price_points,
        'global_discount_percent', v_global_pct,
        'global_discount_amount', v_global_discount,
        'subtotal', v_subtotal,
        'coupon_valid', true,
        'coupon_code', v_coupon.code,
        'coupon_discount_amount', v_coupon_discount,
        'coupon_description', v_coupon.description,
        'final_price', v_final,
        'error_message', ''
    );
END;
$$;

-- 7. ATOMIC COURSE UNLOCK / PURCHASE WITH GLOBAL DISCOUNT & COUPON SUPPORT
DROP FUNCTION IF EXISTS public.enroll_course_with_points(uuid);

CREATE OR REPLACE FUNCTION public.enroll_course_with_points(
    p_course_id uuid,
    p_coupon_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_course public.courses%ROWTYPE;
    v_profile public.profiles%ROWTYPE;
    v_settings public.site_settings%ROWTYPE;
    v_global_pct integer := 0;
    v_global_discount integer := 0;
    v_subtotal integer := 0;
    v_clean_code text := upper(regexp_replace(trim(coalesce(p_coupon_code, '')), '\s+', '', 'g'));
    v_coupon public.coupons%ROWTYPE;
    v_has_coupon boolean := false;
    v_user_used integer := 0;
    v_coupon_discount integer := 0;
    v_final_price integer := 0;
    v_new_balance integer := 0;
    v_tx_note text := '';
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Bạn cần đăng nhập để mở khóa khóa học này.';
    END IF;

    SELECT * INTO v_course
    FROM public.courses
    WHERE id = p_course_id AND (is_published = true OR public.is_admin());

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
        RETURN jsonb_build_object(
            'status', 'enrolled',
            'points', v_profile.points,
            'original_price', 0,
            'final_price', 0,
            'discount_total', 0,
            'coupon_code', ''
        );
    END IF;

    SELECT * INTO v_settings FROM public.site_settings WHERE id = 1;
    v_global_pct := greatest(0, least(100, coalesce(v_settings.global_discount_percent, 0)));
    v_global_discount := least(
        v_course.price_points,
        round((v_course.price_points::numeric * v_global_pct) / 100.0)::integer
    );
    v_subtotal := greatest(0, v_course.price_points - v_global_discount);

    IF v_clean_code <> '' THEN
        SELECT * INTO v_coupon
        FROM public.coupons
        WHERE upper(trim(code)) = v_clean_code
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Mã giảm giá "%" không tồn tại.', v_clean_code;
        END IF;
        IF NOT v_coupon.is_active THEN
            RAISE EXCEPTION 'Mã giảm giá "%" hiện đang tạm ngưng.', v_coupon.code;
        END IF;
        IF v_coupon.expires_at IS NOT NULL AND now() > v_coupon.expires_at THEN
            RAISE EXCEPTION 'Mã giảm giá "%" đã hết hạn sử dụng.', v_coupon.code;
        END IF;
        IF v_coupon.scope = 'course' AND v_coupon.course_id IS DISTINCT FROM p_course_id THEN
            RAISE EXCEPTION 'Mã giảm giá "%" không áp dụng cho khóa học này.', v_coupon.code;
        END IF;
        IF v_course.price_points < v_coupon.min_price_points THEN
            RAISE EXCEPTION 'Mã "%" chỉ áp dụng cho khóa học từ % Point trở lên.', v_coupon.code, v_coupon.min_price_points;
        END IF;
        IF v_coupon.max_uses IS NOT NULL AND v_coupon.used_count >= v_coupon.max_uses THEN
            RAISE EXCEPTION 'Mã giảm giá "%" đã hết lượt sử dụng.', v_coupon.code;
        END IF;

        SELECT count(*) INTO v_user_used
        FROM public.coupon_redemptions
        WHERE coupon_id = v_coupon.id AND user_id = v_uid;

        IF v_user_used >= v_coupon.per_user_limit THEN
            RAISE EXCEPTION 'Bạn đã sử dụng hết lượt cho mã giảm giá "%".', v_coupon.code;
        END IF;

        IF v_coupon.discount_type = 'percent' THEN
            v_coupon_discount := round((v_subtotal::numeric * v_coupon.discount_value) / 100.0)::integer;
            IF v_coupon.max_discount_points IS NOT NULL AND v_coupon.max_discount_points > 0 THEN
                v_coupon_discount := least(v_coupon_discount, v_coupon.max_discount_points);
            END IF;
            v_coupon_discount := least(v_subtotal, greatest(0, v_coupon_discount));
        ELSE
            v_coupon_discount := least(v_subtotal, greatest(0, v_coupon.discount_value));
        END IF;

        v_has_coupon := true;
    END IF;

    v_final_price := greatest(0, v_subtotal - v_coupon_discount);

    IF v_profile.points < v_final_price THEN
        RAISE EXCEPTION 'Số dư Point không đủ (cần % Point, hiện có % Point).', v_final_price, v_profile.points;
    END IF;

    v_new_balance := v_profile.points - v_final_price;

    UPDATE public.profiles SET points = v_new_balance WHERE id = v_uid;

    INSERT INTO public.enrollments (user_id, course_id, source, points_paid)
    VALUES (v_uid, p_course_id, 'purchase', v_final_price);

    v_tx_note := 'Mở khóa khóa học: ' || v_course.title;
    IF v_global_pct > 0 AND v_has_coupon THEN
        v_tx_note := v_tx_note || format(' (Giảm toàn trang %s%% + mã %s)', v_global_pct, v_coupon.code);
    ELSIF v_has_coupon THEN
        v_tx_note := v_tx_note || format(' (Áp dụng mã %s)', v_coupon.code);
    ELSIF v_global_pct > 0 THEN
        v_tx_note := v_tx_note || format(' (Giảm toàn trang %s%%)', v_global_pct);
    END IF;

    INSERT INTO public.point_transactions (user_id, amount, balance_after, type, course_id, note, created_by)
    VALUES (v_uid, -v_final_price, v_new_balance, 'course_purchase', p_course_id, v_tx_note, v_uid);

    IF v_has_coupon THEN
        UPDATE public.coupons
        SET used_count = used_count + 1
        WHERE id = v_coupon.id;

        INSERT INTO public.coupon_redemptions (
            coupon_id, user_id, course_id, original_price, discount_amount, final_price
        )
        VALUES (
            v_coupon.id, v_uid, p_course_id, v_course.price_points, (v_global_discount + v_coupon_discount), v_final_price
        );
    END IF;

    RETURN jsonb_build_object(
        'status', 'enrolled',
        'points', v_new_balance,
        'original_price', v_course.price_points,
        'final_price', v_final_price,
        'discount_total', (v_global_discount + v_coupon_discount),
        'coupon_code', CASE WHEN v_has_coupon THEN v_coupon.code ELSE '' END
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.preview_course_checkout(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_course_with_points(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
