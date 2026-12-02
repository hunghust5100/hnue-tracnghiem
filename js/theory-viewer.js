/* ========================================================
   THEORY / READING LESSON VIEWER (Markdown + KaTeX + Images)
   Zero emojis — clean editorial reading layout
======================================================== */
(function () {
    async function renderTheoryView(lessonId) {
        const container = document.getElementById('view-theory');
        if (!container) return;

        container.innerHTML = `
            <div class="loading-state">
                <div class="spinner"></div>
                <p>Đang tải bài đọc lý thuyết...</p>
            </div>
        `;

        try {
            const { data: lesson, error } = await window.sb
                .from('lessons')
                .select('*, courses(id, slug, title, school, price_points)')
                .eq('id', lessonId)
                .maybeSingle();

            if (error) throw error;

            if (!lesson) {
                container.innerHTML = `
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.lock(24)}</div>
                        <h3>Không thể mở bài đọc này</h3>
                        <p>Bài học không tồn tại hoặc thuộc khóa học có phí mà bạn chưa mở khóa.</p>
                        <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                    </div>
                `;
                return;
            }

            const course = lesson.courses;
            window.AppSEO && window.AppSEO.setTheory(lesson, course);
            const { data: outline } = await window.sb.rpc('get_course_outline', { p_course_id: lesson.course_id });
            const items = Array.isArray(outline) ? outline : [];
            const currentIdx = items.findIndex(item => item.id === lesson.id);
            const prevItem = currentIdx > 0 ? items[currentIdx - 1] : null;
            const nextItem = currentIdx >= 0 && currentIdx < items.length - 1 ? items[currentIdx + 1] : null;

            const wordCount = (lesson.theory_content || '').trim().split(/\s+/).filter(Boolean).length;
            const readMins = Math.max(1, Math.ceil(wordCount / 220));
            const renderedBody = renderMarkdownWithMath(lesson.theory_content || '');

            const navBtn = (item, direction) => {
                if (!item) return '<div></div>';
                const targetHash = item.type === 'theory' ? `#/lesson/${item.id}` : `#/quiz/${item.id}`;
                const label = direction === 'prev' ? 'Bài trước' : 'Bài tiếp theo';
                const typeTag = item.type === 'theory' ? 'Lý thuyết' : 'Trắc nghiệm';
                return `
                    <a href="${targetHash}" class="theory-nav-card ${direction}">
                        <span class="theory-nav-dir">${label} · ${typeTag}</span>
                        <span class="theory-nav-title">${escapeHTML(cleanLabel(item.title))}</span>
                    </a>
                `;
            };

            container.innerHTML = `
                <div class="theory-shell">
                    <div class="breadcrumb">
                        <a href="#/">Khóa học</a>
                        <span class="crumb-sep">/</span>
                        ${course ? `<a href="#/course/${escapeHTML(course.slug)}">${escapeHTML(cleanLabel(course.title))}</a><span class="crumb-sep">/</span>` : ''}
                        <span class="crumb-current">${escapeHTML(cleanLabel(lesson.title))}</span>
                    </div>

                    <article class="theory-article">
                        <header class="theory-header">
                            <div class="theory-meta-row">
                                <span class="badge badge-info">Bài đọc lý thuyết</span>
                                ${course ? `<span class="badge badge-neutral">${escapeHTML(course.school)}</span>` : ''}
                                <span class="meta-inline">${Icons.clock(14)} ~${readMins} phút đọc</span>
                                <button type="button" class="q-report-btn theory-report-btn" id="theory-report-top-btn" title="Báo lỗi nội dung bài đọc này">${Icons.flag(12)} <span>Báo lỗi</span></button>
                            </div>
                            <h1 class="theory-title">${escapeHTML(cleanLabel(lesson.title))}</h1>
                            ${lesson.description ? `<p class="theory-lead">${escapeHTML(lesson.description)}</p>` : ''}
                        </header>

                        <div class="theory-prose" id="theory-prose-body">
                            ${renderedBody}
                        </div>
                    </article>

                    <div class="theory-bottom-actions">
                        <a href="${course ? `#/course/${escapeHTML(course.slug)}` : '#/'}" class="btn btn-secondary">
                            ${Icons.arrowLeft(15)} Quay lại mục lục khóa học
                        </a>
                        <button type="button" class="btn btn-secondary theory-bottom-report-btn" id="theory-report-bottom-btn">
                            ${Icons.flag(15)} Báo lỗi bài đọc
                        </button>
                    </div>

                    <div class="theory-nav-grid">
                        ${navBtn(prevItem, 'prev')}
                        ${navBtn(nextItem, 'next')}
                    </div>
                </div>
            `;

            const triggerTheoryReport = () => {
                window.AppUI && window.AppUI.openFeedbackModal({
                    category: 'question_error',
                    modalTitle: 'Báo lỗi bài đọc lý thuyết',
                    courseId: course ? course.id : lesson.course_id,
                    courseTitle: course ? cleanLabel(course.title) : '',
                    lessonId: lesson.id,
                    lessonTitle: cleanLabel(lesson.title),
                    questionRef: 'Bài đọc lý thuyết'
                });
            };
            document.getElementById('theory-report-top-btn')?.addEventListener('click', triggerTheoryReport);
            document.getElementById('theory-report-bottom-btn')?.addEventListener('click', triggerTheoryReport);

            const proseEl = document.getElementById('theory-prose-body');
            if (proseEl) {
                renderMathInElementSafe(proseEl);
                proseEl.querySelectorAll('img').forEach(img => {
                    img.loading = 'lazy';
                    img.classList.add('zoomable-img');
                    img.onclick = () => window.openImageLightbox && window.openImageLightbox(img.src, img.alt || cleanLabel(lesson.title));
                });
            }
        } catch (err) {
            console.error(err);
            container.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.x(22)}</div>
                    <h3>Lỗi tải bài đọc</h3>
                    <p>${escapeHTML(err.message)}</p>
                    <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                </div>
            `;
        }
    }

    window.TheoryViewer = { renderTheoryView };
})();
