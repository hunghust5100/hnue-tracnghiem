-- ============================================================================
-- Migration 011: ViettelPay SMS Automatic Deposit Orders & Webhook Logs
-- ============================================================================

-- 1. Sequence for human-friendly short deposit codes: NAP101, NAP102, ...
CREATE SEQUENCE IF NOT EXISTS public.deposit_order_seq
    START WITH 101
    INCREMENT BY 1
    MINVALUE 101;

-- 2. Deposit Orders table
CREATE TABLE IF NOT EXISTS public.deposit_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_num bigint NOT NULL UNIQUE DEFAULT nextval('public.deposit_order_seq'),
    order_code text NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount_vnd integer NOT NULL CHECK (amount_vnd >= 2000 AND amount_vnd <= 50000000),
    points_amount integer NOT NULL CHECK (points_amount >= 2000),
    received_amount integer NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'expired', 'underpaid')),
    sms_log_id uuid,
    paid_at timestamptz,
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deposit_orders_user ON public.deposit_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deposit_orders_code ON public.deposit_orders(upper(order_code));
CREATE INDEX IF NOT EXISTS idx_deposit_orders_status ON public.deposit_orders(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_deposit_orders_updated_at ON public.deposit_orders;
CREATE TRIGGER trg_deposit_orders_updated_at
    BEFORE UPDATE ON public.deposit_orders
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.deposit_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deposit_orders_select_own_or_admin" ON public.deposit_orders;
CREATE POLICY "deposit_orders_select_own_or_admin" ON public.deposit_orders
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "deposit_orders_admin_all" ON public.deposit_orders;
CREATE POLICY "deposit_orders_admin_all" ON public.deposit_orders
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT ON public.deposit_orders TO authenticated;

-- 3. SMS Webhook Logs table (SHA-256 deduplication)
CREATE TABLE IF NOT EXISTS public.sms_webhook_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sms_hash text NOT NULL UNIQUE,
    sender text NOT NULL DEFAULT '',
    raw_message text NOT NULL DEFAULT '',
    received_at_client text NOT NULL DEFAULT '',
    parsed_amount integer,
    parsed_order_code text NOT NULL DEFAULT '',
    matched_order_id uuid REFERENCES public.deposit_orders(id) ON DELETE SET NULL,
    process_status text NOT NULL DEFAULT 'received',
    note text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sms_logs_created ON public.sms_webhook_logs(created_at DESC);

ALTER TABLE public.sms_webhook_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sms_logs_admin_all" ON public.sms_webhook_logs;
CREATE POLICY "sms_logs_admin_all" ON public.sms_webhook_logs
    FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sms_webhook_logs TO authenticated;

-- 4. Allow 'auto_deposit' in point_transactions.type CHECK constraint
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
        CHECK (type IN ('admin_add', 'admin_deduct', 'course_purchase', 'welcome_bonus', 'auto_deposit'));
END $$;

-- 5. Enable Realtime for deposit_orders (idempotent)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'deposit_orders'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.deposit_orders;
    END IF;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- 6. User RPC: Create (or reuse recent pending) Deposit Order
CREATE OR REPLACE FUNCTION public.create_deposit_order(p_amount integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_amount integer := coalesce(p_amount, 0);
    v_existing public.deposit_orders%ROWTYPE;
    v_seq bigint;
    v_code text;
    v_created public.deposit_orders%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Bạn cần đăng nhập Google để tạo mã nạp Point.';
    END IF;

    IF v_amount < 2000 OR v_amount > 50000000 THEN
        RAISE EXCEPTION 'Số Point nạp phải từ 2.000 P đến 50.000.000 P.';
    END IF;

    -- Reuse recent unexpired pending order with identical amount (last 30 mins)
    SELECT * INTO v_existing
    FROM public.deposit_orders
    WHERE user_id = v_uid
      AND status = 'pending'
      AND amount_vnd = v_amount
      AND expires_at > now()
      AND created_at > (now() - interval '30 minutes')
    ORDER BY created_at DESC
    LIMIT 1;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'id', v_existing.id,
            'order_code', v_existing.order_code,
            'amount_vnd', v_existing.amount_vnd,
            'points_amount', v_existing.points_amount,
            'status', v_existing.status,
            'expires_at', v_existing.expires_at,
            'created_at', v_existing.created_at
        );
    END IF;

    v_seq := nextval('public.deposit_order_seq');
    v_code := 'NAP' || v_seq::text;

    INSERT INTO public.deposit_orders (
        order_num, order_code, user_id, amount_vnd, points_amount, status
    )
    VALUES (
        v_seq, v_code, v_uid, v_amount, v_amount, 'pending'
    )
    RETURNING * INTO v_created;

    RETURN jsonb_build_object(
        'id', v_created.id,
        'order_code', v_created.order_code,
        'amount_vnd', v_created.amount_vnd,
        'points_amount', v_created.points_amount,
        'status', v_created.status,
        'expires_at', v_created.expires_at,
        'created_at', v_created.created_at
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_deposit_order(integer) TO authenticated;

-- 7. Service-role RPC: Atomic SMS deduplication + order matching + point credit
CREATE OR REPLACE FUNCTION public.process_viettel_sms_deposit(
    p_sms_hash text,
    p_sender text,
    p_raw_message text,
    p_received_at text,
    p_parsed_amount integer,
    p_parsed_order_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_log_id uuid;
    v_order public.deposit_orders%ROWTYPE;
    v_profile public.profiles%ROWTYPE;
    v_clean_code text := upper(regexp_replace(trim(coalesce(p_parsed_order_code, '')), '\s+', '', 'g'));
    v_credit integer := 0;
    v_new_balance integer := 0;
BEGIN
    INSERT INTO public.sms_webhook_logs (
        sms_hash, sender, raw_message, received_at_client, parsed_amount, parsed_order_code, process_status
    )
    VALUES (
        p_sms_hash,
        coalesce(p_sender, ''),
        coalesce(p_raw_message, ''),
        coalesce(p_received_at, ''),
        p_parsed_amount,
        v_clean_code,
        'received'
    )
    ON CONFLICT (sms_hash) DO NOTHING
    RETURNING id INTO v_log_id;

    IF v_log_id IS NULL THEN
        RETURN jsonb_build_object('status', 'duplicate');
    END IF;

    IF p_parsed_amount IS NULL OR p_parsed_amount <= 0 THEN
        UPDATE public.sms_webhook_logs
        SET process_status = 'ignored_no_plus_amount',
            note = 'Tin nhắn không phải giao dịch cộng tiền (+).'
        WHERE id = v_log_id;
        RETURN jsonb_build_object('status', 'ignored_no_plus_amount', 'log_id', v_log_id);
    END IF;

    IF v_clean_code = '' THEN
        UPDATE public.sms_webhook_logs
        SET process_status = 'no_order_code',
            note = 'Không tìm thấy mã nạp NAP<ID> trong nội dung chuyển khoản.'
        WHERE id = v_log_id;
        RETURN jsonb_build_object('status', 'no_order_code', 'log_id', v_log_id);
    END IF;

    SELECT * INTO v_order
    FROM public.deposit_orders
    WHERE upper(order_code) = v_clean_code
    FOR UPDATE;

    IF NOT FOUND THEN
        UPDATE public.sms_webhook_logs
        SET process_status = 'order_not_found',
            note = format('Không tìm thấy đơn nạp %s.', v_clean_code)
        WHERE id = v_log_id;
        RETURN jsonb_build_object('status', 'order_not_found', 'order_code', v_clean_code, 'log_id', v_log_id);
    END IF;

    IF v_order.status = 'success' THEN
        UPDATE public.sms_webhook_logs
        SET matched_order_id = v_order.id,
            process_status = 'already_paid',
            note = format('Đơn %s đã được cộng điểm trước đó.', v_order.order_code)
        WHERE id = v_log_id;
        RETURN jsonb_build_object('status', 'already_paid', 'order_code', v_order.order_code, 'log_id', v_log_id);
    END IF;

    IF p_parsed_amount < v_order.amount_vnd THEN
        UPDATE public.deposit_orders
        SET status = 'underpaid',
            received_amount = p_parsed_amount,
            sms_log_id = v_log_id
        WHERE id = v_order.id;

        UPDATE public.sms_webhook_logs
        SET matched_order_id = v_order.id,
            process_status = 'underpaid',
            note = format('Chuyển thiếu tiền: nhận %s VNĐ / đơn %s VNĐ.', p_parsed_amount, v_order.amount_vnd)
        WHERE id = v_log_id;

        RETURN jsonb_build_object(
            'status', 'underpaid',
            'order_code', v_order.order_code,
            'received_amount', p_parsed_amount,
            'expected_amount', v_order.amount_vnd,
            'log_id', v_log_id
        );
    END IF;

    SELECT * INTO v_profile
    FROM public.profiles
    WHERE id = v_order.user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        UPDATE public.sms_webhook_logs
        SET matched_order_id = v_order.id,
            process_status = 'user_not_found',
            note = 'Không tìm thấy hồ sơ người dùng của đơn nạp.'
        WHERE id = v_log_id;
        RETURN jsonb_build_object('status', 'user_not_found', 'log_id', v_log_id);
    END IF;

    -- Rate: 1.000 Point = 1.000 VND (if transferred >= expected, credit exact received VND)
    v_credit := greatest(v_order.points_amount, p_parsed_amount);
    v_new_balance := v_profile.points + v_credit;

    UPDATE public.profiles
    SET points = v_new_balance
    WHERE id = v_order.user_id;

    UPDATE public.deposit_orders
    SET status = 'success',
        received_amount = p_parsed_amount,
        points_amount = v_credit,
        sms_log_id = v_log_id,
        paid_at = now()
    WHERE id = v_order.id;

    INSERT INTO public.point_transactions (
        user_id, amount, balance_after, type, note, created_by
    )
    VALUES (
        v_order.user_id,
        v_credit,
        v_new_balance,
        'auto_deposit',
        format('Nạp Point tự động ViettelPay (%s)', v_order.order_code),
        v_order.user_id
    );

    UPDATE public.sms_webhook_logs
    SET matched_order_id = v_order.id,
        process_status = 'credited',
        note = format('Đã cộng +%s P cho đơn %s.', v_credit, v_order.order_code)
    WHERE id = v_log_id;

    RETURN jsonb_build_object(
        'status', 'credited',
        'order_code', v_order.order_code,
        'user_id', v_order.user_id,
        'credited_points', v_credit,
        'new_balance', v_new_balance,
        'log_id', v_log_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.process_viettel_sms_deposit(text, text, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_viettel_sms_deposit(text, text, text, text, integer, text) TO service_role;

NOTIFY pgrst, 'reload schema';
