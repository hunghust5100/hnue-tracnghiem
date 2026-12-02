/* ========================================================
   DEDICATED SIDEBAR ADMIN PORTAL (nguyenhung99787@gmail.com)
   - Persistent Left Sidebar + Clean SaaS Workspace
   - Zero emojis — minimal monochrome SVG icons
   - Point scale: 1.000 Point = 1.000 VND
======================================================== */
(function () {
    let activeTab = 'overview'; // 'overview' | 'schools' | 'courses' | 'users' | 'transactions' | 'feedback'
    let schoolsList = [];
    let coursesList = [];
    let selectedCourse = null;
    let courseSections = [];
    let courseLessons = [];
    let usersList = [];
    let enrollmentsMap = {};
    let transactionsList = [];

    let editingQuizLesson = null;
    let editingQuestions = [];
    let editingQuizRawImport = '';
    let editingTheoryLesson = null;

    const DRAFT_THEORY_PREFIX = 'lcmd_admin_draft_theory_v1_';
    const DRAFT_QUIZ_PREFIX = 'lcmd_admin_draft_quiz_v1_';
    const ACTIVE_EDITOR_KEY = 'lcmd_admin_active_editor_v1';
    const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
    let draftSaveTimer = null;
    let lastDraftSavedAt = 0;

    function getDraftKey(type, courseId, lessonId) {
        if (!courseId) return null;
        const prefix = type === 'theory' ? DRAFT_THEORY_PREFIX : DRAFT_QUIZ_PREFIX;
        return `${prefix}${courseId}_${lessonId || 'new'}`;
    }

    function readDraft(type, courseId, lessonId) {
        const key = getDraftKey(type, courseId, lessonId);
        if (!key) return null;
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return null;
            if (parsed.updatedAt && (Date.now() - parsed.updatedAt > DRAFT_TTL_MS)) {
                localStorage.removeItem(key);
                return null;
            }
            return parsed;
        } catch {
            return null;
        }
    }

    function hasSavedDraft(type, courseId, lessonId) {
        return Boolean(readDraft(type, courseId, lessonId));
    }

    function clearSavedDraft(type, courseId, lessonId) {
        const key = getDraftKey(type, courseId, lessonId);
        if (!key) return;
        try { localStorage.removeItem(key); } catch {}
    }

    function setActiveEditorMeta(meta) {
        try {
            if (!meta) localStorage.removeItem(ACTIVE_EDITOR_KEY);
            else localStorage.setItem(ACTIVE_EDITOR_KEY, JSON.stringify({ ...meta, updatedAt: Date.now() }));
        } catch {}
    }

    function getActiveEditorMeta() {
        try {
            const raw = localStorage.getItem(ACTIVE_EDITOR_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.courseId || !parsed.type) return null;
            if (parsed.updatedAt && (Date.now() - parsed.updatedAt > DRAFT_TTL_MS)) {
                localStorage.removeItem(ACTIVE_EDITOR_KEY);
                return null;
            }
            return parsed;
        } catch {
            return null;
        }
    }

    function formatDraftTime(ts) {
        if (!ts) return '';
        try {
            const d = new Date(ts);
            return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        } catch {
            return '';
        }
    }

    function updateDraftStatusUI(ts = lastDraftSavedAt) {
        const el = document.getElementById('editor-draft-status');
        if (!el) return;
        if (ts) {
            el.textContent = `Đã lưu nháp lúc ${formatDraftTime(ts)}`;
            el.classList.remove('hidden');
        } else {
            el.textContent = '';
            el.classList.add('hidden');
        }
        const discardBtn = document.getElementById('btn-discard-draft');
        if (discardBtn) {
            const hasDraft = editingTheoryLesson
                ? hasSavedDraft('theory', selectedCourse?.id, editingTheoryLesson.id)
                : (editingQuizLesson ? hasSavedDraft('quiz', selectedCourse?.id, editingQuizLesson.id) : false);
            discardBtn.classList.toggle('hidden', !hasDraft);
        }
    }

    function syncTheoryDomToState() {
        if (!editingTheoryLesson) return false;
        const titleEl = document.getElementById('th-title');
        const secEl = document.getElementById('th-section');
        const sortEl = document.getElementById('th-sort');
        const descEl = document.getElementById('th-desc');
        const contentEl = document.getElementById('th-content');
        if (!titleEl && !contentEl) return false;
        if (titleEl) editingTheoryLesson.title = titleEl.value;
        if (secEl) editingTheoryLesson.section_id = secEl.value || '';
        if (sortEl) editingTheoryLesson.sort_order = parseInt(sortEl.value, 10) || 1;
        if (descEl) editingTheoryLesson.description = descEl.value;
        if (contentEl) editingTheoryLesson.theory_content = contentEl.value;
        return true;
    }

    function syncQuizDomToState() {
        if (!editingQuizLesson) return false;
        const titleEl = document.getElementById('qz-title');
        const secEl = document.getElementById('qz-section');
        const sortEl = document.getElementById('qz-sort');
        const descEl = document.getElementById('qz-desc');
        const rawEl = document.getElementById('qz-raw-import');
        if (!titleEl && !rawEl) return false;
        if (titleEl) editingQuizLesson.title = titleEl.value;
        if (secEl) editingQuizLesson.section_id = secEl.value || '';
        if (sortEl) editingQuizLesson.sort_order = parseInt(sortEl.value, 10) || 1;
        if (descEl) editingQuizLesson.description = descEl.value;
        if (rawEl) editingQuizRawImport = rawEl.value;
        return true;
    }

    function saveActiveDraftNow() {
        if (draftSaveTimer) {
            clearTimeout(draftSaveTimer);
            draftSaveTimer = null;
        }
        if (!selectedCourse) return;
        const now = Date.now();

        if (editingTheoryLesson) {
            syncTheoryDomToState();
            const key = getDraftKey('theory', selectedCourse.id, editingTheoryLesson.id);
            const hasAnyContent = Boolean(
                editingTheoryLesson.id ||
                String(editingTheoryLesson.title || '').trim() ||
                String(editingTheoryLesson.description || '').trim() ||
                String(editingTheoryLesson.theory_content || '').trim()
            );
            if (!hasAnyContent) return;
            try {
                localStorage.setItem(key, JSON.stringify({
                    type: 'theory',
                    courseId: selectedCourse.id,
                    lessonId: editingTheoryLesson.id || null,
                    lesson: editingTheoryLesson,
                    updatedAt: now
                }));
                setActiveEditorMeta({ type: 'theory', courseId: selectedCourse.id, lessonId: editingTheoryLesson.id || null });
                lastDraftSavedAt = now;
                updateDraftStatusUI(now);
            } catch {}
        } else if (editingQuizLesson) {
            syncQuizDomToState();
            const key = getDraftKey('quiz', selectedCourse.id, editingQuizLesson.id);
            const hasAnyContent = Boolean(
                editingQuizLesson.id ||
                String(editingQuizLesson.title || '').trim() ||
                String(editingQuizLesson.description || '').trim() ||
                String(editingQuizRawImport || '').trim() ||
                editingQuestions.length > 0
            );
            if (!hasAnyContent) return;
            try {
                localStorage.setItem(key, JSON.stringify({
                    type: 'quiz',
                    courseId: selectedCourse.id,
                    lessonId: editingQuizLesson.id || null,
                    lesson: editingQuizLesson,
                    questions: editingQuestions,
                    rawImport: editingQuizRawImport,
                    updatedAt: now
                }));
                setActiveEditorMeta({ type: 'quiz', courseId: selectedCourse.id, lessonId: editingQuizLesson.id || null });
                lastDraftSavedAt = now;
                updateDraftStatusUI(now);
            } catch {}
        }
    }

    function scheduleDraftSave() {
        if (editingTheoryLesson) syncTheoryDomToState();
        else if (editingQuizLesson) syncQuizDomToState();
        if (draftSaveTimer) clearTimeout(draftSaveTimer);
        draftSaveTimer = setTimeout(saveActiveDraftNow, 250);
    }

    function flushActiveDraft() {
        if (editingTheoryLesson || editingQuizLesson) {
            saveActiveDraftNow();
        }
    }

    let adminSchoolFilter = 'ALL';
    let adminCourseSearch = '';
    let adminSchoolSearch = '';
    let schoolSlugTouched = false;
    let cloneSlugTouched = false;
    let cloneSourceCourse = null;

    let feedbackList = [];
    let feedbackTableMissing = false;
    let feedbackStatusFilter = 'ALL';
    let feedbackCategoryFilter = 'ALL';
    let feedbackSearch = '';

    let siteSettings = {
        welcome_bonus_points: 0,
        global_discount_percent: 0,
        global_promo_enabled: false,
        global_promo_text: '',
        featured_coupon_code: ''
    };
    let couponsList = [];
    let settingsTablesMissing = false;
    let couponSearch = '';
    let depositOrdersList = [];
    let smsLogsList = [];

    function normalizeSchoolName(val) {
        return String(val || '').trim().toUpperCase() || 'KHÁC';
    }

    function getSchoolRecord(code) {
        const key = normalizeSchoolName(code);
        const found = (schoolsList || []).find(s => normalizeSchoolName(s.code) === key);
        if (found) return found;
        return {
            id: null,
            code: key,
            slug: slugifyVN(key) || 'khac',
            name: key,
            description: '',
            sort_order: 999
        };
    }

    function getAllKnownSchools() {
        const byCode = new Map();
        (schoolsList || []).forEach(s => {
            const code = normalizeSchoolName(s.code);
            byCode.set(code, {
                id: s.id,
                code,
                slug: String(s.slug || slugifyVN(code)).toLowerCase(),
                name: String(s.name || code).trim(),
                description: String(s.description || '').trim(),
                sort_order: Number(s.sort_order ?? 0)
            });
        });
        (coursesList || []).forEach(c => {
            const code = normalizeSchoolName(c.school);
            if (!byCode.has(code)) {
                byCode.set(code, {
                    id: null,
                    code,
                    slug: slugifyVN(code) || 'khac',
                    name: code,
                    description: '',
                    sort_order: 999
                });
            }
        });
        return Array.from(byCode.values()).sort((a, b) => {
            if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
            return a.code.localeCompare(b.code, 'vi');
        });
    }

    function getSchoolGroups(list = coursesList) {
        const map = new Map();
        (list || []).forEach(c => {
            const sch = normalizeSchoolName(c.school);
            if (!map.has(sch)) {
                const rec = getSchoolRecord(sch);
                map.set(sch, {
                    school: sch,
                    schoolName: rec.name && rec.name !== sch ? rec.name : '',
                    slug: rec.slug,
                    sortOrder: Number(rec.sort_order ?? 999),
                    courses: [],
                    quizCount: 0,
                    theoryCount: 0,
                    totalQuestions: 0
                });
            }
            const g = map.get(sch);
            g.courses.push(c);
            g.quizCount += Number(c.quiz_count || 0);
            g.theoryCount += Number(c.theory_count || 0);
            g.totalQuestions += Number(c.total_questions || 0);
        });
        return Array.from(map.values()).sort((a, b) => {
            if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
            return a.school.localeCompare(b.school, 'vi');
        });
    }

    function buildSchoolSelectOptions(selectedCode = '') {
        const known = getAllKnownSchools();
        const sel = normalizeSchoolName(selectedCode || (known[0]?.code || 'HNUE'));
        const list = known.some(s => s.code === sel)
            ? known
            : [...known, { code: sel, name: sel }];
        return list.map(s => {
            const label = s.name && s.name !== s.code ? `${s.code} — ${s.name}` : s.code;
            return `<option value="${escapeHTML(s.code)}" ${s.code === sel ? 'selected' : ''}>${escapeHTML(label)}</option>`;
        }).join('');
    }

    function buildUniqueCloneSlug(sourceCourse, targetSchool, customTitle = null) {
        const existingSlugs = new Set((coursesList || []).map(c => String(c.slug || '').toLowerCase()));
        const srcSchoolSlug = slugifyVN(sourceCourse?.school || '');
        const dstSchoolSlug = slugifyVN(targetSchool || '');

        let base = customTitle ? slugifyVN(customTitle) : String(sourceCourse?.slug || slugifyVN(sourceCourse?.title || 'khoa-hoc'));
        if (srcSchoolSlug && base.endsWith(`-${srcSchoolSlug}`)) {
            base = base.slice(0, -(srcSchoolSlug.length + 1));
        }
        let candidate = dstSchoolSlug && !base.endsWith(`-${dstSchoolSlug}`)
            ? `${base}-${dstSchoolSlug}`
            : base;

        if (!candidate) candidate = 'khoa-hoc-ban-sao';
        if (!existingSlugs.has(candidate)) return candidate;

        let n = 2;
        while (existingSlugs.has(`${candidate}-${n}`)) n++;
        return `${candidate}-${n}`;
    }

    async function renderAdminView(routeOpts = {}) {
        const container = document.getElementById('view-admin');
        if (!container) return;

        flushActiveDraft();

        const validTabs = ['overview', 'schools', 'courses', 'users', 'transactions', 'feedback', 'settings'];
        const hasExplicitTab = Boolean(routeOpts && routeOpts.tab && validTabs.includes(routeOpts.tab));
        if (hasExplicitTab) {
            activeTab = routeOpts.tab;
            selectedCourse = null;
            editingQuizLesson = null;
            editingTheoryLesson = null;
            editingQuizRawImport = '';
            setActiveEditorMeta(null);
        }
        if (routeOpts && routeOpts.school) {
            adminSchoolFilter = normalizeSchoolName(routeOpts.school);
        }

        if (!window.AppAuth || !window.AppAuth.user) {
            document.body.classList.remove('admin-mode');
            container.innerHTML = `
                <div class="container" style="padding: 48px 20px;">
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.shield(24)}</div>
                        <h3>Đăng nhập quyền Quản trị</h3>
                        <p>Vui lòng đăng nhập bằng tài khoản Google Admin (${escapeHTML(window.APP_CONFIG.ADMIN_EMAIL)}).</p>
                        <button class="btn btn-primary" onclick="AppAuth.signInWithGoogle()">Đăng nhập với Google</button>
                    </div>
                </div>
            `;
            return;
        }

        if (!window.AppAuth.isAdmin) {
            document.body.classList.remove('admin-mode');
            container.innerHTML = `
                <div class="container" style="padding: 48px 20px;">
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.lock(24)}</div>
                        <h3>Không có quyền truy cập</h3>
                        <p>Tài khoản <strong>${escapeHTML(window.AppAuth.user.email)}</strong> không có quyền quản trị.</p>
                        <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                    </div>
                </div>
            `;
            return;
        }

        document.body.classList.add('admin-mode');
        const profile = window.AppAuth.profile || {};
        const adminName = profile.full_name || 'Administrator';
        const adminEmail = window.AppAuth.user.email;

        container.innerHTML = `
            <div class="admin-layout">
                <!-- Mobile backdrop -->
                <div class="admin-sidebar-backdrop hidden" id="admin-sidebar-backdrop" onclick="AdminPanel.toggleSidebar(false)"></div>

                <!-- Persistent Admin Left Sidebar -->
                <aside class="admin-sidebar" id="admin-sidebar">
                    <div class="admin-sb-brand">
                        <a href="#/" class="admin-sb-brand-link">
                            <img src="assets/logo.svg" alt="Làm Chủ Một Đêm" class="admin-sb-logo">
                            <div>
                                <div class="admin-sb-title">Làm Chủ Một Đêm</div>
                                <div class="admin-sb-sub">Admin Console</div>
                            </div>
                        </a>
                        <button class="admin-sb-close" onclick="AdminPanel.toggleSidebar(false)" aria-label="Đóng menu">${Icons.x(16)}</button>
                    </div>

                    <div class="admin-sb-section-label">Quản lý</div>
                    <nav class="admin-sb-nav">
                        <button class="admin-sb-item ${activeTab === 'overview' ? 'active' : ''}" data-tab="overview" onclick="AdminPanel.switchTab('overview')">
                            ${Icons.grid(16)} <span>Tổng quan</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'schools' ? 'active' : ''}" data-tab="schools" onclick="AdminPanel.switchTab('schools')">
                            ${Icons.building(16)} <span>Trường đại học</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'courses' ? 'active' : ''}" data-tab="courses" onclick="AdminPanel.switchTab('courses')">
                            ${Icons.book(16)} <span>Khóa học &amp; Nội dung</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'users' ? 'active' : ''}" data-tab="users" onclick="AdminPanel.switchTab('users')">
                            ${Icons.users(16)} <span>Học viên &amp; Point</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'transactions' ? 'active' : ''}" data-tab="transactions" onclick="AdminPanel.switchTab('transactions')">
                            ${Icons.history(16)} <span>Lịch sử giao dịch</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'feedback' ? 'active' : ''}" data-tab="feedback" onclick="AdminPanel.switchTab('feedback')">
                            ${Icons.inbox(16)} <span>Góp ý &amp; Báo lỗi</span>
                            <span class="admin-sb-badge hidden" id="admin-sb-feedback-badge">0</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'settings' ? 'active' : ''}" data-tab="settings" onclick="AdminPanel.switchTab('settings')">
                            ${Icons.sliders(16)} <span>Cấu hình &amp; Mã giảm giá</span>
                        </button>
                    </nav>

                    <div class="admin-sb-spacer"></div>

                    <div class="admin-sb-footer">
                        <a href="#/" class="admin-sb-item admin-sb-back">
                            ${Icons.external(15)} <span>Xem trang học viên</span>
                        </a>
                        <div class="admin-sb-user">
                            ${profile.avatar_url
                                ? `<img src="${escapeHTML(profile.avatar_url)}" class="admin-sb-avatar" alt="">`
                                : `<div class="admin-sb-avatar-fb">${escapeHTML(adminName[0].toUpperCase())}</div>`}
                            <div class="admin-sb-user-info">
                                <div class="admin-sb-user-name">${escapeHTML(adminName)}</div>
                                <div class="admin-sb-user-email">${escapeHTML(adminEmail)}</div>
                            </div>
                            <button class="admin-sb-logout" title="Đăng xuất" onclick="AppAuth.signOut()">${Icons.logOut(15)}</button>
                        </div>
                    </div>
                </aside>

                <!-- Admin Main Workspace -->
                <div class="admin-workspace">
                    <header class="admin-topbar">
                        <div class="admin-topbar-left">
                            <button class="admin-menu-toggle" onclick="AdminPanel.toggleSidebar(true)" aria-label="Mở menu">${Icons.menu(18)}</button>
                            <div class="admin-topbar-crumb" id="admin-topbar-title">Tổng quan hệ thống</div>
                        </div>
                        <div class="admin-topbar-right">
                            <span class="badge badge-neutral admin-rate-badge">1.000 Point = 1.000 VNĐ</span>
                            <button type="button" class="theme-toggle-btn" aria-label="Chuyển chế độ sáng/tối" title="Chuyển chế độ sáng / tối" onclick="AppUI.toggleTheme()">
                                ${Icons.moon(15, 'theme-ico-moon')}
                                ${Icons.sun(15, 'theme-ico-sun')}
                            </button>
                            <button class="btn btn-secondary btn-xs admin-refresh-btn" title="Làm mới dữ liệu" aria-label="Làm mới dữ liệu" onclick="AdminPanel.reloadAll()">${Icons.rotateCcw(14)} <span class="hide-xs">Làm mới</span></button>
                        </div>
                    </header>

                    <div class="admin-canvas" id="admin-tab-body">
                        <div class="loading-state"><div class="spinner"></div><p>Đang tải dữ liệu quản trị...</p></div>
                    </div>
                </div>
            </div>
        `;

        await loadOverviewData();

        // Restore an unfinished editor after page reload or navigation back to #/admin
        if (!hasExplicitTab && !editingTheoryLesson && !editingQuizLesson) {
            const pendingMeta = getActiveEditorMeta();
            if (pendingMeta && pendingMeta.courseId) {
                const course = coursesList.find(c => c.id === pendingMeta.courseId);
                const draft = course ? readDraft(pendingMeta.type, pendingMeta.courseId, pendingMeta.lessonId) : null;
                if (course && draft) {
                    activeTab = 'courses';
                    selectedCourse = course;
                    document.querySelectorAll('.admin-sb-item[data-tab]').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.tab === 'courses');
                    });
                    await loadCourseContentData(course.id);
                    if (pendingMeta.type === 'theory') {
                        openTheoryEditor(pendingMeta.lessonId || null);
                        return;
                    } else if (pendingMeta.type === 'quiz') {
                        await openQuizEditor(pendingMeta.lessonId || null);
                        return;
                    }
                } else {
                    setActiveEditorMeta(null);
                }
            }
        }

        renderActiveTab();
    }

    function toggleSidebar(open) {
        const sb = document.getElementById('admin-sidebar');
        const bd = document.getElementById('admin-sidebar-backdrop');
        if (!sb) return;
        sb.classList.toggle('open', open);
        if (bd) bd.classList.toggle('hidden', !open);
        document.body.classList.toggle('admin-sidebar-open', Boolean(open));
    }

    function updateFeedbackSidebarBadge() {
        const badge = document.getElementById('admin-sb-feedback-badge');
        if (!badge) return;
        const newCount = feedbackList.filter(f => f.status === 'new').length;
        badge.textContent = newCount > 99 ? '99+' : String(newCount);
        badge.classList.toggle('hidden', newCount <= 0);
    }

    async function loadOverviewData() {
        const [sRes, cRes, uRes, eRes, tRes, fRes, setRes, coupRes, depRes, smsRes] = await Promise.all([
            window.sb.from('schools').select('*').order('sort_order', { ascending: true }).order('code', { ascending: true }),
            window.sb.rpc('get_courses_catalog'),
            window.sb.from('profiles').select('*').order('created_at', { ascending: false }),
            window.sb.from('enrollments').select('user_id, course_id, source, created_at'),
            window.sb.from('point_transactions').select('*, profiles:user_id(email, full_name), courses:course_id(title)').order('created_at', { ascending: false }).limit(80),
            window.sb.from('feedback_reports').select('*').order('created_at', { ascending: false }).limit(200),
            window.sb.from('site_settings').select('*').eq('id', 1).maybeSingle(),
            window.sb.from('coupons').select('*, courses:course_id(id, title, slug)').order('created_at', { ascending: false }),
            window.sb.from('deposit_orders').select('*, profiles:user_id(email, full_name)').order('created_at', { ascending: false }).limit(50),
            window.sb.from('sms_webhook_logs').select('*').order('created_at', { ascending: false }).limit(50)
        ]);

        schoolsList = sRes.error ? [] : (sRes.data || []);
        coursesList = cRes.data || [];
        usersList = uRes.data || [];
        transactionsList = tRes.data || [];
        depositOrdersList = (!depRes.error && Array.isArray(depRes.data)) ? depRes.data : [];
        smsLogsList = (!smsRes.error && Array.isArray(smsRes.data)) ? smsRes.data : [];

        if (fRes.error) {
            const msg = String(fRes.error.message || '');
            feedbackTableMissing = msg.includes('feedback_reports') && (msg.includes('schema cache') || msg.includes('does not exist'));
            feedbackList = [];
        } else {
            feedbackTableMissing = false;
            feedbackList = fRes.data || [];
        }
        updateFeedbackSidebarBadge();

        const setMissing = setRes.error && /site_settings|schema cache|does not exist/i.test(String(setRes.error.message || ''));
        const coupMissing = coupRes.error && /coupons|schema cache|does not exist/i.test(String(coupRes.error.message || ''));
        settingsTablesMissing = Boolean(setMissing || coupMissing);
        if (!setRes.error && setRes.data) {
            siteSettings = {
                welcome_bonus_points: Number(setRes.data.welcome_bonus_points || 0),
                global_discount_percent: Number(setRes.data.global_discount_percent || 0),
                global_promo_enabled: Boolean(setRes.data.global_promo_enabled),
                global_promo_text: String(setRes.data.global_promo_text || ''),
                featured_coupon_code: String(setRes.data.featured_coupon_code || '')
            };
        }
        couponsList = (!coupRes.error && Array.isArray(coupRes.data)) ? coupRes.data : [];

        enrollmentsMap = {};
        (eRes.data || []).forEach(e => {
            if (!enrollmentsMap[e.user_id]) enrollmentsMap[e.user_id] = new Set();
            enrollmentsMap[e.user_id].add(e.course_id);
        });
    }

    function switchTab(tab) {
        flushActiveDraft();
        setActiveEditorMeta(null);
        activeTab = tab;
        selectedCourse = null;
        editingQuizLesson = null;
        editingTheoryLesson = null;
        editingQuizRawImport = '';
        toggleSidebar(false);
        document.querySelectorAll('.admin-sb-item[data-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tab);
        });
        renderActiveTab();
    }

    function setTopbarTitle(text) {
        const el = document.getElementById('admin-topbar-title');
        if (el) el.textContent = text;
    }

    function renderActiveTab() {
        if (activeTab === 'overview') {
            setTopbarTitle('Tổng quan hệ thống');
            renderOverviewTab();
        } else if (activeTab === 'schools') {
            setTopbarTitle('Quản lý Trường đại học');
            renderSchoolsTab();
        } else if (activeTab === 'courses') {
            if (editingQuizLesson) {
                setTopbarTitle(`Khóa học / ${cleanLabel(selectedCourse?.title)} / Soạn Quiz`);
                renderQuizEditor();
            } else if (editingTheoryLesson) {
                setTopbarTitle(`Khóa học / ${cleanLabel(selectedCourse?.title)} / Soạn Bài đọc`);
                renderTheoryEditor();
            } else if (selectedCourse) {
                setTopbarTitle(`Khóa học / ${cleanLabel(selectedCourse.title)}`);
                renderCourseContentManager();
            } else {
                setTopbarTitle('Quản lý Khóa học & Nội dung');
                renderCoursesTab();
            }
        } else if (activeTab === 'users') {
            setTopbarTitle('Quản lý Học viên & Point');
            renderUsersTab();
        } else if (activeTab === 'feedback') {
            setTopbarTitle('Góp ý & Báo lỗi từ học viên');
            renderFeedbackTab();
        } else if (activeTab === 'settings') {
            setTopbarTitle('Cấu hình hệ thống & Mã giảm giá');
            renderSettingsTab();
        } else {
            setTopbarTitle('Lịch sử giao dịch Point');
            renderTransactionsTab();
        }
    }

    /* ========================================================
       TAB 0: OVERVIEW
    ======================================================== */
    function renderOverviewTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        const allSchools = getAllKnownSchools();
        const groupsByCode = new Map(getSchoolGroups().map(g => [g.school, g]));
        const totalLessons = coursesList.reduce((acc, c) => acc + Number(c.quiz_count || 0) + Number(c.theory_count || 0), 0);
        const totalQuestions = coursesList.reduce((acc, c) => acc + Number(c.total_questions || 0), 0);
        const totalPoints = usersList.reduce((acc, u) => acc + Number(u.points || 0), 0);
        const newFeedbackCount = feedbackList.filter(f => f.status === 'new').length;

        body.innerHTML = `
            ${newFeedbackCount > 0 ? `
                <div class="admin-fb-alert">
                    <span>${Icons.flag(14)} Có <strong>${newFeedbackCount} góp ý / báo lỗi mới</strong> từ học viên đang chờ xử lý.</span>
                    <button class="btn btn-primary btn-xs" onclick="AdminPanel.switchTab('feedback')">Xem ngay ${Icons.arrowRight(13)}</button>
                </div>
            ` : ''}

            <div class="admin-kpi-grid">
                <div class="admin-kpi-card">
                    <span class="kpi-label">Tổng khóa học</span>
                    <strong class="kpi-value">${coursesList.length}</strong>
                    <span class="kpi-sub">${allSchools.length} trường · ${coursesList.filter(c => c.price_points === 0).length} miễn phí · ${coursesList.filter(c => c.price_points > 0).length} có phí</span>
                </div>
                <div class="admin-kpi-card">
                    <span class="kpi-label">Học liệu &amp; Câu hỏi</span>
                    <strong class="kpi-value">${totalQuestions.toLocaleString('vi-VN')}</strong>
                    <span class="kpi-sub">${totalLessons} bộ đề và bài đọc lý thuyết</span>
                </div>
                <div class="admin-kpi-card">
                    <span class="kpi-label">Học viên</span>
                    <strong class="kpi-value">${usersList.length}</strong>
                    <span class="kpi-sub">Tài khoản đã đăng ký</span>
                </div>
                <div class="admin-kpi-card">
                    <span class="kpi-label">Tổng Point lưu hành</span>
                    <strong class="kpi-value">${totalPoints.toLocaleString('vi-VN')}</strong>
                    <span class="kpi-sub">Tương đương ${totalPoints.toLocaleString('vi-VN')} VNĐ</span>
                </div>
            </div>

            ${allSchools.length ? `
                <div class="admin-school-overview-grid">
                    ${allSchools.map(s => {
                        const g = groupsByCode.get(s.code) || { courses: [], quizCount: 0, theoryCount: 0, totalQuestions: 0 };
                        return `
                            <button type="button" class="admin-school-stat-card" onclick="AdminPanel.openSchoolCourses('${escapeHTML(s.code)}')">
                                <div class="admin-school-stat-top">
                                    <span class="admin-school-badge">${escapeHTML(s.code)}</span>
                                    <span class="admin-cell-sub">${g.courses.length} khóa học</span>
                                </div>
                                ${s.name && s.name !== s.code ? `<div class="admin-school-fullname">${escapeHTML(s.name)}</div>` : ''}
                                <div class="admin-cell-title">${g.totalQuestions.toLocaleString('vi-VN')} câu hỏi</div>
                                <div class="admin-cell-sub">${g.quizCount} bộ đề · ${g.theoryCount} bài đọc</div>
                            </button>
                        `;
                    }).join('')}
                </div>
            ` : ''}

            <div class="admin-overview-grid">
                <div class="admin-panel-card">
                    <div class="admin-panel-head">
                        <h3>Khóa học hiện có</h3>
                        <button class="btn btn-primary btn-xs" onclick="AdminPanel.switchTab('courses'); AdminPanel.openCourseModal();">${Icons.plus(13)} Tạo khóa học</button>
                    </div>
                    <div class="admin-compact-list">
                        ${coursesList.slice(0, 6).map(c => `
                            <div class="admin-compact-row" onclick="AdminPanel.activeTabCoursesAndOpen('${c.id}')">
                                <div class="acr-left">
                                    <span class="acr-mono" style="background:${escapeHTML(c.accent_color || '#1d4ed8')}14; color:${escapeHTML(c.accent_color || '#1d4ed8')}">${escapeHTML(courseMonogram(c.title, c.slug))}</span>
                                    <div>
                                        <div class="admin-cell-title">${escapeHTML(cleanLabel(c.title))}</div>
                                        <div class="admin-cell-sub">${escapeHTML(c.school)} · ${c.quiz_count} đề (${Number(c.total_questions).toLocaleString('vi-VN')} câu) · ${c.theory_count} bài đọc</div>
                                    </div>
                                </div>
                                <span class="badge ${c.price_points > 0 ? 'badge-warning' : 'badge-success'}">
                                    ${c.price_points > 0 ? formatPoints(c.price_points) : 'Miễn phí'}
                                </span>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <div class="admin-panel-card">
                    <div class="admin-panel-head">
                        <h3>Giao dịch Point gần nhất</h3>
                        <button class="btn btn-ghost btn-xs" onclick="AdminPanel.switchTab('transactions')">Xem tất cả</button>
                    </div>
                    <div class="admin-compact-list">
                        ${transactionsList.length === 0
                            ? '<div class="admin-empty-inline">Chưa có giao dịch Point nào.</div>'
                            : transactionsList.slice(0, 6).map(tx => `
                                <div class="admin-compact-row">
                                    <div>
                                        <div class="admin-cell-title">${escapeHTML(tx.profiles?.email || 'Người dùng')}</div>
                                        <div class="admin-cell-sub">${escapeHTML(tx.note || tx.courses?.title || '')}</div>
                                    </div>
                                    <strong style="color:${tx.amount > 0 ? 'var(--success)' : 'var(--danger)'}; font-variant-numeric: tabular-nums;">
                                        ${tx.amount > 0 ? '+' : ''}${Number(tx.amount).toLocaleString('vi-VN')} P
                                    </strong>
                                </div>
                            `).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    function openSchoolCourses(school) {
        adminSchoolFilter = normalizeSchoolName(school);
        switchTab('courses');
    }

    function activeTabCoursesAndOpen(courseId) {
        activeTab = 'courses';
        document.querySelectorAll('.admin-sb-item[data-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === 'courses');
        });
        openCourseContent(courseId);
    }

    /* ========================================================
       TAB 0B: SCHOOLS DIRECTORY (ADD / EDIT / DELETE SCHOOLS)
    ======================================================== */
    function setAdminSchoolSearch(val) {
        adminSchoolSearch = val;
        renderSchoolsTableContainer();
    }

    function renderSchoolsTableContainer() {
        const host = document.getElementById('admin-schools-table-host');
        if (!host) return;

        const q = adminSchoolSearch.trim().toLowerCase();
        const groupsByCode = new Map(getSchoolGroups().map(g => [g.school, g]));
        const list = (schoolsList || []).filter(s => {
            if (!q) return true;
            const hay = `${s.code} ${s.name} ${s.slug} ${s.description || ''}`.toLowerCase();
            return hay.includes(q);
        });

        if (!list.length) {
            host.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.building(22)}</div>
                    <h3>${schoolsList.length ? 'Không tìm thấy trường phù hợp' : 'Chưa có trường đại học nào'}</h3>
                    <p>${schoolsList.length ? 'Thử đổi từ khóa tìm kiếm.' : 'Thêm trường đại học với tên viết tắt và tên chi tiết để phân loại khóa học.'}</p>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openSchoolModal()">${Icons.plus(14)} Thêm trường mới</button>
                </div>
            `;
            return;
        }

        host.innerHTML = `
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Trường đại học</th>
                            <th>Đường dẫn</th>
                            <th>Thống kê</th>
                            <th>Thứ tự</th>
                            <th style="text-align:right;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.map(s => {
                            const code = normalizeSchoolName(s.code);
                            const g = groupsByCode.get(code) || { courses: [], quizCount: 0, theoryCount: 0, totalQuestions: 0 };
                            return `
                                <tr>
                                    <td class="td-primary">
                                        <div class="admin-school-row-cell">
                                            <span class="admin-school-badge">${escapeHTML(code)}</span>
                                            <div class="admin-cell-grow">
                                                <div class="admin-cell-title">${escapeHTML(s.name)}</div>
                                                ${s.description ? `<div class="admin-cell-sub">${escapeHTML(s.description)}</div>` : ''}
                                            </div>
                                        </div>
                                    </td>
                                    <td data-label="Đường dẫn">
                                        <a href="#/truong/${encodeURIComponent(s.slug)}" class="admin-school-slug-link">#/truong/${escapeHTML(s.slug)}</a>
                                    </td>
                                    <td class="admin-cell-sub" data-label="Thống kê">
                                        <span><strong>${g.courses.length}</strong> khóa · ${g.quizCount} đề · ${g.totalQuestions.toLocaleString('vi-VN')} câu${g.theoryCount > 0 ? ` · ${g.theoryCount} bài đọc` : ''}</span>
                                    </td>
                                    <td class="admin-cell-sub" data-label="Thứ tự">${Number(s.sort_order ?? 0)}</td>
                                    <td class="td-actions" style="text-align:right; white-space:nowrap;">
                                        <div class="admin-row-actions">
                                            <button class="btn btn-primary btn-xs" onclick="AdminPanel.openSchoolCourses('${escapeHTML(code)}')">${Icons.book(13)} Khóa học (${g.courses.length})</button>
                                            <a href="#/truong/${encodeURIComponent(s.slug)}" class="btn btn-secondary btn-xs" title="Xem trang trường">${Icons.external(13)} Xem</a>
                                            <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openSchoolModal('${s.id}')">${Icons.edit(13)} Sửa</button>
                                            <button class="btn btn-danger-outline btn-xs" title="Xóa trường" onclick="AdminPanel.deleteSchool('${s.id}')">${Icons.trash(13)}</button>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function renderSchoolsTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Danh sách trường đại học (${schoolsList.length})</h2>
                <div class="admin-toolbar-right">
                    <input type="search" class="form-input" style="width:240px;" placeholder="Tìm mã trường, tên trường..." value="${escapeHTML(adminSchoolSearch)}" oninput="AdminPanel.setAdminSchoolSearch(this.value)">
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openSchoolModal()">${Icons.plus(15)} Thêm trường mới</button>
                </div>
            </div>

            <div id="admin-schools-table-host"></div>
        `;

        renderSchoolsTableContainer();
    }

    function openSchoolModal(schoolId = null) {
        const school = schoolId ? schoolsList.find(s => s.id === schoolId) : null;
        const isEdit = Boolean(school);
        schoolSlugTouched = isEdit;
        const nextSort = schoolsList.reduce((m, s) => Math.max(m, Number(s.sort_order || 0)), 0) + 1;

        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card">
                    <div class="modal-header-row">
                        <h3 class="modal-title">${isEdit ? 'Chỉnh sửa trường đại học' : 'Thêm trường đại học mới'}</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <form id="admin-school-form" onsubmit="AdminPanel.saveSchoolForm(event, '${schoolId || ''}')">
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label">Tên viết tắt (Mã trường) *</label>
                                <input type="text" class="form-input" id="sf-code" required maxlength="32" value="${escapeHTML(school?.code || '')}" placeholder="Ví dụ: NEU, FTU, PTIT..." oninput="AdminPanel.onSchoolCodeInput(this)">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Đường dẫn trang trường (slug) *</label>
                                <input type="text" class="form-input" id="sf-slug" required maxlength="64" value="${escapeHTML(school?.slug || '')}" placeholder="neu" oninput="AdminPanel.markSchoolSlugTouched()">
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Tên chi tiết của trường *</label>
                            <input type="text" class="form-input" id="sf-name" required maxlength="200" value="${escapeHTML(school?.name || '')}" placeholder="Ví dụ: Đại học Kinh tế Quốc dân">
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label">Thứ tự hiển thị</label>
                                <input type="number" class="form-input" id="sf-sort" value="${school ? Number(school.sort_order ?? 0) : nextSort}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Xem trước đường dẫn</label>
                                <div class="form-static-preview" id="sf-url-preview">#/truong/${escapeHTML(school?.slug || 'ma-truong')}</div>
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Mô tả ngắn (hiển thị ở trang trường)</label>
                            <textarea class="form-textarea" id="sf-desc" rows="2" placeholder="Tổng hợp khóa học và đề trắc nghiệm dành cho sinh viên...">${escapeHTML(school?.description || '')}</textarea>
                        </div>

                        <div class="modal-footer-row">
                            <button type="button" class="btn btn-secondary" onclick="AdminPanel.closeDynamicModal()">Hủy</button>
                            <button type="submit" class="btn btn-primary" id="sf-submit-btn">${isEdit ? 'Lưu thay đổi' : 'Thêm trường'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        setTimeout(() => document.getElementById('sf-code')?.focus(), 40);
    }

    function onSchoolCodeInput(inputEl) {
        if (!inputEl) return;
        const codeVal = inputEl.value.trim();
        const slugEl = document.getElementById('sf-slug');
        if (slugEl && !schoolSlugTouched) {
            slugEl.value = slugifyVN(codeVal);
        }
        const preview = document.getElementById('sf-url-preview');
        if (preview) {
            preview.textContent = `#/truong/${(slugEl?.value || slugifyVN(codeVal) || 'ma-truong')}`;
        }
    }

    function markSchoolSlugTouched() {
        schoolSlugTouched = true;
        const slugEl = document.getElementById('sf-slug');
        const preview = document.getElementById('sf-url-preview');
        if (preview) {
            preview.textContent = `#/truong/${slugifyVN(slugEl?.value || '') || 'ma-truong'}`;
        }
    }

    async function saveSchoolForm(e, schoolId) {
        e.preventDefault();
        const btn = document.getElementById('sf-submit-btn');

        const code = (document.getElementById('sf-code')?.value || '').trim().toUpperCase();
        const name = (document.getElementById('sf-name')?.value || '').trim();
        const slug = slugifyVN((document.getElementById('sf-slug')?.value || '').trim() || code);
        const sortOrder = parseInt(document.getElementById('sf-sort')?.value, 10) || 0;
        const description = (document.getElementById('sf-desc')?.value || '').trim();

        if (!code || !name || !slug) {
            window.showToast('Vui lòng nhập đầy đủ tên viết tắt, tên chi tiết và slug.', 'warning');
            return;
        }

        const dupCode = schoolsList.find(s => s.id !== schoolId && normalizeSchoolName(s.code) === code);
        if (dupCode) {
            window.showToast(`Tên viết tắt "${code}" đã tồn tại.`, 'warning');
            return;
        }
        const dupSlug = schoolsList.find(s => s.id !== schoolId && String(s.slug || '').toLowerCase() === slug);
        if (dupSlug) {
            window.showToast(`Đường dẫn "/truong/${slug}" đã tồn tại. Vui lòng chọn slug khác.`, 'warning');
            return;
        }

        if (btn) btn.disabled = true;

        const payload = { code, name, slug, sort_order: sortOrder, description };
        try {
            if (schoolId) {
                const { error } = await window.sb.from('schools').update(payload).eq('id', schoolId);
                if (error) throw error;
                window.showToast(`Đã cập nhật trường ${code} — ${name}.`, 'success');
            } else {
                const { error } = await window.sb.from('schools').insert(payload);
                if (error) throw error;
                window.showToast(`Đã thêm trường ${code} — ${name}.`, 'success');
            }
            window.AppUI?.invalidateCatalogCache?.();
            closeDynamicModal();
            await loadOverviewData();
            renderActiveTab();
        } catch (err) {
            window.showToast('Lỗi lưu trường: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    function deleteSchool(schoolId) {
        const school = schoolsList.find(s => s.id === schoolId);
        if (!school) return;
        const code = normalizeSchoolName(school.code);
        const linkedCourses = coursesList.filter(c => normalizeSchoolName(c.school) === code);

        if (linkedCourses.length > 0) {
            window.showToast(`Không thể xóa "${code}" vì đang có ${linkedCourses.length} khóa học thuộc trường này. Hãy chuyển hoặc xóa các khóa học trước.`, 'warning');
            return;
        }

        window.showConfirmModal(
            'Xóa trường đại học',
            `Xóa trường "${code} — ${school.name}" khỏi hệ thống?`,
            'Xóa trường',
            async (ok) => {
                if (!ok) return;
                const { error } = await window.sb.from('schools').delete().eq('id', schoolId);
                if (error) { window.showToast('Lỗi xóa trường: ' + error.message, 'error'); return; }
                window.AppUI?.invalidateCatalogCache?.();
                window.showToast(`Đã xóa trường ${code}.`, 'success');
                await loadOverviewData();
                renderActiveTab();
            }
        );
    }

    function toggleInlineAddSchool(prefix) {
        const box = document.getElementById(`${prefix}-inline-school-box`);
        if (!box) return;
        const willShow = box.classList.contains('hidden');
        box.classList.toggle('hidden', !willShow);
        if (willShow) {
            setTimeout(() => document.getElementById(`${prefix}-new-school-code`)?.focus(), 30);
        }
    }

    async function submitInlineAddSchool(prefix, isEditCourse = false) {
        const codeEl = document.getElementById(`${prefix}-new-school-code`);
        const nameEl = document.getElementById(`${prefix}-new-school-name`);
        const btnEl = document.getElementById(`${prefix}-new-school-btn`);

        const code = (codeEl?.value || '').trim().toUpperCase();
        const name = (nameEl?.value || '').trim();
        const slug = slugifyVN(code);

        if (!code || !name || !slug) {
            window.showToast('Vui lòng nhập cả tên viết tắt và tên chi tiết của trường.', 'warning');
            return;
        }

        if (schoolsList.some(s => normalizeSchoolName(s.code) === code || String(s.slug || '').toLowerCase() === slug)) {
            window.showToast(`Trường "${code}" đã tồn tại trong hệ thống.`, 'warning');
            return;
        }

        if (btnEl) btnEl.disabled = true;
        try {
            const nextSort = schoolsList.reduce((m, s) => Math.max(m, Number(s.sort_order || 0)), 0) + 1;
            const { data, error } = await window.sb
                .from('schools')
                .insert({ code, slug, name, sort_order: nextSort, description: '' })
                .select('*')
                .single();
            if (error) throw error;

            schoolsList.push(data);
            window.AppUI?.invalidateCatalogCache?.();

            const selectEl = document.getElementById(`${prefix}-school`);
            if (selectEl) {
                selectEl.innerHTML = buildSchoolSelectOptions(code);
                selectEl.value = code;
            }
            if (codeEl) codeEl.value = '';
            if (nameEl) nameEl.value = '';
            toggleInlineAddSchool(prefix);

            if (prefix === 'cf' && !isEditCourse) autoFillCourseSlug();
            if (prefix === 'cl') onCloneMetaChange();

            window.showToast(`Đã thêm nhanh trường ${code} — ${name}.`, 'success');
        } catch (err) {
            window.showToast('Lỗi thêm trường: ' + err.message, 'error');
        } finally {
            if (btnEl) btnEl.disabled = false;
        }
    }

    /* ========================================================
       TAB 1: COURSES LIST (GROUPED BY UNIVERSITY + CLONE)
    ======================================================== */
    function setAdminSchoolFilter(school) {
        adminSchoolFilter = school;
        renderCoursesTab();
    }

    function setAdminCourseSearch(val) {
        adminCourseSearch = val;
        renderCoursesGroupsContainer();
    }

    function renderCoursesTableRows(list) {
        return list.map(c => `
            <tr>
                <td class="td-primary">
                    <div class="admin-course-cell">
                        ${c.cover_image_url
                            ? `<img src="${escapeHTML(c.cover_image_url)}" class="admin-course-thumb" alt="">`
                            : `<span class="acr-mono" style="background:${escapeHTML(c.accent_color || '#1d4ed8')}14; color:${escapeHTML(c.accent_color || '#1d4ed8')}">${escapeHTML(courseMonogram(c.title, c.slug))}</span>`}
                        <div class="admin-cell-grow">
                            <div class="admin-cell-title">${escapeHTML(cleanLabel(c.title))}</div>
                            <div class="admin-cell-sub">/${escapeHTML(c.slug)}</div>
                        </div>
                    </div>
                </td>
                <td data-label="Giá (Point)">
                    ${c.price_points > 0
                        ? `<div class="admin-price-stack">
                               <span class="badge badge-warning">${formatPoints(c.price_points)}</span>
                               ${Number(c.free_trial_limit || 0) > 0 ? `<span class="badge badge-primary">Học thử: ${c.free_trial_limit} lượt</span>` : '<span class="admin-cell-sub">Không học thử</span>'}
                           </div>`
                        : `<span class="badge badge-success">Miễn phí</span>`}
                </td>
                <td class="admin-cell-sub" data-label="Nội dung">
                    <span>${Number(c.section_count || 0)} phần · ${Number(c.quiz_count || 0)} đề (${Number(c.total_questions || 0).toLocaleString('vi-VN')} câu) · ${Number(c.theory_count || 0)} bài đọc</span>
                </td>
                <td data-label="Trạng thái">
                    <span class="status-dot ${c.is_published ? 'published' : 'draft'}">
                        ${c.is_published ? 'Công khai' : 'Đang ẩn'}
                    </span>
                </td>
                <td class="td-actions" style="text-align:right; white-space:nowrap;">
                    <div class="admin-row-actions">
                        <button class="btn btn-primary btn-xs" onclick="AdminPanel.openCourseContent('${c.id}')">${Icons.folder(13)} Nội dung</button>
                        <button class="btn btn-secondary btn-xs" title="Sao chép khóa học sang trường này hoặc trường khác" onclick="AdminPanel.openCloneCourseModal('${c.id}')">${Icons.copy(13)} Sao chép</button>
                        <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openCourseModal('${c.id}')">${Icons.edit(13)} Sửa</button>
                        <button class="btn btn-danger-outline btn-xs" title="Xóa khóa học" onclick="AdminPanel.deleteCourse('${c.id}', '${escapeHTML(cleanLabel(c.title)).replace(/'/g, "\\'")}')">${Icons.trash(13)}</button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    function renderCoursesGroupsContainer() {
        const host = document.getElementById('admin-courses-groups-host');
        if (!host) return;

        const q = adminCourseSearch.trim().toLowerCase();
        const filtered = coursesList.filter(c => {
            if (adminSchoolFilter !== 'ALL' && normalizeSchoolName(c.school) !== adminSchoolFilter) return false;
            if (q) {
                const rec = getSchoolRecord(c.school);
                const hay = `${c.title} ${c.slug} ${c.school} ${rec.name || ''} ${c.description || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (!filtered.length) {
            host.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.search(22)}</div>
                    <h3>Không tìm thấy khóa học nào</h3>
                    <p>Thử đổi từ khóa tìm kiếm hoặc tạo khóa học mới cho trường này.</p>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openCourseModal(null, '${adminSchoolFilter !== 'ALL' ? escapeHTML(adminSchoolFilter) : ''}')">${Icons.plus(14)} Tạo khóa học</button>
                </div>
            `;
            return;
        }

        const groups = getSchoolGroups(filtered);
        host.innerHTML = groups.map(g => `
            <div class="admin-school-group">
                <div class="admin-school-group-head">
                    <div class="admin-school-group-left">
                        <span class="admin-school-badge">${escapeHTML(g.school)}</span>
                        ${g.schoolName ? `<span class="admin-school-group-fullname">${escapeHTML(g.schoolName)}</span>` : ''}
                        <span class="admin-school-meta">
                            ${g.courses.length} khóa học · ${g.quizCount} bộ đề · ${g.totalQuestions.toLocaleString('vi-VN')} câu hỏi${g.theoryCount > 0 ? ` · ${g.theoryCount} bài đọc` : ''}
                        </span>
                    </div>
                    <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openCourseModal(null, '${escapeHTML(g.school)}')">
                        ${Icons.plus(13)} Thêm khóa ${escapeHTML(g.school)}
                    </button>
                </div>
                <div class="admin-table-wrap">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Khóa học</th>
                                <th>Giá (Point)</th>
                                <th>Nội dung</th>
                                <th>Trạng thái</th>
                                <th style="text-align:right;">Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${renderCoursesTableRows(g.courses)}
                        </tbody>
                    </table>
                </div>
            </div>
        `).join('');
    }

    function renderCoursesTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        const allSchools = getAllKnownSchools();
        const groupsByCode = new Map(getSchoolGroups().map(g => [g.school, g]));
        if (adminSchoolFilter !== 'ALL' && !allSchools.some(s => s.code === adminSchoolFilter)) {
            adminSchoolFilter = 'ALL';
        }
        const defaultNewSchool = adminSchoolFilter !== 'ALL' ? adminSchoolFilter : '';

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Khóa học theo trường (${coursesList.length})</h2>
                <div class="admin-toolbar-right">
                    <input type="search" class="form-input" style="width:220px;" placeholder="Tìm tên khóa, slug, trường..." value="${escapeHTML(adminCourseSearch)}" oninput="AdminPanel.setAdminCourseSearch(this.value)">
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openSchoolModal()">${Icons.building(14)} Thêm trường</button>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openCourseModal(null, '${escapeHTML(defaultNewSchool)}')">${Icons.plus(15)} Tạo khóa học</button>
                </div>
            </div>

            <div class="admin-school-tabs">
                <button type="button" class="admin-school-tab ${adminSchoolFilter === 'ALL' ? 'active' : ''}" onclick="AdminPanel.setAdminSchoolFilter('ALL')">
                    Tất cả trường <span class="tab-cnt">${coursesList.length}</span>
                </button>
                ${allSchools.map(s => {
                    const cnt = groupsByCode.get(s.code)?.courses.length || 0;
                    return `
                        <button type="button" class="admin-school-tab ${adminSchoolFilter === s.code ? 'active' : ''}" title="${escapeHTML(s.name)}" onclick="AdminPanel.setAdminSchoolFilter('${escapeHTML(s.code)}')">
                            ${escapeHTML(s.code)} <span class="tab-cnt">${cnt}</span>
                        </button>
                    `;
                }).join('')}
            </div>

            <div id="admin-courses-groups-host"></div>
        `;

        renderCoursesGroupsContainer();
    }

    function openCourseModal(courseId = null, defaultSchool = null) {
        const course = courseId ? coursesList.find(c => c.id === courseId) : null;
        const isEdit = Boolean(course);
        const allSchools = getAllKnownSchools();
        const initialSchool = normalizeSchoolName(course?.school || defaultSchool || allSchools[0]?.code || 'HNUE');

        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card modal-lg">
                    <div class="modal-header-row">
                        <h3 class="modal-title">${isEdit ? 'Chỉnh sửa khóa học' : 'Tạo khóa học mới'}</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <form id="admin-course-form" onsubmit="AdminPanel.saveCourseForm(event, '${courseId || ''}')">
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label">Tên khóa học *</label>
                                <input type="text" class="form-input" id="cf-title" required value="${escapeHTML(cleanLabel(course?.title || ''))}" placeholder="Ví dụ: Thống kê Xã hội học" oninput="${isEdit ? '' : "AdminPanel.autoFillCourseSlug()"}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Đường dẫn (slug) *</label>
                                <input type="text" class="form-input" id="cf-slug" required value="${escapeHTML(course?.slug || '')}" placeholder="thong-ke-xa-hoi-hoc-hnue">
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <div class="form-label-row">
                                    <label class="form-label" for="cf-school" style="margin-bottom:0;">Trường đại học *</label>
                                    <button type="button" class="form-inline-action" onclick="AdminPanel.toggleInlineAddSchool('cf')">${Icons.plus(12)} Thêm trường</button>
                                </div>
                                <select class="form-input" id="cf-school" required onchange="${isEdit ? '' : "AdminPanel.autoFillCourseSlug()"}">
                                    ${buildSchoolSelectOptions(initialSchool)}
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Giá Point (0 = Miễn phí · 1.000 P = 1.000đ)</label>
                                <input type="number" class="form-input" id="cf-price" min="0" step="1000" required value="${course ? course.price_points : 0}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Số lượt học thử (0 = không, vd: 3, 5)</label>
                                <input type="number" class="form-input" id="cf-trial" min="0" max="100" required value="${course ? (course.free_trial_limit || 0) : 3}">
                            </div>
                        </div>

                        <div class="inline-add-school-box hidden" id="cf-inline-school-box">
                            <div class="inline-add-school-head">
                                <span>Thêm nhanh trường đại học mới</span>
                                <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.toggleInlineAddSchool('cf')">Đóng</button>
                            </div>
                            <div class="inline-add-school-grid">
                                <input type="text" class="form-input" id="cf-new-school-code" maxlength="32" placeholder="Tên viết tắt (vd: NEU)">
                                <input type="text" class="form-input" id="cf-new-school-name" maxlength="200" placeholder="Tên chi tiết (vd: Đại học Kinh tế Quốc dân)">
                                <button type="button" class="btn btn-primary btn-sm" id="cf-new-school-btn" onclick="AdminPanel.submitInlineAddSchool('cf', ${isEdit ? 'true' : 'false'})">Lưu trường</button>
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <label class="form-label">Thứ tự hiển thị</label>
                                <input type="number" class="form-input" id="cf-sort" value="${course ? course.sort_order : coursesList.length + 1}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Màu nhận diện thẻ khóa học</label>
                                <input type="color" class="form-input form-color" id="cf-color" value="${escapeHTML(course?.accent_color || '#1d4ed8')}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Trạng thái hiển thị</label>
                                <label class="checkbox-inline" style="margin-top:10px;">
                                    <input type="checkbox" id="cf-published" ${!course || course.is_published ? 'checked' : ''}>
                                    <span>Công khai trên trang chủ</span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Mô tả khóa học</label>
                            <textarea class="form-textarea" id="cf-desc" rows="3" placeholder="Mô tả ngắn gọn nội dung môn học...">${escapeHTML(course?.description || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Ảnh bìa</label>
                            <div class="upload-inline-row">
                                <input type="text" class="form-input" id="cf-cover" value="${escapeHTML(course?.cover_image_url || '')}" placeholder="Link ảnh hoặc tải từ máy">
                                <label class="btn btn-secondary btn-sm upload-btn-label">
                                    ${Icons.upload(14)} Tải ảnh
                                    <input type="file" accept="image/*" hidden onchange="AdminPanel.handleCoverUpload(this)">
                                </label>
                            </div>
                            <div id="cf-cover-status" class="upload-status-text"></div>
                        </div>

                        <div class="modal-footer-row">
                            <button type="button" class="btn btn-secondary" onclick="AdminPanel.closeDynamicModal()">Hủy</button>
                            <button type="submit" class="btn btn-primary" id="cf-submit-btn">${isEdit ? 'Lưu thay đổi' : 'Tạo khóa học'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    function autoFillCourseSlug() {
        const titleVal = (document.getElementById('cf-title')?.value || '').trim();
        const schoolVal = (document.getElementById('cf-school')?.value || '').trim();
        const slugEl = document.getElementById('cf-slug');
        if (!slugEl || !titleVal) return;
        const base = slugifyVN(titleVal);
        const sch = slugifyVN(schoolVal);
        slugEl.value = sch && !base.endsWith(`-${sch}`) ? `${base}-${sch}` : base;
    }

    /* ========================================================
       CLONE COURSE MODAL (SAME OR DIFFERENT UNIVERSITY)
    ======================================================== */
    function openCloneCourseModal(courseId) {
        const src = coursesList.find(c => c.id === courseId);
        if (!src) return;
        cloneSourceCourse = src;
        cloneSlugTouched = false;

        const allSchools = getAllKnownSchools();
        const srcSchool = normalizeSchoolName(src.school);
        const defaultTargetSchool = (allSchools.find(s => s.code !== srcSchool)?.code) || srcSchool;
        const defaultSlug = buildUniqueCloneSlug(src, defaultTargetSchool);
        const srcTitleClean = cleanLabel(src.title);

        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card modal-lg">
                    <div class="modal-header-row">
                        <h3 class="modal-title">${Icons.copy(17)} Sao chép khóa học</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>

                    <div class="clone-source-banner">
                        <div class="clone-source-title">Khóa gốc: ${escapeHTML(srcTitleClean)} (${escapeHTML(srcSchool)})</div>
                        <div class="clone-source-meta">
                            Sẽ sao chép độc lập toàn bộ <strong>${Number(src.section_count || 0)} phần</strong>, <strong>${Number(src.quiz_count || 0) + Number(src.theory_count || 0)} bài học</strong> và <strong>${Number(src.total_questions || 0).toLocaleString('vi-VN')} câu hỏi</strong>. Chỉnh sửa ở khóa mới hoàn toàn tách biệt với khóa gốc.
                        </div>
                    </div>

                    <form id="admin-clone-form" onsubmit="AdminPanel.submitCloneCourse(event, '${src.id}')">
                        <div class="form-group">
                            <div class="form-label-row">
                                <label class="form-label" for="cl-school" style="margin-bottom:0;">Trường đại học đích *</label>
                                <button type="button" class="form-inline-action" onclick="AdminPanel.toggleInlineAddSchool('cl')">${Icons.plus(12)} Thêm trường mới</button>
                            </div>
                            <select class="form-input" id="cl-school" required onchange="AdminPanel.onCloneMetaChange()">
                                ${buildSchoolSelectOptions(defaultTargetSchool)}
                            </select>
                        </div>

                        <div class="inline-add-school-box hidden" id="cl-inline-school-box">
                            <div class="inline-add-school-head">
                                <span>Thêm nhanh trường đại học mới</span>
                                <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.toggleInlineAddSchool('cl')">Đóng</button>
                            </div>
                            <div class="inline-add-school-grid">
                                <input type="text" class="form-input" id="cl-new-school-code" maxlength="32" placeholder="Tên viết tắt (vd: NEU)">
                                <input type="text" class="form-input" id="cl-new-school-name" maxlength="200" placeholder="Tên chi tiết (vd: Đại học Kinh tế Quốc dân)">
                                <button type="button" class="btn btn-primary btn-sm" id="cl-new-school-btn" onclick="AdminPanel.submitInlineAddSchool('cl', false)">Lưu trường</button>
                            </div>
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label">Tên khóa học mới *</label>
                                <input type="text" class="form-input" id="cl-title" required value="${escapeHTML(srcTitleClean)}" oninput="AdminPanel.onCloneMetaChange()">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Đường dẫn (slug) mới *</label>
                                <input type="text" class="form-input" id="cl-slug" required value="${escapeHTML(defaultSlug)}" oninput="AdminPanel.markCloneSlugTouched()">
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <label class="form-label">Giá Point (0 = Miễn phí)</label>
                                <input type="number" class="form-input" id="cl-price" min="0" step="1000" required value="${Number(src.price_points || 0)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Số lượt học thử</label>
                                <input type="number" class="form-input" id="cl-trial" min="0" max="100" required value="${Number(src.free_trial_limit || 0)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Trạng thái sau khi chép</label>
                                <label class="checkbox-inline" style="margin-top:10px;">
                                    <input type="checkbox" id="cl-published" ${src.is_published ? 'checked' : ''}>
                                    <span>Công khai ngay</span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Mô tả khóa học mới</label>
                            <textarea class="form-textarea" id="cl-desc" rows="2">${escapeHTML(src.description || '')}</textarea>
                        </div>

                        <div class="modal-footer-row">
                            <button type="button" class="btn btn-secondary" onclick="AdminPanel.closeDynamicModal()">Hủy</button>
                            <button type="submit" class="btn btn-primary" id="cl-submit-btn">${Icons.copy(14)} Tiến hành sao chép</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    function markCloneSlugTouched() {
        cloneSlugTouched = true;
    }

    function selectCloneSchool(school) {
        const input = document.getElementById('cl-school');
        if (input) input.value = school;
        onCloneMetaChange();
    }

    function onCloneMetaChange() {
        if (!cloneSourceCourse) return;
        const schoolVal = normalizeSchoolName(document.getElementById('cl-school')?.value || '');
        document.querySelectorAll('#clone-school-pills .school-quick-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.school === schoolVal);
        });
        if (!cloneSlugTouched) {
            const titleVal = (document.getElementById('cl-title')?.value || '').trim();
            const slugEl = document.getElementById('cl-slug');
            if (slugEl) {
                const useTitle = titleVal && titleVal !== cleanLabel(cloneSourceCourse.title) ? titleVal : null;
                slugEl.value = buildUniqueCloneSlug(cloneSourceCourse, schoolVal, useTitle);
            }
        }
    }

    async function cloneCourseClientFallback(src, opts, onProgress) {
        const nextSort = coursesList.reduce((m, c) => Math.max(m, Number(c.sort_order || 0)), 0) + 1;
        onProgress && onProgress('Đang tạo khóa học mới...');

        const { data: newCourse, error: cErr } = await window.sb
            .from('courses')
            .insert({
                slug: opts.slug,
                title: opts.title,
                school: opts.school,
                description: opts.description,
                icon: src.icon || '',
                cover_image_url: src.cover_image_url || null,
                accent_color: src.accent_color || '#1d4ed8',
                price_points: opts.price_points,
                free_trial_limit: opts.free_trial_limit,
                is_published: opts.is_published,
                sort_order: nextSort
            })
            .select('*')
            .single();

        if (cErr) throw cErr;

        try {
            const [secRes, lesRes] = await Promise.all([
                window.sb.from('course_sections').select('*').eq('course_id', src.id).order('sort_order', { ascending: true }),
                window.sb.from('lessons').select('*').eq('course_id', src.id).order('sort_order', { ascending: true })
            ]);
            if (secRes.error) throw secRes.error;
            if (lesRes.error) throw lesRes.error;

            const srcSections = secRes.data || [];
            const srcLessons = lesRes.data || [];
            const secMap = new Map();

            if (srcSections.length > 0) {
                onProgress && onProgress(`Đang sao chép ${srcSections.length} phần...`);
                const secPayload = srcSections.map(s => ({
                    course_id: newCourse.id,
                    title: s.title,
                    description: s.description || '',
                    sort_order: s.sort_order
                }));
                const { data: insertedSecs, error: sErr } = await window.sb
                    .from('course_sections')
                    .insert(secPayload)
                    .select('id');
                if (sErr) throw sErr;
                srcSections.forEach((s, i) => {
                    if (insertedSecs[i]) secMap.set(s.id, insertedSecs[i].id);
                });
            }

            let questionsCopied = 0;
            for (let i = 0; i < srcLessons.length; i++) {
                const l = srcLessons[i];
                onProgress && onProgress(`Đang sao chép bài ${i + 1}/${srcLessons.length}...`);

                const { data: newLes, error: lErr } = await window.sb
                    .from('lessons')
                    .insert({
                        course_id: newCourse.id,
                        section_id: l.section_id ? (secMap.get(l.section_id) || null) : null,
                        type: l.type,
                        title: l.title,
                        description: l.description || '',
                        icon: l.icon || '',
                        theory_content: l.theory_content || '',
                        question_count: 0,
                        sort_order: l.sort_order,
                        is_published: l.is_published
                    })
                    .select('id')
                    .single();
                if (lErr) throw lErr;

                if (l.type === 'quiz') {
                    // Fetch all questions for this lesson (handle >1000 cleanly)
                    let qRows = [];
                    let from = 0;
                    const PAGE = 1000;
                    while (true) {
                        const { data: batch, error: qErr } = await window.sb
                            .from('questions')
                            .select('*')
                            .eq('lesson_id', l.id)
                            .order('sort_order', { ascending: true })
                            .range(from, from + PAGE - 1);
                        if (qErr) throw qErr;
                        if (!batch || batch.length === 0) break;
                        qRows = qRows.concat(batch);
                        if (batch.length < PAGE) break;
                        from += PAGE;
                    }

                    const CHUNK = 100;
                    for (let cIdx = 0; cIdx < qRows.length; cIdx += CHUNK) {
                        const slice = qRows.slice(cIdx, cIdx + CHUNK).map(q => ({
                            lesson_id: newLes.id,
                            sort_order: q.sort_order,
                            question_type: q.question_type,
                            question_text: q.question_text,
                            image_url: q.image_url || null,
                            options: q.options || [],
                            fill_answer: q.fill_answer || '',
                            explanation: q.explanation || '',
                            explanation_image_url: q.explanation_image_url || null
                        }));
                        const { error: qiErr } = await window.sb.from('questions').insert(slice);
                        if (qiErr) throw qiErr;
                        questionsCopied += slice.length;
                    }
                }
            }

            return {
                id: newCourse.id,
                slug: newCourse.slug,
                title: newCourse.title,
                school: newCourse.school,
                sections_copied: srcSections.length,
                lessons_copied: srcLessons.length,
                questions_copied: questionsCopied
            };
        } catch (innerErr) {
            // Rollback partial course on any failure
            await window.sb.from('courses').delete().eq('id', newCourse.id);
            throw innerErr;
        }
    }

    async function submitCloneCourse(e, sourceCourseId) {
        e.preventDefault();
        const src = coursesList.find(c => c.id === sourceCourseId);
        if (!src) return;

        const btn = document.getElementById('cl-submit-btn');
        const setBtnText = (txt) => { if (btn) btn.textContent = txt; };

        const title = (document.getElementById('cl-title')?.value || '').trim();
        const slug = slugifyVN((document.getElementById('cl-slug')?.value || '').trim());
        const school = normalizeSchoolName(document.getElementById('cl-school')?.value || '');
        const pricePoints = Math.max(0, parseInt(document.getElementById('cl-price')?.value, 10) || 0);
        const trialLimit = Math.max(0, parseInt(document.getElementById('cl-trial')?.value, 10) || 0);
        const isPublished = Boolean(document.getElementById('cl-published')?.checked);
        const description = (document.getElementById('cl-desc')?.value || '').trim();

        if (!title || !slug) {
            window.showToast('Vui lòng nhập đầy đủ tên khóa học và đường dẫn (slug).', 'warning');
            return;
        }

        if (coursesList.some(c => String(c.slug || '').toLowerCase() === slug)) {
            window.showToast(`Đường dẫn "/${slug}" đã tồn tại. Vui lòng chọn slug khác.`, 'warning');
            return;
        }

        if (btn) btn.disabled = true;
        setBtnText('Đang sao chép...');

        try {
            let result = null;
            const rpcRes = await window.sb.rpc('clone_course', {
                p_source_course_id: sourceCourseId,
                p_new_title: title,
                p_new_slug: slug,
                p_new_school: school,
                p_new_price_points: pricePoints,
                p_new_free_trial_limit: trialLimit,
                p_new_is_published: isPublished,
                p_new_description: description
            });

            if (rpcRes.error) {
                const msg = String(rpcRes.error.message || '');
                const code = String(rpcRes.error.code || '');
                const missingRpc = code === 'PGRST202' || code === '42883' || msg.includes('Could not find the function') || msg.includes('does not exist');
                if (!missingRpc) throw rpcRes.error;

                result = await cloneCourseClientFallback(src, {
                    title,
                    slug,
                    school,
                    price_points: pricePoints,
                    free_trial_limit: trialLimit,
                    is_published: isPublished,
                    description
                }, setBtnText);
            } else {
                result = rpcRes.data;
            }

            window.AppUI?.invalidateCatalogCache?.();
            closeDynamicModal();
            adminSchoolFilter = school;
            selectedCourse = null;
            activeTab = 'courses';
            document.querySelectorAll('.admin-sb-item[data-tab]').forEach(el => {
                el.classList.toggle('active', el.dataset.tab === 'courses');
            });

            window.showToast(
                `Đã sao chép sang ${school}: ${result.sections_copied} phần, ${result.lessons_copied} bài, ${Number(result.questions_copied || 0).toLocaleString('vi-VN')} câu hỏi.`,
                'success'
            );
            await loadOverviewData();
            renderActiveTab();
        } catch (err) {
            console.error(err);
            window.showToast('Lỗi sao chép khóa học: ' + err.message, 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `${Icons.copy(14)} Tiến hành sao chép`;
            }
        }
    }

    async function handleCoverUpload(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        const statusEl = document.getElementById('cf-cover-status');
        if (statusEl) statusEl.textContent = 'Đang nén và tải ảnh lên...';
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'covers', { maxWidth: 960, maxHeight: 720, quality: 0.8 });
            document.getElementById('cf-cover').value = res.url;
            if (statusEl) statusEl.textContent = `Đã nén & tải lên thành công: ${res.summary}`;
        } catch (err) {
            if (statusEl) statusEl.textContent = 'Lỗi: ' + err.message;
        }
        input.value = '';
    }

    async function saveCourseForm(e, courseId) {
        e.preventDefault();
        const btn = document.getElementById('cf-submit-btn');
        if (btn) btn.disabled = true;

        const payload = {
            title: document.getElementById('cf-title').value.trim(),
            slug: slugifyVN(document.getElementById('cf-slug').value.trim()),
            school: document.getElementById('cf-school').value.trim().toUpperCase() || 'HNUE',
            price_points: Math.max(0, parseInt(document.getElementById('cf-price').value, 10) || 0),
            free_trial_limit: Math.max(0, parseInt(document.getElementById('cf-trial').value, 10) || 0),
            sort_order: parseInt(document.getElementById('cf-sort').value, 10) || 0,
            icon: '',
            accent_color: document.getElementById('cf-color').value || '#1d4ed8',
            is_published: document.getElementById('cf-published').checked,
            description: document.getElementById('cf-desc').value.trim(),
            cover_image_url: document.getElementById('cf-cover').value.trim() || null
        };

        try {
            if (courseId) {
                const { error } = await window.sb.from('courses').update(payload).eq('id', courseId);
                if (error) throw error;
                window.showToast('Đã cập nhật khóa học thành công.', 'success');
            } else {
                const { error } = await window.sb.from('courses').insert(payload);
                if (error) throw error;
                window.showToast('Đã tạo khóa học mới thành công.', 'success');
            }
            window.AppUI?.invalidateCatalogCache?.();
            closeDynamicModal();
            await loadOverviewData();
            renderActiveTab();
        } catch (err) {
            window.showToast('Lỗi lưu khóa học: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    function deleteCourse(courseId, title) {
        window.showConfirmModal(
            'Xóa khóa học',
            `Xóa khóa học "${title}" cùng toàn bộ phần, bài đọc và đề thi bên trong? Hành động này không thể hoàn tác.`,
            'Xóa vĩnh viễn',
            async (ok) => {
                if (!ok) return;
                const { error } = await window.sb.from('courses').delete().eq('id', courseId);
                if (error) { window.showToast('Lỗi: ' + error.message, 'error'); return; }
                window.AppUI?.invalidateCatalogCache?.();
                window.showToast('Đã xóa khóa học.', 'success');
                await loadOverviewData();
                renderActiveTab();
            }
        );
    }

    /* ========================================================
       COURSE CONTENT MANAGER
    ======================================================== */
    async function openCourseContent(courseId) {
        selectedCourse = coursesList.find(c => c.id === courseId);
        if (!selectedCourse) return;
        activeTab = 'courses';
        document.querySelectorAll('.admin-sb-item[data-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === 'courses');
        });
        editingQuizLesson = null;
        editingTheoryLesson = null;
        await loadCourseContentData(courseId);
        renderActiveTab();
    }

    async function loadCourseContentData(courseId) {
        const [secRes, lesRes] = await Promise.all([
            window.sb.from('course_sections').select('*').eq('course_id', courseId).order('sort_order', { ascending: true }),
            window.sb.from('lessons').select('*').eq('course_id', courseId).order('sort_order', { ascending: true })
        ]);
        courseSections = secRes.data || [];
        courseLessons = lesRes.data || [];
    }

    function renderCourseContentManager() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !selectedCourse) return;

        const lessonsBySection = new Map();
        courseSections.forEach(s => lessonsBySection.set(s.id, []));
        const ungrouped = [];
        courseLessons.forEach(l => {
            if (l.section_id && lessonsBySection.has(l.section_id)) lessonsBySection.get(l.section_id).push(l);
            else ungrouped.push(l);
        });

        const hasNewTheoryDraft = hasSavedDraft('theory', selectedCourse.id, null);
        const hasNewQuizDraft = hasSavedDraft('quiz', selectedCourse.id, null);

        const renderLessonRow = (l) => {
            const lessonHasDraft = hasSavedDraft(l.type === 'theory' ? 'theory' : 'quiz', selectedCourse.id, l.id);
            return `
            <div class="admin-lesson-row">
                <div class="admin-lesson-left">
                    <span class="badge ${l.type === 'theory' ? 'badge-info' : 'badge-neutral'}">
                        ${l.type === 'theory' ? 'Lý thuyết' : `Quiz · ${Number(l.question_count ?? (Array.isArray(l.questions) ? l.questions.length : 0))} câu`}
                    </span>
                    <div>
                        <div class="admin-lesson-title">
                            ${escapeHTML(cleanLabel(l.title))}
                            ${lessonHasDraft ? `<span class="badge badge-warning" style="margin-left:6px;">Có bản nháp</span>` : ''}
                        </div>
                        ${l.description ? `<div class="admin-cell-sub">${escapeHTML(l.description)}</div>` : ''}
                    </div>
                </div>
                <div class="admin-lesson-actions">
                    ${l.type === 'theory'
                        ? `<button class="btn btn-secondary btn-xs" onclick="AdminPanel.openTheoryEditor('${l.id}')">${Icons.edit(13)} ${lessonHasDraft ? 'Tiếp tục soạn' : 'Soạn bài'}</button>`
                        : `<button class="btn btn-secondary btn-xs" onclick="AdminPanel.openQuizEditor('${l.id}')">${Icons.edit(13)} ${lessonHasDraft ? 'Tiếp tục soạn' : 'Câu hỏi &amp; Ảnh'}</button>`}
                    <button class="btn btn-danger-outline btn-xs" title="Xóa" onclick="AdminPanel.deleteLesson('${l.id}', '${escapeHTML(cleanLabel(l.title)).replace(/'/g, "\\'")}')">${Icons.trash(13)}</button>
                </div>
            </div>
        `;
        };

        body.innerHTML = `
            <div class="admin-sub-header">
                <div class="admin-sub-left">
                    <button class="btn btn-ghost btn-sm" onclick="AdminPanel.backToCoursesList()">${Icons.arrowLeft(14)} Danh sách khóa học</button>
                    <div class="admin-sub-title">
                        <h2>${escapeHTML(cleanLabel(selectedCourse.title))}</h2>
                        <span class="badge badge-neutral">${escapeHTML(selectedCourse.school)}</span>
                        <span class="badge ${selectedCourse.price_points > 0 ? 'badge-warning' : 'badge-success'}">
                            ${selectedCourse.price_points > 0 ? formatPoints(selectedCourse.price_points) : 'Miễn phí'}
                        </span>
                    </div>
                </div>
                <div class="admin-sub-actions">
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openCloneCourseModal('${selectedCourse.id}')">${Icons.copy(14)} Sao chép khóa</button>
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openSectionModal()">${Icons.plus(14)} Thêm Phần</button>
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openTheoryEditor(null)">${Icons.bookOpen(14)} ${hasNewTheoryDraft ? 'Tiếp tục bài đọc nháp' : 'Thêm Lý thuyết'}</button>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openQuizEditor(null)">${Icons.plus(14)} ${hasNewQuizDraft ? 'Tiếp tục đề thi nháp' : 'Thêm Đề thi Quiz'}</button>
                </div>
            </div>

            ${courseSections.length === 0 && ungrouped.length === 0 ? `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.folder(22)}</div>
                    <h3>Khóa học chưa có nội dung</h3>
                    <p>Bắt đầu bằng cách tạo một Phần / Chương, sau đó thêm Bài đọc lý thuyết hoặc Đề thi Quiz.</p>
                </div>
            ` : ''}

            ${courseSections.map(sec => {
                const items = lessonsBySection.get(sec.id) || [];
                return `
                    <div class="admin-section-box">
                        <div class="admin-section-box-head">
                            <div>
                                <strong>${escapeHTML(cleanLabel(sec.title))}</strong>
                                <span class="admin-cell-sub" style="margin-left:8px;">(${items.length} mục)</span>
                            </div>
                            <div style="display:flex; gap:6px;">
                                <button class="btn btn-ghost btn-xs" onclick="AdminPanel.openSectionModal('${sec.id}')">${Icons.edit(13)} Đổi tên</button>
                                <button class="btn btn-danger-outline btn-xs" onclick="AdminPanel.deleteSection('${sec.id}', '${escapeHTML(cleanLabel(sec.title)).replace(/'/g, "\\'")}')">${Icons.trash(13)} Xóa</button>
                            </div>
                        </div>
                        <div class="admin-section-box-body">
                            ${items.length ? items.map(renderLessonRow).join('') : '<div class="admin-empty-inline">Chưa có bài đọc hoặc đề thi nào trong phần này.</div>'}
                        </div>
                    </div>
                `;
            }).join('')}

            ${ungrouped.length ? `
                <div class="admin-section-box">
                    <div class="admin-section-box-head"><strong>Chưa phân nhóm</strong></div>
                    <div class="admin-section-box-body">${ungrouped.map(renderLessonRow).join('')}</div>
                </div>
            ` : ''}
        `;
    }

    function backToCoursesList() {
        flushActiveDraft();
        setActiveEditorMeta(null);
        selectedCourse = null;
        editingQuizLesson = null;
        editingTheoryLesson = null;
        editingQuizRawImport = '';
        loadOverviewData().then(() => renderActiveTab());
    }

    function openSectionModal(sectionId = null) {
        const sec = sectionId ? courseSections.find(s => s.id === sectionId) : null;
        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card">
                    <div class="modal-header-row">
                        <h3 class="modal-title">${sec ? 'Đổi tên phần' : 'Thêm Phần / Chương mới'}</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <form onsubmit="AdminPanel.saveSectionForm(event, '${sectionId || ''}')">
                        <div class="form-group">
                            <label class="form-label">Tên phần / chương *</label>
                            <input type="text" class="form-input" id="sf-title" required value="${escapeHTML(cleanLabel(sec?.title || ''))}" placeholder="Ví dụ: Xác suất cổ điển">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Thứ tự sắp xếp</label>
                            <input type="number" class="form-input" id="sf-sort" value="${sec ? sec.sort_order : courseSections.length + 1}">
                        </div>
                        <div class="modal-footer-row">
                            <button type="button" class="btn btn-secondary" onclick="AdminPanel.closeDynamicModal()">Hủy</button>
                            <button type="submit" class="btn btn-primary">Lưu phần</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    async function saveSectionForm(e, sectionId) {
        e.preventDefault();
        const payload = {
            course_id: selectedCourse.id,
            title: document.getElementById('sf-title').value.trim(),
            sort_order: parseInt(document.getElementById('sf-sort').value, 10) || 0
        };
        const res = sectionId
            ? await window.sb.from('course_sections').update(payload).eq('id', sectionId)
            : await window.sb.from('course_sections').insert(payload);
        if (res.error) { window.showToast('Lỗi: ' + res.error.message, 'error'); return; }
        closeDynamicModal();
        window.showToast('Đã lưu phần thành công.', 'success');
        await loadCourseContentData(selectedCourse.id);
        renderActiveTab();
    }

    function deleteSection(sectionId, title) {
        window.showConfirmModal('Xóa phần', `Xóa phần "${title}"? Các mục bên trong sẽ chuyển sang "Chưa phân nhóm".`, 'Xóa phần', async (ok) => {
            if (!ok) return;
            const { error } = await window.sb.from('course_sections').delete().eq('id', sectionId);
            if (error) { window.showToast('Lỗi: ' + error.message, 'error'); return; }
            window.showToast('Đã xóa phần.', 'success');
            await loadCourseContentData(selectedCourse.id);
            renderActiveTab();
        });
    }

    function deleteLesson(lessonId, title) {
        window.showConfirmModal('Xóa bài học / đề thi', `Bạn có chắc muốn xóa "${title}"?`, 'Xóa vĩnh viễn', async (ok) => {
            if (!ok) return;
            const { error } = await window.sb.from('lessons').delete().eq('id', lessonId);
            if (error) { window.showToast('Lỗi: ' + error.message, 'error'); return; }
            clearSavedDraft('theory', selectedCourse?.id, lessonId);
            clearSavedDraft('quiz', selectedCourse?.id, lessonId);
            window.showToast('Đã xóa thành công.', 'success');
            await loadCourseContentData(selectedCourse.id);
            renderActiveTab();
        });
    }

    /* ========================================================
       THEORY ARTICLE EDITOR
    ======================================================== */
    function openTheoryEditor(lessonId, skipDraft = false) {
        const existing = lessonId ? courseLessons.find(l => l.id === lessonId) : null;
        const base = existing ? { ...existing } : {
            id: null,
            course_id: selectedCourse.id,
            section_id: courseSections[0]?.id || '',
            type: 'theory',
            title: '',
            description: '',
            icon: '',
            theory_content: '',
            sort_order: courseLessons.length + 1,
            is_published: true
        };

        const draft = !skipDraft ? readDraft('theory', selectedCourse.id, lessonId || null) : null;
        if (draft && draft.lesson) {
            editingTheoryLesson = { ...base, ...draft.lesson, id: base.id, course_id: selectedCourse.id };
            lastDraftSavedAt = draft.updatedAt || Date.now();
            window.showToast('Đã khôi phục bản nháp bài đọc đang soạn.', 'info');
        } else {
            editingTheoryLesson = base;
            lastDraftSavedAt = 0;
        }
        setActiveEditorMeta({ type: 'theory', courseId: selectedCourse.id, lessonId: editingTheoryLesson.id || null });
        renderActiveTab();
    }

    function renderTheoryEditor() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !editingTheoryLesson) return;

        const sectionOpts = [
            `<option value="">-- Không thuộc phần nào --</option>`,
            ...courseSections.map(s => `<option value="${s.id}" ${editingTheoryLesson.section_id === s.id ? 'selected' : ''}>${escapeHTML(cleanLabel(s.title))}</option>`)
        ].join('');

        const hasDraft = hasSavedDraft('theory', selectedCourse?.id, editingTheoryLesson.id);

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-ghost btn-sm" onclick="AdminPanel.closeLessonEditor()">${Icons.arrowLeft(14)} Quay lại khóa học</button>
                <div class="admin-sub-title">
                    <h2 style="margin:0; font-size:1.05rem;">${editingTheoryLesson.id ? 'Chỉnh sửa bài đọc lý thuyết' : 'Tạo bài đọc lý thuyết mới'}</h2>
                    <span id="editor-draft-status" class="admin-cell-sub ${lastDraftSavedAt ? '' : 'hidden'}">${lastDraftSavedAt ? `Đã lưu nháp lúc ${formatDraftTime(lastDraftSavedAt)}` : ''}</span>
                </div>
                <div class="admin-sub-actions">
                    <button type="button" id="btn-discard-draft" class="btn btn-ghost btn-sm ${hasDraft ? '' : 'hidden'}" onclick="AdminPanel.discardActiveDraft()">Hủy nháp</button>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.saveTheoryLesson()">${Icons.check(14)} Lưu bài đọc</button>
                </div>
            </div>

            <div class="admin-editor-card">
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Tiêu đề bài đọc *</label>
                        <input type="text" class="form-input" id="th-title" value="${escapeHTML(cleanLabel(editingTheoryLesson.title))}" placeholder="Ví dụ: Tổng hợp công thức Xác suất cổ điển" oninput="AdminPanel.onTheoryFieldChange()">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thuộc Phần / Chương</label>
                        <select class="form-input" id="th-section" onchange="AdminPanel.onTheoryFieldChange()">${sectionOpts}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thứ tự</label>
                        <input type="number" class="form-input" id="th-sort" value="${editingTheoryLesson.sort_order || 1}" oninput="AdminPanel.onTheoryFieldChange()">
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Mô tả ngắn</label>
                    <input type="text" class="form-input" id="th-desc" value="${escapeHTML(editingTheoryLesson.description || '')}" placeholder="Tóm tắt nội dung bài đọc..." oninput="AdminPanel.onTheoryFieldChange()">
                </div>

                <div class="editor-toolbar">
                    <strong style="font-size:0.86rem;">Nội dung (Markdown + LaTeX <code>$...$</code> / <code>$$...$$</code>)</strong>
                    <div style="display:flex; gap:8px;">
                        <label class="btn btn-secondary btn-xs upload-btn-label">
                            ${Icons.image(14)} Chèn ảnh (tự nén)
                            <input type="file" accept="image/*" hidden onchange="AdminPanel.insertTheoryImage(this)">
                        </label>
                        <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.refreshTheoryPreview()">${Icons.eye(14)} Cập nhật xem trước</button>
                    </div>
                </div>

                <div class="theory-split-editor">
                    <textarea id="th-content" class="form-textarea theory-code-area" rows="16" placeholder="# Tiêu đề mục&#10;&#10;Công thức xác suất cổ điển:&#10;$$P(A) = \\frac{n(A)}{n(\\Omega)}$$" oninput="AdminPanel.refreshTheoryPreview(); AdminPanel.onTheoryFieldChange();">${escapeHTML(editingTheoryLesson.theory_content || '')}</textarea>
                    <div class="theory-preview-pane">
                        <div class="preview-pane-label">Xem trước trực tiếp</div>
                        <div class="theory-prose" id="th-preview-box"></div>
                    </div>
                </div>
            </div>
        `;
        refreshTheoryPreview();
    }

    function onTheoryFieldChange() {
        scheduleDraftSave();
    }

    function refreshTheoryPreview() {
        const ta = document.getElementById('th-content');
        const box = document.getElementById('th-preview-box');
        if (!ta || !box) return;
        if (editingTheoryLesson) editingTheoryLesson.theory_content = ta.value;
        box.innerHTML = renderMarkdownWithMath(ta.value);
        renderMathInElementSafe(box);
    }

    async function insertTheoryImage(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        window.showToast('Đang nén và tải ảnh lên...', 'info');
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'theory', { maxWidth: 1280, quality: 0.78 });
            const ta = document.getElementById('th-content');
            const mdImg = `\n![Hình minh họa](${res.url})\n`;
            const start = ta.selectionStart || ta.value.length;
            ta.value = ta.value.slice(0, start) + mdImg + ta.value.slice(start);
            refreshTheoryPreview();
            saveActiveDraftNow();
            window.showToast(`Đã chèn ảnh nén (${res.summary})`, 'success');
        } catch (err) {
            window.showToast('Lỗi: ' + err.message, 'error');
        }
        input.value = '';
    }

    async function saveTheoryLesson() {
        const title = document.getElementById('th-title').value.trim();
        if (!title) { window.showToast('Vui lòng nhập tiêu đề bài đọc.', 'warning'); return; }

        const payload = {
            course_id: selectedCourse.id,
            section_id: document.getElementById('th-section').value || null,
            type: 'theory',
            title,
            description: document.getElementById('th-desc').value.trim(),
            icon: '',
            sort_order: parseInt(document.getElementById('th-sort').value, 10) || 1,
            theory_content: document.getElementById('th-content').value,
            is_published: true
        };

        try {
            const draftLessonId = editingTheoryLesson.id || null;
            const res = draftLessonId
                ? await window.sb.from('lessons').update(payload).eq('id', draftLessonId)
                : await window.sb.from('lessons').insert(payload);
            if (res.error) throw res.error;
            clearSavedDraft('theory', selectedCourse.id, draftLessonId);
            setActiveEditorMeta(null);
            window.AppUI?.invalidateCatalogCache?.();
            window.showToast('Đã lưu bài đọc lý thuyết.', 'success');
            closeLessonEditor(true);
        } catch (err) {
            window.showToast('Lỗi lưu bài đọc: ' + err.message, 'error');
        }
    }

    /* ========================================================
       QUIZ EDITOR (.txt Bulk Import + Visual Editor + Images)
    ======================================================== */
    async function openQuizEditor(lessonId, skipDraft = false) {
        let baseLesson = null;
        let baseQuestions = [];
        if (lessonId) {
            const existing = courseLessons.find(l => l.id === lessonId);
            baseLesson = existing ? { ...existing } : {
                id: lessonId,
                course_id: selectedCourse.id,
                section_id: courseSections[0]?.id || '',
                type: 'quiz',
                title: '',
                description: '',
                icon: '',
                sort_order: courseLessons.length + 1,
                is_published: true
            };
            const { data: qRows } = await window.sb
                .from('questions')
                .select('*')
                .eq('lesson_id', lessonId)
                .order('sort_order', { ascending: true });

            baseQuestions = (qRows || []).map(r => ({
                question_type: r.question_type || 'single',
                question_text: r.question_text || '',
                image_url: r.image_url || '',
                options: Array.isArray(r.options) ? r.options : [],
                fill_answer: r.fill_answer || '',
                explanation: r.explanation || '',
                explanation_image_url: r.explanation_image_url || ''
            }));
        } else {
            baseLesson = {
                id: null,
                course_id: selectedCourse.id,
                section_id: courseSections[0]?.id || '',
                type: 'quiz',
                title: '',
                description: '',
                icon: '',
                sort_order: courseLessons.length + 1,
                is_published: true
            };
            baseQuestions = [];
        }

        const draft = !skipDraft ? readDraft('quiz', selectedCourse.id, lessonId || null) : null;
        if (draft && draft.lesson) {
            editingQuizLesson = { ...baseLesson, ...draft.lesson, id: baseLesson.id, course_id: selectedCourse.id };
            editingQuestions = Array.isArray(draft.questions) ? draft.questions : baseQuestions;
            editingQuizRawImport = typeof draft.rawImport === 'string' ? draft.rawImport : '';
            lastDraftSavedAt = draft.updatedAt || Date.now();
            window.showToast('Đã khôi phục bản nháp đề thi đang soạn.', 'info');
        } else {
            editingQuizLesson = baseLesson;
            editingQuestions = baseQuestions;
            editingQuizRawImport = '';
            lastDraftSavedAt = 0;
        }
        setActiveEditorMeta({ type: 'quiz', courseId: selectedCourse.id, lessonId: editingQuizLesson.id || null });
        renderActiveTab();
    }

    function renderQuizEditor() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !editingQuizLesson) return;

        const sectionOpts = [
            `<option value="">-- Không thuộc phần nào --</option>`,
            ...courseSections.map(s => `<option value="${s.id}" ${editingQuizLesson.section_id === s.id ? 'selected' : ''}>${escapeHTML(cleanLabel(s.title))}</option>`)
        ].join('');

        const hasDraft = hasSavedDraft('quiz', selectedCourse?.id, editingQuizLesson.id);

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-ghost btn-sm" onclick="AdminPanel.closeLessonEditor()">${Icons.arrowLeft(14)} Quay lại khóa học</button>
                <div class="admin-sub-title">
                    <h2 style="margin:0; font-size:1.05rem;">${editingQuizLesson.id ? 'Chỉnh sửa Đề thi Quiz' : 'Tạo Đề thi Quiz mới'}</h2>
                    <span id="editor-draft-status" class="admin-cell-sub ${lastDraftSavedAt ? '' : 'hidden'}">${lastDraftSavedAt ? `Đã lưu nháp lúc ${formatDraftTime(lastDraftSavedAt)}` : ''}</span>
                </div>
                <div class="admin-sub-actions">
                    <button type="button" id="btn-discard-draft" class="btn btn-ghost btn-sm ${hasDraft ? '' : 'hidden'}" onclick="AdminPanel.discardActiveDraft()">Hủy nháp</button>
                    <button class="btn btn-primary btn-sm" id="btn-save-quiz" onclick="AdminPanel.saveQuizLesson()">${Icons.check(14)} Lưu đề thi (${editingQuestions.length} câu)</button>
                </div>
            </div>

            <div class="admin-editor-card">
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Tên đề thi *</label>
                        <input type="text" class="form-input" id="qz-title" value="${escapeHTML(cleanLabel(editingQuizLesson.title))}" placeholder="Ví dụ: Chương 1: Xác suất cổ điển" oninput="AdminPanel.onQuizMetaChange()">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thuộc Phần / Chương</label>
                        <select class="form-input" id="qz-section" onchange="AdminPanel.onQuizMetaChange()">${sectionOpts}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thứ tự</label>
                        <input type="number" class="form-input" id="qz-sort" value="${editingQuizLesson.sort_order || 1}" oninput="AdminPanel.onQuizMetaChange()">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Mô tả ngắn</label>
                    <input type="text" class="form-input" id="qz-desc" value="${escapeHTML(editingQuizLesson.description || '')}" placeholder="Mô tả số câu hỏi, nội dung trọng tâm..." oninput="AdminPanel.onQuizMetaChange()">
                </div>

                <details class="admin-import-box" ${editingQuestions.length === 0 || editingQuizRawImport ? 'open' : ''}>
                    <summary>Nhập nhanh hàng loạt từ file .txt hoặc văn bản (hỗ trợ LaTeX &amp; Đúng/Sai)</summary>
                    <div class="admin-import-inner">
                        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                            <label class="btn btn-secondary btn-xs upload-btn-label">
                                ${Icons.upload(13)} Chọn file .txt
                                <input type="file" accept=".txt" hidden onchange="AdminPanel.loadTxtFileToImporter(this)">
                            </label>
                            <span class="admin-cell-sub">Cấu trúc: <code>Câu 1: ...</code> · <code>A. ...</code> · <code>*B. Đáp án đúng</code> · <code>Giải thích: ...</code></span>
                        </div>
                        <textarea id="qz-raw-import" class="form-textarea" rows="6" placeholder="Dán văn bản đề thi vào đây..." oninput="AdminPanel.onQuizMetaChange()">${escapeHTML(editingQuizRawImport || '')}</textarea>
                        <div style="display:flex; gap:8px; margin-top:10px;">
                            <button type="button" class="btn btn-primary btn-xs" onclick="AdminPanel.importFromRawText('append')">${Icons.plus(13)} Thêm vào cuối danh sách</button>
                            <button type="button" class="btn btn-secondary btn-xs" onclick="AdminPanel.importFromRawText('replace')">Thay thế toàn bộ</button>
                        </div>
                    </div>
                </details>

                <div class="admin-toolbar" style="margin-top:20px;">
                    <h3 style="margin:0; font-size:1rem;">Danh sách câu hỏi (<span id="qz-count-label">${editingQuestions.length}</span> câu)</h3>
                    <div style="display:flex; gap:8px;">
                        <button type="button" class="btn btn-secondary btn-xs" onclick="AdminPanel.previewAllQuestionsLatex()">${Icons.eye(14)} Xem trước LaTeX</button>
                        <button type="button" class="btn btn-primary btn-xs" onclick="AdminPanel.addBlankQuestion()">${Icons.plus(14)} Thêm câu hỏi</button>
                    </div>
                </div>

                <div id="qz-questions-list" class="admin-q-list"></div>
            </div>
        `;
        renderQuestionsEditorList();
    }

    function onQuizMetaChange() {
        scheduleDraftSave();
    }

    function loadTxtFileToImporter(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const ta = document.getElementById('qz-raw-import');
            if (ta) ta.value = e.target.result || '';
            editingQuizRawImport = e.target.result || '';
            saveActiveDraftNow();
            window.showToast(`Đã nạp file ${file.name}. Nhấn "Thêm vào cuối" hoặc "Thay thế" để phân tích.`, 'info');
        };
        reader.readAsText(file, 'UTF-8');
        input.value = '';
    }

    function importFromRawText(mode) {
        const raw = document.getElementById('qz-raw-import')?.value || '';
        const parsed = parseQuizText(raw);
        if (!parsed.length) {
            window.showToast('Không tìm thấy câu hỏi hợp lệ (cần bắt đầu bằng "Câu 1:").', 'error');
            return;
        }
        const mapped = parsed.map(q => ({
            question_type: q.type || 'single',
            question_text: q.question || '',
            image_url: q.image_url || '',
            options: (q.options || []).map(o => q.type === 'truefalse'
                ? { letter: o.letter, text: o.text, isDung: Boolean(o.isDung) }
                : { letter: o.letter, text: o.text, isCorrect: (q.correctAnswers || []).includes(o.letter) }),
            fill_answer: q.fillAnswer || '',
            explanation: q.explanation || '',
            explanation_image_url: q.explanation_image_url || ''
        }));

        editingQuestions = mode === 'replace' ? mapped : editingQuestions.concat(mapped);
        renderQuestionsEditorList();
        saveActiveDraftNow();
        window.showToast(`Đã phân tích ${mapped.length} câu hỏi.`, 'success');
    }

    function addBlankQuestion() {
        editingQuestions.push({
            question_type: 'single',
            question_text: '',
            image_url: '',
            options: [
                { letter: 'A', text: '', isCorrect: true },
                { letter: 'B', text: '', isCorrect: false },
                { letter: 'C', text: '', isCorrect: false },
                { letter: 'D', text: '', isCorrect: false }
            ],
            fill_answer: '',
            explanation: '',
            explanation_image_url: ''
        });
        renderQuestionsEditorList();
        saveActiveDraftNow();
        const list = document.getElementById('qz-questions-list');
        if (list && list.lastElementChild) list.lastElementChild.scrollIntoView({ behavior: 'smooth' });
    }

    function renderQuestionsEditorList() {
        const list = document.getElementById('qz-questions-list');
        const countLabel = document.getElementById('qz-count-label');
        const saveBtn = document.getElementById('btn-save-quiz');
        if (countLabel) countLabel.textContent = String(editingQuestions.length);
        if (saveBtn) saveBtn.innerHTML = `${Icons.check(14)} Lưu đề thi (${editingQuestions.length} câu)`;
        if (!list) return;

        if (!editingQuestions.length) {
            list.innerHTML = `<div class="admin-empty-inline">Chưa có câu hỏi nào. Hãy nhập từ file <code>.txt</code> hoặc bấm <strong>Thêm câu hỏi</strong>.</div>`;
            return;
        }

        list.innerHTML = editingQuestions.map((q, idx) => {
            const type = q.question_type || 'single';
            let optionsEditorHtml = '';
            if (type === 'fill') {
                optionsEditorHtml = `
                    <div class="form-group">
                        <label class="form-label">Đáp số chuẩn</label>
                        <input type="text" class="form-input" value="${escapeHTML(q.fill_answer || '')}" oninput="AdminPanel.updateQField(${idx}, 'fill_answer', this.value)">
                    </div>
                `;
            } else {
                const opts = q.options && q.options.length ? q.options : [
                    { letter: 'A', text: '', isCorrect: false, isDung: false },
                    { letter: 'B', text: '', isCorrect: false, isDung: false },
                    { letter: 'C', text: '', isCorrect: false, isDung: false },
                    { letter: 'D', text: '', isCorrect: false, isDung: false }
                ];
                optionsEditorHtml = `
                    <div class="admin-opts-grid">
                        ${opts.map((opt, oIdx) => `
                            <div class="admin-opt-row">
                                <label class="admin-opt-check" title="${type === 'truefalse' ? 'Đánh dấu nếu ý này ĐÚNG' : 'Đánh dấu đáp án đúng'}">
                                    <input type="${type === 'single' ? 'radio' : 'checkbox'}" name="aq_correct_${idx}" ${(type === 'truefalse' ? opt.isDung : opt.isCorrect) ? 'checked' : ''} onchange="AdminPanel.toggleQOptionCorrect(${idx}, ${oIdx}, this.checked)">
                                    <strong>${escapeHTML(opt.letter)}</strong>
                                </label>
                                <input type="text" class="form-input" value="${escapeHTML(opt.text || '')}" placeholder="Đáp án ${escapeHTML(opt.letter)} (hỗ trợ LaTeX $...$)" oninput="AdminPanel.updateQOptionText(${idx}, ${oIdx}, this.value)">
                            </div>
                        `).join('')}
                    </div>
                `;
            }

            return `
                <div class="admin-q-card" id="admin-q-card-${idx}">
                    <div class="admin-q-card-head">
                        <strong>Câu ${idx + 1}</strong>
                        <div style="display:flex; gap:6px; align-items:center;">
                            <select class="form-input form-input-xs" onchange="AdminPanel.changeQType(${idx}, this.value)">
                                <option value="single" ${type === 'single' ? 'selected' : ''}>1 đáp án</option>
                                <option value="multiple" ${type === 'multiple' ? 'selected' : ''}>Nhiều đáp án</option>
                                <option value="truefalse" ${type === 'truefalse' ? 'selected' : ''}>Đúng / Sai (4 ý)</option>
                                <option value="fill" ${type === 'fill' ? 'selected' : ''}>Điền từ</option>
                            </select>
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.moveQuestion(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>${Icons.arrowUp(13)}</button>
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.moveQuestion(${idx}, 1)" ${idx === editingQuestions.length - 1 ? 'disabled' : ''}>${Icons.arrowDown(13)}</button>
                            <button type="button" class="btn btn-danger-outline btn-xs" onclick="AdminPanel.removeQuestion(${idx})">${Icons.trash(13)}</button>
                        </div>
                    </div>

                    <div class="form-group">
                        <textarea class="form-textarea" rows="2" placeholder="Nội dung câu hỏi (hỗ trợ LaTeX $...$)..." oninput="AdminPanel.updateQField(${idx}, 'question_text', this.value)">${escapeHTML(q.question_text)}</textarea>
                    </div>

                    <div class="admin-img-bar">
                        <label class="btn btn-secondary btn-xs upload-btn-label">
                            ${Icons.image(13)} ${q.image_url ? 'Đổi ảnh câu hỏi' : 'Thêm ảnh câu hỏi (tự nén)'}
                            <input type="file" accept="image/*" hidden onchange="AdminPanel.uploadQuestionImage(this, ${idx}, 'image_url')">
                        </label>
                        ${q.image_url ? `
                            <img src="${escapeHTML(q.image_url)}" class="admin-thumb zoomable-img" onclick="openImageLightbox('${escapeHTML(q.image_url)}', 'Ảnh câu ${idx + 1}')">
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.clearQImage(${idx}, 'image_url')">Gỡ ảnh</button>
                        ` : '<span class="admin-cell-sub">Không có ảnh minh họa</span>'}
                    </div>

                    ${optionsEditorHtml}

                    <div class="form-group" style="margin-top:10px; margin-bottom:6px;">
                        <label class="form-label">Giải thích (hỗ trợ LaTeX &amp; xuống dòng)</label>
                        <textarea class="form-textarea" rows="4" placeholder="Giải thích đáp án..." oninput="AdminPanel.updateQField(${idx}, 'explanation', this.value)">${escapeHTML(q.explanation || '')}</textarea>
                    </div>

                    <div class="admin-img-bar">
                        <label class="btn btn-secondary btn-xs upload-btn-label">
                            ${Icons.image(13)} ${q.explanation_image_url ? 'Đổi ảnh giải thích' : 'Thêm ảnh giải thích (tự nén)'}
                            <input type="file" accept="image/*" hidden onchange="AdminPanel.uploadQuestionImage(this, ${idx}, 'explanation_image_url')">
                        </label>
                        ${q.explanation_image_url ? `
                            <img src="${escapeHTML(q.explanation_image_url)}" class="admin-thumb zoomable-img" onclick="openImageLightbox('${escapeHTML(q.explanation_image_url)}', 'Ảnh giải thích câu ${idx + 1}')">
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.clearQImage(${idx}, 'explanation_image_url')">Gỡ ảnh</button>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    function updateQField(idx, field, val) {
        if (editingQuestions[idx]) {
            editingQuestions[idx][field] = val;
            scheduleDraftSave();
        }
    }
    function updateQOptionText(idx, oIdx, val) {
        if (editingQuestions[idx]?.options?.[oIdx]) {
            editingQuestions[idx].options[oIdx].text = val;
            scheduleDraftSave();
        }
    }
    function toggleQOptionCorrect(idx, oIdx, checked) {
        const q = editingQuestions[idx];
        if (!q || !q.options) return;
        if (q.question_type === 'truefalse') q.options[oIdx].isDung = checked;
        else if (q.question_type === 'single') q.options.forEach((o, i) => { o.isCorrect = i === oIdx; });
        else q.options[oIdx].isCorrect = checked;
        scheduleDraftSave();
    }
    function changeQType(idx, newType) {
        const q = editingQuestions[idx];
        if (!q) return;
        q.question_type = newType;
        if (newType !== 'fill' && (!q.options || q.options.length === 0)) {
            q.options = [
                { letter: 'A', text: '', isCorrect: true, isDung: true },
                { letter: 'B', text: '', isCorrect: false, isDung: false },
                { letter: 'C', text: '', isCorrect: false, isDung: false },
                { letter: 'D', text: '', isCorrect: false, isDung: false }
            ];
        }
        renderQuestionsEditorList();
        saveActiveDraftNow();
    }
    function moveQuestion(idx, dir) {
        const target = idx + dir;
        if (target < 0 || target >= editingQuestions.length) return;
        [editingQuestions[idx], editingQuestions[target]] = [editingQuestions[target], editingQuestions[idx]];
        renderQuestionsEditorList();
        saveActiveDraftNow();
    }
    function removeQuestion(idx) {
        editingQuestions.splice(idx, 1);
        renderQuestionsEditorList();
        saveActiveDraftNow();
    }

    async function uploadQuestionImage(input, idx, field) {
        const file = input.files && input.files[0];
        if (!file) return;
        window.showToast('Đang nén và tải ảnh lên...', 'info');
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'questions', { maxWidth: 1280, quality: 0.78 });
            editingQuestions[idx][field] = res.url;
            renderQuestionsEditorList();
            saveActiveDraftNow();
            window.showToast(`Đã nén & tải ảnh (${res.summary})`, 'success');
        } catch (err) {
            window.showToast('Lỗi: ' + err.message, 'error');
        }
        input.value = '';
    }

    function clearQImage(idx, field) {
        if (editingQuestions[idx]) {
            editingQuestions[idx][field] = '';
            renderQuestionsEditorList();
            saveActiveDraftNow();
        }
    }

    function previewAllQuestionsLatex() {
        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card modal-lg">
                    <div class="modal-header-row">
                        <h3 class="modal-title">Xem trước LaTeX &amp; Hình ảnh (${editingQuestions.length} câu)</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <div id="admin-latex-preview-body" style="max-height:70vh; overflow-y:auto;">
                        ${editingQuestions.map((q, i) => `
                            <div class="preview-q-item">
                                <div class="preview-q-text"><strong>Câu ${i + 1}:</strong> ${typeof formatTextWithLineBreaks === 'function' ? formatTextWithLineBreaks(q.question_text) : escapeHTML(q.question_text)}</div>
                                ${q.image_url ? `<div><img src="${escapeHTML(q.image_url)}" class="q-media-img" style="max-height:180px;"></div>` : ''}
                                ${q.question_type === 'fill'
                                    ? `<div style="margin-top:4px;"><em>Đáp số:</em> ${escapeHTML(q.fill_answer)}</div>`
                                    : `<ul style="margin:6px 0 6px 20px;">${(q.options || []).map(o => `<li style="${(q.question_type === 'truefalse' ? o.isDung : o.isCorrect) ? 'color:#047857;font-weight:700;' : ''}">${escapeHTML(o.letter)}. ${escapeHTML(o.text)}</li>`).join('')}</ul>`}
                                ${q.explanation ? `<div class="preview-q-exp"><div class="explanation-title" style="margin-bottom:4px;">Giải thích chi tiết</div>${formatExplanationHTML(q.explanation)}</div>` : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        renderMathInElementSafe(document.getElementById('admin-latex-preview-body'));
    }

    async function saveQuizLesson() {
        const title = document.getElementById('qz-title').value.trim();
        if (!title) { window.showToast('Vui lòng nhập tên đề thi.', 'warning'); return; }

        const btn = document.getElementById('btn-save-quiz');
        if (btn) btn.disabled = true;

        const payload = {
            course_id: selectedCourse.id,
            section_id: document.getElementById('qz-section').value || null,
            type: 'quiz',
            title,
            description: document.getElementById('qz-desc').value.trim(),
            icon: '',
            sort_order: parseInt(document.getElementById('qz-sort').value, 10) || 1,
            is_published: true
        };

        try {
            const draftLessonId = editingQuizLesson.id || null;
            let lessonId = draftLessonId;
            if (lessonId) {
                const { error } = await window.sb.from('lessons').update(payload).eq('id', lessonId);
                if (error) throw error;
            } else {
                const { data, error } = await window.sb.from('lessons').insert(payload).select('id').single();
                if (error) throw error;
                lessonId = data.id;
            }

            const { error: rpcErr } = await window.sb.rpc('admin_replace_lesson_questions', {
                p_lesson_id: lessonId,
                p_questions: editingQuestions
            });
            if (rpcErr) throw rpcErr;

            clearSavedDraft('quiz', selectedCourse.id, draftLessonId);
            setActiveEditorMeta(null);
            window.AppUI?.invalidateCatalogCache?.();
            window.showToast(`Đã lưu đề thi "${title}" (${editingQuestions.length} câu).`, 'success');
            closeLessonEditor(true);
        } catch (err) {
            window.showToast('Lỗi lưu đề thi: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    function discardActiveDraft() {
        if (!selectedCourse) return;
        const isTheory = Boolean(editingTheoryLesson);
        const isQuiz = Boolean(editingQuizLesson);
        if (!isTheory && !isQuiz) return;
        const lessonId = isTheory ? (editingTheoryLesson.id || null) : (editingQuizLesson.id || null);

        window.showConfirmModal(
            'Hủy bản nháp',
            'Xóa bản nháp đã lưu trên trình duyệt và tải lại nội dung gốc chưa chỉnh sửa?',
            'Hủy bản nháp',
            async (ok) => {
                if (!ok) return;
                clearSavedDraft(isTheory ? 'theory' : 'quiz', selectedCourse.id, lessonId);
                lastDraftSavedAt = 0;
                if (isTheory) openTheoryEditor(lessonId, true);
                else await openQuizEditor(lessonId, true);
                window.showToast('Đã hủy bản nháp.', 'info');
            }
        );
    }

    async function closeLessonEditor(alreadySaved = false) {
        if (!alreadySaved) {
            flushActiveDraft();
        }
        setActiveEditorMeta(null);
        editingQuizLesson = null;
        editingTheoryLesson = null;
        editingQuestions = [];
        editingQuizRawImport = '';
        lastDraftSavedAt = 0;
        await loadCourseContentData(selectedCourse.id);
        renderActiveTab();
    }

    /* ========================================================
       TAB 2: USERS, POINTS & COURSE GRANTS
    ======================================================== */
    function renderUsersTab(searchQuery = '') {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        const q = searchQuery.trim().toLowerCase();
        const filtered = usersList.filter(u =>
            !q || (u.email || '').toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q)
        );

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Học viên &amp; Point (${filtered.length})</h2>
                <div class="search-box-wrap" style="max-width:320px;">
                    <span class="search-icon">${Icons.search(15)}</span>
                    <input type="search" class="search-input" style="padding-top:9px; padding-bottom:9px;" placeholder="Tìm theo email hoặc tên..." value="${escapeHTML(searchQuery)}" oninput="AdminPanel.renderUsersTab(this.value)">
                </div>
            </div>

            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Người dùng</th>
                            <th>Vai trò</th>
                            <th>Số dư Point</th>
                            <th>Khóa học đã cấp</th>
                            <th style="text-align:right;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.length === 0 ? `<tr><td colspan="5" class="td-empty" style="text-align:center; padding:28px; color:var(--text-muted);">Chưa có tài khoản học viên nào đăng nhập.</td></tr>` : filtered.map(u => {
                            const ownedSet = enrollmentsMap[u.id] || new Set();
                            return `
                                <tr>
                                    <td class="td-primary">
                                        <div class="admin-user-cell">
                                            ${u.avatar_url
                                                ? `<img src="${escapeHTML(u.avatar_url)}" class="user-avatar-sm" alt="">`
                                                : `<div class="user-avatar-fallback">${escapeHTML((u.full_name || u.email || 'U')[0].toUpperCase())}</div>`}
                                            <div class="admin-cell-grow">
                                                <div class="admin-cell-title">${escapeHTML(u.full_name || 'Chưa đặt tên')}</div>
                                                <div class="admin-cell-sub">${escapeHTML(u.email)}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td data-label="Vai trò">
                                        <span class="badge ${u.role === 'admin' ? 'badge-primary' : 'badge-neutral'}">
                                            ${u.role === 'admin' ? 'Admin' : 'Học viên'}
                                        </span>
                                    </td>
                                    <td data-label="Số dư Point"><strong class="points-amount">${formatPoints(u.points)}</strong></td>
                                    <td class="admin-cell-sub" data-label="Khóa học">${ownedSet.size} khóa học</td>
                                    <td class="td-actions" style="text-align:right; white-space:nowrap;">
                                        <div class="admin-row-actions">
                                            <button class="btn btn-primary btn-xs" onclick="AdminPanel.openPointModal('${u.id}')">${Icons.wallet(13)} Nạp / Trừ Point</button>
                                            <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openUserCoursesModal('${u.id}')">${Icons.book(13)} Gán khóa học</button>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function openPointModal(userId) {
        const u = usersList.find(x => x.id === userId);
        if (!u) return;

        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card">
                    <div class="modal-header-row">
                        <h3 class="modal-title">Điều chỉnh Point học viên</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <p class="admin-cell-sub" style="margin-bottom:14px;">
                        Tài khoản: <strong>${escapeHTML(u.email)}</strong> · Số dư hiện tại: <strong>${formatPoints(u.points)}</strong><br>
                        Quy đổi: <strong>1.000 Point = 1.000 VNĐ</strong>
                    </p>
                    <form onsubmit="AdminPanel.submitPointAdjustment(event, '${u.id}')">
                        <div class="form-group">
                            <label class="form-label">Chọn nhanh mệnh giá</label>
                            <div class="quick-pills">
                                ${[10000, 20000, 50000, 100000, 200000, -10000].map(v => `<button type="button" class="pill-opt" onclick="document.getElementById('pm-amount').value=${v}">${v > 0 ? '+' : ''}${v.toLocaleString('vi-VN')} P</button>`).join('')}
                            </div>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Số Point thay đổi (dương = nạp, âm = trừ) *</label>
                            <input type="number" class="form-input" id="pm-amount" required value="50000" step="1000">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Ghi chú giao dịch</label>
                            <input type="text" class="form-input" id="pm-note" placeholder="Ví dụ: Nạp VietQR qua Zalo 0338490197">
                        </div>
                        <div class="modal-footer-row">
                            <button type="button" class="btn btn-secondary" onclick="AdminPanel.closeDynamicModal()">Hủy</button>
                            <button type="submit" class="btn btn-primary" id="pm-submit">Xác nhận</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    async function submitPointAdjustment(e, userId) {
        e.preventDefault();
        const amount = parseInt(document.getElementById('pm-amount').value, 10);
        const note = document.getElementById('pm-note').value.trim();
        if (!amount) { window.showToast('Số Point phải khác 0.', 'warning'); return; }

        const btn = document.getElementById('pm-submit');
        if (btn) btn.disabled = true;

        try {
            const { data, error } = await window.sb.rpc('admin_adjust_points', {
                p_user_id: userId,
                p_amount: amount,
                p_note: note
            });
            if (error) throw error;
            closeDynamicModal();
            window.showToast(`Cập nhật thành công. Số dư mới: ${formatPoints(data.points)}`, 'success');
            await loadOverviewData();
            if (window.AppAuth.user && window.AppAuth.user.id === userId) {
                await window.AppAuth.refreshProfile();
            }
            renderActiveTab();
        } catch (err) {
            window.showToast('Lỗi: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    function openUserCoursesModal(userId) {
        const u = usersList.find(x => x.id === userId);
        if (!u) return;
        const owned = enrollmentsMap[userId] || new Set();

        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card modal-lg">
                    <div class="modal-header-row">
                        <h3 class="modal-title">Gán khóa học cho học viên</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <p class="admin-cell-sub" style="margin-bottom:14px;">
                        Tài khoản: <strong>${escapeHTML(u.email)}</strong> (Thêm thủ công không trừ Point của học viên)
                    </p>
                    <div class="admin-grant-list">
                        ${coursesList.map(c => {
                            const hasAccess = owned.has(c.id);
                            return `
                                <div class="admin-grant-row">
                                    <div>
                                        <strong>${escapeHTML(cleanLabel(c.title))}</strong>
                                        <span class="badge badge-neutral" style="margin-left:6px;">${escapeHTML(c.school)}</span>
                                        <span class="badge ${c.price_points > 0 ? 'badge-warning' : 'badge-success'}" style="margin-left:4px;">${c.price_points > 0 ? formatPoints(c.price_points) : 'Miễn phí'}</span>
                                    </div>
                                    <button class="btn ${hasAccess ? 'btn-danger-outline' : 'btn-primary'} btn-xs" onclick="AdminPanel.toggleUserCourse('${u.id}', '${c.id}', ${hasAccess})">
                                        ${hasAccess ? 'Gỡ khỏi khóa' : 'Thêm vào khóa'}
                                    </button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    async function toggleUserCourse(userId, courseId, currentlyHas) {
        const rpcName = currentlyHas ? 'admin_revoke_course' : 'admin_grant_course';
        const { error } = await window.sb.rpc(rpcName, { p_user_id: userId, p_course_id: courseId });
        if (error) { window.showToast('Lỗi: ' + error.message, 'error'); return; }
        window.AppUI?.invalidateCatalogCache?.();
        window.showToast(currentlyHas ? 'Đã gỡ học viên khỏi khóa học.' : 'Đã thêm học viên vào khóa học.', 'success');
        await loadOverviewData();
        closeDynamicModal();
        openUserCoursesModal(userId);
        renderUsersTab();
    }

    /* ========================================================
       TAB 3: TRANSACTIONS
    ======================================================== */
    function renderTransactionsTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Lịch sử giao dịch Point (${transactionsList.length})</h2>
            </div>
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Thời gian</th>
                            <th>Học viên</th>
                            <th>Loại</th>
                            <th>Thay đổi</th>
                            <th>Số dư sau</th>
                            <th>Ghi chú</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${transactionsList.length === 0 ? `<tr><td colspan="6" class="td-empty" style="text-align:center; padding:28px; color:var(--text-muted);">Chưa có giao dịch Point nào.</td></tr>` : transactionsList.map(tx => {
                            const dt = new Date(tx.created_at).toLocaleString('vi-VN');
                            const typeLabel = tx.type === 'admin_add'
                                ? 'Nạp Point'
                                : tx.type === 'admin_deduct'
                                    ? 'Trừ Point'
                                    : tx.type === 'welcome_bonus'
                                        ? 'Quà tạo tài khoản'
                                        : tx.type === 'auto_deposit'
                                            ? 'Nạp tự động'
                                            : 'Mua khóa học';
                            return `
                                <tr>
                                    <td class="admin-cell-sub" data-label="Thời gian">${dt}</td>
                                    <td data-label="Học viên"><span class="admin-cell-title" style="word-break:break-all;">${escapeHTML(tx.profiles?.email || tx.user_id)}</span></td>
                                    <td data-label="Loại"><span class="badge ${tx.amount > 0 ? 'badge-success' : 'badge-warning'}">${typeLabel}</span></td>
                                    <td data-label="Thay đổi"><strong style="color:${tx.amount > 0 ? 'var(--success)' : 'var(--danger)'}; font-variant-numeric:tabular-nums;">${tx.amount > 0 ? '+' : ''}${Number(tx.amount).toLocaleString('vi-VN')} P</strong></td>
                                    <td data-label="Số dư sau" style="font-variant-numeric:tabular-nums;">${formatPoints(tx.balance_after)}</td>
                                    <td class="admin-cell-sub" data-label="Ghi chú">${escapeHTML(tx.note || tx.courses?.title || '—')}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>

            <div class="admin-toolbar" style="margin-top:26px;">
                <h2 class="admin-section-heading">Đơn nạp tự động ViettelPay (${depositOrdersList.length})</h2>
            </div>
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Thời gian</th>
                            <th>Mã đơn</th>
                            <th>Học viên</th>
                            <th>Số tiền</th>
                            <th>Thực nhận</th>
                            <th>Trạng thái</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${depositOrdersList.length === 0 ? `<tr><td colspan="6" class="td-empty" style="text-align:center; padding:24px; color:var(--text-muted);">Chưa có đơn nạp tự động nào.</td></tr>` : depositOrdersList.map(ord => {
                            const stBadge = ord.status === 'success'
                                ? '<span class="badge badge-success">Thành công</span>'
                                : ord.status === 'underpaid'
                                    ? '<span class="badge badge-warning">Chuyển thiếu</span>'
                                    : ord.status === 'expired'
                                        ? '<span class="badge badge-neutral">Hết hạn</span>'
                                        : '<span class="badge badge-info">Đang chờ</span>';
                            return `
                                <tr>
                                    <td class="admin-cell-sub" data-label="Thời gian">${new Date(ord.created_at).toLocaleString('vi-VN')}</td>
                                    <td data-label="Mã đơn"><code class="admin-coupon-code">${escapeHTML(ord.order_code)}</code></td>
                                    <td data-label="Học viên"><span class="admin-cell-title" style="word-break:break-all;">${escapeHTML(ord.profiles?.email || ord.user_id)}</span></td>
                                    <td data-label="Số tiền" style="font-variant-numeric:tabular-nums;">${formatPoints(ord.amount_vnd)}</td>
                                    <td data-label="Thực nhận" style="font-variant-numeric:tabular-nums;">${ord.received_amount > 0 ? formatPoints(ord.received_amount) : '—'}</td>
                                    <td data-label="Trạng thái">${stBadge}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>

            <div class="admin-toolbar" style="margin-top:26px;">
                <h2 class="admin-section-heading">Nhật ký SMS Webhook (${smsLogsList.length})</h2>
            </div>
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Thời gian</th>
                            <th>Người gửi</th>
                            <th>Phân tích</th>
                            <th>Kết quả</th>
                            <th>Nội dung SMS</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${smsLogsList.length === 0 ? `<tr><td colspan="5" class="td-empty" style="text-align:center; padding:24px; color:var(--text-muted);">Chưa có log SMS nào gửi tới webhook.</td></tr>` : smsLogsList.map(lg => {
                            const okCls = lg.process_status === 'credited' ? 'badge-success' : lg.process_status === 'underpaid' ? 'badge-warning' : 'badge-neutral';
                            return `
                                <tr>
                                    <td class="admin-cell-sub" data-label="Thời gian">${new Date(lg.created_at).toLocaleString('vi-VN')}</td>
                                    <td data-label="Người gửi"><strong>${escapeHTML(lg.sender || '—')}</strong></td>
                                    <td data-label="Phân tích" class="admin-cell-sub">${lg.parsed_amount ? formatPoints(lg.parsed_amount) : '—'} · ${escapeHTML(lg.parsed_order_code || 'Không có mã')}</td>
                                    <td data-label="Kết quả"><span class="badge ${okCls}">${escapeHTML(lg.process_status)}</span>${lg.note ? `<div class="admin-cell-sub">${escapeHTML(lg.note)}</div>` : ''}</td>
                                    <td data-label="Nội dung SMS" class="admin-cell-sub" style="max-width:340px; word-break:break-word;">${escapeHTML(lg.raw_message)}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    /* ========================================================
       TAB 4: FEEDBACK & BUG REPORTS
    ======================================================== */
    const FB_CATEGORY_MAP = {
        question_error: { label: 'Sai câu hỏi / đáp án', cls: 'badge-warning' },
        bug: { label: 'Lỗi hệ thống', cls: 'badge-primary' },
        suggestion: { label: 'Góp ý tính năng', cls: 'badge-info' },
        other: { label: 'Khác', cls: 'badge-neutral' }
    };

    const FB_STATUS_MAP = {
        new: { label: 'Chưa xử lý', cls: 'badge-warning', cardCls: 'is-new' },
        in_progress: { label: 'Đang xử lý', cls: 'badge-info', cardCls: 'is-in-progress' },
        resolved: { label: 'Đã xong', cls: 'badge-success', cardCls: 'is-resolved' },
        ignored: { label: 'Bỏ qua', cls: 'badge-neutral', cardCls: '' }
    };

    function setFeedbackStatusFilter(st) {
        feedbackStatusFilter = st;
        renderFeedbackTab();
    }

    function setFeedbackCategoryFilter(cat) {
        feedbackCategoryFilter = cat;
        renderFeedbackList();
    }

    function setFeedbackSearch(val) {
        feedbackSearch = val;
        renderFeedbackList();
    }

    function renderFeedbackTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        if (feedbackTableMissing) {
            body.innerHTML = `
                <div class="empty-card" style="max-width:620px;">
                    <div class="empty-icon-box">${Icons.inbox(24)}</div>
                    <h3>Chưa khởi tạo bảng góp ý trên Supabase</h3>
                    <p>Hãy chạy file <code>supabase/migrations/004_feedback_reports.sql</code> trong Supabase SQL Editor một lần để kích hoạt lưu trữ góp ý &amp; báo lỗi.</p>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.reloadAll()">${Icons.rotateCcw(14)} Kiểm tra lại</button>
                </div>
            `;
            return;
        }

        const counts = {
            ALL: feedbackList.length,
            new: feedbackList.filter(f => f.status === 'new').length,
            in_progress: feedbackList.filter(f => f.status === 'in_progress').length,
            resolved: feedbackList.filter(f => f.status === 'resolved').length,
            ignored: feedbackList.filter(f => f.status === 'ignored').length
        };

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Góp ý &amp; Báo lỗi (${feedbackList.length})</h2>
                <div class="admin-toolbar-right">
                    <select class="form-input" style="width:190px;" onchange="AdminPanel.setFeedbackCategoryFilter(this.value)">
                        <option value="ALL" ${feedbackCategoryFilter === 'ALL' ? 'selected' : ''}>Tất cả phân loại</option>
                        <option value="question_error" ${feedbackCategoryFilter === 'question_error' ? 'selected' : ''}>Sai câu hỏi / đáp án</option>
                        <option value="bug" ${feedbackCategoryFilter === 'bug' ? 'selected' : ''}>Lỗi hệ thống</option>
                        <option value="suggestion" ${feedbackCategoryFilter === 'suggestion' ? 'selected' : ''}>Góp ý tính năng</option>
                        <option value="other" ${feedbackCategoryFilter === 'other' ? 'selected' : ''}>Khác</option>
                    </select>
                    <input type="search" class="form-input" style="width:230px;" placeholder="Tìm nội dung, môn, email..." value="${escapeHTML(feedbackSearch)}" oninput="AdminPanel.setFeedbackSearch(this.value)">
                </div>
            </div>

            <div class="admin-school-tabs">
                <button type="button" class="admin-school-tab ${feedbackStatusFilter === 'ALL' ? 'active' : ''}" onclick="AdminPanel.setFeedbackStatusFilter('ALL')">
                    Tất cả <span class="tab-cnt">${counts.ALL}</span>
                </button>
                <button type="button" class="admin-school-tab ${feedbackStatusFilter === 'new' ? 'active' : ''}" onclick="AdminPanel.setFeedbackStatusFilter('new')">
                    Chưa xử lý <span class="tab-cnt">${counts.new}</span>
                </button>
                <button type="button" class="admin-school-tab ${feedbackStatusFilter === 'in_progress' ? 'active' : ''}" onclick="AdminPanel.setFeedbackStatusFilter('in_progress')">
                    Đang xử lý <span class="tab-cnt">${counts.in_progress}</span>
                </button>
                <button type="button" class="admin-school-tab ${feedbackStatusFilter === 'resolved' ? 'active' : ''}" onclick="AdminPanel.setFeedbackStatusFilter('resolved')">
                    Đã xong <span class="tab-cnt">${counts.resolved}</span>
                </button>
                <button type="button" class="admin-school-tab ${feedbackStatusFilter === 'ignored' ? 'active' : ''}" onclick="AdminPanel.setFeedbackStatusFilter('ignored')">
                    Bỏ qua <span class="tab-cnt">${counts.ignored}</span>
                </button>
            </div>

            <div id="admin-feedback-list-host"></div>
        `;

        renderFeedbackList();
    }

    function renderFeedbackList() {
        const host = document.getElementById('admin-feedback-list-host');
        if (!host) return;

        const q = feedbackSearch.trim().toLowerCase();
        const filtered = feedbackList.filter(f => {
            if (feedbackStatusFilter !== 'ALL' && f.status !== feedbackStatusFilter) return false;
            if (feedbackCategoryFilter !== 'ALL' && f.category !== feedbackCategoryFilter) return false;
            if (q) {
                const hay = `${f.message} ${f.sender_name} ${f.sender_email} ${f.course_title} ${f.lesson_title} ${f.question_ref} ${f.admin_note}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (!filtered.length) {
            host.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.inbox(22)}</div>
                    <h3>Chưa có góp ý hay báo lỗi nào</h3>
                    <p>Các phản hồi và báo lỗi câu hỏi từ học viên sẽ hiển thị tại đây.</p>
                </div>
            `;
            return;
        }

        host.innerHTML = `
            <div class="admin-fb-list">
                ${filtered.map(f => {
                    const catInfo = FB_CATEGORY_MAP[f.category] || FB_CATEGORY_MAP.other;
                    const stInfo = FB_STATUS_MAP[f.status] || FB_STATUS_MAP.new;
                    const dt = new Date(f.created_at).toLocaleString('vi-VN');
                    const ctxParts = [f.course_title, f.lesson_title, f.question_ref].filter(Boolean);
                    const senderLabel = [f.sender_name, f.sender_email].filter(Boolean).join(' · ') || 'Ẩn danh';
                    const canJumpLesson = Boolean(f.course_id && f.lesson_id);

                    return `
                        <article class="admin-fb-card ${stInfo.cardCls}">
                            <div class="admin-fb-head">
                                <div class="admin-fb-badges">
                                    <span class="badge ${catInfo.cls}">${catInfo.label}</span>
                                    <span class="badge ${stInfo.cls}">${stInfo.label}</span>
                                </div>
                                <span class="admin-fb-time">${dt}</span>
                            </div>

                            ${ctxParts.length ? `
                                <div class="admin-fb-context">
                                    <span><strong>Ngữ cảnh:</strong> ${escapeHTML(ctxParts.join(' · '))}</span>
                                    ${canJumpLesson ? `
                                        <button type="button" class="btn btn-secondary btn-xs" onclick="AdminPanel.jumpToFeedbackLesson('${f.course_id}', '${f.lesson_id}')">
                                            ${Icons.edit(12)} Mở bài để sửa
                                        </button>
                                    ` : ''}
                                </div>
                            ` : ''}

                            <div class="admin-fb-message">${escapeHTML(f.message)}</div>

                            <div class="admin-fb-meta">
                                <span>Người gửi: <strong>${escapeHTML(senderLabel)}</strong></span>
                                ${f.page_url ? `<span>Trang: <code>${escapeHTML(f.page_url)}</code></span>` : ''}
                            </div>

                            <div class="admin-fb-footer">
                                <div class="admin-fb-note-row">
                                    <input type="text" class="form-input form-input-xs" style="flex:1;" id="fb-note-${f.id}" value="${escapeHTML(f.admin_note || '')}" placeholder="Ghi chú xử lý nội bộ...">
                                    <button type="button" class="btn btn-secondary btn-xs" onclick="AdminPanel.saveFeedbackNote('${f.id}')">Lưu ghi chú</button>
                                </div>
                                <div class="admin-fb-actions">
                                    <select class="form-input form-input-xs" onchange="AdminPanel.updateFeedbackStatus('${f.id}', this.value)">
                                        <option value="new" ${f.status === 'new' ? 'selected' : ''}>Chưa xử lý</option>
                                        <option value="in_progress" ${f.status === 'in_progress' ? 'selected' : ''}>Đang xử lý</option>
                                        <option value="resolved" ${f.status === 'resolved' ? 'selected' : ''}>Đã xong</option>
                                        <option value="ignored" ${f.status === 'ignored' ? 'selected' : ''}>Bỏ qua</option>
                                    </select>
                                    <button type="button" class="btn btn-danger-outline btn-xs" title="Xóa phản hồi" onclick="AdminPanel.deleteFeedbackReport('${f.id}')">${Icons.trash(13)}</button>
                                </div>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;
    }

    async function updateFeedbackStatus(id, status) {
        try {
            const { error } = await window.sb.from('feedback_reports').update({ status }).eq('id', id);
            if (error) throw error;
            const item = feedbackList.find(f => f.id === id);
            if (item) item.status = status;
            updateFeedbackSidebarBadge();
            renderFeedbackTab();
            window.showToast('Đã cập nhật trạng thái phản hồi.', 'success');
        } catch (err) {
            window.showToast('Lỗi cập nhật: ' + err.message, 'error');
        }
    }

    async function saveFeedbackNote(id) {
        const input = document.getElementById(`fb-note-${id}`);
        const note = input ? input.value.trim() : '';
        try {
            const { error } = await window.sb.from('feedback_reports').update({ admin_note: note }).eq('id', id);
            if (error) throw error;
            const item = feedbackList.find(f => f.id === id);
            if (item) item.admin_note = note;
            window.showToast('Đã lưu ghi chú.', 'success');
        } catch (err) {
            window.showToast('Lỗi lưu ghi chú: ' + err.message, 'error');
        }
    }

    function deleteFeedbackReport(id) {
        window.showConfirmModal('Xóa phản hồi', 'Xóa vĩnh viễn góp ý / báo lỗi này?', 'Xóa', async (ok) => {
            if (!ok) return;
            const { error } = await window.sb.from('feedback_reports').delete().eq('id', id);
            if (error) { window.showToast('Lỗi xóa: ' + error.message, 'error'); return; }
            feedbackList = feedbackList.filter(f => f.id !== id);
            updateFeedbackSidebarBadge();
            renderFeedbackTab();
            window.showToast('Đã xóa phản hồi.', 'success');
        });
    }

    async function jumpToFeedbackLesson(courseId, lessonId) {
        const course = coursesList.find(c => c.id === courseId);
        if (!course) {
            window.showToast('Không tìm thấy khóa học tương ứng (có thể đã bị xóa).', 'warning');
            return;
        }
        activeTab = 'courses';
        document.querySelectorAll('.admin-sb-item[data-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === 'courses');
        });
        selectedCourse = course;
        await loadCourseContentData(courseId);
        const lesson = courseLessons.find(l => l.id === lessonId);
        if (!lesson) {
            renderActiveTab();
            window.showToast('Đã mở khóa học (không tìm thấy bài học cụ thể).', 'info');
            return;
        }
        if (lesson.type === 'theory') openTheoryEditor(lesson.id);
        else openQuizEditor(lesson.id);
    }

    /* ========================================================
       TAB 5: SETTINGS & COUPONS (WELCOME BONUS + PROMO + COUPONS)
    ======================================================== */
    function formatDatetimeLocalInput(isoStr) {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return '';
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function setCouponSearch(val) {
        couponSearch = val;
        renderCouponsTableHost();
    }

    function setQuickWelcomePoints(val) {
        const inp = document.getElementById('cfg-welcome-points');
        if (inp) {
            inp.value = String(Math.max(0, parseInt(val, 10) || 0));
            updateSettingsPreview();
        }
    }

    function updateSettingsPreview() {
        const previewEl = document.getElementById('cfg-live-preview');
        if (!previewEl) return;
        const welcome = Math.max(0, parseInt(document.getElementById('cfg-welcome-points')?.value, 10) || 0);
        const pct = Math.max(0, Math.min(100, parseInt(document.getElementById('cfg-global-discount')?.value, 10) || 0));
        const bannerOn = Boolean(document.getElementById('cfg-promo-enabled')?.checked);
        const promoText = (document.getElementById('cfg-promo-text')?.value || '').trim();
        const featCode = (document.getElementById('cfg-featured-coupon')?.value || '').trim().toUpperCase().replace(/\s+/g, '');

        const sampleFinal = Math.max(0, Math.round(20000 * (100 - pct) / 100));
        const bannerSummary = bannerOn
            ? (promoText || featCode || (pct > 0 ? `Đang giảm ${pct}% toàn bộ khóa học` : 'Chưa nhập nội dung thông báo'))
            : 'Đang tắt';

        previewEl.innerHTML = `
            <div><strong>Tài khoản mới:</strong> nhận ngay <strong>${formatPoints(welcome)}</strong> khi đăng ký lần đầu.</div>
            <div><strong>Giảm giá toàn khóa học:</strong> khóa <code>20.000 P</code> hiện còn <strong>${formatPoints(sampleFinal)}</strong> ${pct > 0 ? `<span class="badge badge-warning">-${pct}%</span>` : '<span class="badge badge-neutral">Không giảm</span>'}</div>
            <div><strong>Banner toàn trang:</strong> ${escapeHTML(bannerSummary)}${bannerOn && featCode ? ` · Mã: <code>${escapeHTML(featCode)}</code>` : ''}</div>
        `;
    }

    function renderSettingsTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        if (settingsTablesMissing) {
            body.innerHTML = `
                <div class="admin-fb-alert">
                    <div>
                        <strong>Chưa khởi tạo bảng Cấu hình &amp; Mã giảm giá trên Supabase</strong>
                        <p>Hãy chạy file <code>supabase/migrations/010_admin_settings_and_coupons.sql</code> trong Supabase SQL Editor một lần để kích hoạt cấu hình điểm tạo tài khoản, giảm giá toàn trang và mã giảm giá.</p>
                    </div>
                </div>
            `;
            return;
        }

        body.innerHTML = `
            <div class="admin-panel-card" style="margin-bottom:20px;">
                <div class="admin-panel-head">
                    <h3>${Icons.sliders(16)} Cấu hình hệ thống &amp; Khuyến mãi toàn trang</h3>
                    <span class="badge badge-neutral">Áp dụng tức thì toàn hệ thống</span>
                </div>
                <form id="admin-site-settings-form" onsubmit="AdminPanel.saveSiteSettings(event)" style="padding:18px 20px;">
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label class="form-label" for="cfg-welcome-points">Điểm tặng khi tạo mới tài khoản (Point)</label>
                            <input type="number" class="form-input" id="cfg-welcome-points" min="0" step="100" value="${Number(siteSettings.welcome_bonus_points || 0)}" oninput="AdminPanel.updateSettingsPreview()">
                            <div class="cfg-quick-chips">
                                <button type="button" class="cfg-chip-btn" onclick="AdminPanel.setQuickWelcomePoints(0)">0 P</button>
                                <button type="button" class="cfg-chip-btn" onclick="AdminPanel.setQuickWelcomePoints(1000)">1.000 P</button>
                                <button type="button" class="cfg-chip-btn" onclick="AdminPanel.setQuickWelcomePoints(2000)">2.000 P</button>
                                <button type="button" class="cfg-chip-btn" onclick="AdminPanel.setQuickWelcomePoints(5000)">5.000 P</button>
                                <button type="button" class="cfg-chip-btn" onclick="AdminPanel.setQuickWelcomePoints(10000)">10.000 P</button>
                            </div>
                            <small class="form-help">Tự động cộng 1 lần duy nhất cho tài khoản mới đăng ký và ghi lịch sử giao dịch.</small>
                        </div>

                        <div class="form-group">
                            <label class="form-label" for="cfg-global-discount">Giảm giá tự động toàn bộ khóa học (%)</label>
                            <input type="number" class="form-input" id="cfg-global-discount" min="0" max="100" step="1" value="${Number(siteSettings.global_discount_percent || 0)}" oninput="AdminPanel.updateSettingsPreview()">
                            <small class="form-help">Đặt <code>0</code> nếu không giảm tự động. Giá trị &gt; 0% sẽ giảm đồng loạt mọi khóa học có phí trên toàn page và có thể cộng dồn thêm mã giảm giá.</small>
                        </div>
                    </div>

                    <div class="form-group" style="margin-top:4px;">
                        <label class="check-inline">
                            <input type="checkbox" id="cfg-promo-enabled" ${siteSettings.global_promo_enabled ? 'checked' : ''} onchange="AdminPanel.updateSettingsPreview()">
                            <span><strong>Hiển thị thanh banner khuyến mãi trên toàn bộ trang</strong></span>
                        </label>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label class="form-label" for="cfg-promo-text">Nội dung thông báo khuyến mãi toàn trang</label>
                            <input type="text" class="form-input" id="cfg-promo-text" maxlength="220" value="${escapeHTML(siteSettings.global_promo_text || '')}" placeholder="Ví dụ: Ưu đãi ôn thi cuối kỳ — Nhập mã giảm ngay 20% mọi khóa học!" oninput="AdminPanel.updateSettingsPreview()">
                        </div>
                        <div class="form-group">
                            <label class="form-label" for="cfg-featured-coupon">Mã giảm giá gắn kèm trên banner (tùy chọn)</label>
                            <input type="text" class="form-input" id="cfg-featured-coupon" maxlength="40" style="text-transform:uppercase; font-family:var(--font-mono);" value="${escapeHTML(siteSettings.featured_coupon_code || '')}" placeholder="Ví dụ: ONTHI20" oninput="AdminPanel.updateSettingsPreview()">
                            <small class="form-help">Nếu nhập, học viên có thể bấm sao chép mã 1 lần ngay từ banner đầu trang.</small>
                        </div>
                    </div>

                    <div class="form-static-preview" id="cfg-live-preview" style="margin:10px 0 16px; display:flex; flex-direction:column; gap:5px; font-size:0.84rem;"></div>

                    <div style="display:flex; justify-content:flex-end; gap:10px;">
                        <button type="submit" class="btn btn-primary" id="cfg-save-btn">${Icons.check(15)} Lưu cấu hình hệ thống</button>
                    </div>
                </form>
            </div>

            <div class="admin-toolbar" style="margin-top:8px;">
                <h2 class="admin-section-heading">${Icons.tag(16)} Quản lý Mã giảm giá (${couponsList.length})</h2>
                <div class="admin-toolbar-right">
                    <input type="search" class="form-input" style="width:230px;" placeholder="Tìm mã giảm giá, ghi chú..." value="${escapeHTML(couponSearch)}" oninput="AdminPanel.setCouponSearch(this.value)">
                    <button type="button" class="btn btn-primary btn-sm" onclick="AdminPanel.openCouponModal()">${Icons.plus(15)} Tạo mã giảm giá</button>
                </div>
            </div>

            <div id="admin-coupons-table-host"></div>
        `;

        updateSettingsPreview();
        renderCouponsTableHost();
    }

    async function saveSiteSettings(e) {
        e.preventDefault();
        const btn = document.getElementById('cfg-save-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Đang lưu...';
        }
        try {
            const payload = {
                id: 1,
                welcome_bonus_points: Math.max(0, parseInt(document.getElementById('cfg-welcome-points')?.value, 10) || 0),
                global_discount_percent: Math.max(0, Math.min(100, parseInt(document.getElementById('cfg-global-discount')?.value, 10) || 0)),
                global_promo_enabled: Boolean(document.getElementById('cfg-promo-enabled')?.checked),
                global_promo_text: (document.getElementById('cfg-promo-text')?.value || '').trim(),
                featured_coupon_code: (document.getElementById('cfg-featured-coupon')?.value || '').trim().toUpperCase().replace(/\s+/g, '')
            };

            const { data, error } = await window.sb
                .from('site_settings')
                .upsert(payload, { onConflict: 'id' })
                .select('*')
                .single();
            if (error) throw error;

            siteSettings = {
                welcome_bonus_points: Number(data.welcome_bonus_points || 0),
                global_discount_percent: Number(data.global_discount_percent || 0),
                global_promo_enabled: Boolean(data.global_promo_enabled),
                global_promo_text: String(data.global_promo_text || ''),
                featured_coupon_code: String(data.featured_coupon_code || '')
            };

            if (window.AppUI?.refreshSiteSettings) {
                await window.AppUI.refreshSiteSettings();
            }
            window.showToast('Đã lưu cấu hình hệ thống thành công.', 'success');
            renderSettingsTab();
        } catch (err) {
            window.showToast('Lỗi lưu cấu hình: ' + err.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `${Icons.check(15)} Lưu cấu hình hệ thống`;
            }
        }
    }

    function renderCouponsTableHost() {
        const host = document.getElementById('admin-coupons-table-host');
        if (!host) return;
        const q = couponSearch.trim().toLowerCase();
        const filtered = couponsList.filter(cp => {
            if (!q) return true;
            const hay = `${cp.code || ''} ${cp.description || ''} ${cp.courses?.title || ''}`.toLowerCase();
            return hay.includes(q);
        });

        host.innerHTML = `
            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Mã giảm giá</th>
                            <th>Mức giảm</th>
                            <th>Phạm vi áp dụng</th>
                            <th>Lượt dùng</th>
                            <th>Hạn sử dụng</th>
                            <th>Trạng thái</th>
                            <th style="text-align:right;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.length === 0 ? `
                            <tr>
                                <td colspan="7" class="td-empty" style="text-align:center; padding:28px; color:var(--text-muted);">
                                    ${couponsList.length === 0 ? 'Chưa có mã giảm giá nào. Bấm "Tạo mã giảm giá" để thêm mới.' : 'Không tìm thấy mã phù hợp.'}
                                </td>
                            </tr>
                        ` : filtered.map(cp => {
                            const isExpired = Boolean(cp.expires_at && new Date(cp.expires_at).getTime() < Date.now());
                            const isDepleted = cp.max_uses !== null && Number(cp.used_count || 0) >= Number(cp.max_uses);
                            const discountTxt = cp.discount_type === 'percent'
                                ? `-${cp.discount_value}%${cp.max_discount_points ? ` (tối đa ${formatPoints(cp.max_discount_points)})` : ''}`
                                : `-${formatPoints(cp.discount_value)}`;
                            const scopeTxt = cp.scope === 'all'
                                ? '<span class="badge badge-info">Toàn bộ khóa học</span>'
                                : `<span class="badge badge-neutral">${escapeHTML(cleanLabel(cp.courses?.title || '1 khóa học'))}</span>`;
                            const usesTxt = cp.max_uses ? `${cp.used_count} / ${cp.max_uses}` : `${cp.used_count} / ∞`;
                            const expTxt = cp.expires_at ? new Date(cp.expires_at).toLocaleString('vi-VN') : 'Không giới hạn';
                            let statusBadge = '<span class="badge badge-success">Đang bật</span>';
                            if (!cp.is_active) statusBadge = '<span class="badge badge-neutral">Tạm tắt</span>';
                            else if (isExpired) statusBadge = '<span class="badge badge-danger">Hết hạn</span>';
                            else if (isDepleted) statusBadge = '<span class="badge badge-warning">Hết lượt</span>';

                            return `
                                <tr>
                                    <td class="td-primary" data-label="Mã giảm giá">
                                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                            <code class="admin-coupon-code">${escapeHTML(cp.code)}</code>
                                            <button type="button" class="btn-copy-acc" onclick="AdminPanel.copyCouponCode('${escapeHTML(cp.code)}')">Copy</button>
                                        </div>
                                        ${cp.description ? `<div class="admin-cell-sub" style="margin-top:3px;">${escapeHTML(cp.description)}</div>` : ''}
                                    </td>
                                    <td data-label="Mức giảm">
                                        <strong>${discountTxt}</strong>
                                        <div class="admin-cell-sub">${cp.min_price_points > 0 ? `Khóa ≥ ${formatPoints(cp.min_price_points)}` : 'Mọi mức giá'} · ${cp.per_user_limit}/người</div>
                                    </td>
                                    <td data-label="Phạm vi">${scopeTxt}</td>
                                    <td data-label="Lượt dùng" style="font-variant-numeric:tabular-nums;"><strong>${usesTxt}</strong></td>
                                    <td data-label="Hạn sử dụng" class="admin-cell-sub">${expTxt}</td>
                                    <td data-label="Trạng thái">${statusBadge}</td>
                                    <td class="td-actions" style="text-align:right; white-space:nowrap;">
                                        <div class="admin-row-actions">
                                            <button type="button" class="btn btn-secondary btn-xs" onclick="AdminPanel.toggleCouponActive('${cp.id}')">${cp.is_active ? 'Tắt' : 'Bật'}</button>
                                            <button type="button" class="btn btn-secondary btn-xs" onclick="AdminPanel.openCouponModal('${cp.id}')">${Icons.edit(13)} Sửa</button>
                                            <button type="button" class="btn btn-danger-outline btn-xs" title="Xóa mã" onclick="AdminPanel.deleteCoupon('${cp.id}')">${Icons.trash(13)}</button>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function copyCouponCode(code) {
        if (!code) return;
        navigator.clipboard?.writeText(code).then(() => {
            window.showToast(`Đã sao chép mã ${code}`, 'success');
        }).catch(() => {
            window.showToast(`Mã giảm giá: ${code}`, 'info');
        });
    }

    function openCouponModal(couponId = null) {
        const cp = couponId ? couponsList.find(item => item.id === couponId) : null;
        const isEdit = Boolean(cp);
        const paidOrAllCourses = coursesList || [];
        const initType = cp?.discount_type || 'percent';
        const initScope = cp?.scope || 'all';

        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card modal-lg">
                    <div class="modal-header-row">
                        <h3 class="modal-title">${isEdit ? `Chỉnh sửa mã ${escapeHTML(cp.code)}` : 'Tạo mã giảm giá mới'}</h3>
                        <button type="button" class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">${Icons.x(15)}</button>
                    </div>
                    <form id="admin-coupon-form" onsubmit="AdminPanel.saveCouponForm(event, '${couponId || ''}')">
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label" for="cp-code">Mã giảm giá *</label>
                                <input type="text" class="form-input" id="cp-code" required minlength="2" maxlength="40" style="text-transform:uppercase; font-family:var(--font-mono);" value="${escapeHTML(cp?.code || '')}" placeholder="Ví dụ: HNUE20, GIAM5K">
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="cp-desc">Tên chương trình / Ghi chú</label>
                                <input type="text" class="form-input" id="cp-desc" maxlength="160" value="${escapeHTML(cp?.description || '')}" placeholder="Ví dụ: Giảm 20% toàn bộ khóa học">
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <label class="form-label" for="cp-type">Loại giảm giá *</label>
                                <select class="form-input" id="cp-type" onchange="AdminPanel.onCouponTypeChange()">
                                    <option value="percent" ${initType === 'percent' ? 'selected' : ''}>Giảm theo phần trăm (%)</option>
                                    <option value="fixed" ${initType === 'fixed' ? 'selected' : ''}>Giảm số Point cố định</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="cp-value" id="cp-value-label">${initType === 'percent' ? 'Mức giảm (%) *' : 'Số Point giảm *'}</label>
                                <input type="number" class="form-input" id="cp-value" required min="1" max="${initType === 'percent' ? '100' : '10000000'}" value="${cp ? Number(cp.discount_value) : 20}">
                            </div>
                            <div class="form-group ${initType === 'fixed' ? 'hidden' : ''}" id="cp-max-disc-wrap">
                                <label class="form-label" for="cp-max-discount">Giảm tối đa (Point)</label>
                                <input type="number" class="form-input" id="cp-max-discount" min="0" step="500" value="${cp?.max_discount_points ? Number(cp.max_discount_points) : ''}" placeholder="Bỏ trống = không giới hạn">
                            </div>
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label" for="cp-scope">Phạm vi áp dụng *</label>
                                <select class="form-input" id="cp-scope" onchange="AdminPanel.onCouponScopeChange()">
                                    <option value="all" ${initScope === 'all' ? 'selected' : ''}>Toàn bộ khóa học (toàn trang)</option>
                                    <option value="course" ${initScope === 'course' ? 'selected' : ''}>Chỉ 1 khóa học cụ thể</option>
                                </select>
                            </div>
                            <div class="form-group ${initScope === 'all' ? 'hidden' : ''}" id="cp-course-wrap">
                                <label class="form-label" for="cp-course-id">Chọn khóa học *</label>
                                <select class="form-input" id="cp-course-id">
                                    ${paidOrAllCourses.map(c => `
                                        <option value="${c.id}" ${cp?.course_id === c.id ? 'selected' : ''}>${escapeHTML(cleanLabel(c.title))} (${formatPoints(c.price_points)})</option>
                                    `).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <label class="form-label" for="cp-min-price">Giá khóa học tối thiểu (P)</label>
                                <input type="number" class="form-input" id="cp-min-price" min="0" step="1000" value="${cp ? Number(cp.min_price_points || 0) : 0}">
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="cp-max-uses">Tổng lượt dùng tối đa</label>
                                <input type="number" class="form-input" id="cp-max-uses" min="1" value="${cp?.max_uses ? Number(cp.max_uses) : ''}" placeholder="Trống = không giới hạn">
                            </div>
                            <div class="form-group">
                                <label class="form-label" for="cp-per-user">Lượt tối đa / tài khoản</label>
                                <input type="number" class="form-input" id="cp-per-user" min="1" required value="${cp ? Number(cp.per_user_limit || 1) : 1}">
                            </div>
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label" for="cp-expires">Ngày giờ hết hạn (để trống nếu vô thời hạn)</label>
                                <input type="datetime-local" class="form-input" id="cp-expires" value="${formatDatetimeLocalInput(cp?.expires_at)}">
                            </div>
                            <div class="form-group" style="display:flex; align-items:flex-end; padding-bottom:6px;">
                                <label class="check-inline">
                                    <input type="checkbox" id="cp-active" ${!cp || cp.is_active ? 'checked' : ''}>
                                    <span>Kích hoạt mã ngay sau khi lưu</span>
                                </label>
                            </div>
                        </div>

                        <div class="modal-footer-row">
                            <button type="button" class="btn btn-secondary" onclick="AdminPanel.closeDynamicModal()">Hủy</button>
                            <button type="submit" class="btn btn-primary" id="cp-save-btn">${isEdit ? 'Lưu thay đổi' : 'Tạo mã giảm giá'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    function onCouponTypeChange() {
        const type = document.getElementById('cp-type')?.value || 'percent';
        const valInput = document.getElementById('cp-value');
        const valLabel = document.getElementById('cp-value-label');
        const maxWrap = document.getElementById('cp-max-disc-wrap');
        if (valLabel) valLabel.textContent = type === 'percent' ? 'Mức giảm (%) *' : 'Số Point giảm *';
        if (valInput) valInput.max = type === 'percent' ? '100' : '10000000';
        if (maxWrap) maxWrap.classList.toggle('hidden', type !== 'percent');
    }

    function onCouponScopeChange() {
        const scope = document.getElementById('cp-scope')?.value || 'all';
        const courseWrap = document.getElementById('cp-course-wrap');
        if (courseWrap) courseWrap.classList.toggle('hidden', scope !== 'course');
    }

    async function saveCouponForm(e, couponId) {
        e.preventDefault();
        const rawCode = (document.getElementById('cp-code')?.value || '').trim().toUpperCase().replace(/\s+/g, '');
        if (rawCode.length < 2) {
            window.showToast('Mã giảm giá phải có ít nhất 2 ký tự.', 'warning');
            return;
        }
        const discountType = document.getElementById('cp-type')?.value || 'percent';
        const discountValue = parseInt(document.getElementById('cp-value')?.value, 10) || 0;
        if (discountValue <= 0 || (discountType === 'percent' && discountValue > 100)) {
            window.showToast(discountType === 'percent' ? 'Mức giảm % phải từ 1 đến 100.' : 'Số Point giảm phải lớn hơn 0.', 'warning');
            return;
        }

        const scope = document.getElementById('cp-scope')?.value || 'all';
        const courseId = scope === 'course' ? (document.getElementById('cp-course-id')?.value || null) : null;
        if (scope === 'course' && !courseId) {
            window.showToast('Vui lòng chọn khóa học áp dụng.', 'warning');
            return;
        }

        const maxDiscRaw = parseInt(document.getElementById('cp-max-discount')?.value, 10);
        const maxUsesRaw = parseInt(document.getElementById('cp-max-uses')?.value, 10);
        const expiresRaw = document.getElementById('cp-expires')?.value || '';

        const payload = {
            code: rawCode,
            description: (document.getElementById('cp-desc')?.value || '').trim(),
            discount_type: discountType,
            discount_value: discountValue,
            max_discount_points: discountType === 'percent' && maxDiscRaw > 0 ? maxDiscRaw : null,
            scope,
            course_id: courseId,
            min_price_points: Math.max(0, parseInt(document.getElementById('cp-min-price')?.value, 10) || 0),
            max_uses: maxUsesRaw > 0 ? maxUsesRaw : null,
            per_user_limit: Math.max(1, parseInt(document.getElementById('cp-per-user')?.value, 10) || 1),
            expires_at: expiresRaw ? new Date(expiresRaw).toISOString() : null,
            is_active: Boolean(document.getElementById('cp-active')?.checked)
        };

        const btn = document.getElementById('cp-save-btn');
        if (btn) btn.disabled = true;
        try {
            if (couponId) {
                const { error } = await window.sb.from('coupons').update(payload).eq('id', couponId);
                if (error) throw error;
                window.showToast(`Đã cập nhật mã ${rawCode}.`, 'success');
            } else {
                const { error } = await window.sb.from('coupons').insert(payload);
                if (error) throw error;
                window.showToast(`Đã tạo mã giảm giá ${rawCode}.`, 'success');
            }
            closeDynamicModal();
            await loadOverviewData();
            renderSettingsTab();
        } catch (err) {
            window.showToast('Lỗi lưu mã giảm giá: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    async function toggleCouponActive(couponId) {
        const cp = couponsList.find(item => item.id === couponId);
        if (!cp) return;
        const nextActive = !cp.is_active;
        const { error } = await window.sb.from('coupons').update({ is_active: nextActive }).eq('id', couponId);
        if (error) {
            window.showToast('Lỗi cập nhật trạng thái mã: ' + error.message, 'error');
            return;
        }
        cp.is_active = nextActive;
        renderCouponsTableHost();
        window.showToast(`Đã ${nextActive ? 'bật' : 'tắt'} mã ${cp.code}.`, 'info');
    }

    function deleteCoupon(couponId) {
        const cp = couponsList.find(item => item.id === couponId);
        if (!cp) return;
        window.showConfirmModal('Xóa mã giảm giá', `Xóa vĩnh viễn mã "${cp.code}"?`, 'Xóa', async (ok) => {
            if (!ok) return;
            const { error } = await window.sb.from('coupons').delete().eq('id', couponId);
            if (error) {
                window.showToast('Lỗi xóa mã: ' + error.message, 'error');
                return;
            }
            couponsList = couponsList.filter(item => item.id !== couponId);
            renderSettingsTab();
            window.showToast(`Đã xóa mã ${cp.code}.`, 'success');
        });
    }

    async function reloadAll() {
        flushActiveDraft();
        await loadOverviewData();
        renderActiveTab();
        window.showToast('Đã làm mới dữ liệu.', 'info');
    }

    function closeDynamicModal() {
        const m = document.getElementById('admin-dynamic-modal');
        if (m) m.remove();
    }

    window.addEventListener('pagehide', flushActiveDraft);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushActiveDraft();
    });

    window.AdminPanel = {
        renderAdminView,
        flushActiveDraft,
        toggleSidebar,
        switchTab,
        openSchoolCourses,
        activeTabCoursesAndOpen,
        setAdminSchoolSearch,
        openSchoolModal,
        onSchoolCodeInput,
        markSchoolSlugTouched,
        saveSchoolForm,
        deleteSchool,
        toggleInlineAddSchool,
        submitInlineAddSchool,
        setAdminSchoolFilter,
        setAdminCourseSearch,
        openCourseModal,
        autoFillCourseSlug,
        openCloneCourseModal,
        markCloneSlugTouched,
        selectCloneSchool,
        onCloneMetaChange,
        submitCloneCourse,
        handleCoverUpload,
        saveCourseForm,
        deleteCourse,
        openCourseContent,
        backToCoursesList,
        openSectionModal,
        saveSectionForm,
        deleteSection,
        deleteLesson,
        openTheoryEditor,
        onTheoryFieldChange,
        refreshTheoryPreview,
        insertTheoryImage,
        saveTheoryLesson,
        openQuizEditor,
        onQuizMetaChange,
        loadTxtFileToImporter,
        importFromRawText,
        addBlankQuestion,
        updateQField,
        updateQOptionText,
        toggleQOptionCorrect,
        changeQType,
        moveQuestion,
        removeQuestion,
        uploadQuestionImage,
        clearQImage,
        previewAllQuestionsLatex,
        saveQuizLesson,
        discardActiveDraft,
        closeLessonEditor,
        renderUsersTab,
        openPointModal,
        submitPointAdjustment,
        openUserCoursesModal,
        toggleUserCourse,
        setFeedbackStatusFilter,
        setFeedbackCategoryFilter,
        setFeedbackSearch,
        updateFeedbackStatus,
        saveFeedbackNote,
        deleteFeedbackReport,
        jumpToFeedbackLesson,
        setCouponSearch,
        setQuickWelcomePoints,
        updateSettingsPreview,
        saveSiteSettings,
        openCouponModal,
        onCouponTypeChange,
        onCouponScopeChange,
        saveCouponForm,
        toggleCouponActive,
        deleteCoupon,
        copyCouponCode,
        reloadAll,
        closeDynamicModal
    };
})();
