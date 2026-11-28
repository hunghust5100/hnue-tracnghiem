/* ========================================================
   SUPABASE CLIENT & AUTHENTICATION STATE MANAGER
======================================================== */
(function () {
    if (!window.supabase || !window.APP_CONFIG) {
        console.error('Supabase SDK or APP_CONFIG missing.');
        return;
    }

    const sb = window.supabase.createClient(
        window.APP_CONFIG.SUPABASE_URL,
        window.APP_CONFIG.SUPABASE_ANON_KEY,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );

    window.sb = sb;

    const listeners = new Set();

    const AppAuth = {
        user: null,
        profile: null,
        isAdmin: false,
        ready: false,

        onChange(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },

        _notify() {
            listeners.forEach(fn => {
                try { fn(this); } catch (e) { console.error(e); }
            });
        },

        async init() {
            try {
                const { data: { session } } = await sb.auth.getSession();
                this.user = session ? session.user : null;
                if (this.user) {
                    await this.refreshProfile(false);
                }
            } catch (e) {
                console.warn('Auth init warning:', e);
            }

            this.ready = true;
            this._notify();

            sb.auth.onAuthStateChange(async (event, session) => {
                const prevId = this.user ? this.user.id : null;
                this.user = session ? session.user : null;
                const nextId = this.user ? this.user.id : null;

                if (this.user) {
                    await this.refreshProfile(false);
                } else {
                    this.profile = null;
                    this.isAdmin = false;
                }

                // Clean OAuth query/hash params if present
                if (event === 'SIGNED_IN' && (window.location.search.includes('code=') || window.location.hash.includes('access_token='))) {
                    const cleanUrl = window.location.origin + window.location.pathname + (window.location.hash.startsWith('#/') ? window.location.hash : '#/');
                    window.history.replaceState({}, document.title, cleanUrl);
                }

                if (prevId !== nextId || event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
                    this._notify();
                }
            });
        },

        async refreshProfile(notify = true) {
            if (!this.user) {
                this.profile = null;
                this.isAdmin = false;
                if (notify) this._notify();
                return null;
            }
            try {
                const { data, error } = await sb
                    .from('profiles')
                    .select('*')
                    .eq('id', this.user.id)
                    .maybeSingle();

                if (error) throw error;

                if (data) {
                    this.profile = data;
                    this.isAdmin = data.role === 'admin' || (data.email || '').toLowerCase() === window.APP_CONFIG.ADMIN_EMAIL.toLowerCase();
                } else {
                    const fallbackEmail = (this.user.email || '').toLowerCase();
                    this.profile = {
                        id: this.user.id,
                        email: fallbackEmail,
                        full_name: this.user.user_metadata?.full_name || this.user.user_metadata?.name || fallbackEmail.split('@')[0],
                        avatar_url: this.user.user_metadata?.avatar_url || this.user.user_metadata?.picture || '',
                        role: fallbackEmail === window.APP_CONFIG.ADMIN_EMAIL.toLowerCase() ? 'admin' : 'student',
                        points: 0
                    };
                    this.isAdmin = this.profile.role === 'admin';
                }
            } catch (e) {
                console.warn('Could not load profile:', e);
            }
            if (notify) this._notify();
            return this.profile;
        },

        async signInWithGoogle() {
            const redirectTo = window.location.origin + window.location.pathname;
            const { error } = await sb.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo,
                    queryParams: { prompt: 'select_account' }
                }
            });
            if (error) {
                window.showToast && window.showToast('Không thể đăng nhập Google: ' + error.message, 'error');
            }
        },

        async signOut() {
            await sb.auth.signOut();
            this.user = null;
            this.profile = null;
            this.isAdmin = false;
            this._notify();
            window.showToast && window.showToast('Đã đăng xuất thành công.', 'info');
        }
    };

    window.AppAuth = AppAuth;
})();
