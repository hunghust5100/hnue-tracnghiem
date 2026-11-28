/* ========================================================
   DEDICATED SIDEBAR ADMIN PORTAL (nguyenhung99787@gmail.com)
   - Persistent Left Sidebar + Clean SaaS Workspace
   - Zero emojis — minimal monochrome SVG icons
   - Point scale: 1.000 Point = 1.000 VND
======================================================== */
(function () {
    let activeTab = 'overview'; // 'overview' | 'courses' | 'users' | 'transactions'
    let coursesList = [];
    let selectedCourse = null;
    let courseSections = [];
    let courseLessons = [];
    let usersList = [];
    let enrollmentsMap = {};
    let transactionsList = [];

    let editingQuizLesson = null;
    let editingQuestions = [];
    let editingTheoryLesson = null;

    async function renderAdminView() {
        const container = document.getElementById('view-admin');
        if (!container) return;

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
                        <button class="admin-sb-item ${activeTab === 'courses' ? 'active' : ''}" data-tab="courses" onclick="AdminPanel.switchTab('courses')">
                            ${Icons.book(16)} <span>Khóa học &amp; Nội dung</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'users' ? 'active' : ''}" data-tab="users" onclick="AdminPanel.switchTab('users')">
                            ${Icons.users(16)} <span>Học viên &amp; Point</span>
                        </button>
                        <button class="admin-sb-item ${activeTab === 'transactions' ? 'active' : ''}" data-tab="transactions" onclick="AdminPanel.switchTab('transactions')">
                            ${Icons.history(16)} <span>Lịch sử giao dịch</span>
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
                            <span class="badge badge-neutral">1.000 Point = 1.000 VNĐ</span>
                            <button class="btn btn-secondary btn-xs" onclick="AdminPanel.reloadAll()">${Icons.rotateCcw(13)} Làm mới</button>
                        </div>
                    </header>

                    <div class="admin-canvas" id="admin-tab-body">
                        <div class="loading-state"><div class="spinner"></div><p>Đang tải dữ liệu quản trị...</p></div>
                    </div>
                </div>
            </div>
        `;

        await loadOverviewData();
        renderActiveTab();
    }

    function toggleSidebar(open) {
        const sb = document.getElementById('admin-sidebar');
        const bd = document.getElementById('admin-sidebar-backdrop');
        if (!sb) return;
        sb.classList.toggle('open', open);
        if (bd) bd.classList.toggle('hidden', !open);
    }

    async function loadOverviewData() {
        const [cRes, uRes, eRes, tRes] = await Promise.all([
            window.sb.rpc('get_courses_catalog'),
            window.sb.from('profiles').select('*').order('created_at', { ascending: false }),
            window.sb.from('enrollments').select('user_id, course_id, source, created_at'),
            window.sb.from('point_transactions').select('*, profiles:user_id(email, full_name), courses:course_id(title)').order('created_at', { ascending: false }).limit(80)
        ]);

        coursesList = cRes.data || [];
        usersList = uRes.data || [];
        transactionsList = tRes.data || [];

        enrollmentsMap = {};
        (eRes.data || []).forEach(e => {
            if (!enrollmentsMap[e.user_id]) enrollmentsMap[e.user_id] = new Set();
            enrollmentsMap[e.user_id].add(e.course_id);
        });
    }

    function switchTab(tab) {
        activeTab = tab;
        selectedCourse = null;
        editingQuizLesson = null;
        editingTheoryLesson = null;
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

        const totalLessons = coursesList.reduce((acc, c) => acc + Number(c.quiz_count || 0) + Number(c.theory_count || 0), 0);
        const totalQuestions = coursesList.reduce((acc, c) => acc + Number(c.total_questions || 0), 0);
        const totalPoints = usersList.reduce((acc, u) => acc + Number(u.points || 0), 0);

        body.innerHTML = `
            <div class="admin-kpi-grid">
                <div class="admin-kpi-card">
                    <span class="kpi-label">Tổng khóa học</span>
                    <strong class="kpi-value">${coursesList.length}</strong>
                    <span class="kpi-sub">${coursesList.filter(c => c.price_points === 0).length} miễn phí · ${coursesList.filter(c => c.price_points > 0).length} có phí</span>
                </div>
                <div class="admin-kpi-card">
                    <span class="kpi-label">Học liệu &amp; Câu hỏi</span>
                    <strong class="kpi-value">${totalQuestions.toLocaleString('vi-VN')}</strong>
                    <span class="kpi-sub">${totalLessons} bộ đề và bài đọc lý thuyết</span>
                </div>
                <div class="admin-kpi-card">
                    <span class="kpi-label">Học viên đã đăng ký</span>
                    <strong class="kpi-value">${usersList.length}</strong>
                    <span class="kpi-sub">Xác thực qua Google OAuth</span>
                </div>
                <div class="admin-kpi-card">
                    <span class="kpi-label">Tổng Point lưu hành</span>
                    <strong class="kpi-value">${totalPoints.toLocaleString('vi-VN')}</strong>
                    <span class="kpi-sub">Tương đương ${totalPoints.toLocaleString('vi-VN')} VNĐ</span>
                </div>
            </div>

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
                                        <div class="admin-cell-sub">${escapeHTML(c.school)} · ${c.quiz_count} đề (${c.total_questions} câu) · ${c.theory_count} bài đọc</div>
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

    function activeTabCoursesAndOpen(courseId) {
        activeTab = 'courses';
        document.querySelectorAll('.admin-sb-item[data-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === 'courses');
        });
        openCourseContent(courseId);
    }

    /* ========================================================
       TAB 1: COURSES LIST
    ======================================================== */
    function renderCoursesTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        body.innerHTML = `
            <div class="admin-toolbar">
                <div>
                    <h2 class="admin-section-heading">Danh sách khóa học (${coursesList.length})</h2>
                    <p class="admin-cell-sub">Tạo khóa học, thiết lập giá Point (0 = Miễn phí) và quản lý nội dung bài học.</p>
                </div>
                <button class="btn btn-primary btn-sm" onclick="AdminPanel.openCourseModal()">${Icons.plus(15)} Tạo khóa học mới</button>
            </div>

            <div class="admin-table-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>Khóa học</th>
                            <th>Trường</th>
                            <th>Giá (Point)</th>
                            <th>Nội dung</th>
                            <th>Trạng thái</th>
                            <th style="text-align:right;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${coursesList.map(c => `
                            <tr>
                                <td>
                                    <div class="admin-course-cell">
                                        ${c.cover_image_url
                                            ? `<img src="${escapeHTML(c.cover_image_url)}" class="admin-course-thumb" alt="">`
                                            : `<span class="acr-mono" style="background:${escapeHTML(c.accent_color || '#1d4ed8')}14; color:${escapeHTML(c.accent_color || '#1d4ed8')}">${escapeHTML(courseMonogram(c.title, c.slug))}</span>`}
                                        <div>
                                            <div class="admin-cell-title">${escapeHTML(cleanLabel(c.title))}</div>
                                            <div class="admin-cell-sub">/${escapeHTML(c.slug)}</div>
                                        </div>
                                    </div>
                                </td>
                                <td><span class="badge badge-neutral">${escapeHTML(c.school)}</span></td>
                                <td>
                                    ${c.price_points > 0
                                        ? `<div style="display:flex; flex-direction:column; gap:4px; align-items:flex-start;">
                                               <span class="badge badge-warning">${formatPoints(c.price_points)}</span>
                                               ${Number(c.free_trial_limit || 0) > 0 ? `<span class="badge badge-primary">Học thử: ${c.free_trial_limit} lượt</span>` : '<span class="admin-cell-sub">Không học thử</span>'}
                                           </div>`
                                        : `<span class="badge badge-success">Miễn phí</span>`}
                                </td>
                                <td class="admin-cell-sub">
                                    ${c.section_count} phần · ${c.quiz_count} đề (${Number(c.total_questions).toLocaleString('vi-VN')} câu) · ${c.theory_count} bài đọc
                                </td>
                                <td>
                                    <span class="status-dot ${c.is_published ? 'published' : 'draft'}">
                                        ${c.is_published ? 'Công khai' : 'Đang ẩn'}
                                    </span>
                                </td>
                                <td style="text-align:right; white-space:nowrap;">
                                    <button class="btn btn-primary btn-xs" onclick="AdminPanel.openCourseContent('${c.id}')">${Icons.folder(13)} Nội dung</button>
                                    <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openCourseModal('${c.id}')">${Icons.edit(13)} Sửa</button>
                                    <button class="btn btn-danger-outline btn-xs" title="Xóa khóa học" onclick="AdminPanel.deleteCourse('${c.id}', '${escapeHTML(cleanLabel(c.title)).replace(/'/g, "\\'")}')">${Icons.trash(13)}</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function openCourseModal(courseId = null) {
        const course = courseId ? coursesList.find(c => c.id === courseId) : null;
        const isEdit = Boolean(course);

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
                                <input type="text" class="form-input" id="cf-title" required value="${escapeHTML(cleanLabel(course?.title || ''))}" placeholder="Ví dụ: Thống kê Xã hội học" oninput="${isEdit ? '' : "document.getElementById('cf-slug').value = slugifyVN(this.value)"}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Đường dẫn (slug) *</label>
                                <input type="text" class="form-input" id="cf-slug" required value="${escapeHTML(course?.slug || '')}" placeholder="thong-ke-xa-hoi-hoc-hnue">
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <label class="form-label">Trường đại học *</label>
                                <input type="text" class="form-input" id="cf-school" list="schools-datalist" required value="${escapeHTML(course?.school || 'HNUE')}" placeholder="HNUE, HUST...">
                                <datalist id="schools-datalist">
                                    <option value="HNUE"><option value="HUST"><option value="NEU"><option value="VNU"><option value="Khác">
                                </datalist>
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
                            <label class="form-label">Ảnh bìa khóa học (tự động nén WebP/JPEG)</label>
                            <div class="upload-inline-row">
                                <input type="text" class="form-input" id="cf-cover" value="${escapeHTML(course?.cover_image_url || '')}" placeholder="https://... hoặc chọn ảnh từ máy để nén & tải lên">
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

        const renderLessonRow = (l) => `
            <div class="admin-lesson-row">
                <div class="admin-lesson-left">
                    <span class="badge ${l.type === 'theory' ? 'badge-info' : 'badge-neutral'}">
                        ${l.type === 'theory' ? 'Lý thuyết' : `Quiz · ${l.question_count} câu`}
                    </span>
                    <div>
                        <div class="admin-lesson-title">${escapeHTML(cleanLabel(l.title))}</div>
                        ${l.description ? `<div class="admin-cell-sub">${escapeHTML(l.description)}</div>` : ''}
                    </div>
                </div>
                <div class="admin-lesson-actions">
                    ${l.type === 'theory'
                        ? `<button class="btn btn-secondary btn-xs" onclick="AdminPanel.openTheoryEditor('${l.id}')">${Icons.edit(13)} Soạn bài</button>`
                        : `<button class="btn btn-secondary btn-xs" onclick="AdminPanel.openQuizEditor('${l.id}')">${Icons.edit(13)} Câu hỏi &amp; Ảnh</button>`}
                    <button class="btn btn-danger-outline btn-xs" title="Xóa" onclick="AdminPanel.deleteLesson('${l.id}', '${escapeHTML(cleanLabel(l.title)).replace(/'/g, "\\'")}')">${Icons.trash(13)}</button>
                </div>
            </div>
        `;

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
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openSectionModal()">${Icons.plus(14)} Thêm Phần</button>
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openTheoryEditor(null)">${Icons.bookOpen(14)} Thêm Lý thuyết</button>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openQuizEditor(null)">${Icons.plus(14)} Thêm Đề thi Quiz</button>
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
        selectedCourse = null;
        editingQuizLesson = null;
        editingTheoryLesson = null;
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
            window.showToast('Đã xóa thành công.', 'success');
            await loadCourseContentData(selectedCourse.id);
            renderActiveTab();
        });
    }

    /* ========================================================
       THEORY ARTICLE EDITOR
    ======================================================== */
    function openTheoryEditor(lessonId) {
        const existing = lessonId ? courseLessons.find(l => l.id === lessonId) : null;
        editingTheoryLesson = existing ? { ...existing } : {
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
        renderActiveTab();
    }

    function renderTheoryEditor() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !editingTheoryLesson) return;

        const sectionOpts = [
            `<option value="">-- Không thuộc phần nào --</option>`,
            ...courseSections.map(s => `<option value="${s.id}" ${editingTheoryLesson.section_id === s.id ? 'selected' : ''}>${escapeHTML(cleanLabel(s.title))}</option>`)
        ].join('');

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-ghost btn-sm" onclick="AdminPanel.closeLessonEditor()">${Icons.arrowLeft(14)} Quay lại khóa học</button>
                <h2 style="margin:0; font-size:1.05rem;">${editingTheoryLesson.id ? 'Chỉnh sửa bài đọc lý thuyết' : 'Tạo bài đọc lý thuyết mới'}</h2>
                <button class="btn btn-primary btn-sm" onclick="AdminPanel.saveTheoryLesson()">${Icons.check(14)} Lưu bài đọc</button>
            </div>

            <div class="admin-editor-card">
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Tiêu đề bài đọc *</label>
                        <input type="text" class="form-input" id="th-title" value="${escapeHTML(cleanLabel(editingTheoryLesson.title))}" placeholder="Ví dụ: Tổng hợp công thức Xác suất cổ điển">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thuộc Phần / Chương</label>
                        <select class="form-input" id="th-section">${sectionOpts}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thứ tự</label>
                        <input type="number" class="form-input" id="th-sort" value="${editingTheoryLesson.sort_order || 1}">
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Mô tả ngắn</label>
                    <input type="text" class="form-input" id="th-desc" value="${escapeHTML(editingTheoryLesson.description || '')}" placeholder="Tóm tắt nội dung bài đọc...">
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
                    <textarea id="th-content" class="form-textarea theory-code-area" rows="16" placeholder="# Tiêu đề mục&#10;&#10;Công thức xác suất cổ điển:&#10;$$P(A) = \\frac{n(A)}{n(\\Omega)}$$" oninput="AdminPanel.refreshTheoryPreview()">${escapeHTML(editingTheoryLesson.theory_content || '')}</textarea>
                    <div class="theory-preview-pane">
                        <div class="preview-pane-label">Xem trước trực tiếp</div>
                        <div class="theory-prose" id="th-preview-box"></div>
                    </div>
                </div>
            </div>
        `;
        refreshTheoryPreview();
    }

    function refreshTheoryPreview() {
        const ta = document.getElementById('th-content');
        const box = document.getElementById('th-preview-box');
        if (!ta || !box) return;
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
            const res = editingTheoryLesson.id
                ? await window.sb.from('lessons').update(payload).eq('id', editingTheoryLesson.id)
                : await window.sb.from('lessons').insert(payload);
            if (res.error) throw res.error;
            window.showToast('Đã lưu bài đọc lý thuyết.', 'success');
            closeLessonEditor();
        } catch (err) {
            window.showToast('Lỗi lưu bài đọc: ' + err.message, 'error');
        }
    }

    /* ========================================================
       QUIZ EDITOR (.txt Bulk Import + Visual Editor + Images)
    ======================================================== */
    async function openQuizEditor(lessonId) {
        if (lessonId) {
            const existing = courseLessons.find(l => l.id === lessonId);
            editingQuizLesson = { ...existing };
            const { data: qRows } = await window.sb
                .from('questions')
                .select('*')
                .eq('lesson_id', lessonId)
                .order('sort_order', { ascending: true });

            editingQuestions = (qRows || []).map(r => ({
                question_type: r.question_type || 'single',
                question_text: r.question_text || '',
                image_url: r.image_url || '',
                options: Array.isArray(r.options) ? r.options : [],
                fill_answer: r.fill_answer || '',
                explanation: r.explanation || '',
                explanation_image_url: r.explanation_image_url || ''
            }));
        } else {
            editingQuizLesson = {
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
            editingQuestions = [];
        }
        renderActiveTab();
    }

    function renderQuizEditor() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !editingQuizLesson) return;

        const sectionOpts = [
            `<option value="">-- Không thuộc phần nào --</option>`,
            ...courseSections.map(s => `<option value="${s.id}" ${editingQuizLesson.section_id === s.id ? 'selected' : ''}>${escapeHTML(cleanLabel(s.title))}</option>`)
        ].join('');

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-ghost btn-sm" onclick="AdminPanel.closeLessonEditor()">${Icons.arrowLeft(14)} Quay lại khóa học</button>
                <h2 style="margin:0; font-size:1.05rem;">${editingQuizLesson.id ? 'Chỉnh sửa Đề thi Quiz' : 'Tạo Đề thi Quiz mới'}</h2>
                <button class="btn btn-primary btn-sm" id="btn-save-quiz" onclick="AdminPanel.saveQuizLesson()">${Icons.check(14)} Lưu đề thi (${editingQuestions.length} câu)</button>
            </div>

            <div class="admin-editor-card">
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Tên đề thi *</label>
                        <input type="text" class="form-input" id="qz-title" value="${escapeHTML(cleanLabel(editingQuizLesson.title))}" placeholder="Ví dụ: Chương 1: Xác suất cổ điển">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thuộc Phần / Chương</label>
                        <select class="form-input" id="qz-section">${sectionOpts}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thứ tự</label>
                        <input type="number" class="form-input" id="qz-sort" value="${editingQuizLesson.sort_order || 1}">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Mô tả ngắn</label>
                    <input type="text" class="form-input" id="qz-desc" value="${escapeHTML(editingQuizLesson.description || '')}" placeholder="Mô tả số câu hỏi, nội dung trọng tâm...">
                </div>

                <details class="admin-import-box" ${editingQuestions.length === 0 ? 'open' : ''}>
                    <summary>Nhập nhanh hàng loạt từ file .txt hoặc văn bản (hỗ trợ LaTeX &amp; Đúng/Sai)</summary>
                    <div class="admin-import-inner">
                        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                            <label class="btn btn-secondary btn-xs upload-btn-label">
                                ${Icons.upload(13)} Chọn file .txt
                                <input type="file" accept=".txt" hidden onchange="AdminPanel.loadTxtFileToImporter(this)">
                            </label>
                            <span class="admin-cell-sub">Cấu trúc: <code>Câu 1: ...</code> · <code>A. ...</code> · <code>*B. Đáp án đúng</code> · <code>Giải thích: ...</code></span>
                        </div>
                        <textarea id="qz-raw-import" class="form-textarea" rows="6" placeholder="Dán văn bản đề thi vào đây..."></textarea>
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

    function loadTxtFileToImporter(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const ta = document.getElementById('qz-raw-import');
            if (ta) ta.value = e.target.result || '';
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
                        <label class="form-label">Giải thích (hỗ trợ LaTeX)</label>
                        <textarea class="form-textarea" rows="2" placeholder="Giải thích đáp án..." oninput="AdminPanel.updateQField(${idx}, 'explanation', this.value)">${escapeHTML(q.explanation || '')}</textarea>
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

    function updateQField(idx, field, val) { if (editingQuestions[idx]) editingQuestions[idx][field] = val; }
    function updateQOptionText(idx, oIdx, val) { if (editingQuestions[idx]?.options?.[oIdx]) editingQuestions[idx].options[oIdx].text = val; }
    function toggleQOptionCorrect(idx, oIdx, checked) {
        const q = editingQuestions[idx];
        if (!q || !q.options) return;
        if (q.question_type === 'truefalse') q.options[oIdx].isDung = checked;
        else if (q.question_type === 'single') q.options.forEach((o, i) => { o.isCorrect = i === oIdx; });
        else q.options[oIdx].isCorrect = checked;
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
    }
    function moveQuestion(idx, dir) {
        const target = idx + dir;
        if (target < 0 || target >= editingQuestions.length) return;
        [editingQuestions[idx], editingQuestions[target]] = [editingQuestions[target], editingQuestions[idx]];
        renderQuestionsEditorList();
    }
    function removeQuestion(idx) {
        editingQuestions.splice(idx, 1);
        renderQuestionsEditorList();
    }

    async function uploadQuestionImage(input, idx, field) {
        const file = input.files && input.files[0];
        if (!file) return;
        window.showToast('Đang nén và tải ảnh lên...', 'info');
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'questions', { maxWidth: 1280, quality: 0.78 });
            editingQuestions[idx][field] = res.url;
            renderQuestionsEditorList();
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
                                <strong>Câu ${i + 1}:</strong> ${escapeHTML(q.question_text)}
                                ${q.image_url ? `<div><img src="${escapeHTML(q.image_url)}" class="q-media-img" style="max-height:180px;"></div>` : ''}
                                ${q.question_type === 'fill'
                                    ? `<div style="margin-top:4px;"><em>Đáp số:</em> ${escapeHTML(q.fill_answer)}</div>`
                                    : `<ul style="margin:6px 0 6px 20px;">${(q.options || []).map(o => `<li style="${(q.question_type === 'truefalse' ? o.isDung : o.isCorrect) ? 'color:#047857;font-weight:700;' : ''}">${escapeHTML(o.letter)}. ${escapeHTML(o.text)}</li>`).join('')}</ul>`}
                                ${q.explanation ? `<div class="admin-cell-sub"><strong>Giải thích:</strong> ${escapeHTML(q.explanation)}</div>` : ''}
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
            let lessonId = editingQuizLesson.id;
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

            window.showToast(`Đã lưu đề thi "${title}" (${editingQuestions.length} câu).`, 'success');
            closeLessonEditor();
        } catch (err) {
            window.showToast('Lỗi lưu đề thi: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    async function closeLessonEditor() {
        editingQuizLesson = null;
        editingTheoryLesson = null;
        editingQuestions = [];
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
                <div>
                    <h2 class="admin-section-heading">Học viên &amp; Point (${filtered.length})</h2>
                    <p class="admin-cell-sub">Cộng/trừ Point (1.000 Point = 1.000 VNĐ) hoặc cấp quyền khóa học trực tiếp.</p>
                </div>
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
                        ${filtered.length === 0 ? `<tr><td colspan="5" style="text-align:center; padding:28px; color:var(--text-muted);">Chưa có tài khoản học viên nào đăng nhập.</td></tr>` : filtered.map(u => {
                            const ownedSet = enrollmentsMap[u.id] || new Set();
                            return `
                                <tr>
                                    <td>
                                        <div class="admin-user-cell">
                                            ${u.avatar_url
                                                ? `<img src="${escapeHTML(u.avatar_url)}" class="user-avatar-sm" alt="">`
                                                : `<div class="user-avatar-fallback">${escapeHTML((u.full_name || u.email || 'U')[0].toUpperCase())}</div>`}
                                            <div>
                                                <div class="admin-cell-title">${escapeHTML(u.full_name || 'Chưa đặt tên')}</div>
                                                <div class="admin-cell-sub">${escapeHTML(u.email)}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span class="badge ${u.role === 'admin' ? 'badge-primary' : 'badge-neutral'}">
                                            ${u.role === 'admin' ? 'Admin' : 'Học viên'}
                                        </span>
                                    </td>
                                    <td><strong class="points-amount">${formatPoints(u.points)}</strong></td>
                                    <td class="admin-cell-sub">${ownedSet.size} khóa học</td>
                                    <td style="text-align:right; white-space:nowrap;">
                                        <button class="btn btn-primary btn-xs" onclick="AdminPanel.openPointModal('${u.id}')">${Icons.wallet(13)} Nạp / Trừ Point</button>
                                        <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openUserCoursesModal('${u.id}')">${Icons.book(13)} Gán khóa học</button>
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
                <div>
                    <h2 class="admin-section-heading">Lịch sử giao dịch Point (${transactionsList.length})</h2>
                    <p class="admin-cell-sub">Theo dõi toàn bộ giao dịch nạp Point, trừ Point và mở khóa khóa học.</p>
                </div>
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
                        ${transactionsList.length === 0 ? `<tr><td colspan="6" style="text-align:center; padding:28px; color:var(--text-muted);">Chưa có giao dịch Point nào.</td></tr>` : transactionsList.map(tx => {
                            const dt = new Date(tx.created_at).toLocaleString('vi-VN');
                            const typeLabel = tx.type === 'admin_add' ? 'Nạp Point' : tx.type === 'admin_deduct' ? 'Trừ Point' : 'Mua khóa học';
                            return `
                                <tr>
                                    <td class="admin-cell-sub">${dt}</td>
                                    <td>${escapeHTML(tx.profiles?.email || tx.user_id)}</td>
                                    <td><span class="badge ${tx.amount > 0 ? 'badge-success' : 'badge-warning'}">${typeLabel}</span></td>
                                    <td><strong style="color:${tx.amount > 0 ? 'var(--success)' : 'var(--danger)'}; font-variant-numeric:tabular-nums;">${tx.amount > 0 ? '+' : ''}${Number(tx.amount).toLocaleString('vi-VN')} P</strong></td>
                                    <td style="font-variant-numeric:tabular-nums;">${formatPoints(tx.balance_after)}</td>
                                    <td class="admin-cell-sub">${escapeHTML(tx.note || tx.courses?.title || '')}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    async function reloadAll() {
        await loadOverviewData();
        renderActiveTab();
        window.showToast('Đã làm mới dữ liệu.', 'info');
    }

    function closeDynamicModal() {
        const m = document.getElementById('admin-dynamic-modal');
        if (m) m.remove();
    }

    window.AdminPanel = {
        renderAdminView,
        toggleSidebar,
        switchTab,
        activeTabCoursesAndOpen,
        openCourseModal,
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
        refreshTheoryPreview,
        insertTheoryImage,
        saveTheoryLesson,
        openQuizEditor,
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
        closeLessonEditor,
        renderUsersTab,
        openPointModal,
        submitPointAdjustment,
        openUserCoursesModal,
        toggleUserCourse,
        reloadAll,
        closeDynamicModal
    };
})();
