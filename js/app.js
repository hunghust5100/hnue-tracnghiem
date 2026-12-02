/* ========================================================
   LÀM CHỦ MỘT ĐÊM — MAIN ROUTER, HOME, 2-COL COURSE PAGE & SUPPORT/TOP-UP
======================================================== */
(function () {
    let catalogCache = [];
    let schoolsCache = [];
    let homeFilter = { search: '', price: 'ALL' };
    let schoolPageState = { schoolParam: null, school: null, search: '', price: 'ALL' };

    let confirmCallback = null;
    let pendingQuizLesson = null;
    let selectedStartMode = 'instant';
    let mockContext = { course: null, sectionId: null, sectionTitle: null, count: 20, time: 15, mode: 'instant' };
    let retakeContext = { course: null, mode: 'submit' };
    let currentCourseDetail = null;
    let splashDismissed = false;

    let siteSettings = {
        welcome_bonus_points: 0,
        global_discount_percent: 0,
        global_promo_enabled: false,
        global_promo_text: '',
        featured_coupon_code: ''
    };
    let siteSettingsLoadedAt = 0;
    let courseCheckoutCoupon = { courseId: null, code: '', preview: null, errorMsg: '' };
    const PROMO_DISMISS_KEY = 'lcmd_promo_dismissed_v1';
    let activeDepositOrder = null;
    let depositPollTimer = null;
    let depositRealtimeSub = null;

    function stopDepositTracking() {
        if (depositPollTimer) {
            clearInterval(depositPollTimer);
            depositPollTimer = null;
        }
        if (depositRealtimeSub && window.sb && typeof window.sb.removeChannel === 'function') {
            try { window.sb.removeChannel(depositRealtimeSub); } catch {}
        }
        depositRealtimeSub = null;
    }

    function getPromoSignature() {
        return JSON.stringify({
            pct: Number(siteSettings.global_discount_percent || 0),
            txt: String(siteSettings.global_promo_text || ''),
            code: String(siteSettings.featured_coupon_code || '')
        });
    }

    function getEffectiveCoursePricing(course) {
        const originalPrice = Math.max(0, Number(course?.price_points || 0));
        if (originalPrice <= 0) {
            return { originalPrice: 0, globalPct: 0, globalDiscount: 0, finalPrice: 0 };
        }
        const globalPct = Math.max(0, Math.min(100, Number(siteSettings.global_discount_percent || 0)));
        const globalDiscount = Math.min(originalPrice, Math.round((originalPrice * globalPct) / 100));
        const finalPrice = Math.max(0, originalPrice - globalDiscount);
        return { originalPrice, globalPct, globalDiscount, finalPrice };
    }

    function renderPromoBanner(viewName = null) {
        const bar = document.getElementById('site-promo-bar');
        if (!bar) return;
        const activeView = viewName || getActiveViewName();
        const enabled = Boolean(siteSettings.global_promo_enabled);
        const txt = String(siteSettings.global_promo_text || '').trim();
        const code = String(siteSettings.featured_coupon_code || '').trim().toUpperCase();
        const pct = Number(siteSettings.global_discount_percent || 0);

        if (!enabled || activeView === 'admin' || (!txt && !code && pct <= 0)) {
            bar.classList.add('hidden');
            bar.innerHTML = '';
            return;
        }

        try {
            if (sessionStorage.getItem(PROMO_DISMISS_KEY) === getPromoSignature()) {
                bar.classList.add('hidden');
                return;
            }
        } catch {}

        const displayMsg = txt || (pct > 0 ? `Ưu đãi toàn trang: Giảm ${pct}% tất cả khóa học có phí!` : `Nhập mã ${code} để được giảm giá khóa học!`);
        bar.innerHTML = `
            <div class="container site-promo-inner">
                <div class="site-promo-content">
                    <span class="site-promo-badge">${Icons.tag(13)} KHUYẾN MÃI</span>
                    <span class="site-promo-text">${escapeHTML(displayMsg)}</span>
                    ${code ? `
                        <button type="button" class="site-promo-code-btn" onclick="AppUI.copyFeaturedCoupon('${escapeHTML(code)}')" title="Bấm để sao chép mã giảm giá">
                            <span>Mã: <strong>${escapeHTML(code)}</strong></span>
                            ${Icons.copy(12)}
                        </button>
                    ` : ''}
                </div>
                <button type="button" class="site-promo-close" onclick="AppUI.dismissPromoBanner()" aria-label="Đóng thông báo">${Icons.x(14)}</button>
            </div>
        `;
        bar.classList.remove('hidden');
    }

    function dismissPromoBanner() {
        try { sessionStorage.setItem(PROMO_DISMISS_KEY, getPromoSignature()); } catch {}
        const bar = document.getElementById('site-promo-bar');
        if (bar) bar.classList.add('hidden');
    }

    function copyFeaturedCoupon(code) {
        if (!code) return;
        navigator.clipboard?.writeText(code).then(() => {
            window.showToast(`Đã sao chép mã ${code}. Dán vào ô Mã giảm giá khi mở khóa học!`, 'success');
        }).catch(() => {
            window.showToast(`Mã giảm giá: ${code}`, 'info');
        });
    }

    async function loadSiteSettings(force = false) {
        if (!force && siteSettingsLoadedAt && Date.now() - siteSettingsLoadedAt < 60 * 1000) {
            return siteSettings;
        }
        try {
            const { data, error } = await window.sb
                .from('site_settings')
                .select('welcome_bonus_points, global_discount_percent, global_promo_enabled, global_promo_text, featured_coupon_code')
                .eq('id', 1)
                .maybeSingle();
            if (!error && data) {
                siteSettings = {
                    welcome_bonus_points: Number(data.welcome_bonus_points || 0),
                    global_discount_percent: Number(data.global_discount_percent || 0),
                    global_promo_enabled: Boolean(data.global_promo_enabled),
                    global_promo_text: String(data.global_promo_text || ''),
                    featured_coupon_code: String(data.featured_coupon_code || '')
                };
            }
            siteSettingsLoadedAt = Date.now();
        } catch {}
        renderPromoBanner();
        return siteSettings;
    }

    async function refreshSiteSettings() {
        await loadSiteSettings(true);
        const view = getActiveViewName();
        if (view === 'home') renderCourseCardsGrid();
        else if (view === 'school') renderSchoolCourseCardsGrid();
        else if (view === 'course' && currentCourseDetail) await renderCourseDetailView(currentCourseDetail.slug);
    }

    /* ---------- Top Progress Bar & White Splash ---------- */
    const TopLoader = {
        _timer: null,
        start() {
            const bar = document.getElementById('top-loading-bar');
            if (!bar) return;
            clearTimeout(this._timer);
            bar.classList.remove('finishing');
            bar.style.width = '';
            void bar.offsetWidth;
            bar.classList.add('active');
        },
        done() {
            const bar = document.getElementById('top-loading-bar');
            if (!bar) return;
            bar.classList.remove('active');
            bar.classList.add('finishing');
            this._timer = setTimeout(() => {
                bar.classList.remove('finishing');
                bar.style.width = '0%';
            }, 320);
        }
    };
    window.TopLoader = TopLoader;

    function dismissSplash() {
        if (splashDismissed) return;
        splashDismissed = true;
        const splash = document.getElementById('app-splash');
        if (!splash) return;
        setTimeout(() => {
            splash.classList.add('done');
            setTimeout(() => splash.remove(), 420);
        }, 140);
    }

    function renderHomeSkeleton() {
        return `
            <div style="margin-bottom:18px;">
                <div class="skeleton" style="height:28px; width:240px; margin-bottom:8px;"></div>
                <div class="skeleton" style="height:15px; width:190px;"></div>
            </div>
            <div class="skeleton-bar">
                <div class="skeleton" style="height:40px; flex:1; min-width:200px; border-radius:10px;"></div>
                <div class="skeleton" style="height:40px; width:190px; border-radius:10px;"></div>
                <div class="skeleton" style="height:40px; width:260px; border-radius:10px;"></div>
            </div>
            <div class="courses-square-grid">
                ${Array(4).fill(0).map(() => `
                    <div class="skeleton-card">
                        <div class="skeleton skeleton-card-visual"></div>
                        <div class="skeleton-card-body">
                            <div class="skeleton" style="height:18px; width:75%;"></div>
                            <div class="skeleton" style="height:13px; width:92%;"></div>
                            <div class="skeleton" style="height:13px; width:55%;"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderSchoolSkeleton() {
        return `
            <div class="skeleton" style="height:16px; width:210px; margin-bottom:16px;"></div>
            <div class="skeleton-breakdown">
                <div class="skeleton" style="height:22px; width:72px; margin-bottom:10px;"></div>
                <div class="skeleton" style="height:30px; width:48%; margin-bottom:16px;"></div>
                <div class="skeleton-metrics-grid">
                    <div class="skeleton" style="height:68px;"></div>
                    <div class="skeleton" style="height:68px;"></div>
                    <div class="skeleton" style="height:68px;"></div>
                    <div class="skeleton" style="height:68px;"></div>
                </div>
            </div>
            <div class="courses-square-grid">
                ${Array(4).fill(0).map(() => `
                    <div class="skeleton-card">
                        <div class="skeleton skeleton-card-visual"></div>
                        <div class="skeleton-card-body">
                            <div class="skeleton" style="height:18px; width:75%;"></div>
                            <div class="skeleton" style="height:13px; width:92%;"></div>
                            <div class="skeleton" style="height:13px; width:55%;"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderCourseSkeleton() {
        return `
            <div class="course-detail-layout">
                <div>
                    <div class="skeleton-breakdown">
                        <div class="skeleton" style="height:28px; width:58%; margin-bottom:12px;"></div>
                        <div class="skeleton" style="height:15px; width:82%;"></div>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:12px;">
                        <div class="skeleton" style="height:62px; border-radius:14px;"></div>
                        <div class="skeleton" style="height:62px; border-radius:14px;"></div>
                        <div class="skeleton" style="height:62px; border-radius:14px;"></div>
                    </div>
                </div>
                <div class="skeleton" style="height:360px; border-radius:18px;"></div>
            </div>
        `;
    }

    /* ---------- Global Utilities ---------- */
    window.copyTextValue = function (val, label) {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(val).then(() => {
                window.showToast(`Đã sao chép ${label}: ${val}`, 'success');
            }).catch(() => window.showToast(`${label}: ${val}`, 'info'));
        } else {
            window.showToast(`${label}: ${val}`, 'info');
        }
    };

    window.copySTK = function () {
        const b = window.APP_CONFIG.BANK_INFO;
        window.copyTextValue(b.account, `STK TPBank (${b.owner})`);
    };

    window.copyZalo = function () {
        window.copyTextValue(window.APP_CONFIG.ZALO_PHONE, 'Số Zalo Admin');
    };

    window.showToast = function (message, type = 'info') {
        const wrap = document.getElementById('toast-container');
        if (!wrap) return;
        const el = document.createElement('div');
        el.className = `toast-item toast-${type}`;
        el.textContent = message;
        wrap.appendChild(el);
        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 300);
        }, 3600);
    };

    window.showConfirmModal = function (title, message, actionText, cb) {
        const modal = document.getElementById('custom-confirm-modal');
        if (!modal) { cb && cb(window.confirm(message)); return; }
        document.getElementById('confirm-modal-title').textContent = title;
        document.getElementById('confirm-modal-msg').textContent = message;
        document.getElementById('confirm-modal-action-btn').textContent = actionText || 'Đồng ý';
        confirmCallback = cb;
        modal.classList.remove('hidden');
    };

    window.closeConfirmModal = function (result) {
        const modal = document.getElementById('custom-confirm-modal');
        if (modal) modal.classList.add('hidden');
        if (confirmCallback) {
            const fn = confirmCallback;
            confirmCallback = null;
            fn(result);
        }
    };

    window.openImageLightbox = function (src, caption = '') {
        const lb = document.getElementById('image-lightbox');
        const img = document.getElementById('lightbox-img');
        const cap = document.getElementById('lightbox-caption');
        if (!lb || !img) return;
        img.src = src;
        if (cap) cap.textContent = caption || '';
        lb.classList.remove('hidden');
    };

    window.closeImageLightbox = function () {
        const lb = document.getElementById('image-lightbox');
        if (lb) lb.classList.add('hidden');
    };

    /* ---------- Student Header Auth Slot ---------- */
    function renderHeaderAuth() {
        const authSlot = document.getElementById('header-auth-slot');
        const adminNavLink = document.getElementById('nav-admin-link');
        const myNavLink = document.getElementById('nav-my-courses-link');
        if (!authSlot) return;

        const isLoggedIn = Boolean(window.AppAuth && window.AppAuth.user);
        const isAdmin = Boolean(window.AppAuth && window.AppAuth.isAdmin);

        if (adminNavLink) adminNavLink.classList.toggle('hidden', !isAdmin);
        if (myNavLink) myNavLink.classList.toggle('hidden', !isLoggedIn);

        if (!isLoggedIn) {
            authSlot.innerHTML = `
                <button class="btn-google-login" onclick="AppAuth.signInWithGoogle()">
                    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
                        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.6 32.6 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
                        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C41 35.4 44 30.2 44 24c0-1.3-.1-2.4-.4-3.5z"/>
                    </svg>
                    <span>Đăng nhập</span>
                </button>
            `;
            return;
        }

        const p = window.AppAuth.profile || {};
        const name = p.full_name || window.AppAuth.user.email.split('@')[0];
        const avatar = p.avatar_url;
        const points = Number(p.points || 0);

        authSlot.innerHTML = `
            <a href="#/nap-point" class="header-points-pill" title="Nạp Point & Lịch sử giao dịch">
                ${Icons.wallet(14)}
                <strong>${points.toLocaleString('vi-VN')} P</strong>
            </a>
            <div class="user-menu-wrap" id="user-menu-wrap">
                <button class="user-menu-trigger" onclick="AppUI.toggleUserMenu(event)">
                    ${avatar
                        ? `<img src="${escapeHTML(avatar)}" class="header-avatar" alt="${escapeHTML(name)}">`
                        : `<div class="header-avatar-fallback">${escapeHTML(name[0].toUpperCase())}</div>`}
                    <span class="header-user-name">${escapeHTML(name)}</span>
                    ${Icons.chevronDown(14)}
                </button>
                <div class="user-dropdown hidden" id="user-dropdown">
                    <div class="user-dropdown-head">
                        <div class="ud-name">${escapeHTML(name)} ${isAdmin ? '<span class="badge badge-primary">Admin</span>' : ''}</div>
                        <div class="ud-email">${escapeHTML(window.AppAuth.user.email)}</div>
                    </div>
                    <button class="ud-item" onclick="AppUI.closeUserMenu(); AppUI.filterMyCourses();">${Icons.book(15)} Khóa học của tôi</button>
                    <a href="#/nap-point" class="ud-item" onclick="AppUI.closeUserMenu()">${Icons.wallet(15)} Ủng hộ &amp; Nạp Point</a>
                    <button class="ud-item" onclick="AppUI.closeUserMenu(); AppUI.openFeedbackModal();">${Icons.flag(15)} Góp ý &amp; Báo lỗi</button>
                    ${isAdmin ? `<a href="#/admin" class="ud-item" onclick="AppUI.closeUserMenu()">${Icons.shield(15)} Quản trị</a>` : ''}
                    <div class="ud-divider"></div>
                    <button class="ud-item ud-danger" onclick="AppUI.closeUserMenu(); AppAuth.signOut();">${Icons.logOut(15)} Đăng xuất</button>
                </div>
            </div>
        `;
    }

    function toggleUserMenu(e) { e && e.stopPropagation(); closeAllSchoolDropdowns(); const dd = document.getElementById('user-dropdown'); if (dd) dd.classList.toggle('hidden'); }
    function closeUserMenu() { const dd = document.getElementById('user-dropdown'); if (dd) dd.classList.add('hidden'); }

    function toggleSchoolDropdown(e, id) {
        if (e) e.stopPropagation();
        closeUserMenu();
        const wrap = document.getElementById(id);
        if (!wrap) return;
        const willOpen = !wrap.classList.contains('open');
        closeAllSchoolDropdowns();
        if (willOpen) {
            wrap.classList.add('open');
            const btn = wrap.querySelector('.school-dd-trigger');
            if (btn) btn.setAttribute('aria-expanded', 'true');
        }
    }

    function closeAllSchoolDropdowns() {
        document.querySelectorAll('.school-dropdown.open').forEach(el => {
            el.classList.remove('open');
            const btn = el.querySelector('.school-dd-trigger');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        });
    }

    document.addEventListener('click', (e) => {
        const wrap = document.getElementById('user-menu-wrap');
        if (wrap && !wrap.contains(e.target)) closeUserMenu();
        if (!e.target.closest('.school-dropdown')) closeAllSchoolDropdowns();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeUserMenu();
            closeAllSchoolDropdowns();
        }
    });

    /* ---------- Catalog & Schools Data Loaders ---------- */
    let catalogLoadSeq = 0;
    let catalogLoadedAt = 0;
    let catalogLoadedUserId = undefined;
    const CATALOG_TTL_MS = 15000;

    function hasCourseAccess(course) {
        if (!course) return false;
        return Boolean(course.is_enrolled || Number(course.price_points || 0) === 0 || window.AppAuth?.isAdmin);
    }

    async function loadCatalog(force = false) {
        const currentUserId = window.AppAuth?.user?.id || null;
        const isStale = !catalogLoadedAt || (Date.now() - catalogLoadedAt > CATALOG_TTL_MS);
        const userMismatch = catalogLoadedUserId !== currentUserId;
        if (!force && catalogCache.length > 0 && !isStale && !userMismatch) {
            return catalogCache;
        }

        const seq = ++catalogLoadSeq;
        const [catalogRes, enrollRes] = await Promise.all([
            window.sb.rpc('get_courses_catalog'),
            currentUserId
                ? window.sb.from('enrollments').select('course_id').eq('user_id', currentUserId)
                : Promise.resolve({ data: [], error: null }),
            loadSiteSettings(force)
        ]);

        if (catalogRes.error) throw catalogRes.error;
        if (seq !== catalogLoadSeq) return catalogCache;

        const enrolledIds = new Set(
            (!enrollRes.error && Array.isArray(enrollRes.data))
                ? enrollRes.data.map(r => r.course_id)
                : []
        );

        const rawList = Array.isArray(catalogRes.data) ? catalogRes.data : [];
        catalogCache = rawList.map(c => {
            const pricePoints = Number(c.price_points || 0);
            const isEnrolled = Boolean(c.is_enrolled || enrolledIds.has(c.id));
            return {
                ...c,
                price_points: pricePoints,
                free_trial_limit: Number(c.free_trial_limit || 0),
                is_enrolled: isEnrolled,
                trial_used_count: isEnrolled ? 0 : Number(c.trial_used_count || 0)
            };
        });
        catalogLoadedAt = Date.now();
        catalogLoadedUserId = currentUserId;
        return catalogCache;
    }

    async function loadSchools(force = false) {
        if (!force && schoolsCache.length > 0) return schoolsCache;
        try {
            const { data, error } = await window.sb
                .from('schools')
                .select('*')
                .order('sort_order', { ascending: true })
                .order('code', { ascending: true });
            if (error) throw error;
            schoolsCache = Array.isArray(data) ? data : [];
        } catch (err) {
            console.warn('Could not load schools table:', err);
            schoolsCache = [];
        }
        return schoolsCache;
    }

    function invalidateCatalogCache() {
        catalogCache = [];
        schoolsCache = [];
        catalogLoadedAt = 0;
        catalogLoadedUserId = undefined;
    }

    function getMergedSchools(courses = catalogCache, rawSchools = schoolsCache) {
        const countsByCode = new Map();
        (courses || []).forEach(c => {
            const code = String(c.school || 'KHÁC').trim().toUpperCase();
            countsByCode.set(code, (countsByCode.get(code) || 0) + 1);
        });

        const byCode = new Map();
        (rawSchools || []).forEach(s => {
            const code = String(s.code || '').trim().toUpperCase();
            if (!code) return;
            const slug = String(s.slug || (window.slugifyVN ? window.slugifyVN(code) : code.toLowerCase())).trim().toLowerCase();
            byCode.set(code, {
                id: s.id || null,
                code,
                slug,
                name: String(s.name || code).trim(),
                description: String(s.description || '').trim(),
                sort_order: Number(s.sort_order ?? 0),
                courseCount: countsByCode.get(code) || 0
            });
        });

        countsByCode.forEach((count, code) => {
            if (!byCode.has(code)) {
                const slug = window.slugifyVN ? window.slugifyVN(code) : code.toLowerCase();
                byCode.set(code, {
                    id: null,
                    code,
                    slug,
                    name: code,
                    description: '',
                    sort_order: 999,
                    courseCount: count
                });
            }
        });

        return Array.from(byCode.values()).sort((a, b) => {
            if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
            return a.code.localeCompare(b.code, 'vi');
        });
    }

    function findSchoolByCode(code, courses = catalogCache, rawSchools = schoolsCache) {
        const target = String(code || '').trim().toUpperCase();
        const merged = getMergedSchools(courses, rawSchools);
        const found = merged.find(s => s.code === target);
        if (found) return found;
        const slug = window.slugifyVN ? window.slugifyVN(target || 'khac') : (target || 'khac').toLowerCase();
        return { id: null, code: target || 'KHÁC', slug, name: target || 'Khác', description: '', sort_order: 999, courseCount: 0 };
    }

    function findSchoolByParam(param, courses = catalogCache, rawSchools = schoolsCache) {
        const raw = String(param || '').trim().toLowerCase();
        if (!raw) return null;
        const merged = getMergedSchools(courses, rawSchools);
        return merged.find(s => s.slug.toLowerCase() === raw || s.code.toLowerCase() === raw) || null;
    }

    function renderSchoolDropdownHtml({ currentCode = 'ALL', courses = [], schools = [], dropdownId = 'home-school-dd' }) {
        const isAll = !currentCode || currentCode === 'ALL';
        const activeSchool = isAll ? null : schools.find(s => s.code === String(currentCode).toUpperCase());
        const triggerLabel = activeSchool ? activeSchool.code : 'Tất cả trường';
        const triggerTitle = activeSchool ? `${activeSchool.code} — ${activeSchool.name}` : 'Chọn trường đại học';
        const triggerCount = activeSchool ? activeSchool.courseCount : courses.length;

        return `
            <div class="school-dropdown" id="${dropdownId}">
                <button type="button" class="school-dd-trigger ${!isAll ? 'has-selection' : ''}" aria-haspopup="true" aria-expanded="false" title="${escapeHTML(triggerTitle)}" onclick="AppUI.toggleSchoolDropdown(event, '${dropdownId}')">
                    <span class="school-dd-trigger-left">
                        ${Icons.building(15)}
                        <span class="school-dd-trigger-label">${escapeHTML(triggerLabel)}</span>
                        <span class="school-dd-trigger-cnt">${triggerCount}</span>
                    </span>
                    <span class="school-dd-caret">${Icons.chevronDown(14)}</span>
                </button>
                <div class="school-dd-menu" role="menu">
                    <div class="school-dd-head">Chọn trường đại học</div>
                    <a href="#/" class="school-dd-item ${isAll ? 'active' : ''}" role="menuitem" onclick="AppUI.closeAllSchoolDropdowns()">
                        <span class="school-dd-code is-all">Tất cả</span>
                        <span class="school-dd-text">
                            <span class="school-dd-name">Tất cả trường đại học</span>
                        </span>
                        <span class="school-dd-cnt">${courses.length}</span>
                    </a>
                    ${schools.length ? '<div class="school-dd-divider"></div>' : ''}
                    <div class="school-dd-list">
                        ${schools.map(s => {
                            const isActive = !isAll && activeSchool && activeSchool.code === s.code;
                            return `
                                <a href="#/truong/${encodeURIComponent(s.slug)}" class="school-dd-item ${isActive ? 'active' : ''}" role="menuitem" onclick="AppUI.closeAllSchoolDropdowns()">
                                    <span class="school-dd-code">${escapeHTML(s.code)}</span>
                                    <span class="school-dd-text">
                                        <span class="school-dd-name">${escapeHTML(s.name)}</span>
                                    </span>
                                    <span class="school-dd-cnt">${s.courseCount}</span>
                                </a>
                            `;
                        }).join('')}
                    </div>
                    ${window.AppAuth?.isAdmin ? `
                        <div class="school-dd-divider"></div>
                        <a href="#/admin?tab=schools" class="school-dd-admin-link" onclick="AppUI.closeAllSchoolDropdowns()">
                            ${Icons.plus(14)} Thêm / Quản lý trường
                        </a>
                    ` : ''}
                </div>
            </div>
        `;
    }

    function renderCourseCardHtml(c, schoolsByCode) {
        const accent = c.accent_color || '#1d4ed8';
        const titleClean = cleanLabel(c.title);
        const mono = courseMonogram(titleClean, c.slug);
        const isFree = Number(c.price_points || 0) === 0;
        const isEnrolled = Boolean(c.is_enrolled);
        const hasAccess = hasCourseAccess(c);
        const trialLimit = Number(c.free_trial_limit || 0);
        const trialUsed = isEnrolled ? 0 : Number(c.trial_used_count || 0);
        const remainingTrials = Math.max(0, trialLimit - trialUsed);
        const schoolCode = String(c.school || 'KHÁC').trim().toUpperCase();
        const schoolInfo = schoolsByCode ? schoolsByCode.get(schoolCode) : null;
        const schoolTitleAttr = schoolInfo && schoolInfo.name !== schoolCode
            ? `${schoolCode} — ${schoolInfo.name}`
            : schoolCode;

        const pricing = getEffectiveCoursePricing(c);
        let priceBadge = '';
        if (isFree) priceBadge = isEnrolled
            ? `<span class="course-badge badge-owned">Đã tham gia</span>`
            : `<span class="course-badge badge-free">Miễn phí</span>`;
        else if (isEnrolled) priceBadge = `<span class="course-badge badge-owned">Đã mở khóa</span>`;
        else if (pricing.globalPct > 0) {
            priceBadge = `<span class="course-badge badge-paid"><s class="price-strike">${pricing.originalPrice.toLocaleString('vi-VN')}</s> ${formatPoints(pricing.finalPrice)} (-${pricing.globalPct}%)</span>`;
        } else {
            priceBadge = `<span class="course-badge badge-paid">${formatPoints(c.price_points)}</span>`;
        }

        let trialPill = '';
        if (!hasAccess && trialLimit > 0) {
            trialPill = window.AppAuth?.user
                ? `<span class="course-trial-pill">Học thử: còn ${remainingTrials}/${trialLimit}</span>`
                : `<span class="course-trial-pill">Học thử ${trialLimit} lượt</span>`;
        }

        const visualHeader = c.cover_image_url
            ? `<div class="course-card-visual has-cover">
                   <img src="${escapeHTML(c.cover_image_url)}" alt="${escapeHTML(titleClean)}" loading="lazy">
                   <span class="course-school-tag" title="${escapeHTML(schoolTitleAttr)}">${escapeHTML(schoolCode)}</span>
                   ${priceBadge}
                   ${trialPill}
               </div>`
            : `<div class="course-card-visual editorial-cover" style="--card-accent: ${escapeHTML(accent)};">
                   <div class="editorial-accent-bar"></div>
                   <div class="course-monogram">${escapeHTML(mono)}</div>
                   <span class="course-school-tag" title="${escapeHTML(schoolTitleAttr)}">${escapeHTML(schoolCode)}</span>
                   ${priceBadge}
                   ${trialPill}
               </div>`;

        const ctaLabel = (isEnrolled || window.AppAuth?.isAdmin)
            ? 'Vào học'
            : (isFree ? 'Tham gia miễn phí' : (trialLimit > 0 ? 'Học thử' : 'Xem khóa học'));

        return `
            <a href="#/course/${escapeHTML(c.slug)}" class="course-square-card">
                ${visualHeader}
                <div class="course-card-body">
                    <h2 class="course-card-title">${escapeHTML(titleClean)}</h2>
                    ${c.description ? `<p class="course-card-desc">${escapeHTML(c.description)}</p>` : '<div style="flex:1"></div>'}
                    <div class="course-card-stats">
                        <span>${c.section_count} phần</span>
                        ${Number(c.quiz_count) > 0
                            ? `<span class="stat-dot">·</span><span>${c.quiz_count} đề</span><span class="stat-dot">·</span><span>${Number(c.total_questions).toLocaleString('vi-VN')} câu</span>`
                            : (Number(c.theory_count) > 0
                                ? `<span class="stat-dot">·</span><span>${c.theory_count} bài đọc lý thuyết</span>`
                                : `<span class="stat-dot">·</span><span>0 bài học</span>`)}
                    </div>
                </div>
                <div class="course-card-footer">
                    <span class="course-card-cta">${ctaLabel}</span>
                    <span class="course-card-arrow">${Icons.arrowRight(15)}</span>
                </div>
            </a>
        `;
    }

    /* ---------- Router ---------- */
    function showViewOnly(name) {
        if (name !== 'admin') {
            window.AdminPanel && window.AdminPanel.flushActiveDraft && window.AdminPanel.flushActiveDraft();
            document.body.classList.remove('admin-mode');
        }
        closeAllSchoolDropdowns();
        ['home', 'school', 'course', 'support', 'theory', 'quiz', 'admin'].forEach(v => {
            const el = document.getElementById(`view-${v}`);
            if (el) el.classList.toggle('hidden', v !== name);
        });
        if (name !== 'quiz' && window.QuizEngine) window.QuizEngine.cleanup();
        if (name !== 'support') stopDepositTracking();
        renderPromoBanner(name);

        document.querySelectorAll('.header-nav-link').forEach(link => {
            const route = link.getAttribute('data-nav');
            const active = (route === 'home' && (name === 'home' || name === 'school' || name === 'course') && !(name === 'home' && homeFilter.price === 'MINE'))
                || (route === 'mine' && name === 'home' && homeFilter.price === 'MINE')
                || (route === 'support' && name === 'support')
                || (route === 'admin' && name === 'admin');
            link.classList.toggle('active', active);
        });
    }

    async function handleRoute() {
        let hash = window.location.hash || '#/';
        if (hash.startsWith('#access_token=') || hash.startsWith('#error=')) return;
        if (!hash.startsWith('#/')) hash = '#/';

        const [pathPart, queryPart] = hash.slice(1).split('?');
        const params = new URLSearchParams(queryPart || '');
        const segments = pathPart.split('/').filter(Boolean);

        TopLoader.start();
        try {
            if (segments.length === 0) {
                showViewOnly('home');
                await renderHomeView();
            } else if ((segments[0] === 'truong' || segments[0] === 'school') && segments[1]) {
                showViewOnly('school');
                await renderSchoolView(decodeURIComponent(segments[1]));
            } else if (segments[0] === 'course' && segments[1]) {
                showViewOnly('course');
                await renderCourseDetailView(decodeURIComponent(segments[1]));
            } else if (segments[0] === 'nap-point') {
                showViewOnly('support');
                await renderSupportView(params.get('amount'));
            } else if (segments[0] === 'lesson' && segments[1]) {
                showViewOnly('theory');
                await window.TheoryViewer.renderTheoryView(segments[1]);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else if (segments[0] === 'quiz' && (segments[1] === 'mock' || segments[1] === 'retake') && segments[2]) {
                showViewOnly('quiz');
                window.QuizEngine.resumeSavedSession(segments[1], decodeURIComponent(segments[2]));
            } else if (segments[0] === 'quiz' && segments[1]) {
                showViewOnly('quiz');
                const mode = params.get('mode') || null;
                await window.QuizEngine.loadAndStartLessonQuiz(segments[1], mode);
            } else if (segments[0] === 'admin') {
                showViewOnly('admin');
                window.AppSEO && window.AppSEO.setAdmin();
                await window.AdminPanel.renderAdminView({
                    tab: params.get('tab') || null,
                    school: params.get('school') || null
                });
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                showViewOnly('home');
                await renderHomeView();
            }
        } finally {
            TopLoader.done();
            dismissSplash();
        }
    }

    /* ========================================================
       VIEW 1: HOMEPAGE (Clean Header + Unified Filter/Dropdown Bar)
    ======================================================== */
    async function renderHomeView(forceReload = false) {
        const view = document.getElementById('view-home');
        if (!view) return;

        if (!catalogCache.length || forceReload) {
            view.innerHTML = renderHomeSkeleton();
        }

        try {
            const [courses, rawSchools] = await Promise.all([
                loadCatalog(forceReload),
                loadSchools(forceReload)
            ]);
            const schools = getMergedSchools(courses, rawSchools);
            let enrolledCount = 0;
            courses.forEach(c => { if (c.is_enrolled) enrolledCount++; });

            view.innerHTML = `
                <section class="home-header-row">
                    <div class="home-header-left">
                        <h1 class="home-page-title">Danh sách khóa học</h1>
                        <p class="home-page-sub">${courses.length} khóa học · ${schools.length} trường đại học</p>
                    </div>
                    ${window.AppAuth?.isAdmin ? `
                        <div class="home-header-actions">
                            <a href="#/admin?tab=schools" class="btn btn-secondary btn-sm">${Icons.plus(14)} Thêm trường</a>
                            <a href="#/admin" class="btn btn-primary btn-sm">${Icons.shield(15)} Quản trị</a>
                        </div>
                    ` : ''}
                </section>

                <section class="catalog-bar">
                    <div class="catalog-bar-inputs">
                        <div class="search-box-wrap">
                            <span class="search-icon">${Icons.search(16)}</span>
                            <input type="search" id="home-search-input" class="search-input" placeholder="Tìm khóa học, môn học, trường..." value="${escapeHTML(homeFilter.search)}" oninput="AppUI.setSearchFilter(this.value)">
                        </div>
                        ${renderSchoolDropdownHtml({ currentCode: 'ALL', courses, schools, dropdownId: 'home-school-dd' })}
                    </div>

                    <div class="filter-pills-group">
                        <button class="filter-pill ${homeFilter.price === 'ALL' ? 'active' : ''}" onclick="AppUI.setPriceFilter('ALL')">Tất cả</button>
                        <button class="filter-pill ${homeFilter.price === 'FREE' ? 'active' : ''}" onclick="AppUI.setPriceFilter('FREE')">Miễn phí</button>
                        <button class="filter-pill ${homeFilter.price === 'PAID' ? 'active' : ''}" onclick="AppUI.setPriceFilter('PAID')">Có phí</button>
                        ${window.AppAuth?.user ? `<button class="filter-pill ${homeFilter.price === 'MINE' ? 'active' : ''}" onclick="AppUI.setPriceFilter('MINE')">Của tôi (${enrolledCount})</button>` : ''}
                    </div>
                </section>

                <section id="courses-grid-container" class="courses-square-grid"></section>
            `;

            renderCourseCardsGrid();
            window.AppSEO && window.AppSEO.setHome(courses);
        } catch (err) {
            console.error(err);
            view.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.x(22)}</div>
                    <h3>Không thể tải danh sách khóa học</h3>
                    <p>${escapeHTML(err.message)}</p>
                    <button class="btn btn-primary" onclick="AppUI.reloadHome()">${Icons.rotateCcw(14)} Thử lại</button>
                </div>
            `;
        }
    }

    function renderCourseCardsGrid() {
        const grid = document.getElementById('courses-grid-container');
        if (!grid) return;

        const schools = getMergedSchools(catalogCache, schoolsCache);
        const schoolsByCode = new Map(schools.map(s => [s.code, s]));
        const q = homeFilter.search.trim().toLowerCase();

        const filtered = catalogCache.filter(c => {
            if (homeFilter.price === 'FREE' && c.price_points > 0) return false;
            if (homeFilter.price === 'PAID' && c.price_points === 0) return false;
            if (homeFilter.price === 'MINE' && !c.is_enrolled) return false;
            if (q) {
                const schInfo = schoolsByCode.get(String(c.school || '').trim().toUpperCase());
                const hay = `${c.title} ${c.description} ${c.school} ${schInfo ? schInfo.name : ''} ${c.slug}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (!filtered.length) {
            const isEmptyMine = homeFilter.price === 'MINE' && !q;
            grid.innerHTML = `
                <div class="empty-card" style="grid-column: 1 / -1;">
                    <div class="empty-icon-box">${isEmptyMine ? Icons.book(22) : Icons.search(22)}</div>
                    <h3>${isEmptyMine ? 'Bạn chưa tham gia khóa học nào' : 'Không tìm thấy khóa học phù hợp'}</h3>
                    <p>${isEmptyMine ? 'Chọn một khóa học và nhấn "Tham gia khóa học (Miễn phí)" hoặc mở khóa bằng Point để lưu vào danh sách của bạn.' : 'Thử đổi từ khóa hoặc xóa bộ lọc.'}</p>
                    <button class="btn btn-secondary" onclick="AppUI.resetHomeFilters()">${isEmptyMine ? 'Xem tất cả khóa học' : 'Xóa bộ lọc'}</button>
                </div>
            `;
            return;
        }

        grid.innerHTML = filtered.map(c => renderCourseCardHtml(c, schoolsByCode)).join('');
    }

    function setSchoolFilter(school) {
        if (!school || school === 'ALL') {
            window.location.hash = '#/';
            return;
        }
        const schObj = findSchoolByCode(school);
        window.location.hash = `#/truong/${encodeURIComponent(schObj.slug)}`;
    }
    function setPriceFilter(price) { homeFilter.price = price; renderHomeView(false); }
    function setSearchFilter(val) { homeFilter.search = val; renderCourseCardsGrid(); }
    function resetHomeFilters() { homeFilter = { search: '', price: 'ALL' }; renderHomeView(false); }
    function filterMyCourses() {
        homeFilter.price = 'MINE';
        if (window.location.hash !== '#/' && window.location.hash !== '') window.location.hash = '#/';
        else { showViewOnly('home'); renderHomeView(false); }
    }

    /* ========================================================
       VIEW 1B: DEDICATED SCHOOL PAGE (#/truong/:slug) WITH BREAKDOWN
    ======================================================== */
    async function renderSchoolView(schoolParam, forceReload = false) {
        const view = document.getElementById('view-school');
        if (!view) return;

        const paramClean = String(schoolParam || '').trim();
        if (schoolPageState.schoolParam !== paramClean) {
            schoolPageState = { schoolParam: paramClean, school: null, search: '', price: 'ALL' };
        }

        if (!catalogCache.length || !schoolsCache.length || forceReload) {
            view.innerHTML = renderSchoolSkeleton();
        }

        try {
            const [courses, rawSchools] = await Promise.all([
                loadCatalog(forceReload),
                loadSchools(forceReload)
            ]);

            const schools = getMergedSchools(courses, rawSchools);
            const school = findSchoolByParam(paramClean, courses, rawSchools);

            if (!school) {
                view.innerHTML = `
                    <nav class="breadcrumb" aria-label="Đường dẫn">
                        <a href="#/">Khóa học</a>
                        <span class="crumb-sep">/</span>
                        <span class="crumb-current">Không tìm thấy trường</span>
                    </nav>
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.building(22)}</div>
                        <h3>Không tìm thấy trường đại học này</h3>
                        <p>Trường có thể chưa được tạo hoặc đường dẫn không chính xác.</p>
                        <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về danh sách khóa học</a>
                    </div>
                `;
                return;
            }

            schoolPageState.school = school;
            const schoolCourses = courses.filter(c => String(c.school || '').trim().toUpperCase() === school.code);

            let freeCount = 0;
            let paidCount = 0;
            let enrolledCount = 0;
            let totalSections = 0;
            let totalQuizzes = 0;
            let totalTheory = 0;
            let totalQuestions = 0;

            schoolCourses.forEach(c => {
                if (Number(c.price_points || 0) === 0) freeCount++;
                else paidCount++;
                if (c.is_enrolled) enrolledCount++;
                totalSections += Number(c.section_count || 0);
                totalQuizzes += Number(c.quiz_count || 0);
                totalTheory += Number(c.theory_count || 0);
                totalQuestions += Number(c.total_questions || 0);
            });

            view.innerHTML = `
                <nav class="breadcrumb" aria-label="Đường dẫn">
                    <a href="#/">Khóa học</a>
                    <span class="crumb-sep">/</span>
                    <span class="crumb-current">${escapeHTML(school.code)}${school.name && school.name !== school.code ? ` — ${escapeHTML(school.name)}` : ''}</span>
                </nav>

                <section class="school-breakdown-card">
                    <div class="school-breakdown-top">
                        <div class="school-breakdown-identity">
                            <div class="school-breakdown-eyebrow">
                                <span class="school-code-pill">${escapeHTML(school.code)}</span>
                                <span class="school-eyebrow-label">Khóa học theo trường</span>
                            </div>
                            <h1 class="school-breakdown-title">${escapeHTML(school.name)}</h1>
                            ${school.description ? `<p class="school-breakdown-desc">${escapeHTML(school.description)}</p>` : ''}
                        </div>
                        <div class="school-breakdown-actions">
                            <a href="#/" class="btn btn-secondary btn-sm">${Icons.arrowLeft(14)} Tất cả trường</a>
                            ${window.AppAuth?.isAdmin ? `<a href="#/admin?tab=courses&school=${encodeURIComponent(school.code)}" class="btn btn-primary btn-sm">${Icons.plus(14)} Quản lý khóa ${escapeHTML(school.code)}</a>` : ''}
                        </div>
                    </div>

                    <div class="breakdown-metrics school-breakdown-metrics">
                        <div class="metric-tile">
                            <span class="metric-label">Khóa học</span>
                            <strong class="metric-value">${schoolCourses.length}</strong>
                            <span class="metric-sub">${freeCount} miễn phí · ${paidCount} có phí</span>
                        </div>
                        <div class="metric-tile">
                            <span class="metric-label">Học liệu</span>
                            <strong class="metric-value">${(totalQuizzes + totalTheory).toLocaleString('vi-VN')}</strong>
                            <span class="metric-sub">${totalQuizzes} bộ đề · ${totalTheory} bài đọc</span>
                        </div>
                        <div class="metric-tile">
                            <span class="metric-label">Câu hỏi</span>
                            <strong class="metric-value">${totalQuestions.toLocaleString('vi-VN')}</strong>
                            <span class="metric-sub">Trắc nghiệm &amp; Đúng/Sai</span>
                        </div>
                        <div class="metric-tile">
                            <span class="metric-label">Phần học</span>
                            <strong class="metric-value">${totalSections.toLocaleString('vi-VN')}</strong>
                            <span class="metric-sub">${window.AppAuth?.user ? `${enrolledCount}/${schoolCourses.length} khóa đã tham gia` : 'Theo chương & chuyên đề'}</span>
                        </div>
                    </div>
                </section>

                <section class="catalog-bar">
                    <div class="catalog-bar-inputs">
                        <div class="search-box-wrap">
                            <span class="search-icon">${Icons.search(16)}</span>
                            <input type="search" id="school-search-input" class="search-input" placeholder="Tìm khóa học tại ${escapeHTML(school.code)}..." value="${escapeHTML(schoolPageState.search)}" oninput="AppUI.setSchoolPageSearch(this.value)">
                        </div>
                        ${renderSchoolDropdownHtml({ currentCode: school.code, courses, schools, dropdownId: 'school-page-dd' })}
                    </div>

                    <div class="filter-pills-group">
                        <button class="filter-pill ${schoolPageState.price === 'ALL' ? 'active' : ''}" onclick="AppUI.setSchoolPagePrice('ALL')">Tất cả</button>
                        <button class="filter-pill ${schoolPageState.price === 'FREE' ? 'active' : ''}" onclick="AppUI.setSchoolPagePrice('FREE')">Miễn phí</button>
                        <button class="filter-pill ${schoolPageState.price === 'PAID' ? 'active' : ''}" onclick="AppUI.setSchoolPagePrice('PAID')">Có phí</button>
                        ${window.AppAuth?.user ? `<button class="filter-pill ${schoolPageState.price === 'MINE' ? 'active' : ''}" onclick="AppUI.setSchoolPagePrice('MINE')">Của tôi (${enrolledCount})</button>` : ''}
                    </div>
                </section>

                <section id="school-courses-grid-container" class="courses-square-grid"></section>
            `;

            renderSchoolCourseCardsGrid();
            window.AppSEO && window.AppSEO.setSchool(school, schoolCourses);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            console.error(err);
            view.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.x(22)}</div>
                    <h3>Không thể tải trang trường</h3>
                    <p>${escapeHTML(err.message)}</p>
                    <a href="#/" class="btn btn-primary">${Icons.arrowLeft(14)} Về trang chủ</a>
                </div>
            `;
        }
    }

    function renderSchoolCourseCardsGrid() {
        const grid = document.getElementById('school-courses-grid-container');
        const school = schoolPageState.school;
        if (!grid || !school) return;

        const schools = getMergedSchools(catalogCache, schoolsCache);
        const schoolsByCode = new Map(schools.map(s => [s.code, s]));
        const q = schoolPageState.search.trim().toLowerCase();

        const schoolCourses = catalogCache.filter(c => String(c.school || '').trim().toUpperCase() === school.code);
        const filtered = schoolCourses.filter(c => {
            if (schoolPageState.price === 'FREE' && c.price_points > 0) return false;
            if (schoolPageState.price === 'PAID' && c.price_points === 0) return false;
            if (schoolPageState.price === 'MINE' && !c.is_enrolled) return false;
            if (q) {
                const hay = `${c.title} ${c.description} ${c.slug}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (!schoolCourses.length) {
            grid.innerHTML = `
                <div class="empty-card" style="grid-column: 1 / -1;">
                    <div class="empty-icon-box">${Icons.book(22)}</div>
                    <h3>Chưa có khóa học nào cho ${escapeHTML(school.code)}</h3>
                    <p>${escapeHTML(school.name)} hiện chưa có khóa học công khai. Bạn có thể quay lại xem tất cả khóa học khác.</p>
                    <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                        <a href="#/" class="btn btn-secondary">Xem tất cả khóa học</a>
                        ${window.AppAuth?.isAdmin ? `<a href="#/admin?tab=courses&school=${encodeURIComponent(school.code)}" class="btn btn-primary">${Icons.plus(14)} Tạo khóa ${escapeHTML(school.code)}</a>` : ''}
                    </div>
                </div>
            `;
            return;
        }

        if (!filtered.length) {
            const isEmptyMine = schoolPageState.price === 'MINE' && !q;
            grid.innerHTML = `
                <div class="empty-card" style="grid-column: 1 / -1;">
                    <div class="empty-icon-box">${isEmptyMine ? Icons.book(22) : Icons.search(22)}</div>
                    <h3>${isEmptyMine ? `Bạn chưa tham gia khóa học nào tại ${escapeHTML(school.code)}` : `Không tìm thấy khóa học phù hợp trong ${escapeHTML(school.code)}`}</h3>
                    <p>${isEmptyMine ? 'Chọn một khóa học và nhấn "Tham gia khóa học (Miễn phí)" hoặc mở khóa bằng Point để lưu vào danh sách của bạn.' : 'Thử đổi từ khóa hoặc xóa bộ lọc.'}</p>
                    <button class="btn btn-secondary" onclick="AppUI.resetSchoolPageFilters()">${isEmptyMine ? `Xem tất cả khóa ${escapeHTML(school.code)}` : 'Xóa bộ lọc'}</button>
                </div>
            `;
            return;
        }

        grid.innerHTML = filtered.map(c => renderCourseCardHtml(c, schoolsByCode)).join('');
    }

    function setSchoolPageSearch(val) { schoolPageState.search = val; renderSchoolCourseCardsGrid(); }
    function setSchoolPagePrice(price) { schoolPageState.price = price; renderSchoolView(schoolPageState.schoolParam, false); }
    function resetSchoolPageFilters() { schoolPageState.search = ''; schoolPageState.price = 'ALL'; renderSchoolView(schoolPageState.schoolParam, false); }

    /* ========================================================
       VIEW 2: PROFESSIONAL 2-COLUMN COURSE DETAIL PAGE
    ======================================================== */
    async function renderCourseDetailView(slug) {
        const view = document.getElementById('view-course');
        if (!view) return;

        view.innerHTML = renderCourseSkeleton();

        try {
            const [courses, rawSchools] = await Promise.all([
                loadCatalog(true),
                loadSchools(false)
            ]);
            const course = courses.find(c => c.slug === slug);
            if (!course) {
                view.innerHTML = `
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.search(22)}</div>
                        <h3>Không tìm thấy khóa học</h3>
                        <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                    </div>
                `;
                return;
            }

            currentCourseDetail = course;
            const schoolObj = findSchoolByCode(course.school, courses, rawSchools);
            window.AppSEO && window.AppSEO.setCourse(course, schoolObj);
            const titleClean = cleanLabel(course.title);
            const mono = courseMonogram(titleClean, course.slug);
            const accent = course.accent_color || '#1d4ed8';
            const isFreeCourse = Number(course.price_points || 0) === 0;
            const isEnrolled = Boolean(course.is_enrolled);
            const hasAccess = hasCourseAccess(course);
            const isLoggedIn = Boolean(window.AppAuth?.user);
            const trialLimit = Number(course.free_trial_limit || 0);

            const [secRes, outRes, trialRes, wrongBank, historyList] = await Promise.all([
                window.sb.from('course_sections').select('*').eq('course_id', course.id).order('sort_order', { ascending: true }),
                window.sb.rpc('get_course_outline', { p_course_id: course.id }),
                (!hasAccess && isLoggedIn && trialLimit > 0)
                    ? window.sb.rpc('get_course_trial_lessons', { p_course_id: course.id })
                    : Promise.resolve({ data: [] }),
                hasAccess ? window.QuizEngine.getCourseWrongBank(course.id) : Promise.resolve([]),
                hasAccess ? window.QuizEngine.getCourseHistory(course.id) : Promise.resolve([])
            ]);

            const sections = secRes.data || [];
            const lessons = outRes.data || [];
            const unlockedTrialIds = hasAccess
                ? new Set()
                : new Set((trialRes.data || []).map(r => r.lesson_id));
            const trialUsed = hasAccess ? 0 : unlockedTrialIds.size;
            const remainingTrials = hasAccess ? 0 : Math.max(0, trialLimit - trialUsed);

            const bySection = new Map();
            sections.forEach(s => bySection.set(s.id, []));
            const ungrouped = [];
            lessons.forEach(l => {
                if (l.section_id && bySection.has(l.section_id)) bySection.get(l.section_id).push(l);
                else ungrouped.push(l);
            });

            const userPoints = Number(window.AppAuth?.profile?.points || 0);
            const zaloPhone = window.APP_CONFIG.ZALO_PHONE;
            const lastHist = historyList && historyList[0];
            const savedSessions = hasAccess && window.QuizEngine?.getCourseSavedSessions
                ? window.QuizEngine.getCourseSavedSessions(course.slug)
                : [];

            // Build sticky sidebar card
            const sideVisualHtml = course.cover_image_url
                ? `<div class="course-side-visual"><img src="${escapeHTML(course.cover_image_url)}" alt="${escapeHTML(titleClean)}"></div>`
                : `<div class="course-side-visual" style="--card-accent:${escapeHTML(accent)};">
                       <div class="editorial-accent-bar"></div>
                       <div class="course-monogram">${escapeHTML(mono)}</div>
                   </div>`;

            if (courseCheckoutCoupon.courseId !== course.id) {
                courseCheckoutCoupon = { courseId: course.id, code: '', preview: null, errorMsg: '' };
            }

            let sidePriceHtml = '';
            let sideNoticeHtml = '';
            let sideCouponHtml = '';
            let sideActionsHtml = '';

            const escapedTitleForJs = escapeHTML(titleClean).replace(/'/g, "\\'");
            const basePricing = getEffectiveCoursePricing(course);
            const activePreview = (courseCheckoutCoupon.courseId === course.id && courseCheckoutCoupon.preview && courseCheckoutCoupon.preview.coupon_valid)
                ? courseCheckoutCoupon.preview
                : null;
            const payablePrice = activePreview ? Number(activePreview.final_price) : basePricing.finalPrice;
            const appliedCode = activePreview ? String(activePreview.coupon_code || '') : '';

            if (isFreeCourse) {
                sidePriceHtml = isEnrolled
                    ? `
                        <div class="course-price-value is-free">Đã tham gia</div>
                        <div class="course-price-sub">Miễn phí · Đã lưu trong Khóa học của tôi</div>
                    `
                    : `
                        <div class="course-price-value is-free">Miễn phí</div>
                        <div class="course-price-sub">${isLoggedIn ? 'Nhấn tham gia để lưu vào Khóa học của tôi' : 'Truy cập toàn bộ nội dung'}</div>
                    `;
            } else if (isEnrolled) {
                sidePriceHtml = `
                    <div class="course-price-value">Đã mở khóa</div>
                    <div class="course-price-sub">Sở hữu vĩnh viễn</div>
                `;
            } else if (hasAccess) {
                sidePriceHtml = `
                    <div class="course-price-value">${formatPoints(course.price_points)}</div>
                    <div class="course-price-sub">Quyền Quản trị · Truy cập toàn bộ</div>
                `;
            } else {
                const hasAnyDiscount = payablePrice < course.price_points;
                const priceTags = [];
                if (basePricing.globalPct > 0) priceTags.push(`-${basePricing.globalPct}% toàn trang`);
                if (activePreview) priceTags.push(`-${formatPoints(activePreview.coupon_discount_amount)} mã ${escapeHTML(appliedCode)}`);
                sidePriceHtml = `
                    ${hasAnyDiscount ? `<div class="course-price-orig-row"><s class="price-strike">${formatPoints(course.price_points)}</s> <span class="course-discount-tag">${priceTags.join(' · ')}</span></div>` : ''}
                    <div class="course-price-value ${payablePrice === 0 ? 'is-free' : ''}">${payablePrice === 0 ? '0 P (Miễn phí sau giảm)' : formatPoints(payablePrice)}</div>
                    <div class="course-price-sub">1.000 Point = 1.000 VNĐ</div>
                `;
                if (trialLimit > 0) {
                    sideNoticeHtml = isLoggedIn
                        ? `<div class="course-side-notice">Học thử miễn phí: đã dùng <strong>${trialUsed}/${trialLimit}</strong> lượt (còn <strong>${remainingTrials}</strong> lượt).</div>`
                        : `<div class="course-side-notice">Đăng nhập Google để nhận <strong>${trialLimit} lượt học thử</strong> miễn phí.</div>`;
                }
                sideCouponHtml = buildCourseCouponBoxHtml(course.id);
            }

            if (hasAccess) {
                const firstTheory = lessons.find(l => l.type === 'theory');
                const needsFreeEnrollBtn = isFreeCourse && isLoggedIn && !isEnrolled;
                const studyBtnClass = needsFreeEnrollBtn ? 'btn-secondary' : 'btn-primary';
                const parts = [];

                if (savedSessions.length > 0) {
                    const topSess = savedSessions[0];
                    const resumeHref = `#/quiz/${topSess.kind}/${encodeURIComponent(course.slug)}`;
                    parts.push(`
                        <a href="${resumeHref}" class="btn btn-primary" title="${escapeHTML(topSess.title)}">
                            ${Icons.arrowRight(15)} Tiếp tục bài làm dở (${topSess.answeredCount}/${topSess.totalCount})
                        </a>
                    `);
                }

                if (needsFreeEnrollBtn) {
                    parts.push(`<button class="btn btn-primary" id="btn-enroll-free" onclick="AppUI.enrollFreeCourse('${course.id}', '${escapedTitleForJs}')">${Icons.plus(15)} Tham gia khóa học (Miễn phí)</button>`);
                }

                if (Number(course.quiz_count) > 0) {
                    parts.push(`<button class="btn ${savedSessions.length > 0 ? 'btn-secondary' : studyBtnClass}" onclick="AppUI.openMockExamModal(null, null)">${Icons.shuffle(15)} Thi thử ngẫu nhiên</button>`);
                    parts.push(`
                        <button class="btn btn-secondary" ${wrongBank.length === 0 ? 'disabled' : ''} onclick="AppUI.openRetakeModal()">
                            ${Icons.rotateCcw(14)} Ôn lại câu sai (${wrongBank.length})
                        </button>
                    `);
                    if (wrongBank.length > 0) {
                        parts.push(`<button class="btn btn-ghost btn-xs" onclick="AppUI.clearWrongBank('${course.id}')">Xóa kho câu sai</button>`);
                    }
                } else if (firstTheory) {
                    parts.push(`<a href="#/lesson/${firstTheory.id}" class="btn ${studyBtnClass}">${Icons.bookOpen(15)} Bắt đầu đọc bài</a>`);
                }

                if (isFreeCourse && !isLoggedIn) {
                    parts.push(`<button class="btn btn-secondary" onclick="AppAuth.signInWithGoogle()">Đăng nhập để tham gia</button>`);
                } else if (isFreeCourse && isEnrolled) {
                    parts.push(`<button class="btn btn-ghost btn-xs" onclick="AppUI.unenrollFreeCourse('${course.id}', '${escapedTitleForJs}')">Rời khỏi khóa học</button>`);
                }

                sideActionsHtml = parts.join('');
            } else if (!isLoggedIn) {
                sideActionsHtml = `
                    <button class="btn btn-primary" onclick="AppAuth.signInWithGoogle()">Đăng nhập Google</button>
                    <a href="#/nap-point" class="btn btn-secondary">Hướng dẫn nạp Point</a>
                `;
            } else if (userPoints >= payablePrice) {
                sideActionsHtml = `
                    <button class="btn btn-primary" onclick="AppUI.unlockCourseWithPoints('${course.id}', '${escapedTitleForJs}', ${payablePrice}, '${escapeHTML(appliedCode)}')">${Icons.unlock(15)} Mở khóa (${formatPoints(payablePrice)})</button>
                    <div class="admin-cell-sub" style="text-align:center;">Số dư của bạn: <strong>${formatPoints(userPoints)}</strong></div>
                `;
            } else {
                const missingPts = Math.max(2000, payablePrice - userPoints);
                sideActionsHtml = `
                    <a href="#/nap-point?amount=${missingPts}" class="btn btn-primary">${Icons.wallet(15)} Nạp Point (${formatPoints(missingPts)})</a>
                    <div class="admin-cell-sub" style="text-align:center;">Số dư hiện tại: <strong>${formatPoints(userPoints)}</strong> · Cần thêm <strong>${formatPoints(payablePrice - userPoints)}</strong></div>
                `;
            }

            // Build numbered lesson rows
            const renderLessonCard = (lesson, idx) => {
                const isTheory = lesson.type === 'theory';
                const lessonTitle = cleanLabel(lesson.title);
                const numStr = String(idx + 1).padStart(2, '0');
                const isTrialUnlocked = !hasAccess && unlockedTrialIds.has(lesson.id);
                const canTryNew = !hasAccess && !isTrialUnlocked && trialLimit > 0 && (remainingTrials > 0 || !isLoggedIn);
                const isLocked = !hasAccess && !isTrialUnlocked && !canTryNew;
                const savedProg = (!isTheory && (hasAccess || isTrialUnlocked) && window.QuizEngine?.getLessonProgressSummary)
                    ? window.QuizEngine.getLessonProgressSummary(lesson.id)
                    : null;

                let clickHandler = '';
                let rightStatusHtml = '';

                if (hasAccess || isTrialUnlocked) {
                    clickHandler = isTheory
                        ? `window.location.hash='#/lesson/${lesson.id}'`
                        : `AppUI.openStartQuizModal('${lesson.id}', '${escapeHTML(lessonTitle).replace(/'/g, "\\'")}', false, 0, 0)`;

                    if (savedProg) {
                        rightStatusHtml = `<span class="lesson-trial-tag">Đang làm ${savedProg.answeredCount}/${savedProg.totalCount || lesson.question_count || '?'}</span>`;
                    } else {
                        rightStatusHtml = isTrialUnlocked && !hasAccess
                            ? `<span class="lesson-trial-done-tag">${Icons.check(13)} Đã mở thử</span>`
                            : `<span class="lesson-cta"><span class="lesson-cta-text">${isTheory ? 'Đọc bài' : 'Làm bài'}</span> ${Icons.arrowRight(14)}</span>`;
                    }
                } else if (canTryNew) {
                    if (!isLoggedIn) clickHandler = `AppUI.promptLoginForTrial(${trialLimit})`;
                    else if (isTheory) clickHandler = `AppUI.openTrialTheory('${lesson.id}', '${escapeHTML(lessonTitle).replace(/'/g, "\\'")}', ${remainingTrials}, ${trialLimit})`;
                    else clickHandler = `AppUI.openStartQuizModal('${lesson.id}', '${escapeHTML(lessonTitle).replace(/'/g, "\\'")}', true, ${remainingTrials}, ${trialLimit})`;
                    rightStatusHtml = `<span class="lesson-trial-tag">Học thử</span>`;
                } else {
                    clickHandler = `AppUI.promptLockedCourse()`;
                    rightStatusHtml = `<span class="lesson-lock-tag">${Icons.lock(13)} Khóa</span>`;
                }

                return `
                    <div class="lesson-item-card ${isLocked ? 'is-locked' : ''}" onclick="${clickHandler}">
                        <div class="lesson-item-left">
                            <span class="lesson-num">${numStr}</span>
                            <div class="lesson-item-icon ${isTheory ? 'icon-theory' : 'icon-quiz'}">
                                ${isTheory ? Icons.bookOpen(16) : Icons.clipboardCheck(16)}
                            </div>
                            <div class="lesson-item-info">
                                <div class="lesson-item-title">
                                    <span>${escapeHTML(lessonTitle)}</span>
                                </div>
                                ${!isTheory && lesson.question_count
                                    ? `<div class="lesson-item-desc">${lesson.question_count} câu hỏi</div>`
                                    : (lesson.description ? `<div class="lesson-item-desc">${escapeHTML(lesson.description)}</div>` : '')}
                            </div>
                        </div>
                        <div class="lesson-item-right">${rightStatusHtml}</div>
                    </div>
                `;
            };

            const sectionsHtml = sections.map((sec, sIdx) => {
                const items = bySection.get(sec.id) || [];
                const quizCountInSec = items.filter(i => i.type === 'quiz').length;
                const isOpenByDefault = sIdx === 0 || sections.length <= 2;
                const secTitle = cleanLabel(sec.title);

                return `
                    <div class="course-section-accordion ${isOpenByDefault ? 'open' : ''}" id="cs-acc-${sec.id}">
                        <div class="cs-acc-header" onclick="AppUI.toggleCourseSection('${sec.id}')">
                            <div class="cs-acc-left">
                                <span class="cs-acc-arrow">${Icons.chevronRight(15)}</span>
                                <h3>${escapeHTML(secTitle)}</h3>
                                <span class="cs-acc-count">${items.length}</span>
                            </div>
                            ${hasAccess && quizCountInSec > 0 ? `
                                <button class="btn btn-secondary btn-xs cs-acc-mock-btn" onclick="event.stopPropagation(); AppUI.openMockExamModal('${sec.id}', '${escapeHTML(secTitle).replace(/'/g, "\\'")}')">
                                    ${Icons.shuffle(12)} <span>Thi thử<span class="hide-xs"> phần này</span></span>
                                </button>
                            ` : ''}
                        </div>
                        <div class="cs-acc-body">
                            ${items.length ? items.map((item, i) => renderLessonCard(item, i)).join('') : '<div class="admin-empty-inline">Chưa có nội dung.</div>'}
                        </div>
                    </div>
                `;
            }).join('');

            const ungroupedHtml = ungrouped.length ? `
                <div class="course-section-accordion open">
                    <div class="cs-acc-header">
                        <div class="cs-acc-left"><h3>Nội dung khóa học</h3><span class="cs-acc-count">${ungrouped.length}</span></div>
                    </div>
                    <div class="cs-acc-body">${ungrouped.map((item, i) => renderLessonCard(item, i)).join('')}</div>
                </div>
            ` : '';

            const schoolHref = `#/truong/${encodeURIComponent(schoolObj.slug)}`;
            const schoolFullLabel = schoolObj.name && schoolObj.name !== schoolObj.code
                ? `${schoolObj.code} — ${schoolObj.name}`
                : schoolObj.code;

            view.innerHTML = `
                <nav class="breadcrumb" aria-label="Đường dẫn">
                    <a href="#/">Khóa học</a>
                    <span class="crumb-sep">/</span>
                    <a href="${schoolHref}" title="${escapeHTML(schoolFullLabel)}">${escapeHTML(schoolObj.code)}</a>
                    <span class="crumb-sep">/</span>
                    <span class="crumb-current">${escapeHTML(titleClean)}</span>
                </nav>

                <div class="course-detail-layout">
                    <!-- Left: Header + Curriculum -->
                    <div class="course-main-col">
                        <div class="course-header-block">
                            <div class="course-hero-badges">
                                <a href="${schoolHref}" class="badge badge-neutral badge-link" title="${escapeHTML(schoolFullLabel)}">${escapeHTML(schoolObj.code)}</a>
                                ${isFreeCourse ? '<span class="badge badge-success">Miễn phí</span>' : ''}
                                ${!isFreeCourse && isEnrolled ? '<span class="badge badge-success">Đã mở khóa</span>' : ''}
                                ${!hasAccess && trialLimit > 0 ? `<span class="badge badge-primary">Học thử ${trialLimit} lượt</span>` : ''}
                            </div>
                            <h1 class="course-hero-title">${escapeHTML(titleClean)}</h1>
                            ${course.description ? `<p class="course-hero-desc">${escapeHTML(course.description)}</p>` : ''}
                            <div class="course-hero-stats">
                                <span><strong>${course.section_count}</strong> phần</span>
                                ${Number(course.quiz_count) > 0 ? `<span class="stat-dot">·</span><span><strong>${course.quiz_count}</strong> bộ đề</span>` : ''}
                                ${Number(course.theory_count) > 0 ? `<span class="stat-dot">·</span><span><strong>${course.theory_count}</strong> bài đọc lý thuyết</span>` : ''}
                                ${Number(course.total_questions) > 0 ? `<span class="stat-dot">·</span><span><strong>${Number(course.total_questions).toLocaleString('vi-VN')}</strong> câu hỏi</span>` : ''}
                            </div>
                        </div>

                        <div class="course-curriculum-wrap">
                            <div class="curriculum-bar">
                                <div class="curriculum-heading">Nội dung khóa học</div>
                                <span class="admin-cell-sub">${lessons.length} bài học</span>
                            </div>

                            ${sectionsHtml}
                            ${ungroupedHtml}
                            ${sections.length === 0 && ungrouped.length === 0 ? `<div class="empty-card"><div class="empty-icon-box">${Icons.book(22)}</div><h3>Chưa có nội dung</h3></div>` : ''}
                        </div>
                    </div>

                    <!-- Right: Sticky Course Sidebar Card -->
                    <aside class="course-side-col">
                        <div class="course-side-card" id="course-unlock-panel">
                            ${sideVisualHtml}
                            <div class="course-side-body">
                                <div class="course-price-block" id="course-price-block">${sidePriceHtml}</div>
                                ${sideNoticeHtml}
                                <div id="course-coupon-host">${sideCouponHtml}</div>
                                <div class="course-side-actions" id="course-side-actions">${sideActionsHtml}</div>
                                <div class="course-facts-list">
                                    <div class="course-fact-row"><span class="course-fact-label">Trường</span><a href="${schoolHref}" class="course-fact-val course-fact-link" title="${escapeHTML(schoolFullLabel)}">${escapeHTML(schoolObj.code)}</a></div>
                                    <div class="course-fact-row"><span class="course-fact-label">Số phần</span><span class="course-fact-val">${course.section_count}</span></div>
                                    ${Number(course.quiz_count) > 0 ? `<div class="course-fact-row"><span class="course-fact-label">Bộ đề trắc nghiệm</span><span class="course-fact-val">${course.quiz_count}</span></div>` : ''}
                                    ${Number(course.theory_count) > 0 ? `<div class="course-fact-row"><span class="course-fact-label">Bài đọc lý thuyết</span><span class="course-fact-val">${course.theory_count}</span></div>` : ''}
                                    ${Number(course.total_questions) > 0 ? `<div class="course-fact-row"><span class="course-fact-label">Tổng câu hỏi</span><span class="course-fact-val">${Number(course.total_questions).toLocaleString('vi-VN')}</span></div>` : ''}
                                </div>
                                ${lastHist ? `
                                    <div class="course-last-score">
                                        Lần làm gần nhất: <strong>${escapeHTML(cleanLabel(lastHist.title))} (${lastHist.score10}/10 đ)</strong>
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    </aside>
                </div>
            `;
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            console.error(err);
            view.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.x(22)}</div>
                    <h3>Lỗi tải khóa học</h3>
                    <p>${escapeHTML(err.message)}</p>
                    <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                </div>
            `;
        }
    }

    /* ========================================================
       VIEW 3: NẠP POINT TỰ ĐỘNG (VIETTELPAY VIETQR) & ỦNG HỘ (#/nap-point)
    ======================================================== */
    function buildViettelQrUrl(amount, addInfo = '') {
        const bank = window.APP_CONFIG.BANK_INFO || {};
        const bin = bank.bin || '970422';
        const account = bank.account || '9704229200092355022';
        const owner = bank.owner || 'NGUYEN KHANH HUNG';
        const params = new URLSearchParams();
        if (amount > 0) params.set('amount', String(amount));
        if (addInfo) params.set('addInfo', addInfo);
        params.set('accountName', owner);
        return `https://img.vietqr.io/image/${encodeURIComponent(bin)}-${encodeURIComponent(account)}-compact2.png?${params.toString()}`;
    }

    function syncDepositChipHighlight() {
        const val = parseInt(document.getElementById('deposit-points-input')?.value, 10) || 0;
        document.querySelectorAll('.deposit-chip-btn').forEach(btn => {
            btn.classList.toggle('active', Number(btn.dataset.amt) === val);
        });
    }

    function renderSupportQrAndStatus() {
        const bank = window.APP_CONFIG.BANK_INFO || {};
        const qrHost = document.getElementById('deposit-qr-host');
        const infoHost = document.getElementById('deposit-order-box');
        const order = activeDepositOrder;

        if (qrHost) {
            if (order && order.status === 'success') {
                qrHost.innerHTML = `
                    <div class="deposit-qr-badge is-paid">${Icons.check(13)} Giao dịch thành công</div>
                    <div class="deposit-paid-hero">
                        <div class="deposit-paid-icon">${Icons.check(28)}</div>
                        <div class="deposit-paid-amount">+${formatPoints(order.points_amount)}</div>
                        <div class="admin-cell-sub">Mã giao dịch <strong>${escapeHTML(order.order_code)}</strong> đã được ghi nhận và cộng vào số dư của bạn.</div>
                    </div>
                    <a href="#/" class="btn btn-primary btn-sm" style="width:100%;">Khám phá khóa học ngay ${Icons.arrowRight(14)}</a>
                `;
            } else if (order) {
                const qrUrl = buildViettelQrUrl(order.amount_vnd, order.order_code);
                qrHost.innerHTML = `
                    <div class="deposit-qr-badge">Mã QR thanh toán · ${escapeHTML(order.order_code)}</div>
                    <img src="${qrUrl}" alt="VietQR ViettelPay ${escapeHTML(order.order_code)}" width="248">
                    <div class="deposit-qr-caption">
                        <strong>Mở ứng dụng ngân hàng để quét mã</strong>
                        <span>Số tiền <strong>${Number(order.amount_vnd).toLocaleString('vi-VN')} VNĐ</strong> và nội dung <strong>${escapeHTML(order.order_code)}</strong> đã được điền sẵn.</span>
                    </div>
                `;
            } else {
                const previewAmt = Math.max(2000, parseInt(document.getElementById('deposit-points-input')?.value, 10) || 20000);
                const qrUrl = buildViettelQrUrl(previewAmt, '');
                qrHost.innerHTML = `
                    <div class="deposit-qr-badge">VietQR · ${escapeHTML(bank.bank || 'ViettelPay')}</div>
                    <img src="${qrUrl}" alt="VietQR ${escapeHTML(bank.owner)}" width="236" style="opacity:0.92;">
                    <div class="deposit-qr-caption">
                        <strong>${escapeHTML(bank.owner)}</strong>
                        <span>Chọn hoặc nhập số Point muốn nạp rồi nhấn <strong>Tạo mã QR thanh toán</strong> để nhận mã giao dịch tự động.</span>
                    </div>
                `;
            }
        }

        if (infoHost) {
            if (!order) {
                infoHost.innerHTML = '';
                return;
            }
            const statusHtml = order.status === 'success'
                ? `<div class="deposit-status-pill is-success">${Icons.check(15)} <span>Thanh toán thành công · Đã cộng <strong>+${formatPoints(order.points_amount)}</strong> vào tài khoản.</span></div>`
                : order.status === 'underpaid'
                    ? `<div class="deposit-status-pill is-warning">Số tiền nhận được (${Number(order.received_amount || 0).toLocaleString('vi-VN')} VNĐ) chưa khớp giá trị giao dịch (${Number(order.amount_vnd).toLocaleString('vi-VN')} VNĐ). Vui lòng liên hệ Zalo bên dưới để được hỗ trợ.</div>`
                    : `<div class="deposit-status-pill is-pending"><span class="deposit-mini-spinner"></span> <span>Đang chờ xác nhận chuyển khoản... Hệ thống tự động cộng Point ngay khi giao dịch hoàn tất.</span></div>`;

            infoHost.innerHTML = `
                <div class="bank-details-box" style="margin-top:14px;">
                    <div class="bank-detail-row">
                        <span class="bank-detail-label">Số tiền thanh toán</span>
                        <span class="bank-detail-value">
                            <strong>${Number(order.amount_vnd).toLocaleString('vi-VN')} VNĐ</strong>
                            <span class="admin-cell-sub">(= ${formatPoints(order.points_amount)})</span>
                        </span>
                    </div>
                    <div class="bank-detail-row">
                        <span class="bank-detail-label">Nội dung chuyển khoản</span>
                        <span class="bank-detail-value">
                            <code class="deposit-code-pill">${escapeHTML(order.order_code)}</code>
                            <button type="button" class="btn-copy-acc" onclick="AppUI.copyDepositCode('${escapeHTML(order.order_code)}')">Sao chép</button>
                        </span>
                    </div>
                    <div class="bank-detail-row">
                        <span class="bank-detail-label">Ngân hàng thụ hưởng</span>
                        <span class="bank-detail-value">${escapeHTML(bank.bank)}</span>
                    </div>
                    <div class="bank-detail-row">
                        <span class="bank-detail-label">Số tài khoản</span>
                        <span class="bank-detail-value">
                            <span style="font-family:var(--font-mono);">${escapeHTML(bank.account)}</span>
                            <button type="button" class="btn-copy-acc" onclick="copySTK()">Sao chép</button>
                        </span>
                    </div>
                    <div class="bank-detail-row">
                        <span class="bank-detail-label">Chủ tài khoản</span>
                        <span class="bank-detail-value">${escapeHTML(bank.owner)}</span>
                    </div>
                </div>
                <div style="margin-top:12px;">${statusHtml}</div>
                ${order.status === 'pending' ? `
                    <div style="margin-top:10px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-secondary btn-xs" id="btn-check-deposit-now" onclick="AppUI.checkActiveDepositStatus(true)">${Icons.rotateCcw(13)} Kiểm tra giao dịch</button>
                        <span class="admin-cell-sub">Giữ nguyên nội dung <strong>${escapeHTML(order.order_code)}</strong> để cộng điểm tự động</span>
                    </div>
                ` : ''}
            `;
        }
        syncDepositChipHighlight();
    }

    async function checkActiveDepositStatus(manual = false) {
        if (!activeDepositOrder || !window.AppAuth?.user) return;
        const btn = manual ? document.getElementById('btn-check-deposit-now') : null;
        if (btn) btn.disabled = true;
        try {
            const { data, error } = await window.sb
                .from('deposit_orders')
                .select('*')
                .eq('id', activeDepositOrder.id)
                .maybeSingle();
            if (error || !data) return;

            const prevStatus = activeDepositOrder.status;
            activeDepositOrder = data;

            if (data.status === 'success' && prevStatus !== 'success') {
                stopDepositTracking();
                await window.AppAuth.refreshProfile(false);
                renderHeaderAuth();
                const balEl = document.getElementById('support-current-balance');
                if (balEl) balEl.textContent = formatPoints(window.AppAuth.profile?.points || 0);
                renderSupportQrAndStatus();
                await reloadSupportTransactions();
                window.showToast(`Nạp thành công +${formatPoints(data.points_amount)} vào tài khoản.`, 'success');
            } else if (data.status === 'underpaid' && prevStatus !== 'underpaid') {
                stopDepositTracking();
                renderSupportQrAndStatus();
                window.showToast('Số tiền chuyển chưa khớp giá trị giao dịch. Vui lòng liên hệ Zalo để được hỗ trợ.', 'warning');
            } else if (manual) {
                renderSupportQrAndStatus();
                window.showToast('Giao dịch đang được hệ thống kiểm tra. Nếu vừa chuyển xong, vui lòng đợi thêm giây lát.', 'info');
            }
        } catch {}
        finally {
            if (btn) btn.disabled = false;
        }
    }

    function startDepositTracking(order) {
        stopDepositTracking();
        if (!order || order.status !== 'pending') return;

        depositPollTimer = setInterval(() => {
            if (getActiveViewName() !== 'support' || !activeDepositOrder || activeDepositOrder.status !== 'pending') {
                stopDepositTracking();
                return;
            }
            checkActiveDepositStatus(false);
        }, 3000);

        try {
            if (window.sb && typeof window.sb.channel === 'function') {
                depositRealtimeSub = window.sb
                    .channel(`deposit-order-${order.id}`)
                    .on('postgres_changes', {
                        event: 'UPDATE',
                        schema: 'public',
                        table: 'deposit_orders',
                        filter: `id=eq.${order.id}`
                    }, () => {
                        checkActiveDepositStatus(false);
                    })
                    .subscribe();
            }
        } catch {}
    }

    async function reloadSupportTransactions() {
        const host = document.getElementById('support-tx-host');
        if (!host || !window.AppAuth?.user) return;
        const { data } = await window.sb
            .from('point_transactions')
            .select('*, courses:course_id(title)')
            .eq('user_id', window.AppAuth.user.id)
            .order('created_at', { ascending: false })
            .limit(20);
        const txList = data || [];
        host.innerHTML = txList.length === 0
            ? '<div class="admin-empty-inline">Chưa có giao dịch nào.</div>'
            : txList.map(tx => `
                <div class="points-tx-row">
                    <div>
                        <div class="tx-note">${escapeHTML(tx.note || tx.courses?.title || 'Giao dịch Point')}</div>
                        <div class="tx-date">${new Date(tx.created_at).toLocaleString('vi-VN')}</div>
                    </div>
                    <div style="text-align:right; font-variant-numeric:tabular-nums;">
                        <strong style="color:${tx.amount > 0 ? 'var(--success)' : 'var(--danger)'}">${tx.amount > 0 ? '+' : ''}${Number(tx.amount).toLocaleString('vi-VN')} P</strong>
                        <div class="tx-date">Số dư: ${Number(tx.balance_after).toLocaleString('vi-VN')} P</div>
                    </div>
                </div>
            `).join('');
    }

    function setDepositAmount(amt) {
        const inp = document.getElementById('deposit-points-input');
        if (!inp) return;
        const clean = Math.max(2000, parseInt(amt, 10) || 2000);
        inp.value = String(clean);
        syncDepositChipHighlight();
        if (!activeDepositOrder) renderSupportQrAndStatus();
    }

    function copyDepositCode(code) {
        if (!code) return;
        navigator.clipboard?.writeText(code).then(() => {
            window.showToast(`Đã sao chép nội dung: ${code}`, 'success');
        }).catch(() => {
            window.showToast(`Nội dung chuyển khoản: ${code}`, 'info');
        });
    }

    async function createAutoDepositOrder(e = null) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (!window.AppAuth?.user) {
            window.AppAuth?.signInWithGoogle();
            return;
        }
        const raw = parseInt(document.getElementById('deposit-points-input')?.value, 10) || 0;
        if (raw < 2000 || raw > 50000000) {
            window.showToast('Số Point nạp hợp lệ từ 2.000 P đến 50.000.000 P.', 'warning');
            return;
        }
        const btn = document.getElementById('btn-create-deposit');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Đang tạo mã QR...';
        }
        try {
            const { data, error } = await window.sb.rpc('create_deposit_order', { p_amount: raw });
            if (error) throw error;
            activeDepositOrder = data;
            renderSupportQrAndStatus();
            startDepositTracking(data);
            window.showToast(`Đã tạo mã giao dịch ${data.order_code}. Vui lòng quét mã QR để thanh toán.`, 'info');
        } catch (err) {
            window.showToast('Không thể tạo mã thanh toán: ' + err.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `${Icons.wallet(15)} Tạo mã QR thanh toán`;
            }
        }
    }

    async function renderSupportView(prefillAmount = null) {
        const view = document.getElementById('view-support');
        if (!view) return;
        stopDepositTracking();
        window.AppSEO && window.AppSEO.setSupport();

        const zalo = window.APP_CONFIG.ZALO_PHONE;
        const zaloUrl = window.APP_CONFIG.ZALO_URL;
        const isLoggedIn = Boolean(window.AppAuth?.user);
        const parsedPrefill = Math.max(2000, parseInt(prefillAmount, 10) || 20000);

        let userPoints = 0;
        let txList = [];
        activeDepositOrder = null;

        if (isLoggedIn) {
            await window.AppAuth.refreshProfile(false);
            renderHeaderAuth();
            userPoints = Number(window.AppAuth.profile?.points || 0);
            const [txRes, ordRes] = await Promise.all([
                window.sb
                    .from('point_transactions')
                    .select('*, courses:course_id(title)')
                    .eq('user_id', window.AppAuth.user.id)
                    .order('created_at', { ascending: false })
                    .limit(20),
                window.sb
                    .from('deposit_orders')
                    .select('*')
                    .eq('user_id', window.AppAuth.user.id)
                    .eq('status', 'pending')
                    .gt('expires_at', new Date().toISOString())
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle()
            ]);
            txList = txRes.data || [];
            if (!ordRes.error && ordRes.data) {
                if (!prefillAmount || Number(ordRes.data.amount_vnd) === parsedPrefill) {
                    activeDepositOrder = ordRes.data;
                }
            }
        }

        const initialInputVal = activeDepositOrder ? activeDepositOrder.points_amount : parsedPrefill;

        view.innerHTML = `
            <div class="support-shell">
                <div class="breadcrumb">
                    <a href="#/">Khóa học</a>
                    <span class="crumb-sep">/</span>
                    <span class="crumb-current">Nạp Point</span>
                </div>

                <div class="support-header">
                    <h1>Nạp Point vào tài khoản</h1>
                    <p>Thanh toán tự động 24/7 qua mã VietQR · Cộng điểm tức thì sau khi giao dịch hoàn tất.</p>
                </div>

                <div class="support-grid">
                    <div class="support-card">
                        <div class="support-rate-bar">
                            <div>
                                <div class="pb-label">Tỉ lệ quy đổi</div>
                                <div style="font-size:1.05rem; font-weight:800;">1.000 Point = 1.000 VNĐ</div>
                            </div>
                            ${isLoggedIn
                                ? `<div class="support-balance-col"><div class="pb-label">Số dư hiện tại</div><div id="support-current-balance" style="font-size:1.15rem; font-weight:800;">${formatPoints(userPoints)}</div></div>`
                                : `<button class="btn btn-primary btn-sm support-login-btn" onclick="AppAuth.signInWithGoogle()">Đăng nhập Google</button>`}
                        </div>

                        <form id="auto-deposit-form" onsubmit="AppUI.createAutoDepositOrder(event)">
                            <div class="form-group">
                                <label class="form-label" for="deposit-points-input">Số Point muốn nạp <span class="admin-cell-sub" style="font-weight:500;">(tối thiểu 2.000 P)</span></label>
                                <div class="deposit-amount-row">
                                    <input type="number" class="form-input" id="deposit-points-input" min="2000" max="50000000" step="1000" required value="${initialInputVal}" oninput="AppUI.setDepositAmount(this.value)">
                                    <button type="submit" class="btn btn-primary" id="btn-create-deposit">
                                        ${Icons.wallet(15)} ${isLoggedIn ? 'Tạo mã QR thanh toán' : 'Đăng nhập để nạp Point'}
                                    </button>
                                </div>
                                <div class="cfg-quick-chips">
                                    <button type="button" class="cfg-chip-btn deposit-chip-btn" data-amt="10000" onclick="AppUI.setDepositAmount(10000)">10.000 P</button>
                                    <button type="button" class="cfg-chip-btn deposit-chip-btn" data-amt="20000" onclick="AppUI.setDepositAmount(20000)">20.000 P</button>
                                    <button type="button" class="cfg-chip-btn deposit-chip-btn" data-amt="50000" onclick="AppUI.setDepositAmount(50000)">50.000 P</button>
                                    <button type="button" class="cfg-chip-btn deposit-chip-btn" data-amt="100000" onclick="AppUI.setDepositAmount(100000)">100.000 P</button>
                                    <button type="button" class="cfg-chip-btn deposit-chip-btn" data-amt="200000" onclick="AppUI.setDepositAmount(200000)">200.000 P</button>
                                </div>
                            </div>
                        </form>

                        <div id="deposit-order-box"></div>

                        <div class="deposit-zalo-fallback">
                            <div class="deposit-zalo-text">
                                <strong>Cần hỗ trợ giao dịch?</strong>
                                <span>Nếu sau 1–2 phút hệ thống chưa tự động cộng điểm (do sai nội dung chuyển khoản hoặc ngân hàng xử lý chậm), vui lòng liên hệ Zalo <strong>${zalo}</strong> kèm ảnh biên lai${isLoggedIn ? ` và email <strong>${escapeHTML(window.AppAuth.user.email)}</strong>` : ''} để được hỗ trợ ngay.</span>
                            </div>
                            <div class="support-actions" style="margin-top:10px;">
                                <a href="${zaloUrl}" target="_blank" rel="noopener" class="btn btn-secondary btn-xs">${Icons.message(13)} Liên hệ Zalo ${zalo}</a>
                                <button type="button" class="btn btn-ghost btn-xs" onclick="copyZalo()">${Icons.copy(13)} Sao chép SĐT</button>
                            </div>
                        </div>
                    </div>

                    <div class="support-qr-card" id="deposit-qr-host"></div>
                </div>

                ${isLoggedIn ? `
                    <div class="support-card">
                        <h2>Lịch sử Point của bạn</h2>
                        <div class="points-tx-list" id="support-tx-host" style="max-height:none;">
                            ${txList.length === 0
                                ? '<div class="admin-empty-inline">Chưa có giao dịch nào.</div>'
                                : txList.map(tx => `
                                    <div class="points-tx-row">
                                        <div>
                                            <div class="tx-note">${escapeHTML(tx.note || tx.courses?.title || 'Giao dịch Point')}</div>
                                            <div class="tx-date">${new Date(tx.created_at).toLocaleString('vi-VN')}</div>
                                        </div>
                                        <div style="text-align:right; font-variant-numeric:tabular-nums;">
                                            <strong style="color:${tx.amount > 0 ? 'var(--success)' : 'var(--danger)'}">${tx.amount > 0 ? '+' : ''}${Number(tx.amount).toLocaleString('vi-VN')} P</strong>
                                            <div class="tx-date">Số dư: ${Number(tx.balance_after).toLocaleString('vi-VN')} P</div>
                                        </div>
                                    </div>
                                `).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        `;

        renderSupportQrAndStatus();
        if (activeDepositOrder && activeDepositOrder.status === 'pending') {
            startDepositTracking(activeDepositOrder);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function toggleCourseSection(secId) {
        const el = document.getElementById(`cs-acc-${secId}`);
        if (el) el.classList.toggle('open');
    }

    function promptLoginForTrial(limit) {
        window.showConfirmModal(
            'Đăng nhập để học thử',
            `Khóa học này cho phép học thử ${limit} lượt miễn phí. Đăng nhập Google để bắt đầu.`,
            'Đăng nhập Google',
            (ok) => { if (ok) window.AppAuth.signInWithGoogle(); }
        );
    }

    function openTrialTheory(lessonId, title, remaining, limit) {
        if (hasCourseAccess(currentCourseDetail)) {
            window.location.hash = `#/lesson/${lessonId}`;
            return;
        }
        window.showConfirmModal(
            'Mở bài đọc học thử',
            `Mở "${title}" bằng 1 lượt học thử? (Còn ${remaining}/${limit} lượt).`,
            'Dùng 1 lượt học thử',
            async (ok) => {
                if (!ok) return;
                TopLoader.start();
                try {
                    const { error } = await window.sb.rpc('use_course_trial', { p_lesson_id: lessonId });
                    if (error) throw error;
                    invalidateCatalogCache();
                    window.location.hash = `#/lesson/${lessonId}`;
                } catch (err) {
                    window.showToast(err.message, 'error');
                } finally {
                    TopLoader.done();
                }
            }
        );
    }

    function buildCourseCouponBoxHtml(courseId) {
        const hasValid = courseCheckoutCoupon.courseId === courseId && courseCheckoutCoupon.preview && courseCheckoutCoupon.preview.coupon_valid;
        const valCode = courseCheckoutCoupon.courseId === courseId ? (courseCheckoutCoupon.code || '') : '';
        const errMsg = courseCheckoutCoupon.courseId === courseId ? (courseCheckoutCoupon.errorMsg || '') : '';
        return `
            <div class="course-coupon-box">
                ${hasValid ? `
                    <div class="course-coupon-applied">
                        <div class="course-coupon-applied-info">
                            ${Icons.tag(13)}
                            <span>Mã <strong>${escapeHTML(courseCheckoutCoupon.preview.coupon_code)}</strong>: giảm <strong>-${formatPoints(courseCheckoutCoupon.preview.coupon_discount_amount)}</strong></span>
                        </div>
                        <button type="button" class="btn-copy-acc" onclick="AppUI.clearCourseCoupon()">Bỏ mã</button>
                    </div>
                ` : `
                    <div class="course-coupon-row">
                        <input type="text" class="form-input form-input-xs" id="course-coupon-input" maxlength="40" value="${escapeHTML(valCode)}" placeholder="Nhập mã giảm giá..." style="text-transform:uppercase; font-family:var(--font-mono);" onkeydown="if(event.key==='Enter'){event.preventDefault();AppUI.applyCourseCoupon('${courseId}');}">
                        <button type="button" class="btn btn-secondary btn-xs" id="course-coupon-apply-btn" onclick="AppUI.applyCourseCoupon('${courseId}')">Áp dụng</button>
                    </div>
                    ${errMsg ? `<div class="course-coupon-err">${escapeHTML(errMsg)}</div>` : ''}
                `}
            </div>
        `;
    }

    function refreshCourseCheckoutSidebar() {
        const course = currentCourseDetail;
        if (!course) return;
        const priceEl = document.getElementById('course-price-block');
        const couponHost = document.getElementById('course-coupon-host');
        const actionsEl = document.getElementById('course-side-actions');
        if (!priceEl || !couponHost || !actionsEl) return;

        const basePricing = getEffectiveCoursePricing(course);
        const activePreview = (courseCheckoutCoupon.courseId === course.id && courseCheckoutCoupon.preview && courseCheckoutCoupon.preview.coupon_valid)
            ? courseCheckoutCoupon.preview
            : null;
        const payablePrice = activePreview ? Number(activePreview.final_price) : basePricing.finalPrice;
        const appliedCode = activePreview ? String(activePreview.coupon_code || '') : '';
        const hasAnyDiscount = payablePrice < course.price_points;
        const priceTags = [];
        if (basePricing.globalPct > 0) priceTags.push(`-${basePricing.globalPct}% toàn trang`);
        if (activePreview) priceTags.push(`-${formatPoints(activePreview.coupon_discount_amount)} mã ${escapeHTML(appliedCode)}`);

        priceEl.innerHTML = `
            ${hasAnyDiscount ? `<div class="course-price-orig-row"><s class="price-strike">${formatPoints(course.price_points)}</s> <span class="course-discount-tag">${priceTags.join(' · ')}</span></div>` : ''}
            <div class="course-price-value ${payablePrice === 0 ? 'is-free' : ''}">${payablePrice === 0 ? '0 P (Miễn phí sau giảm)' : formatPoints(payablePrice)}</div>
            <div class="course-price-sub">1.000 Point = 1.000 VNĐ</div>
        `;
        couponHost.innerHTML = buildCourseCouponBoxHtml(course.id);

        const isLoggedIn = Boolean(window.AppAuth?.user);
        const userPoints = Number(window.AppAuth?.profile?.points || 0);
        const zaloPhone = window.APP_CONFIG.ZALO_PHONE;
        const escapedTitleForJs = escapeHTML(cleanLabel(course.title)).replace(/'/g, "\\'");

        if (!isLoggedIn) {
            actionsEl.innerHTML = `
                <button class="btn btn-primary" onclick="AppAuth.signInWithGoogle()">Đăng nhập Google</button>
                <a href="#/nap-point" class="btn btn-secondary">Hướng dẫn nạp Point</a>
            `;
        } else if (userPoints >= payablePrice) {
            actionsEl.innerHTML = `
                <button class="btn btn-primary" onclick="AppUI.unlockCourseWithPoints('${course.id}', '${escapedTitleForJs}', ${payablePrice}, '${escapeHTML(appliedCode)}')">${Icons.unlock(15)} Mở khóa (${formatPoints(payablePrice)})</button>
                <div class="admin-cell-sub" style="text-align:center;">Số dư của bạn: <strong>${formatPoints(userPoints)}</strong></div>
            `;
        } else {
            const missingPts = Math.max(2000, payablePrice - userPoints);
            actionsEl.innerHTML = `
                <a href="#/nap-point?amount=${missingPts}" class="btn btn-primary">${Icons.wallet(15)} Nạp Point (${formatPoints(missingPts)})</a>
                <div class="admin-cell-sub" style="text-align:center;">Số dư hiện tại: <strong>${formatPoints(userPoints)}</strong> · Cần thêm <strong>${formatPoints(payablePrice - userPoints)}</strong></div>
            `;
        }
    }

    async function applyCourseCoupon(courseId) {
        const input = document.getElementById('course-coupon-input');
        const rawCode = (input?.value || '').trim().toUpperCase().replace(/\s+/g, '');
        if (!rawCode) {
            courseCheckoutCoupon = { courseId, code: '', preview: null, errorMsg: 'Vui lòng nhập mã giảm giá.' };
            refreshCourseCheckoutSidebar();
            return;
        }
        const btn = document.getElementById('course-coupon-apply-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '...';
        }
        try {
            const { data, error } = await window.sb.rpc('preview_course_checkout', {
                p_course_id: courseId,
                p_coupon_code: rawCode
            });
            if (error) throw error;
            if (!data || !data.coupon_valid) {
                courseCheckoutCoupon = {
                    courseId,
                    code: rawCode,
                    preview: null,
                    errorMsg: data?.error_message || 'Mã giảm giá không hợp lệ.'
                };
            } else {
                courseCheckoutCoupon = {
                    courseId,
                    code: data.coupon_code || rawCode,
                    preview: data,
                    errorMsg: ''
                };
                window.showToast(`Đã áp dụng mã ${courseCheckoutCoupon.code}!`, 'success');
            }
        } catch (err) {
            const emsg = String(err.message || '');
            courseCheckoutCoupon = {
                courseId,
                code: rawCode,
                preview: null,
                errorMsg: /preview_course_checkout|schema cache|does not exist/i.test(emsg)
                    ? 'Hệ thống mã giảm giá chưa được kích hoạt trên Supabase.'
                    : emsg
            };
        }
        refreshCourseCheckoutSidebar();
    }

    function clearCourseCoupon() {
        const cid = currentCourseDetail?.id || null;
        courseCheckoutCoupon = { courseId: cid, code: '', preview: null, errorMsg: '' };
        refreshCourseCheckoutSidebar();
    }

    function promptLockedCourse() {
        const card = document.getElementById('course-unlock-panel');
        if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('highlight-flash');
            setTimeout(() => card.classList.remove('highlight-flash'), 1200);
        }
        window.showToast('Vui lòng mở khóa khóa học bằng Point hoặc nhắn Zalo 0338490197.', 'warning');
    }

    function unlockCourseWithPoints(courseId, title, pricePoints, couponCode = '') {
        const cleanCode = String(couponCode || '').trim().toUpperCase();
        const couponSuffix = cleanCode ? ` (đã áp dụng mã ${cleanCode})` : '';
        window.showConfirmModal(
            'Mở khóa khóa học',
            `Dùng ${formatPoints(pricePoints)} để mở khóa "${title}"${couponSuffix}?`,
            `Mở khóa (${formatPoints(pricePoints)})`,
            async (ok) => {
                if (!ok) return;
                TopLoader.start();
                try {
                    const rpcParams = cleanCode
                        ? { p_course_id: courseId, p_coupon_code: cleanCode }
                        : { p_course_id: courseId };
                    const { data, error } = await window.sb.rpc('enroll_course_with_points', rpcParams);
                    if (error) throw error;

                    courseCheckoutCoupon = { courseId: null, code: '', preview: null, errorMsg: '' };

                    // Optimistically update local cache & current detail before forcing server refresh
                    catalogCache = catalogCache.map(c => c.id === courseId ? { ...c, is_enrolled: true, trial_used_count: 0 } : c);
                    if (currentCourseDetail && currentCourseDetail.id === courseId) {
                        currentCourseDetail = { ...currentCourseDetail, is_enrolled: true, trial_used_count: 0 };
                    }

                    await window.AppAuth.refreshProfile(false);
                    renderHeaderAuth();
                    window.showToast(`Mở khóa thành công. Còn lại ${formatPoints(data.points)}.`, 'success');
                    await loadCatalog(true);
                    if (currentCourseDetail) await renderCourseDetailView(currentCourseDetail.slug);
                } catch (err) {
                    window.showToast('Lỗi: ' + err.message, 'error');
                } finally {
                    TopLoader.done();
                }
            }
        );
    }

    async function enrollFreeCourse(courseId, title) {
        if (!window.AppAuth?.user) {
            window.AppAuth?.signInWithGoogle();
            return;
        }
        const btn = document.getElementById('btn-enroll-free');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Đang tham gia...';
        }
        TopLoader.start();
        try {
            const { error } = await window.sb.rpc('enroll_course_with_points', { p_course_id: courseId });
            if (error) throw error;
            window.showToast(`Đã tham gia "${title}" và lưu vào Khóa học của tôi.`, 'success');
            await loadCatalog(true);
            if (currentCourseDetail) await renderCourseDetailView(currentCourseDetail.slug);
        } catch (err) {
            window.showToast('Không thể tham gia khóa học: ' + err.message, 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `${Icons.plus(15)} Tham gia khóa học (Miễn phí)`;
            }
        } finally {
            TopLoader.done();
        }
    }

    function unenrollFreeCourse(courseId, title) {
        window.showConfirmModal(
            'Rời khỏi khóa học',
            `Xóa "${title}" khỏi danh sách "Khóa học của tôi"? Bạn có thể tham gia lại miễn phí bất cứ lúc nào.`,
            'Rời khóa học',
            async (ok) => {
                if (!ok) return;
                TopLoader.start();
                try {
                    const { error } = await window.sb.rpc('unenroll_free_course', { p_course_id: courseId });
                    if (error) throw error;
                    window.showToast(`Đã xóa "${title}" khỏi Khóa học của tôi.`, 'info');
                    await loadCatalog(true);
                    if (currentCourseDetail) await renderCourseDetailView(currentCourseDetail.slug);
                } catch (err) {
                    window.showToast('Lỗi: ' + err.message, 'error');
                } finally {
                    TopLoader.done();
                }
            }
        );
    }

    async function clearWrongBank(courseId) {
        window.showConfirmModal('Xóa kho câu sai', 'Xóa toàn bộ câu hỏi sai của khóa học này?', 'Xóa', async (ok) => {
            if (!ok) return;
            await window.QuizEngine.clearCourseWrongBank(courseId);
            window.showToast('Đã xóa kho câu sai.', 'info');
            if (currentCourseDetail) renderCourseDetailView(currentCourseDetail.slug);
        });
    }

    /* ---------- Quiz Start Modal ---------- */
    function openStartQuizModal(lessonId, title, requiresTrial = false, remainingTrials = 0, trialLimit = 0) {
        const ownedOrFree = hasCourseAccess(currentCourseDetail);
        const needsTrial = Boolean(requiresTrial && !ownedOrFree);
        const savedProg = (!needsTrial && window.QuizEngine?.getLessonProgressSummary)
            ? window.QuizEngine.getLessonProgressSummary(lessonId)
            : null;

        pendingQuizLesson = { id: lessonId, title, requiresTrial: needsTrial, remainingTrials, trialLimit };
        selectedStartMode = (savedProg && savedProg.mode) || 'instant';
        document.getElementById('start-modal-title').textContent = title;

        const noteEl = document.getElementById('start-modal-trial-note');
        const btnEl = document.getElementById('start-modal-confirm-btn');
        if (needsTrial) {
            if (noteEl) noteEl.innerHTML = `Sử dụng <strong>1 lượt học thử</strong> (còn ${remainingTrials}/${trialLimit} lượt). Chọn chế độ làm bài:`;
            if (btnEl) btnEl.textContent = 'Dùng 1 lượt & Bắt đầu';
        } else if (savedProg) {
            if (noteEl) noteEl.innerHTML = `Bạn đang làm dở <strong>${savedProg.answeredCount}/${savedProg.totalCount || '?'}</strong> câu — tiến độ sẽ tự động khôi phục.`;
            if (btnEl) btnEl.textContent = 'Tiếp tục làm bài';
        } else {
            if (noteEl) noteEl.textContent = 'Chọn chế độ làm bài:';
            if (btnEl) btnEl.textContent = 'Bắt đầu';
        }

        selectModalQuizMode(selectedStartMode);
        document.getElementById('start-quiz-modal').classList.remove('hidden');
    }

    function closeStartQuizModal() { document.getElementById('start-quiz-modal').classList.add('hidden'); }

    function selectModalQuizMode(mode) {
        selectedStartMode = mode;
        document.querySelectorAll('#start-quiz-modal .mode-card').forEach(c => c.classList.remove('active'));
        const card = document.getElementById(`modal-mode-${mode}`);
        if (card) { card.classList.add('active'); const r = card.querySelector('input'); if (r) r.checked = true; }
    }

    async function confirmStartQuiz() {
        if (!pendingQuizLesson) return;
        const target = { ...pendingQuizLesson };

        if (target.requiresTrial && !hasCourseAccess(currentCourseDetail)) {
            const btn = document.getElementById('start-modal-confirm-btn');
            if (btn) btn.disabled = true;
            TopLoader.start();
            try {
                const { data, error } = await window.sb.rpc('use_course_trial', { p_lesson_id: target.id });
                if (error) throw error;
                invalidateCatalogCache();
                if (data && data.mode === 'trial_new') {
                    window.showToast(`Đã dùng 1 lượt học thử (còn ${data.remaining}/${data.limit}).`, 'info');
                }
            } catch (err) {
                window.showToast(err.message, 'error');
                if (btn) btn.disabled = false;
                TopLoader.done();
                return;
            } finally {
                if (btn) btn.disabled = false;
                TopLoader.done();
            }
        }

        closeStartQuizModal();
        window.location.hash = `#/quiz/${target.id}?mode=${selectedStartMode}`;
    }

    /* ---------- Mock Exam Modal ---------- */
    function openMockExamModal(sectionId, sectionTitle) {
        if (!currentCourseDetail) return;
        mockContext.course = currentCourseDetail;
        mockContext.sectionId = sectionId;
        mockContext.sectionTitle = sectionTitle;

        const titleEl = document.getElementById('mock-modal-title');
        if (titleEl) titleEl.textContent = sectionTitle ? `Thi thử: ${sectionTitle}` : `Thi thử: ${cleanLabel(currentCourseDetail.title)}`;

        const slug = (currentCourseDetail.slug || '').toLowerCase();
        if (slug.includes('giao-duc-hoc')) { setMockCount(34); setMockTime(60); }
        else if (slug.includes('quan-tri-hoc')) { setMockCount(40); setMockTime(45); }
        else { setMockCount(20); setMockTime(15); }
        selectMockMode('instant');
        document.getElementById('mock-exam-modal').classList.remove('hidden');
    }
    function closeMockExamModal() { document.getElementById('mock-exam-modal').classList.add('hidden'); }
    function setMockCount(val) {
        mockContext.count = val;
        document.querySelectorAll('#count-pills .pill-opt').forEach(p => p.classList.toggle('active', p.dataset.count == String(val)));
        const custom = document.getElementById('custom-count-input');
        if (custom) custom.value = '';
    }
    function setCustomMockCount(val) {
        const n = parseInt(val, 10);
        if (!isNaN(n) && n > 0) {
            mockContext.count = n;
            document.querySelectorAll('#count-pills .pill-opt').forEach(p => p.classList.remove('active'));
        }
    }
    function setMockTime(val) {
        mockContext.time = val;
        document.querySelectorAll('#timer-pills .pill-opt').forEach(p => p.classList.toggle('active', p.dataset.time == String(val)));
        const custom = document.getElementById('custom-time-input');
        if (custom) custom.value = '';
    }
    function setCustomMockTime(val) {
        const n = parseInt(val, 10);
        if (!isNaN(n) && n >= 0) {
            mockContext.time = n;
            document.querySelectorAll('#timer-pills .pill-opt').forEach(p => p.classList.remove('active'));
        }
    }
    function selectMockMode(mode) {
        mockContext.mode = mode;
        document.querySelectorAll('#mock-exam-modal .mode-card').forEach(c => c.classList.remove('active'));
        const card = document.getElementById(`mock-mode-${mode}`);
        if (card) { card.classList.add('active'); const r = card.querySelector('input'); if (r) r.checked = true; }
    }
    function confirmStartMockExam() {
        closeMockExamModal();
        window.QuizEngine.startMockExam({
            course: mockContext.course,
            sectionId: mockContext.sectionId,
            sectionTitle: mockContext.sectionTitle,
            count: mockContext.count,
            timeMins: mockContext.time,
            mode: mockContext.mode
        });
    }

    /* ---------- Retake Wrong Modal ---------- */
    function openRetakeModal() {
        if (!currentCourseDetail) return;
        retakeContext.course = currentCourseDetail;
        selectRetakeMode('submit');
        document.getElementById('retake-modal').classList.remove('hidden');
    }
    function closeRetakeModal() { document.getElementById('retake-modal').classList.add('hidden'); }
    function selectRetakeMode(mode) {
        retakeContext.mode = mode;
        document.querySelectorAll('#retake-modal .mode-card').forEach(c => c.classList.remove('active'));
        const card = document.getElementById(`retake-mode-${mode}`);
        if (card) { card.classList.add('active'); const r = card.querySelector('input'); if (r) r.checked = true; }
    }
    function confirmRetakeWrong() {
        closeRetakeModal();
        window.QuizEngine.startRetakeWrong(retakeContext.course, retakeContext.mode);
    }

    /* ---------- Feedback & Bug Report Modal ---------- */
    let feedbackContext = { courseId: null, courseTitle: '', lessonId: null, lessonTitle: '', questionRef: '' };
    let feedbackCategory = 'bug';
    let lastFeedbackSentAt = 0;

    function openFeedbackModal(ctx = null) {
        const modal = document.getElementById('feedback-modal');
        if (!modal) return;

        const onCourseView = !document.getElementById('view-course')?.classList.contains('hidden');
        const resolved = ctx || (onCourseView && currentCourseDetail
            ? { courseId: currentCourseDetail.id, courseTitle: cleanLabel(currentCourseDetail.title) }
            : {});

        feedbackContext = {
            courseId: resolved.courseId || null,
            courseTitle: resolved.courseTitle || '',
            lessonId: resolved.lessonId || null,
            lessonTitle: resolved.lessonTitle || '',
            questionRef: resolved.questionRef || ''
        };

        const defaultCat = resolved.category || (feedbackContext.questionRef ? 'question_error' : 'bug');
        selectFeedbackCategory(defaultCat);

        const ctxBox = document.getElementById('fb-context-box');
        const ctxText = document.getElementById('fb-context-text');
        const parts = [feedbackContext.courseTitle, feedbackContext.lessonTitle, feedbackContext.questionRef].filter(Boolean);
        if (ctxBox && ctxText) {
            if (parts.length) {
                ctxText.textContent = parts.join(' · ');
                ctxBox.classList.remove('hidden');
            } else {
                ctxText.textContent = '';
                ctxBox.classList.add('hidden');
            }
        }

        const msgEl = document.getElementById('fb-message');
        if (msgEl) msgEl.value = '';

        const contactGroup = document.getElementById('fb-contact-group');
        const contactInput = document.getElementById('fb-contact');
        const isLoggedIn = Boolean(window.AppAuth?.user);
        if (contactGroup && contactInput) {
            if (isLoggedIn) {
                contactInput.value = window.AppAuth.user.email || '';
                contactGroup.classList.add('hidden');
            } else {
                contactInput.value = '';
                contactGroup.classList.remove('hidden');
            }
        }

        const titleEl = document.getElementById('fb-modal-title');
        if (titleEl) titleEl.textContent = resolved.modalTitle || (feedbackContext.questionRef ? 'Báo lỗi câu hỏi' : 'Góp ý & Báo lỗi');

        modal.classList.remove('hidden');
        setTimeout(() => msgEl && msgEl.focus(), 60);
    }

    function closeFeedbackModal() {
        const modal = document.getElementById('feedback-modal');
        if (modal) modal.classList.add('hidden');
    }

    function selectFeedbackCategory(cat) {
        feedbackCategory = cat;
        document.querySelectorAll('#fb-category-pills .pill-opt').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.cat === cat);
        });
    }

    function clearFeedbackContext() {
        feedbackContext = { courseId: null, courseTitle: '', lessonId: null, lessonTitle: '', questionRef: '' };
        const ctxBox = document.getElementById('fb-context-box');
        if (ctxBox) ctxBox.classList.add('hidden');
        const titleEl = document.getElementById('fb-modal-title');
        if (titleEl) titleEl.textContent = 'Góp ý & Báo lỗi';
    }

    async function submitFeedbackForm(e) {
        e.preventDefault();
        const now = Date.now();
        if (now - lastFeedbackSentAt < 8000) {
            window.showToast('Vui lòng đợi vài giây trước khi gửi phản hồi tiếp theo.', 'warning');
            return;
        }

        const msg = (document.getElementById('fb-message')?.value || '').trim();
        if (msg.length < 5) {
            window.showToast('Vui lòng nhập nội dung ít nhất 5 ký tự.', 'warning');
            return;
        }

        const btn = document.getElementById('fb-submit-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Đang gửi...';
        }

        const user = window.AppAuth?.user || null;
        const profile = window.AppAuth?.profile || {};
        const guestContact = (document.getElementById('fb-contact')?.value || '').trim();

        const payload = {
            user_id: user ? user.id : null,
            sender_name: user ? (profile.full_name || user.email.split('@')[0]) : (guestContact ? 'Khách' : 'Ẩn danh'),
            sender_email: user ? (user.email || '') : guestContact,
            category: feedbackCategory,
            message: msg,
            page_url: window.location.hash || '#/',
            course_id: feedbackContext.courseId || null,
            course_title: feedbackContext.courseTitle || '',
            lesson_id: feedbackContext.lessonId || null,
            lesson_title: feedbackContext.lessonTitle || '',
            question_ref: feedbackContext.questionRef || '',
            status: 'new',
            admin_note: ''
        };

        try {
            const { error } = await window.sb.from('feedback_reports').insert(payload);
            if (error) throw error;
            lastFeedbackSentAt = Date.now();
            closeFeedbackModal();
            window.showToast('Cảm ơn bạn! Phản hồi đã được gửi tới Admin.', 'success');
        } catch (err) {
            console.error(err);
            const emsg = String(err.message || '');
            if (emsg.includes('feedback_reports') && (emsg.includes('schema cache') || emsg.includes('does not exist'))) {
                window.showToast('Hệ thống góp ý đang chờ Admin kích hoạt bảng dữ liệu.', 'warning');
            } else {
                window.showToast('Không thể gửi phản hồi: ' + emsg, 'error');
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Gửi cho Admin';
            }
        }
    }

    /* ---------- Light / Dark Theme Switcher ---------- */
    const THEME_STORAGE_KEY = 'lcmd_theme';

    function applyTheme(theme) {
        const isDark = theme === 'dark';
        if (isDark) document.documentElement.setAttribute('data-theme', 'dark');
        else document.documentElement.removeAttribute('data-theme');

        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', isDark ? '#09090b' : '#ffffff');

        document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
            btn.setAttribute('title', isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối');
        });
    }

    function toggleTheme() {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const next = isDark ? 'light' : 'dark';
        try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch {}
        applyTheme(next);
    }

    function getActiveViewName() {
        const names = ['home', 'school', 'course', 'support', 'theory', 'quiz', 'admin'];
        for (const n of names) {
            const el = document.getElementById(`view-${n}`);
            if (el && !el.classList.contains('hidden')) return n;
        }
        return null;
    }

    async function boot() {
        applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
        setTimeout(dismissSplash, 4000);
        if (window.AppAuth) {
            await window.AppAuth.init();
            window.AppAuth.onChange((_auth, meta = {}) => {
                renderHeaderAuth();
                if (meta.userChanged || meta.roleChanged) {
                    invalidateCatalogCache();
                    handleRoute();
                }
            });
        }
        renderHeaderAuth();
        window.addEventListener('hashchange', handleRoute);
        document.addEventListener('visibilitychange', async () => {
            if (document.visibilityState !== 'visible') return;
            const activeView = getActiveViewName();
            // Never interrupt active quiz taking or admin composing on tab return
            if (activeView === 'quiz' || activeView === 'admin') return;
            if (!window.AppAuth?.user) return;

            try {
                await window.AppAuth.refreshProfile(false);
                renderHeaderAuth();
                if ((activeView === 'home' || activeView === 'school') && (!catalogLoadedAt || Date.now() - catalogLoadedAt > CATALOG_TTL_MS)) {
                    await loadCatalog(true);
                    if (activeView === 'home') renderCourseCardsGrid();
                    else if (activeView === 'school') renderSchoolCourseCardsGrid();
                }
            } catch {}
        });
        await Promise.all([handleRoute(), loadSiteSettings()]);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();

    window.AppRouter = { showViewOnly, handleRoute };
    window.AppUI = {
        reloadHome: () => renderHomeView(true),
        invalidateCatalogCache,
        refreshSiteSettings,
        dismissPromoBanner,
        copyFeaturedCoupon,
        applyCourseCoupon,
        clearCourseCoupon,
        setSchoolFilter,
        setPriceFilter,
        setSearchFilter,
        resetHomeFilters,
        filterMyCourses,
        toggleSchoolDropdown,
        closeAllSchoolDropdowns,
        setSchoolPageSearch,
        setSchoolPagePrice,
        resetSchoolPageFilters,
        toggleUserMenu,
        closeUserMenu,
        toggleCourseSection,
        promptLoginForTrial,
        openTrialTheory,
        promptLockedCourse,
        unlockCourseWithPoints,
        enrollFreeCourse,
        unenrollFreeCourse,
        clearWrongBank,
        openStartQuizModal,
        closeStartQuizModal,
        selectModalQuizMode,
        confirmStartQuiz,
        openMockExamModal,
        closeMockExamModal,
        setMockCount,
        setCustomMockCount,
        setMockTime,
        setCustomMockTime,
        selectMockMode,
        confirmStartMockExam,
        openRetakeModal,
        closeRetakeModal,
        selectRetakeMode,
        confirmRetakeWrong,
        openFeedbackModal,
        closeFeedbackModal,
        selectFeedbackCategory,
        clearFeedbackContext,
        submitFeedbackForm,
        setDepositAmount,
        createAutoDepositOrder,
        checkActiveDepositStatus,
        copyDepositCode,
        toggleTheme
    };
})();
