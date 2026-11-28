/* ========================================================
   ADMIN DASHBOARD (nguyenhung99787@gmail.com)
   - CRUD Courses (Price in Points, School, Compressed Cover)
   - CRUD Sections, Theory Articles (Markdown + LaTeX + Images),
     Quizzes (.txt Bulk Import + Visual Editor + Compressed Images)
   - Manage Users: Add/Deduct Points, Grant/Revoke Courses
   - View Point Transactions History
======================================================== */
(function () {
    let activeTab = 'courses'; // 'courses' | 'users' | 'transactions'
    let coursesList = [];
    let selectedCourse = null;
    let courseSections = [];
    let courseLessons = [];
    let usersList = [];
    let enrollmentsMap = {}; // userId -> Set(courseId)
    let transactionsList = [];

    // Editor state
    let editingQuizLesson = null;
    let editingQuestions = [];
    let editingTheoryLesson = null;

    async function renderAdminView() {
        const container = document.getElementById('view-admin');
        if (!container) return;

        if (!window.AppAuth || !window.AppAuth.user) {
            container.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon">🔐</div>
                    <h3>Đăng nhập quyền Quản trị</h3>
                    <p>Vui lòng đăng nhập bằng tài khoản Google Admin (${escapeHTML(window.APP_CONFIG.ADMIN_EMAIL)}).</p>
                    <button class="btn btn-primary" onclick="AppAuth.signInWithGoogle()">Đăng nhập với Google</button>
                </div>
            `;
            return;
        }

        if (!window.AppAuth.isAdmin) {
            container.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon">⛔</div>
                    <h3>Không có quyền truy cập</h3>
                    <p>Tài khoản <strong>${escapeHTML(window.AppAuth.user.email)}</strong> không phải Admin.</p>
                    <a href="#/" class="btn btn-primary">← Về trang chủ</a>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="admin-shell">
                <div class="admin-header-bar">
                    <div>
                        <h1 class="admin-page-title">⚙️ Quản trị hệ thống</h1>
                        <p class="admin-page-sub">Quản lý khóa học, đề thi LaTeX/Ảnh, bài đọc lý thuyết, học viên và điểm thưởng.</p>
                    </div>
                    <a href="#/" class="btn btn-secondary btn-sm">← Xem trang người dùng</a>
                </div>

                <div class="admin-kpi-grid" id="admin-kpi-grid"></div>

                <div class="admin-tabs">
                    <button class="admin-tab ${activeTab === 'courses' ? 'active' : ''}" onclick="AdminPanel.switchTab('courses')">📚 Khóa học & Nội dung</button>
                    <button class="admin-tab ${activeTab === 'users' ? 'active' : ''}" onclick="AdminPanel.switchTab('users')">👥 Học viên & Point</button>
                    <button class="admin-tab ${activeTab === 'transactions' ? 'active' : ''}" onclick="AdminPanel.switchTab('transactions')">💳 Lịch sử Point</button>
                </div>

                <div id="admin-tab-body">
                    <div class="loading-state"><div class="spinner"></div><p>Đang tải dữ liệu quản trị...</p></div>
                </div>
            </div>
        `;

        await loadOverviewData();
        renderKPIs();
        renderActiveTab();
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

    function renderKPIs() {
        const grid = document.getElementById('admin-kpi-grid');
        if (!grid) return;
        const totalLessons = coursesList.reduce((acc, c) => acc + Number(c.quiz_count || 0) + Number(c.theory_count || 0), 0);
        const totalQuestions = coursesList.reduce((acc, c) => acc + Number(c.total_questions || 0), 0);
        const totalPointsInSystem = usersList.reduce((acc, u) => acc + Number(u.points || 0), 0);

        grid.innerHTML = `
            <div class="admin-kpi-card">
                <span class="kpi-label">Khóa học</span>
                <strong class="kpi-value">${coursesList.length}</strong>
                <span class="kpi-sub">${coursesList.filter(c => c.price_points > 0).length} có phí · ${coursesList.filter(c => c.price_points === 0).length} miễn phí</span>
            </div>
            <div class="admin-kpi-card">
                <span class="kpi-label">Học liệu & Câu hỏi</span>
                <strong class="kpi-value">${totalLessons}</strong>
                <span class="kpi-sub">${totalQuestions.toLocaleString('vi-VN')} câu hỏi trắc nghiệm</span>
            </div>
            <div class="admin-kpi-card">
                <span class="kpi-label">Tài khoản học viên</span>
                <strong class="kpi-value">${usersList.length}</strong>
                <span class="kpi-sub">Đăng nhập Google OAuth</span>
            </div>
            <div class="admin-kpi-card">
                <span class="kpi-label">Tổng Point lưu hành</span>
                <strong class="kpi-value">🪙 ${totalPointsInSystem.toLocaleString('vi-VN')}</strong>
                <span class="kpi-sub">${transactionsList.length} giao dịch gần nhất</span>
            </div>
        `;
    }

    function switchTab(tab) {
        activeTab = tab;
        selectedCourse = null;
        editingQuizLesson = null;
        editingTheoryLesson = null;
        document.querySelectorAll('.admin-tab').forEach(btn => btn.classList.remove('active'));
        const idx = tab === 'courses' ? 0 : tab === 'users' ? 1 : 2;
        const btns = document.querySelectorAll('.admin-tab');
        if (btns[idx]) btns[idx].classList.add('active');
        renderActiveTab();
    }

    function renderActiveTab() {
        if (activeTab === 'courses') {
            if (editingQuizLesson) renderQuizEditor();
            else if (editingTheoryLesson) renderTheoryEditor();
            else if (selectedCourse) renderCourseContentManager();
            else renderCoursesTab();
        } else if (activeTab === 'users') {
            renderUsersTab();
        } else {
            renderTransactionsTab();
        }
    }

    /* ========================================================
       TAB 1: COURSES LIST
    ======================================================== */
    function renderCoursesTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Danh sách khóa học (${coursesList.length})</h2>
                <button class="btn btn-primary" onclick="AdminPanel.openCourseModal()">+ Tạo khóa học mới</button>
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
                                        <span class="admin-course-icon" style="background:${escapeHTML(c.accent_color || '#1d4ed8')}18; color:${escapeHTML(c.accent_color || '#1d4ed8')}">${c.cover_image_url ? `<img src="${escapeHTML(c.cover_image_url)}" alt="">` : escapeHTML(c.icon || '📚')}</span>
                                        <div>
                                            <div class="admin-cell-title">${escapeHTML(c.title)}</div>
                                            <div class="admin-cell-sub">/${escapeHTML(c.slug)}</div>
                                        </div>
                                    </div>
                                </td>
                                <td><span class="pill-badge pill-school">${escapeHTML(c.school)}</span></td>
                                <td>
                                    ${c.price_points > 0
                                        ? `<span class="pill-badge pill-paid">🪙 ${c.price_points} P</span>`
                                        : `<span class="pill-badge pill-free">Miễn phí</span>`}
                                </td>
                                <td class="admin-cell-sub">
                                    ${c.section_count} phần · ${c.quiz_count} đề (${c.total_questions} câu) · ${c.theory_count} bài đọc
                                </td>
                                <td>
                                    <span class="status-dot ${c.is_published ? 'published' : 'draft'}">
                                        ${c.is_published ? 'Đang mở' : 'Đang ẩn'}
                                    </span>
                                </td>
                                <td style="text-align:right; white-space:nowrap;">
                                    <button class="btn btn-primary btn-xs" onclick="AdminPanel.openCourseContent('${c.id}')">📂 Nội dung</button>
                                    <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openCourseModal('${c.id}')">✏️ Sửa</button>
                                    <button class="btn btn-danger-outline btn-xs" onclick="AdminPanel.deleteCourse('${c.id}', '${escapeHTML(c.title).replace(/'/g, "\\'")}')">🗑️</button>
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
                        <h3 class="modal-title">${isEdit ? '✏️ Chỉnh sửa khóa học' : '➕ Tạo khóa học mới'}</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">✕</button>
                    </div>
                    <form id="admin-course-form" onsubmit="AdminPanel.saveCourseForm(event, '${courseId || ''}')">
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label class="form-label">Tên khóa học *</label>
                                <input type="text" class="form-input" id="cf-title" required value="${escapeHTML(course?.title || '')}" placeholder="Ví dụ: Thống kê Xã hội học" oninput="${isEdit ? '' : "document.getElementById('cf-slug').value = slugifyVN(this.value)"}">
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
                                <label class="form-label">Giá Point (0 = Miễn phí) *</label>
                                <input type="number" class="form-input" id="cf-price" min="0" required value="${course ? course.price_points : 0}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Thứ tự hiển thị</label>
                                <input type="number" class="form-input" id="cf-sort" value="${course ? course.sort_order : coursesList.length + 1}">
                            </div>
                        </div>

                        <div class="form-grid-3">
                            <div class="form-group">
                                <label class="form-label">Biểu tượng (Emoji)</label>
                                <input type="text" class="form-input" id="cf-icon" value="${escapeHTML(course?.icon || '📘')}" maxlength="8">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Màu chủ đạo</label>
                                <input type="color" class="form-input form-color" id="cf-color" value="${escapeHTML(course?.accent_color || '#2563eb')}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Trạng thái</label>
                                <label class="checkbox-inline" style="margin-top:8px;">
                                    <input type="checkbox" id="cf-published" ${!course || course.is_published ? 'checked' : ''}>
                                    <span>Hiển thị công khai</span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Mô tả khóa học</label>
                            <textarea class="form-textarea" id="cf-desc" rows="3" placeholder="Mô tả ngắn gọn nội dung môn học...">${escapeHTML(course?.description || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Ảnh bìa khóa học (tùy chọn — tự động nén WebP/JPEG)</label>
                            <div class="upload-inline-row">
                                <input type="text" class="form-input" id="cf-cover" value="${escapeHTML(course?.cover_image_url || '')}" placeholder="https://... hoặc chọn ảnh để upload & nén">
                                <label class="btn btn-secondary btn-sm upload-btn-label">
                                    📷 Chọn & nén ảnh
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
        if (statusEl) statusEl.textContent = '⏳ Đang nén và tải ảnh lên...';
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'covers', { maxWidth: 960, maxHeight: 720, quality: 0.8 });
            document.getElementById('cf-cover').value = res.url;
            if (statusEl) statusEl.textContent = `✅ Đã nén & tải lên: ${res.summary}`;
        } catch (err) {
            if (statusEl) statusEl.textContent = '❌ ' + err.message;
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
            sort_order: parseInt(document.getElementById('cf-sort').value, 10) || 0,
            icon: document.getElementById('cf-icon').value.trim() || '📘',
            accent_color: document.getElementById('cf-color').value || '#2563eb',
            is_published: document.getElementById('cf-published').checked,
            description: document.getElementById('cf-desc').value.trim(),
            cover_image_url: document.getElementById('cf-cover').value.trim() || null
        };

        try {
            if (courseId) {
                const { error } = await window.sb.from('courses').update(payload).eq('id', courseId);
                if (error) throw error;
                window.showToast('Đã cập nhật khóa học thành công!', 'success');
            } else {
                const { error } = await window.sb.from('courses').insert(payload);
                if (error) throw error;
                window.showToast('Đã tạo khóa học mới thành công!', 'success');
            }
            closeDynamicModal();
            await loadOverviewData();
            renderKPIs();
            renderCoursesTab();
        } catch (err) {
            window.showToast('Lỗi lưu khóa học: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }

    function deleteCourse(courseId, title) {
        window.showConfirmModal(
            'Xóa khóa học',
            `Bạn có chắc muốn xóa khóa học "${title}" cùng toàn bộ phần, bài đọc và đề thi bên trong? Hành động này không thể hoàn tác.`,
            'Xóa vĩnh viễn',
            async (ok) => {
                if (!ok) return;
                const { error } = await window.sb.from('courses').delete().eq('id', courseId);
                if (error) {
                    window.showToast('Lỗi xóa khóa học: ' + error.message, 'error');
                    return;
                }
                window.showToast('Đã xóa khóa học.', 'success');
                await loadOverviewData();
                renderKPIs();
                renderCoursesTab();
            }
        );
    }

    /* ========================================================
       COURSE CONTENT MANAGER (Sections, Quizzes, Theory)
    ======================================================== */
    async function openCourseContent(courseId) {
        selectedCourse = coursesList.find(c => c.id === courseId);
        if (!selectedCourse) return;
        editingQuizLesson = null;
        editingTheoryLesson = null;
        await loadCourseContentData(courseId);
        renderCourseContentManager();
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
                    <span class="admin-lesson-type ${l.type === 'theory' ? 'is-theory' : 'is-quiz'}">
                        ${l.type === 'theory' ? '📖 Lý thuyết' : `📝 Quiz (${l.question_count} câu)`}
                    </span>
                    <div>
                        <div class="admin-lesson-title">${escapeHTML(l.icon || '')} ${escapeHTML(l.title)}</div>
                        ${l.description ? `<div class="admin-cell-sub">${escapeHTML(l.description)}</div>` : ''}
                    </div>
                </div>
                <div class="admin-lesson-actions">
                    ${l.type === 'theory'
                        ? `<button class="btn btn-primary btn-xs" onclick="AdminPanel.openTheoryEditor('${l.id}')">✏️ Soạn bài</button>`
                        : `<button class="btn btn-primary btn-xs" onclick="AdminPanel.openQuizEditor('${l.id}')">✏️ Câu hỏi & Ảnh</button>`}
                    <button class="btn btn-danger-outline btn-xs" onclick="AdminPanel.deleteLesson('${l.id}', '${escapeHTML(l.title).replace(/'/g, "\\'")}')">🗑️</button>
                </div>
            </div>
        `;

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-secondary btn-sm" onclick="AdminPanel.backToCoursesList()">← Danh sách khóa học</button>
                <div class="admin-sub-title">
                    <h2>${escapeHTML(selectedCourse.icon)} ${escapeHTML(selectedCourse.title)}</h2>
                    <span class="pill-badge pill-school">${escapeHTML(selectedCourse.school)}</span>
                    ${selectedCourse.price_points > 0 ? `<span class="pill-badge pill-paid">🪙 ${selectedCourse.price_points} P</span>` : `<span class="pill-badge pill-free">Miễn phí</span>`}
                </div>
                <div class="admin-sub-actions">
                    <button class="btn btn-secondary btn-sm" onclick="AdminPanel.openSectionModal()">+ Thêm Phần</button>
                    <button class="btn btn-primary btn-sm" onclick="AdminPanel.openTheoryEditor(null)">+ Bài đọc lý thuyết</button>
                    <button class="btn btn-success btn-sm" onclick="AdminPanel.openQuizEditor(null)">+ Đề thi Quiz</button>
                </div>
            </div>

            ${courseSections.length === 0 && ungrouped.length === 0 ? `
                <div class="empty-card">
                    <div class="empty-icon">📂</div>
                    <h3>Khóa học chưa có nội dung</h3>
                    <p>Bắt đầu bằng cách tạo một <strong>Phần / Chương</strong>, sau đó thêm <strong>Bài đọc lý thuyết</strong> hoặc <strong>Đề thi Quiz</strong>.</p>
                </div>
            ` : ''}

            ${courseSections.map(sec => {
                const items = lessonsBySection.get(sec.id) || [];
                return `
                    <div class="admin-section-box">
                        <div class="admin-section-box-head">
                            <div>
                                <strong>${escapeHTML(sec.title)}</strong>
                                <span class="admin-cell-sub" style="margin-left:8px;">(${items.length} mục)</span>
                            </div>
                            <div style="display:flex; gap:6px;">
                                <button class="btn btn-ghost btn-xs" onclick="AdminPanel.openSectionModal('${sec.id}')">✏️ Đổi tên</button>
                                <button class="btn btn-danger-outline btn-xs" onclick="AdminPanel.deleteSection('${sec.id}', '${escapeHTML(sec.title).replace(/'/g, "\\'")}')">🗑️ Xóa phần</button>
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
                    <div class="admin-section-box-head"><strong>📌 Chưa phân nhóm</strong></div>
                    <div class="admin-section-box-body">${ungrouped.map(renderLessonRow).join('')}</div>
                </div>
            ` : ''}
        `;
    }

    function backToCoursesList() {
        selectedCourse = null;
        editingQuizLesson = null;
        editingTheoryLesson = null;
        loadOverviewData().then(() => { renderKPIs(); renderCoursesTab(); });
    }

    function openSectionModal(sectionId = null) {
        const sec = sectionId ? courseSections.find(s => s.id === sectionId) : null;
        const modalHtml = `
            <div class="modal-overlay" id="admin-dynamic-modal">
                <div class="modal-card">
                    <div class="modal-header-row">
                        <h3 class="modal-title">${sec ? '✏️ Đổi tên phần' : '➕ Thêm Phần / Chương mới'}</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">✕</button>
                    </div>
                    <form onsubmit="AdminPanel.saveSectionForm(event, '${sectionId || ''}')">
                        <div class="form-group">
                            <label class="form-label">Tên phần / chương *</label>
                            <input type="text" class="form-input" id="sf-title" required value="${escapeHTML(sec?.title || '')}" placeholder="Ví dụ: 📘 Xác suất cổ điển">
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

        if (res.error) {
            window.showToast('Lỗi lưu phần: ' + res.error.message, 'error');
            return;
        }
        closeDynamicModal();
        window.showToast('Đã lưu phần thành công!', 'success');
        await loadCourseContentData(selectedCourse.id);
        renderCourseContentManager();
    }

    function deleteSection(sectionId, title) {
        window.showConfirmModal('Xóa phần', `Xóa phần "${title}"? Các bài học bên trong sẽ chuyển sang mục "Chưa phân nhóm".`, 'Xóa phần', async (ok) => {
            if (!ok) return;
            const { error } = await window.sb.from('course_sections').delete().eq('id', sectionId);
            if (error) { window.showToast('Lỗi: ' + error.message, 'error'); return; }
            window.showToast('Đã xóa phần.', 'success');
            await loadCourseContentData(selectedCourse.id);
            renderCourseContentManager();
        });
    }

    function deleteLesson(lessonId, title) {
        window.showConfirmModal('Xóa bài học / đề thi', `Bạn có chắc muốn xóa "${title}"?`, 'Xóa vĩnh viễn', async (ok) => {
            if (!ok) return;
            const { error } = await window.sb.from('lessons').delete().eq('id', lessonId);
            if (error) { window.showToast('Lỗi: ' + error.message, 'error'); return; }
            window.showToast('Đã xóa thành công.', 'success');
            await loadCourseContentData(selectedCourse.id);
            renderCourseContentManager();
        });
    }

    /* ========================================================
       THEORY ARTICLE EDITOR (Markdown + LaTeX + Compressed Images)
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
            icon: '📖',
            theory_content: '',
            sort_order: courseLessons.length + 1,
            is_published: true
        };
        renderTheoryEditor();
    }

    function renderTheoryEditor() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !editingTheoryLesson) return;

        const sectionOpts = [
            `<option value="">-- Không thuộc phần nào --</option>`,
            ...courseSections.map(s => `<option value="${s.id}" ${editingTheoryLesson.section_id === s.id ? 'selected' : ''}>${escapeHTML(s.title)}</option>`)
        ].join('');

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-secondary btn-sm" onclick="AdminPanel.closeLessonEditor()">← Quay lại khóa học</button>
                <h2 style="margin:0; font-size:1.15rem;">${editingTheoryLesson.id ? '✏️ Sửa bài đọc lý thuyết' : '📖 Tạo bài đọc lý thuyết mới'}</h2>
                <button class="btn btn-primary btn-sm" onclick="AdminPanel.saveTheoryLesson()">💾 Lưu bài đọc</button>
            </div>

            <div class="admin-editor-card">
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Tiêu đề bài đọc *</label>
                        <input type="text" class="form-input" id="th-title" value="${escapeHTML(editingTheoryLesson.title)}" placeholder="Ví dụ: Tổng hợp công thức Xác suất cổ điển">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thuộc Phần / Chương</label>
                        <select class="form-input" id="th-section">${sectionOpts}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thứ tự & Icon</label>
                        <div style="display:flex; gap:8px;">
                            <input type="text" class="form-input" id="th-icon" value="${escapeHTML(editingTheoryLesson.icon || '📖')}" style="width:72px;">
                            <input type="number" class="form-input" id="th-sort" value="${editingTheoryLesson.sort_order || 1}">
                        </div>
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Mô tả ngắn</label>
                    <input type="text" class="form-input" id="th-desc" value="${escapeHTML(editingTheoryLesson.description || '')}" placeholder="Tóm tắt nội dung bài đọc...">
                </div>

                <div class="editor-toolbar">
                    <div class="editor-toolbar-left">
                        <strong>Nội dung (Hỗ trợ Markdown + LaTeX <code>$...$</code> / <code>$$...$$</code>)</strong>
                    </div>
                    <div class="editor-toolbar-right">
                        <label class="btn btn-secondary btn-xs upload-btn-label">
                            📷 Chèn ảnh (tự nén)
                            <input type="file" accept="image/*" hidden onchange="AdminPanel.insertTheoryImage(this)">
                        </label>
                        <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.refreshTheoryPreview()">👁️ Cập nhật xem trước</button>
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
        window.showToast('⏳ Đang nén và tải ảnh lên...', 'info');
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'theory', { maxWidth: 1280, quality: 0.78 });
            const ta = document.getElementById('th-content');
            const mdImg = `\n![Hình minh họa](${res.url})\n`;
            const start = ta.selectionStart || ta.value.length;
            ta.value = ta.value.slice(0, start) + mdImg + ta.value.slice(start);
            refreshTheoryPreview();
            window.showToast(`✅ Đã chèn ảnh đã nén (${res.summary})`, 'success');
        } catch (err) {
            window.showToast('❌ ' + err.message, 'error');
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
            icon: document.getElementById('th-icon').value.trim() || '📖',
            sort_order: parseInt(document.getElementById('th-sort').value, 10) || 1,
            theory_content: document.getElementById('th-content').value,
            is_published: true
        };

        try {
            const res = editingTheoryLesson.id
                ? await window.sb.from('lessons').update(payload).eq('id', editingTheoryLesson.id)
                : await window.sb.from('lessons').insert(payload);
            if (res.error) throw res.error;
            window.showToast('Đã lưu bài đọc lý thuyết thành công!', 'success');
            closeLessonEditor();
        } catch (err) {
            window.showToast('Lỗi lưu bài đọc: ' + err.message, 'error');
        }
    }

    /* ========================================================
       QUIZ EDITOR (.txt Bulk Import + Visual Question + Image Editor)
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
                icon: '📝',
                sort_order: courseLessons.length + 1,
                is_published: true
            };
            editingQuestions = [];
        }
        renderQuizEditor();
    }

    function renderQuizEditor() {
        const body = document.getElementById('admin-tab-body');
        if (!body || !editingQuizLesson) return;

        const sectionOpts = [
            `<option value="">-- Không thuộc phần nào --</option>`,
            ...courseSections.map(s => `<option value="${s.id}" ${editingQuizLesson.section_id === s.id ? 'selected' : ''}>${escapeHTML(s.title)}</option>`)
        ].join('');

        body.innerHTML = `
            <div class="admin-sub-header">
                <button class="btn btn-secondary btn-sm" onclick="AdminPanel.closeLessonEditor()">← Quay lại khóa học</button>
                <h2 style="margin:0; font-size:1.15rem;">${editingQuizLesson.id ? '✏️ Sửa Đề thi Quiz' : '📝 Tạo Đề thi Quiz mới'}</h2>
                <button class="btn btn-success btn-sm" id="btn-save-quiz" onclick="AdminPanel.saveQuizLesson()">💾 Lưu đề thi (${editingQuestions.length} câu)</button>
            </div>

            <div class="admin-editor-card">
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Tên đề thi *</label>
                        <input type="text" class="form-input" id="qz-title" value="${escapeHTML(editingQuizLesson.title)}" placeholder="Ví dụ: Chương 1: Xác suất cổ điển">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Thuộc Phần / Chương</label>
                        <select class="form-input" id="qz-section">${sectionOpts}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Icon & Thứ tự</label>
                        <div style="display:flex; gap:8px;">
                            <input type="text" class="form-input" id="qz-icon" value="${escapeHTML(editingQuizLesson.icon || '📝')}" style="width:72px;">
                            <input type="number" class="form-input" id="qz-sort" value="${editingQuizLesson.sort_order || 1}">
                        </div>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Mô tả ngắn</label>
                    <input type="text" class="form-input" id="qz-desc" value="${escapeHTML(editingQuizLesson.description || '')}" placeholder="Mô tả ngắn số câu hỏi, nội dung trọng tâm...">
                </div>

                <!-- Quick .txt Importer -->
                <details class="admin-import-box" ${editingQuestions.length === 0 ? 'open' : ''}>
                    <summary>⚡ Nhập nhanh hàng loạt từ file .txt / văn bản (hỗ trợ LaTeX & Đúng/Sai)</summary>
                    <div class="admin-import-inner">
                        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                            <label class="btn btn-secondary btn-sm upload-btn-label">
                                📄 Chọn file .txt
                                <input type="file" accept=".txt" hidden onchange="AdminPanel.loadTxtFileToImporter(this)">
                            </label>
                            <span class="admin-cell-sub">Định dạng: <code>Câu 1: ...</code> · <code>A. ...</code> · <code>*B. Đáp án đúng</code> · <code>Giải thích: ...</code></span>
                        </div>
                        <textarea id="qz-raw-import" class="form-textarea" rows="6" placeholder="Dán văn bản đề thi vào đây..."></textarea>
                        <div style="display:flex; gap:8px; margin-top:10px;">
                            <button type="button" class="btn btn-primary btn-sm" onclick="AdminPanel.importFromRawText('append')">+ Thêm vào cuối danh sách</button>
                            <button type="button" class="btn btn-secondary btn-sm" onclick="AdminPanel.importFromRawText('replace')">🔄 Thay thế toàn bộ danh sách</button>
                        </div>
                    </div>
                </details>

                <div class="admin-toolbar" style="margin-top:20px;">
                    <h3 style="margin:0;">Danh sách câu hỏi (<span id="qz-count-label">${editingQuestions.length}</span> câu)</h3>
                    <div style="display:flex; gap:8px;">
                        <button type="button" class="btn btn-secondary btn-sm" onclick="AdminPanel.previewAllQuestionsLatex()">👁️ Xem trước LaTeX</button>
                        <button type="button" class="btn btn-primary btn-sm" onclick="AdminPanel.addBlankQuestion()">+ Thêm câu hỏi mới</button>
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
            window.showToast(`Đã nạp file ${file.name}. Bấm nút "Thêm" hoặc "Thay thế" để phân tích.`, 'info');
        };
        reader.readAsText(file, 'UTF-8');
        input.value = '';
    }

    function importFromRawText(mode) {
        const raw = document.getElementById('qz-raw-import')?.value || '';
        const parsed = parseQuizText(raw);
        if (!parsed.length) {
            window.showToast('Không tìm thấy câu hỏi nào hợp lệ (cần bắt đầu bằng "Câu 1:").', 'error');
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

        if (mode === 'replace') editingQuestions = mapped;
        else editingQuestions = editingQuestions.concat(mapped);

        renderQuestionsEditorList();
        window.showToast(`Đã phân tích ${mapped.length} câu hỏi thành công!`, 'success');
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
        if (saveBtn) saveBtn.textContent = `💾 Lưu đề thi (${editingQuestions.length} câu)`;
        if (!list) return;

        if (!editingQuestions.length) {
            list.innerHTML = `<div class="admin-empty-inline">Chưa có câu hỏi nào. Hãy nhập từ file <code>.txt</code> ở trên hoặc bấm <strong>+ Thêm câu hỏi mới</strong>.</div>`;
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
                                <input type="text" class="form-input" value="${escapeHTML(opt.text || '')}" placeholder="Nội dung đáp án ${escapeHTML(opt.letter)} (hỗ trợ LaTeX $...$)" oninput="AdminPanel.updateQOptionText(${idx}, ${oIdx}, this.value)">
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
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.moveQuestion(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>↑</button>
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.moveQuestion(${idx}, 1)" ${idx === editingQuestions.length - 1 ? 'disabled' : ''}>↓</button>
                            <button type="button" class="btn btn-danger-outline btn-xs" onclick="AdminPanel.removeQuestion(${idx})">🗑️</button>
                        </div>
                    </div>

                    <div class="form-group">
                        <textarea class="form-textarea" rows="2" placeholder="Nội dung câu hỏi (hỗ trợ LaTeX $...$)..." oninput="AdminPanel.updateQField(${idx}, 'question_text', this.value)">${escapeHTML(q.question_text)}</textarea>
                    </div>

                    <div class="admin-img-bar">
                        <label class="btn btn-secondary btn-xs upload-btn-label">
                            📷 ${q.image_url ? 'Đổi ảnh câu hỏi' : 'Thêm ảnh câu hỏi (tự nén)'}
                            <input type="file" accept="image/*" hidden onchange="AdminPanel.uploadQuestionImage(this, ${idx}, 'image_url')">
                        </label>
                        ${q.image_url ? `
                            <img src="${escapeHTML(q.image_url)}" class="admin-thumb zoomable-img" onclick="openImageLightbox('${escapeHTML(q.image_url)}', 'Ảnh câu ${idx + 1}')">
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.clearQImage(${idx}, 'image_url')">✕ Gỡ ảnh</button>
                        ` : '<span class="admin-cell-sub">Chưa có ảnh minh họa</span>'}
                    </div>

                    ${optionsEditorHtml}

                    <div class="form-group" style="margin-top:10px; margin-bottom:6px;">
                        <label class="form-label">Giải thích (hỗ trợ LaTeX)</label>
                        <textarea class="form-textarea" rows="2" placeholder="Giải thích đáp án..." oninput="AdminPanel.updateQField(${idx}, 'explanation', this.value)">${escapeHTML(q.explanation || '')}</textarea>
                    </div>

                    <div class="admin-img-bar">
                        <label class="btn btn-secondary btn-xs upload-btn-label">
                            📷 ${q.explanation_image_url ? 'Đổi ảnh giải thích' : 'Thêm ảnh giải thích (tự nén)'}
                            <input type="file" accept="image/*" hidden onchange="AdminPanel.uploadQuestionImage(this, ${idx}, 'explanation_image_url')">
                        </label>
                        ${q.explanation_image_url ? `
                            <img src="${escapeHTML(q.explanation_image_url)}" class="admin-thumb zoomable-img" onclick="openImageLightbox('${escapeHTML(q.explanation_image_url)}', 'Ảnh giải thích câu ${idx + 1}')">
                            <button type="button" class="btn btn-ghost btn-xs" onclick="AdminPanel.clearQImage(${idx}, 'explanation_image_url')">✕ Gỡ ảnh</button>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    function updateQField(idx, field, val) {
        if (editingQuestions[idx]) editingQuestions[idx][field] = val;
    }

    function updateQOptionText(idx, oIdx, val) {
        if (editingQuestions[idx]?.options?.[oIdx]) editingQuestions[idx].options[oIdx].text = val;
    }

    function toggleQOptionCorrect(idx, oIdx, checked) {
        const q = editingQuestions[idx];
        if (!q || !q.options) return;
        if (q.question_type === 'truefalse') {
            q.options[oIdx].isDung = checked;
        } else if (q.question_type === 'single') {
            q.options.forEach((o, i) => { o.isCorrect = i === oIdx; });
        } else {
            q.options[oIdx].isCorrect = checked;
        }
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
        window.showToast('⏳ Đang nén và tải ảnh lên...', 'info');
        try {
            const res = await window.ImageCompressor.uploadCompressedImage(file, 'questions', { maxWidth: 1280, quality: 0.78 });
            editingQuestions[idx][field] = res.url;
            renderQuestionsEditorList();
            window.showToast(`✅ Nén & tải ảnh thành công (${res.summary})`, 'success');
        } catch (err) {
            window.showToast('❌ ' + err.message, 'error');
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
                        <h3 class="modal-title">👁️ Xem trước hiển thị LaTeX & Ảnh (${editingQuestions.length} câu)</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">✕</button>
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
            icon: document.getElementById('qz-icon').value.trim() || '📝',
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

            window.showToast(`Đã lưu đề thi "${title}" (${editingQuestions.length} câu)!`, 'success');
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
        renderCourseContentManager();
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
                <h2 class="admin-section-heading">Quản lý Học viên & Point (${filtered.length})</h2>
                <input type="search" class="form-input" style="max-width:320px;" placeholder="🔍 Tìm theo email hoặc tên..." value="${escapeHTML(searchQuery)}" oninput="AdminPanel.renderUsersTab(this.value)">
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
                                        <span class="pill-badge ${u.role === 'admin' ? 'pill-admin' : 'pill-school'}">
                                            ${u.role === 'admin' ? '👑 Admin' : 'Học viên'}
                                        </span>
                                    </td>
                                    <td><strong class="points-amount">🪙 ${Number(u.points || 0).toLocaleString('vi-VN')} P</strong></td>
                                    <td class="admin-cell-sub">${ownedSet.size} khóa học</td>
                                    <td style="text-align:right; white-space:nowrap;">
                                        <button class="btn btn-primary btn-xs" onclick="AdminPanel.openPointModal('${u.id}')">💰 Cộng/Trừ Point</button>
                                        <button class="btn btn-secondary btn-xs" onclick="AdminPanel.openUserCoursesModal('${u.id}')">📚 Gán khóa học</button>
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
                        <h3 class="modal-title">💰 Điều chỉnh Point</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">✕</button>
                    </div>
                    <p class="admin-cell-sub" style="margin-bottom:14px;">
                        Tài khoản: <strong>${escapeHTML(u.email)}</strong> · Số dư hiện tại: <strong>🪙 ${u.points} P</strong>
                    </p>
                    <form onsubmit="AdminPanel.submitPointAdjustment(event, '${u.id}')">
                        <div class="form-group">
                            <label class="form-label">Chọn nhanh số Point</label>
                            <div class="quick-pills">
                                ${[10, 20, 50, 100, 200, 500, -50].map(v => `<button type="button" class="pill-opt" onclick="document.getElementById('pm-amount').value=${v}">${v > 0 ? '+' + v : v} P</button>`).join('')}
                            </div>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Số Point thay đổi (dương = cộng, âm = trừ) *</label>
                            <input type="number" class="form-input" id="pm-amount" required value="50">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Ghi chú / Lý do</label>
                            <input type="text" class="form-input" id="pm-note" placeholder="Ví dụ: Nạp VietQR TPBank">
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
            window.showToast(`Đã cập nhật Point thành công! Số dư mới: ${data.points} P`, 'success');
            await loadOverviewData();
            if (window.AppAuth.user && window.AppAuth.user.id === userId) {
                await window.AppAuth.refreshProfile();
            }
            renderKPIs();
            renderUsersTab();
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
                        <h3 class="modal-title">📚 Quản lý khóa học của học viên</h3>
                        <button class="modal-close-btn" onclick="AdminPanel.closeDynamicModal()">✕</button>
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
                                        <strong>${escapeHTML(c.icon)} ${escapeHTML(c.title)}</strong>
                                        <span class="pill-badge pill-school" style="margin-left:6px;">${escapeHTML(c.school)}</span>
                                        <span class="pill-badge ${c.price_points > 0 ? 'pill-paid' : 'pill-free'}" style="margin-left:4px;">${c.price_points > 0 ? `🪙 ${c.price_points} P` : 'Miễn phí'}</span>
                                    </div>
                                    <button class="btn ${hasAccess ? 'btn-danger-outline' : 'btn-primary'} btn-xs" id="grant-btn-${c.id}" onclick="AdminPanel.toggleUserCourse('${u.id}', '${c.id}', ${hasAccess})">
                                        ${hasAccess ? '✕ Gỡ khỏi khóa' : '+ Thêm vào khóa'}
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
        if (error) {
            window.showToast('Lỗi: ' + error.message, 'error');
            return;
        }
        window.showToast(currentlyHas ? 'Đã gỡ học viên khỏi khóa học.' : 'Đã thêm học viên vào khóa học!', 'success');
        await loadOverviewData();
        closeDynamicModal();
        openUserCoursesModal(userId);
        renderUsersTab();
    }

    /* ========================================================
       TAB 3: POINT TRANSACTIONS LOG
    ======================================================== */
    function renderTransactionsTab() {
        const body = document.getElementById('admin-tab-body');
        if (!body) return;

        body.innerHTML = `
            <div class="admin-toolbar">
                <h2 class="admin-section-heading">Lịch sử giao dịch Point gần đây (${transactionsList.length})</h2>
                <button class="btn btn-secondary btn-sm" onclick="AdminPanel.reloadAll()">🔄 Làm mới</button>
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
                            const typeLabel = tx.type === 'admin_add' ? 'Cộng Point' : tx.type === 'admin_deduct' ? 'Trừ Point' : 'Mua khóa học';
                            return `
                                <tr>
                                    <td class="admin-cell-sub">${dt}</td>
                                    <td>${escapeHTML(tx.profiles?.email || tx.user_id)}</td>
                                    <td><span class="pill-badge ${tx.amount > 0 ? 'pill-free' : 'pill-paid'}">${typeLabel}</span></td>
                                    <td><strong style="color:${tx.amount > 0 ? 'var(--success)' : 'var(--danger)'}">${tx.amount > 0 ? '+' : ''}${tx.amount} P</strong></td>
                                    <td>🪙 ${tx.balance_after} P</td>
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
        renderKPIs();
        renderActiveTab();
    }

    function closeDynamicModal() {
        const m = document.getElementById('admin-dynamic-modal');
        if (m) m.remove();
    }

    window.AdminPanel = {
        renderAdminView,
        switchTab,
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
