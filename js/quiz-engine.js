/* ========================================================
   QUIZ ENGINE — LaTeX (KaTeX), Compressed Images, 4 Question Types,
   Instant/Submit Modes, Mock Exams, Cloud & Local Wrong Bank
   Zero emojis — clean crisp monochrome icons
======================================================== */
(function () {
    const LOCAL_HISTORY_KEY = 'hnue_v3_history';
    const LOCAL_WRONG_KEY = 'hnue_v3_wrong_bank';
    const PROGRESS_PREFIX = 'lcmd_quiz_prog_v1_';
    const PROGRESS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

    let currentQuestions = [];
    let currentQuizMode = 'instant';
    let isQuizSubmitted = false;
    let currentCourse = null;
    let currentLessonId = null;
    let currentSessionKind = 'lesson'; // 'lesson' | 'mock' | 'retake'
    let currentQuizTitle = 'Bài trắc nghiệm';
    let currentTimeLimitMins = 0;

    let timerInterval = null;
    let totalSecondsLeft = 0;

    function getUserScopeKey() {
        return (window.AppAuth && window.AppAuth.user && window.AppAuth.user.id) ? window.AppAuth.user.id : 'guest';
    }

    function getLessonProgressKey(lessonId) {
        return `${PROGRESS_PREFIX}${getUserScopeKey()}_lesson_${lessonId}`;
    }

    function getSessionProgressKey(kind, courseSlug) {
        return `${PROGRESS_PREFIX}${getUserScopeKey()}_${kind}_${courseSlug}`;
    }

    function isQuestionAnswered(q) {
        if (!q) return false;
        if (q.isGraded) return true;
        if (q.type === 'truefalse') return Object.keys(q.userTFAnswers || {}).length > 0;
        if (q.type === 'fill') return Boolean(q.userAnswers && q.userAnswers[0] && String(q.userAnswers[0]).trim());
        return Boolean(q.userAnswers && q.userAnswers.length > 0);
    }

    function countAnsweredQuestions(questions = currentQuestions) {
        let count = 0;
        (questions || []).forEach(q => { if (isQuestionAnswered(q)) count++; });
        return count;
    }

    function readProgressItem(key) {
        if (!key) return null;
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return null;
            if (parsed.savedAt && (Date.now() - parsed.savedAt > PROGRESS_TTL_MS)) {
                localStorage.removeItem(key);
                return null;
            }
            return parsed;
        } catch {
            return null;
        }
    }

    function writeProgressItem(key, data) {
        if (!key) return;
        try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
    }

    function removeProgressItem(key) {
        if (!key) return;
        try { localStorage.removeItem(key); } catch {}
    }

    function getActiveProgressKey() {
        if (currentSessionKind === 'lesson' && currentLessonId) {
            return getLessonProgressKey(currentLessonId);
        }
        if ((currentSessionKind === 'mock' || currentSessionKind === 'retake') && currentCourse && currentCourse.slug) {
            return getSessionProgressKey(currentSessionKind, currentCourse.slug);
        }
        return null;
    }

    function saveCurrentProgress() {
        if (isQuizSubmitted || !currentQuestions.length) return;
        const key = getActiveProgressKey();
        if (!key) return;

        const answeredCount = countAnsweredQuestions(currentQuestions);

        if (currentSessionKind === 'lesson') {
            if (answeredCount === 0) {
                removeProgressItem(key);
                return;
            }
            const answers = {};
            currentQuestions.forEach(q => {
                if (!isQuestionAnswered(q)) return;
                const qKey = q.dbId || q.id;
                answers[qKey] = {
                    userAnswers: Array.isArray(q.userAnswers) ? q.userAnswers : [],
                    userTFAnswers: q.userTFAnswers && typeof q.userTFAnswers === 'object' ? q.userTFAnswers : {},
                    isGraded: Boolean(q.isGraded),
                    isCorrect: Boolean(q.isCorrect),
                    pointsEarned: typeof q.pointsEarned === 'number' ? q.pointsEarned : 0,
                    tfCorrectCount: typeof q.tfCorrectCount === 'number' ? q.tfCorrectCount : 0
                };
            });
            writeProgressItem(key, {
                kind: 'lesson',
                lessonId: currentLessonId,
                courseId: currentCourse ? currentCourse.id : null,
                courseSlug: currentCourse ? currentCourse.slug : '',
                title: currentQuizTitle,
                mode: currentQuizMode,
                answeredCount,
                totalCount: currentQuestions.length,
                savedAt: Date.now(),
                answers
            });
        } else {
            writeProgressItem(key, {
                kind: currentSessionKind,
                course: currentCourse,
                title: currentQuizTitle,
                mode: currentQuizMode,
                timeLimitMins: currentTimeLimitMins,
                totalSecondsLeft,
                answeredCount,
                totalCount: currentQuestions.length,
                savedAt: Date.now(),
                questions: currentQuestions
            });
        }
    }

    function clearCurrentProgress() {
        removeProgressItem(getActiveProgressKey());
    }

    function getLessonProgressSummary(lessonId) {
        if (!lessonId) return null;
        const saved = readProgressItem(getLessonProgressKey(lessonId));
        if (!saved || !saved.answeredCount) return null;
        return {
            answeredCount: Number(saved.answeredCount || 0),
            totalCount: Number(saved.totalCount || 0),
            mode: saved.mode || 'instant',
            savedAt: saved.savedAt || 0
        };
    }

    function getCourseSavedSessions(courseSlug) {
        if (!courseSlug) return [];
        const list = [];
        ['mock', 'retake'].forEach(kind => {
            const saved = readProgressItem(getSessionProgressKey(kind, courseSlug));
            if (saved && Array.isArray(saved.questions) && saved.questions.length > 0) {
                list.push({
                    kind,
                    title: saved.title || (kind === 'mock' ? 'Thi thử ngẫu nhiên' : 'Ôn lại câu làm sai'),
                    answeredCount: Number(saved.answeredCount || 0),
                    totalCount: Number(saved.totalCount || saved.questions.length),
                    timeLimitMins: Number(saved.timeLimitMins || 0),
                    totalSecondsLeft: Number(saved.totalSecondsLeft || 0),
                    mode: saved.mode || 'instant',
                    savedAt: saved.savedAt || 0
                });
            }
        });
        return list.sort((a, b) => b.savedAt - a.savedAt);
    }

    function clearSavedSession(kind, courseSlug) {
        if (!kind || !courseSlug) return;
        removeProgressItem(getSessionProgressKey(kind, courseSlug));
    }

    function isQuizViewVisible() {
        const v = document.getElementById('view-quiz');
        return Boolean(v && !v.classList.contains('hidden'));
    }

    function hasActiveQuiz() {
        return isQuizViewVisible() && !isQuizSubmitted && currentQuestions.length > 0;
    }

    function getLocalHistory() {
        try { return JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]'); } catch { return []; }
    }
    function setLocalHistory(list) {
        try { localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(list.slice(0, 60))); } catch {}
    }
    function getLocalWrongBank() {
        try { return JSON.parse(localStorage.getItem(LOCAL_WRONG_KEY) || '{}'); } catch { return {}; }
    }
    function setLocalWrongBank(map) {
        try { localStorage.setItem(LOCAL_WRONG_KEY, JSON.stringify(map)); } catch {}
    }

    async function getCourseWrongBank(courseId) {
        if (!courseId) return [];
        const localMap = getLocalWrongBank();
        const localItems = Array.isArray(localMap[courseId]) ? localMap[courseId] : [];

        if (window.AppAuth && window.AppAuth.user && window.sb) {
            try {
                const { data, error } = await window.sb
                    .from('quiz_attempts')
                    .select('wrong_questions, created_at')
                    .eq('user_id', window.AppAuth.user.id)
                    .eq('course_id', courseId)
                    .order('created_at', { ascending: false })
                    .limit(15);
                if (!error && Array.isArray(data) && data.length > 0) {
                    const merged = [];
                    const seen = new Set();
                    for (const row of data) {
                        for (const q of (row.wrong_questions || [])) {
                            const key = normalizeString(q.question);
                            if (key && !seen.has(key)) {
                                seen.add(key);
                                merged.push(q);
                            }
                        }
                    }
                    for (const q of localItems) {
                        const key = normalizeString(q.question);
                        if (key && !seen.has(key)) {
                            seen.add(key);
                            merged.push(q);
                        }
                    }
                    return merged;
                }
            } catch (e) {
                console.warn('Cloud wrong bank fallback to local:', e);
            }
        }
        return localItems;
    }

    async function getCourseHistory(courseId) {
        if (!courseId) return [];
        if (window.AppAuth && window.AppAuth.user && window.sb) {
            try {
                const { data, error } = await window.sb
                    .from('quiz_attempts')
                    .select('id, title, score_10, correct_count, total_count, created_at')
                    .eq('user_id', window.AppAuth.user.id)
                    .eq('course_id', courseId)
                    .order('created_at', { ascending: false })
                    .limit(10);
                if (!error && Array.isArray(data)) {
                    return data.map(r => ({
                        title: r.title,
                        score10: Number(r.score_10),
                        correctCount: r.correct_count,
                        totalCount: r.total_count,
                        createdAt: r.created_at
                    }));
                }
            } catch (e) {
                console.warn('Cloud history fallback:', e);
            }
        }
        return getLocalHistory().filter(h => h.courseId === courseId);
    }

    async function clearCourseWrongBank(courseId) {
        const localMap = getLocalWrongBank();
        delete localMap[courseId];
        setLocalWrongBank(localMap);
        if (window.AppAuth && window.AppAuth.user && window.sb) {
            try {
                await window.sb
                    .from('quiz_attempts')
                    .update({ wrong_questions: [] })
                    .eq('user_id', window.AppAuth.user.id)
                    .eq('course_id', courseId);
            } catch (e) { console.warn(e); }
        }
    }

    async function saveAttemptAndWrongBank(scoreRes, fullCorrectCount, totalCount) {
        const courseId = currentCourse ? currentCourse.id : 'custom';
        const wrongList = currentQuestions
            .filter(q => !q.isCorrect)
            .map(q => ({
                type: q.type,
                question: q.question,
                image_url: q.image_url || null,
                options: q.options,
                correctAnswers: q.correctAnswers,
                fillAnswer: q.fillAnswer,
                explanation: q.explanation,
                explanation_image_url: q.explanation_image_url || null
            }));

        const correctKeys = new Set(
            currentQuestions.filter(q => q.isCorrect).map(q => normalizeString(q.question))
        );

        const localMap = getLocalWrongBank();
        let bank = Array.isArray(localMap[courseId]) ? localMap[courseId] : [];
        bank = bank.filter(item => !correctKeys.has(normalizeString(item.question)));
        wrongList.forEach(wq => {
            const key = normalizeString(wq.question);
            const idx = bank.findIndex(item => normalizeString(item.question) === key);
            if (idx === -1) bank.push(wq);
            else bank[idx] = wq;
        });
        localMap[courseId] = bank.slice(0, 120);
        setLocalWrongBank(localMap);

        const hist = getLocalHistory();
        hist.unshift({
            courseId,
            title: currentQuizTitle,
            score10: scoreRes.score10,
            correctCount: fullCorrectCount,
            totalCount,
            createdAt: new Date().toISOString()
        });
        setLocalHistory(hist);

        if (window.AppAuth && window.AppAuth.user && window.sb && currentCourse && currentCourse.id) {
            try {
                await window.sb.from('quiz_attempts').insert({
                    user_id: window.AppAuth.user.id,
                    course_id: currentCourse.id,
                    lesson_id: currentLessonId || null,
                    title: currentQuizTitle,
                    score_10: scoreRes.score10,
                    correct_count: fullCorrectCount,
                    total_count: totalCount,
                    wrong_questions: wrongList
                });
            } catch (e) {
                console.warn('Could not save quiz attempt to cloud:', e);
            }
        }
    }

    function stopTimer() {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }

    function updateTimerDisplay() {
        const display = document.getElementById('quiz-timer-display');
        if (!display) return;
        const mins = Math.floor(Math.max(0, totalSecondsLeft) / 60);
        const secs = Math.max(0, totalSecondsLeft) % 60;
        display.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    function startTimerFromSeconds(seconds) {
        stopTimer();
        const badge = document.getElementById('quiz-timer-badge');
        const secs = Math.max(0, Math.floor(Number(seconds) || 0));
        if (secs <= 0) {
            if (badge) badge.classList.add('hidden');
            totalSecondsLeft = 0;
            return;
        }
        totalSecondsLeft = secs;
        if (badge) {
            badge.classList.remove('hidden');
            badge.classList.toggle('warning-timer', totalSecondsLeft <= 120);
        }
        updateTimerDisplay();
        timerInterval = setInterval(() => {
            totalSecondsLeft--;
            if (totalSecondsLeft <= 120 && badge) badge.classList.add('warning-timer');
            if (totalSecondsLeft <= 0) {
                stopTimer();
                window.showToast && window.showToast('Đã hết thời gian làm bài. Hệ thống tự động nộp bài.', 'warning');
                executeSubmitQuiz();
            } else if (totalSecondsLeft % 5 === 0) {
                saveCurrentProgress();
            }
            updateTimerDisplay();
        }, 1000);
    }

    function startTimer(minutes) {
        if (!minutes || minutes <= 0) {
            stopTimer();
            const badge = document.getElementById('quiz-timer-badge');
            if (badge) badge.classList.add('hidden');
            totalSecondsLeft = 0;
            return;
        }
        startTimerFromSeconds(minutes * 60);
    }

    function cleanup() {
        saveCurrentProgress();
        stopTimer();
        setMobileNavVisibility(false);
        const floatingBar = document.getElementById('mobile-floating-bar');
        if (floatingBar) floatingBar.classList.add('hidden');
    }

    async function loadAndStartLessonQuiz(lessonId, mode = null) {
        const view = document.getElementById('view-quiz');
        if (!view) return;
        cleanup();

        view.innerHTML = `
            <div class="loading-state">
                <div class="spinner"></div>
                <p>Đang tải bộ câu hỏi...</p>
            </div>
        `;

        try {
            const { data: lesson, error: lessonErr } = await window.sb
                .from('lessons')
                .select('id, course_id, title, description, type, courses(id, slug, title, school, price_points)')
                .eq('id', lessonId)
                .maybeSingle();

            if (lessonErr) throw lessonErr;
            if (!lesson) {
                view.innerHTML = `
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.lock(24)}</div>
                        <h3>Không thể truy cập đề thi này</h3>
                        <p>Đề thi không tồn tại hoặc thuộc khóa học có phí chưa được mở khóa.</p>
                        <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                    </div>
                `;
                return;
            }

            const { data: qRows, error: qErr } = await window.sb
                .from('questions')
                .select('*')
                .eq('lesson_id', lessonId)
                .order('sort_order', { ascending: true });

            if (qErr) throw qErr;

            if (!qRows || qRows.length === 0) {
                view.innerHTML = `
                    <div class="empty-card">
                        <div class="empty-icon-box">${Icons.fileText(24)}</div>
                        <h3>Đề thi chưa có câu hỏi</h3>
                        <p>Quản trị viên chưa cập nhật câu hỏi cho bộ đề này.</p>
                        <a class="btn btn-primary" href="${lesson.courses ? `#/course/${escapeHTML(lesson.courses.slug)}` : '#/'}">${Icons.arrowLeft(15)} Quay lại khóa học</a>
                    </div>
                `;
                return;
            }

            const saved = readProgressItem(getLessonProgressKey(lesson.id));
            const resolvedMode = mode || (saved && saved.mode) || 'instant';

            currentCourse = lesson.courses || null;
            currentLessonId = lesson.id;
            currentSessionKind = 'lesson';
            currentQuizTitle = cleanLabel(lesson.title);
            currentQuizMode = resolvedMode;
            currentTimeLimitMins = 0;
            isQuizSubmitted = false;
            currentQuestions = qRows.map((row, idx) => dbQuestionToRuntime(row, idx));

            let restoredCount = 0;
            if (saved && saved.answers && typeof saved.answers === 'object') {
                currentQuestions.forEach(q => {
                    const savedQ = saved.answers[q.dbId] || saved.answers[q.id];
                    if (!savedQ) return;
                    q.userAnswers = Array.isArray(savedQ.userAnswers) ? savedQ.userAnswers : [];
                    q.userTFAnswers = savedQ.userTFAnswers && typeof savedQ.userTFAnswers === 'object' ? savedQ.userTFAnswers : {};
                    if (savedQ.isGraded) {
                        q.isGraded = true;
                        q.isCorrect = Boolean(savedQ.isCorrect);
                        q.pointsEarned = typeof savedQ.pointsEarned === 'number' ? savedQ.pointsEarned : 0;
                        q.tfCorrectCount = typeof savedQ.tfCorrectCount === 'number' ? savedQ.tfCorrectCount : 0;
                    }
                    if (isQuestionAnswered(q)) restoredCount++;
                });
            }

            renderQuizShell();
            if (restoredCount > 0) {
                window.showToast && window.showToast(`Đã khôi phục tiến độ bài làm (${restoredCount}/${currentQuestions.length} câu).`, 'info');
            }
        } catch (err) {
            console.error(err);
            view.innerHTML = `
                <div class="empty-card">
                    <div class="empty-icon-box">${Icons.x(22)}</div>
                    <h3>Lỗi tải đề thi</h3>
                    <p>${escapeHTML(err.message)}</p>
                    <a href="#/" class="btn btn-primary">${Icons.arrowLeft(15)} Về trang chủ</a>
                </div>
            `;
        }
    }

    async function startMockExam({ course, sectionId = null, sectionTitle = null, count = 20, timeMins = 15, mode = 'instant' }) {
        const view = document.getElementById('view-quiz');
        if (!view || !course) return;
        cleanup();

        window.AppRouter && window.AppRouter.showViewOnly('quiz');
        view.innerHTML = `
            <div class="loading-state">
                <div class="spinner"></div>
                <p>Đang tổng hợp và trộn câu hỏi thi thử...</p>
            </div>
        `;

        try {
            let lessonQuery = window.sb
                .from('lessons')
                .select('id')
                .eq('course_id', course.id)
                .eq('type', 'quiz')
                .eq('is_published', true);
            if (sectionId) lessonQuery = lessonQuery.eq('section_id', sectionId);

            const { data: lessonRows, error: lErr } = await lessonQuery;
            if (lErr) throw lErr;
            const lessonIds = (lessonRows || []).map(l => l.id);

            if (lessonIds.length === 0) {
                window.showToast('Không có bộ đề trắc nghiệm nào trong phạm vi này.', 'warning');
                window.location.hash = `#/course/${course.slug}`;
                return;
            }

            let allRows = [];
            const CHUNK = 12;
            for (let i = 0; i < lessonIds.length; i += CHUNK) {
                const subIds = lessonIds.slice(i, i + CHUNK);
                const { data: qBatch, error: qErr } = await window.sb
                    .from('questions')
                    .select('*')
                    .in('lesson_id', subIds)
                    .limit(1000);
                if (qErr) throw qErr;
                if (qBatch) allRows = allRows.concat(qBatch);
            }

            const mcPool = [];
            const tfPool = [];
            const seen = new Set();

            allRows.forEach((row, idx) => {
                const q = dbQuestionToRuntime(row, idx);
                const optSig = (q.options || []).map(o => normalizeString(o.text)).sort().join('|');
                const dedupKey = `${q.type}|${normalizeString(q.question)}|${optSig}`;
                if (seen.has(dedupKey)) return;
                seen.add(dedupKey);
                if (q.type === 'truefalse') tfPool.push(q);
                else mcPool.push(q);
            });

            if (mcPool.length === 0 && tfPool.length === 0) {
                window.showToast('Chưa có câu hỏi nào để tạo đề thi thử.', 'warning');
                window.location.hash = `#/course/${course.slug}`;
                return;
            }

            const shuffle = (arr) => {
                for (let i = arr.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [arr[i], arr[j]] = [arr[j], arr[i]];
                }
            };
            shuffle(mcPool);
            shuffle(tfPool);

            let selected = [];
            if (count === 34 && tfPool.length > 0) {
                selected = mcPool.slice(0, Math.min(30, mcPool.length)).concat(tfPool.slice(0, Math.min(4, tfPool.length)));
            } else {
                const combined = mcPool.concat(tfPool);
                shuffle(combined);
                const limit = count === 'all' ? combined.length : Math.min(Number(count) || 20, combined.length);
                selected = combined.slice(0, limit);
            }

            selected.forEach((q, idx) => { q.id = String(idx + 1); });

            currentCourse = course;
            currentLessonId = null;
            currentSessionKind = 'mock';
            const scopeLabel = sectionTitle ? ` (${cleanLabel(sectionTitle)})` : '';
            currentQuizTitle = `Thi thử ngẫu nhiên${scopeLabel} · ${selected.length} câu`;
            currentQuizMode = mode;
            currentTimeLimitMins = Number(timeMins) || 0;
            totalSecondsLeft = currentTimeLimitMins > 0 ? currentTimeLimitMins * 60 : 0;
            isQuizSubmitted = false;
            currentQuestions = selected;

            if (course.slug) {
                const targetHash = `#/quiz/mock/${encodeURIComponent(course.slug)}`;
                if (window.location.hash !== targetHash) {
                    window.history.pushState(null, '', targetHash);
                }
            }

            renderQuizShell();
            if (currentTimeLimitMins > 0) startTimer(currentTimeLimitMins);
            saveCurrentProgress();
        } catch (err) {
            console.error(err);
            window.showToast('Lỗi tạo đề thi thử: ' + err.message, 'error');
            window.location.hash = `#/course/${course.slug}`;
        }
    }

    async function startRetakeWrong(course, mode = 'submit') {
        if (!course) return;
        const bank = await getCourseWrongBank(course.id);
        if (!bank || bank.length === 0) {
            window.showToast('Kho câu hỏi sai của khóa học này đang trống.', 'info');
            return;
        }
        cleanup();
        window.AppRouter && window.AppRouter.showViewOnly('quiz');

        currentCourse = course;
        currentLessonId = null;
        currentSessionKind = 'retake';
        currentQuizTitle = `Ôn lại câu làm sai (${bank.length} câu)`;
        currentQuizMode = mode;
        currentTimeLimitMins = 0;
        totalSecondsLeft = 0;
        isQuizSubmitted = false;
        currentQuestions = JSON.parse(JSON.stringify(bank)).map((q, idx) => ({
            ...q,
            id: String(idx + 1),
            userAnswers: [],
            userTFAnswers: {},
            isGraded: false,
            isCorrect: false
        }));

        if (course.slug) {
            const targetHash = `#/quiz/retake/${encodeURIComponent(course.slug)}`;
            if (window.location.hash !== targetHash) {
                window.history.pushState(null, '', targetHash);
            }
        }

        renderQuizShell();
        saveCurrentProgress();
    }

    function resumeSavedSession(kind, courseSlug) {
        const view = document.getElementById('view-quiz');
        if (!view || !courseSlug) return false;
        const saved = readProgressItem(getSessionProgressKey(kind, courseSlug));
        if (!saved || !Array.isArray(saved.questions) || saved.questions.length === 0) {
            window.showToast && window.showToast('Không tìm thấy bài làm dở để khôi phục.', 'info');
            window.location.hash = `#/course/${encodeURIComponent(courseSlug)}`;
            return false;
        }

        cleanup();
        window.AppRouter && window.AppRouter.showViewOnly('quiz');

        currentCourse = saved.course || { slug: courseSlug, title: courseSlug };
        currentLessonId = null;
        currentSessionKind = kind;
        currentQuizTitle = saved.title || (kind === 'mock' ? 'Thi thử ngẫu nhiên' : 'Ôn lại câu làm sai');
        currentQuizMode = saved.mode || 'instant';
        currentTimeLimitMins = Number(saved.timeLimitMins || 0);
        totalSecondsLeft = Number(saved.totalSecondsLeft || 0);
        isQuizSubmitted = false;
        currentQuestions = saved.questions;

        renderQuizShell();
        if (currentTimeLimitMins > 0 && totalSecondsLeft > 0) {
            startTimerFromSeconds(totalSecondsLeft);
        }
        const answeredCount = countAnsweredQuestions(currentQuestions);
        window.showToast && window.showToast(`Đã khôi phục "${currentQuizTitle}" (${answeredCount}/${currentQuestions.length} câu).`, 'info');
        return true;
    }

    function renderQuizShell() {
        const view = document.getElementById('view-quiz');
        if (!view) return;

        const backHref = currentCourse ? `#/course/${escapeHTML(currentCourse.slug)}` : '#/';
        const backLabel = currentCourse ? cleanLabel(currentCourse.title) : 'Trang chủ';

        window.AppSEO && window.AppSEO.setQuiz(currentQuizTitle, currentCourse);

        view.innerHTML = `
            <div class="quiz-top-bar">
                <div class="quiz-top-left">
                    <a href="${backHref}" class="btn btn-ghost btn-sm" onclick="QuizEngine.cleanup()">${Icons.arrowLeft(15)} ${escapeHTML(backLabel)}</a>
                    <span class="top-bar-divider"></span>
                    <h1 class="quiz-top-title" id="current-quiz-name">${escapeHTML(currentQuizTitle)}</h1>
                </div>
                <div class="quiz-top-right">
                    <span class="badge badge-neutral">${currentQuizMode === 'instant' ? 'Phản hồi tức thì' : 'Nộp bài mới xem'}</span>
                    <div class="timer-badge ${currentTimeLimitMins > 0 ? '' : 'hidden'}" id="quiz-timer-badge">
                        ${Icons.clock(14)} <span id="quiz-timer-display">00:00</span>
                    </div>
                </div>
            </div>

            <div class="quiz-layout">
                <div class="quiz-main">
                    <div class="summary-card hidden" id="score-summary">
                        <div class="summary-header">Kết quả bài làm</div>
                        <div class="summary-score-badge" id="summary-score-text">0 / 10 Điểm</div>
                        <div class="summary-details">
                            <span class="summary-item" id="summary-correct-count">0 câu đúng</span>
                            <span class="summary-item" id="summary-incorrect-count">0 câu sai</span>
                        </div>
                    </div>
                    <div id="questions-container"></div>
                </div>

                <div class="mobile-floating-bar hidden" id="mobile-floating-bar">
                    <button class="mobile-floating-btn" onclick="QuizEngine.setMobileNavVisibility(true)">
                        ${Icons.grid(14)} Câu hỏi · <span id="floating-progress">0/0</span>
                    </button>
                    <button class="mobile-floating-btn mobile-submit-btn" id="mobile-floating-submit" onclick="QuizEngine.submitQuiz()">
                        ${Icons.check(15)} Nộp bài
                    </button>
                </div>

                <div class="mobile-sheet-backdrop hidden" id="mobile-sheet-backdrop" onclick="QuizEngine.toggleMobileExpand()"></div>

                <aside class="quiz-sidebar" id="quiz-sidebar">
                    <div class="sidebar-card" id="sidebar-card">
                        <div class="mobile-nav-handle">
                            <div class="mobile-sheet-grabber" onclick="QuizEngine.toggleMobileExpand()"></div>
                            <div class="mobile-handle-top">
                                <span class="mobile-nav-summary">Tiến độ: <strong id="mobile-progress-text">0/0</strong></span>
                                <div class="mobile-btn-group">
                                    <button class="mobile-pill-btn mobile-pill-submit" id="mobile-handle-submit" onclick="QuizEngine.submitQuiz()">Nộp bài</button>
                                    <button class="mobile-pill-btn" id="mobile-toggle-expand-btn" onclick="QuizEngine.toggleMobileExpand()">Mở rộng</button>
                                    <button class="mobile-pill-btn" onclick="QuizEngine.setMobileNavVisibility(false)">Ẩn</button>
                                </div>
                            </div>
                        </div>

                        <div class="mobile-q-strip" id="mobile-q-strip"></div>

                        <div class="sidebar-header-desktop">
                            <div class="sidebar-title">
                                <span>Danh sách câu hỏi</span>
                                <span id="progress-badge" class="sidebar-progress-text">0/0</span>
                            </div>
                            <div class="progress-bar-bg">
                                <div class="progress-bar-fill" id="progress-bar"></div>
                            </div>
                        </div>

                        <div class="sidebar-expandable-content" id="sidebar-expandable">
                            <div class="q-nav-grid" id="q-nav-grid"></div>

                            <div class="legend-grid">
                                <div class="legend-item"><div class="legend-dot dot-unanswered"></div> Chưa làm</div>
                                <div class="legend-item"><div class="legend-dot dot-answered"></div> Đã chọn</div>
                                <div class="legend-item"><div class="legend-dot dot-correct"></div> Đúng</div>
                                <div class="legend-item"><div class="legend-dot dot-incorrect"></div> Sai</div>
                            </div>

                            <div class="sidebar-actions">
                                <button class="btn btn-primary" id="btn-submit-quiz" onclick="QuizEngine.submitQuiz()">${Icons.check(15)} Nộp bài &amp; Chấm điểm</button>
                                <button class="btn btn-secondary" onclick="QuizEngine.resetQuiz()">${Icons.rotateCcw(14)} Làm lại bài này</button>
                                <a href="${backHref}" class="btn btn-ghost" onclick="QuizEngine.cleanup()">Quay lại khóa học</a>
                            </div>
                        </div>
                    </div>
                </aside>
            </div>
        `;

        renderQuestions();
        renderSidebarNav();
        setMobileNavVisibility(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function renderQuestions() {
        const container = document.getElementById('questions-container');
        if (!container) return;
        container.innerHTML = '';

        currentQuestions.forEach(q => {
            const card = document.createElement('div');
            card.id = `card-${q.id}`;
            const gradedClass = q.isGraded
                ? ((q.isCorrect || (q.type === 'truefalse' && (q.pointsEarned || 0) > 0)) ? 'correct' : 'incorrect')
                : '';
            card.className = `question-card ${gradedClass}`.trim();

            let badgeText = 'Một đáp án';
            let badgeClass = 'badge-neutral';
            if (q.type === 'multiple') { badgeText = 'Nhiều đáp án'; badgeClass = 'badge-info'; }
            else if (q.type === 'truefalse') { badgeText = 'Đúng / Sai'; badgeClass = 'badge-warning'; }
            else if (q.type === 'fill') { badgeText = 'Điền đáp án'; badgeClass = 'badge-info'; }

            const qImgHtml = q.image_url
                ? `<div class="q-media-box"><img src="${escapeHTML(q.image_url)}" alt="Hình minh họa câu ${q.id}" class="q-media-img zoomable-img" loading="lazy" onclick="openImageLightbox('${escapeHTML(q.image_url)}', 'Hình minh họa Câu ${q.id}')"></div>`
                : '';

            let html = `
                <div class="question-header">
                    <span class="question-title">Câu ${q.id}</span>
                    <div class="question-header-right">
                        <span class="badge ${badgeClass}">${badgeText}</span>
                        <button type="button" class="q-report-btn" title="Báo lỗi câu hỏi này" onclick="QuizEngine.reportQuestionError('${q.id}')">${Icons.flag(12)} <span>Báo lỗi</span></button>
                    </div>
                </div>
                <div class="question-text">${escapeHTML(q.question)}</div>
                ${qImgHtml}
            `;

            if (q.isGraded) {
                if (q.type === 'truefalse') {
                    const cnt = typeof q.tfCorrectCount === 'number' ? q.tfCorrectCount : (q.isCorrect ? 4 : 0);
                    const pts = typeof q.pointsEarned === 'number' ? q.pointsEarned : (cnt === 4 ? 1.0 : cnt === 3 ? 0.5 : cnt === 2 ? 0.2 : cnt === 1 ? 0.1 : 0);
                    if (cnt === 4) {
                        html += `<div class="feedback-badge feedback-correct">${Icons.check(14)} Đúng cả 4/4 ý (+1.0 điểm)</div>`;
                    } else if (cnt > 0) {
                        html += `<div class="feedback-badge feedback-partial">${Icons.check(14)} Đúng ${cnt}/4 ý (+${pts} điểm)</div>`;
                    } else {
                        html += `<div class="feedback-badge feedback-incorrect">${Icons.x(14)} Chưa chính xác ý nào (0 điểm)</div>`;
                    }
                } else {
                    html += q.isCorrect
                        ? `<div class="feedback-badge feedback-correct">${Icons.check(14)} Chính xác</div>`
                        : `<div class="feedback-badge feedback-incorrect">${Icons.x(14)} Chưa chính xác</div>`;
                }
            }

            if (q.type === 'truefalse') {
                html += `<div class="tf-assertions-list">`;
                q.options.forEach(opt => {
                    const userChoice = q.userTFAnswers ? q.userTFAnswers[opt.letter] : undefined;
                    const isGradedRow = q.isGraded;
                    const isThisRowCorrect = isGradedRow ? (userChoice === opt.isDung) : false;
                    const rowGradedClass = isGradedRow ? (isThisRowCorrect ? 'tf-correct tf-graded' : 'tf-incorrect tf-graded') : '';

                    html += `
                        <div class="tf-assertion-row ${rowGradedClass}" id="tf-row-${q.id}-${opt.letter}">
                            <div class="tf-assertion-left">
                                <span class="tf-assertion-letter">${opt.letter})</span>
                                <span class="tf-assertion-text">${escapeHTML(opt.text)}</span>
                            </div>
                    `;
                    if (!isGradedRow) {
                        html += `
                            <div class="tf-toggle-group">
                                <label class="tf-toggle-btn">
                                    <input type="radio" name="tf_${q.id}_${opt.letter}" value="dung" ${userChoice === true ? 'checked' : ''} onchange="QuizEngine.handleTFSelection('${q.id}', '${opt.letter}', true)">
                                    <span class="tf-toggle-label">Đúng</span>
                                </label>
                                <label class="tf-toggle-btn">
                                    <input type="radio" name="tf_${q.id}_${opt.letter}" value="sai" ${userChoice === false ? 'checked' : ''} onchange="QuizEngine.handleTFSelection('${q.id}', '${opt.letter}', false)">
                                    <span class="tf-toggle-label">Sai</span>
                                </label>
                            </div>
                        `;
                    } else {
                        const userPill = userChoice === undefined
                            ? `<span class="tf-result-pill user-wrong">Chưa chọn</span>`
                            : (isThisRowCorrect
                                ? `<span class="tf-result-pill user-correct">Chọn: ${userChoice ? 'Đúng' : 'Sai'}</span>`
                                : `<span class="tf-result-pill user-wrong">Chọn: ${userChoice ? 'Đúng' : 'Sai'}</span>`);
                        html += `
                            <div class="tf-result-badge-group">
                                ${userPill}
                                <span class="tf-result-pill correct-key">Đáp án: ${opt.isDung ? 'Đúng' : 'Sai'}</span>
                            </div>
                        `;
                    }
                    html += `</div>`;
                });
                html += `</div>`;
            } else if (q.type === 'fill') {
                const currentVal = q.userAnswers[0] || '';
                html += `
                    <div class="fill-container">
                        <input type="text" class="fill-input" id="fill-input-${q.id}" placeholder="Nhập câu trả lời của bạn..." value="${escapeHTML(currentVal)}" ${q.isGraded ? 'disabled' : ''} oninput="QuizEngine.handleFillInput('${q.id}')" onkeydown="QuizEngine.handleFillKeyPress(event, '${q.id}')">
                    </div>
                `;
                if (q.isGraded && !q.isCorrect) {
                    html += `<div class="correct-ans-display">Đáp án chuẩn: <strong>${escapeHTML(q.fillAnswer)}</strong></div>`;
                }
            } else {
                q.options.forEach(opt => {
                    const isChecked = q.userAnswers.includes(opt.letter);
                    let optClass = '';
                    let choiceBadge = '';
                    if (q.isGraded) {
                        if (q.correctAnswers.includes(opt.letter)) {
                            optClass = 'correct-opt';
                            choiceBadge = isChecked
                                ? `<span class="opt-badge opt-badge-correct">Bạn chọn đúng</span>`
                                : `<span class="opt-badge opt-badge-correct-key">Đáp án chuẩn</span>`;
                        } else if (isChecked) {
                            optClass = 'incorrect-opt';
                            choiceBadge = `<span class="opt-badge opt-badge-wrong">Bạn chọn sai</span>`;
                        }
                    }

                    const inputType = q.type === 'multiple' ? 'checkbox' : 'radio';
                    const optImg = opt.image_url
                        ? `<img src="${escapeHTML(opt.image_url)}" alt="Đáp án ${opt.letter}" class="opt-media-img zoomable-img" loading="lazy" onclick="event.preventDefault(); event.stopPropagation(); openImageLightbox('${escapeHTML(opt.image_url)}', 'Đáp án ${opt.letter}')">`
                        : '';

                    html += `
                        <label class="option-item ${optClass} ${q.isGraded ? 'disabled-click' : ''}" onclick="${q.type === 'multiple' ? `QuizEngine.handleMultipleSelection('${q.id}')` : `QuizEngine.handleUserSelection('${q.id}', '${opt.letter}')`}">
                            <input type="${inputType}" name="q_${q.id}" value="${opt.letter}" ${isChecked ? 'checked' : ''} ${q.isGraded ? 'disabled' : ''}>
                            <div class="option-content">
                                <span class="option-letter">${opt.letter}.</span>
                                <span class="option-text-val">${escapeHTML(opt.text)}${optImg}</span>
                            </div>
                            ${choiceBadge}
                        </label>
                    `;
                });
            }

            if (currentQuizMode === 'instant' && !q.isGraded) {
                const hasSelected = q.type === 'truefalse'
                    ? Object.keys(q.userTFAnswers || {}).length > 0
                    : q.type === 'fill'
                        ? Boolean(q.userAnswers[0] && String(q.userAnswers[0]).trim())
                        : (q.userAnswers && q.userAnswers.length > 0);

                html += `
                    <div class="btn-action-zone" id="action-zone-${q.id}" style="display: ${hasSelected ? 'flex' : 'none'};">
                        <span class="action-zone-hint">Đã chọn đáp án. Nhấn để chấm điểm câu này:</span>
                        <button class="btn btn-primary btn-sm" onclick="QuizEngine.gradeIndividualQuestion('${q.id}')">
                            Kiểm tra &amp; Xem giải thích
                        </button>
                    </div>
                `;
            }

            const expImgHtml = q.explanation_image_url
                ? `<div class="q-media-box" style="margin-top: 10px;"><img src="${escapeHTML(q.explanation_image_url)}" alt="Hình giải thích câu ${q.id}" class="q-media-img zoomable-img" loading="lazy" onclick="openImageLightbox('${escapeHTML(q.explanation_image_url)}', 'Giải thích Câu ${q.id}')"></div>`
                : '';

            html += `
                <div class="explanation-box" id="exp-${q.id}" style="display: ${q.isGraded ? 'block' : 'none'};">
                    <div class="explanation-title">Giải thích chi tiết</div>
                    <div>${formatExplanationHTML(q.explanation)}</div>
                    ${expImgHtml}
                </div>
            `;

            card.innerHTML = html;
            container.appendChild(card);
        });

        if (!isQuizSubmitted) {
            const submitCard = document.createElement('div');
            submitCard.className = 'quiz-bottom-submit-zone';
            submitCard.innerHTML = `
                <div class="submit-zone-title">Hoàn thành bài làm và xem tổng điểm?</div>
                <button class="btn btn-primary btn-lg" onclick="QuizEngine.submitQuiz()">${Icons.check(16)} Nộp bài &amp; Chấm điểm</button>
            `;
            container.appendChild(submitCard);
        }

        updateProgress();
        renderMathInElementSafe(container);
    }

    function updateInstantActionZone(qId) {
        if (currentQuizMode !== 'instant') return;
        const q = currentQuestions.find(item => item.id === qId);
        if (!q || q.isGraded) return;
        const hasSelected = q.type === 'truefalse'
            ? Object.keys(q.userTFAnswers || {}).length > 0
            : q.type === 'fill'
                ? Boolean(q.userAnswers[0] && String(q.userAnswers[0]).trim())
                : (q.userAnswers && q.userAnswers.length > 0);
        const zone = document.getElementById(`action-zone-${qId}`);
        if (zone) zone.style.display = hasSelected ? 'flex' : 'none';
    }

    function handleUserSelection(qId, letter) {
        const q = currentQuestions.find(item => item.id === qId);
        if (!q || q.isGraded) return;
        q.userAnswers = [letter];
        updateProgress();
        if (currentQuizMode === 'instant') {
            gradeIndividualQuestion(qId);
            renderSidebarNav();
        }
        saveCurrentProgress();
    }

    function handleMultipleSelection(qId) {
        const q = currentQuestions.find(item => item.id === qId);
        if (!q || q.isGraded) return;
        setTimeout(() => {
            const checked = document.querySelectorAll(`input[name="q_${qId}"]:checked`);
            q.userAnswers = Array.from(checked).map(cb => cb.value);
            updateProgress();
            if (currentQuizMode === 'instant') {
                updateInstantActionZone(qId);
                renderSidebarNav();
            }
            saveCurrentProgress();
        }, 0);
    }

    function handleFillInput(qId) {
        const q = currentQuestions.find(item => item.id === qId);
        if (!q || q.isGraded) return;
        const el = document.getElementById(`fill-input-${qId}`);
        q.userAnswers = [el ? el.value : ''];
        updateProgress();
        if (currentQuizMode === 'instant') {
            updateInstantActionZone(qId);
            renderSidebarNav();
        }
        saveCurrentProgress();
    }

    function handleFillKeyPress(e, qId) {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (currentQuizMode === 'instant') gradeIndividualQuestion(qId);
        }
    }

    function handleTFSelection(qId, letter, isDung) {
        const q = currentQuestions.find(item => item.id === qId);
        if (!q || q.isGraded) return;
        if (!q.userTFAnswers) q.userTFAnswers = {};
        q.userTFAnswers[letter] = isDung;
        q.userAnswers = Object.keys(q.userTFAnswers);
        updateProgress();
        if (currentQuizMode === 'instant') {
            updateInstantActionZone(qId);
            renderSidebarNav();
        }
        saveCurrentProgress();
    }

    function calculateScore10System(questions) {
        const tfQuestions = questions.filter(q => q.type === 'truefalse');
        const mcQuestions = questions.filter(q => q.type !== 'truefalse');
        const numTF = tfQuestions.length;
        const numMC = mcQuestions.length;
        const mcPointsPerQuestion = numTF === 0
            ? (numMC > 0 ? 10.0 / numMC : 0)
            : (numMC > 0 ? Math.max(0, 10.0 - numTF * 1.0) / numMC : 0);

        let totalPoints = 0;
        let mcCorrectCount = 0;
        let mcEarnedPoints = 0;

        mcQuestions.forEach(q => {
            if (q.isCorrect) {
                totalPoints += mcPointsPerQuestion;
                mcEarnedPoints += mcPointsPerQuestion;
                mcCorrectCount++;
            }
        });

        let tfEarnedPoints = 0;
        let tfFullCorrectCount = 0;
        tfQuestions.forEach(q => {
            let correctCountInTF = 0;
            (q.options || []).forEach(opt => {
                if (q.userTFAnswers && q.userTFAnswers[opt.letter] === opt.isDung) correctCountInTF++;
            });
            let qPoints = 0;
            if (correctCountInTF === 1) qPoints = 0.1;
            else if (correctCountInTF === 2) qPoints = 0.2;
            else if (correctCountInTF === 3) qPoints = 0.5;
            else if (correctCountInTF === 4) qPoints = 1.0;

            totalPoints += qPoints;
            tfEarnedPoints += qPoints;
            if (correctCountInTF === 4) tfFullCorrectCount++;
        });

        return {
            score10: Math.round(totalPoints * 100) / 100,
            numMC,
            mcCorrectCount,
            mcEarnedPoints: Math.round(mcEarnedPoints * 100) / 100,
            mcPointsPerQuestion,
            numTF,
            tfFullCorrectCount,
            tfEarnedPoints: Math.round(tfEarnedPoints * 100) / 100
        };
    }

    function gradeIndividualQuestion(qId) {
        const q = currentQuestions.find(item => item.id === qId);
        if (!q || q.isGraded) return;
        q.isGraded = true;

        const numTF = currentQuestions.filter(item => item.type === 'truefalse').length;
        const numMC = currentQuestions.length - numTF;
        const mcPts = numTF === 0
            ? (numMC > 0 ? 10.0 / numMC : 0)
            : (numMC > 0 ? Math.max(0, 10.0 - numTF * 1.0) / numMC : 0);

        if (q.type === 'fill') {
            const u = normalizeString(q.userAnswers[0]);
            const c = normalizeString(q.fillAnswer);
            q.isCorrect = u !== '' && u === c;
            q.pointsEarned = q.isCorrect ? mcPts : 0;
        } else if (q.type === 'truefalse') {
            let cnt = 0;
            (q.options || []).forEach(opt => {
                if (q.userTFAnswers && q.userTFAnswers[opt.letter] === opt.isDung) cnt++;
            });
            q.tfCorrectCount = cnt;
            q.pointsEarned = cnt === 1 ? 0.1 : cnt === 2 ? 0.2 : cnt === 3 ? 0.5 : cnt === 4 ? 1.0 : 0;
            q.isCorrect = cnt === 4;
        } else {
            const uSorted = [...q.userAnswers].sort().join(',');
            const cSorted = [...(q.correctAnswers || [])].sort().join(',');
            q.isCorrect = uSorted !== '' && uSorted === cSorted;
            q.pointsEarned = q.isCorrect ? mcPts : 0;
        }

        const card = document.getElementById(`card-${qId}`);
        if (card) {
            const statusClass = q.isCorrect || (q.type === 'truefalse' && q.pointsEarned > 0) ? 'correct' : 'incorrect';
            card.className = `question-card ${statusClass}`;

            const header = card.querySelector('.question-header');
            if (header) {
                const old = card.querySelector('.feedback-badge');
                if (old) old.remove();
                const badge = document.createElement('div');
                if (q.type === 'truefalse') {
                    if (q.tfCorrectCount === 4) {
                        badge.className = 'feedback-badge feedback-correct';
                        badge.innerHTML = `${Icons.check(14)} Đúng cả 4/4 ý (+1.0 điểm)`;
                    } else if (q.tfCorrectCount > 0) {
                        badge.className = 'feedback-badge feedback-partial';
                        badge.innerHTML = `${Icons.check(14)} Đúng ${q.tfCorrectCount}/4 ý (+${q.pointsEarned} điểm)`;
                    } else {
                        badge.className = 'feedback-badge feedback-incorrect';
                        badge.innerHTML = `${Icons.x(14)} Chưa chính xác ý nào (0 điểm)`;
                    }
                } else {
                    const ptsDisp = Math.round(mcPts * 100) / 100;
                    badge.className = `feedback-badge ${q.isCorrect ? 'feedback-correct' : 'feedback-incorrect'}`;
                    badge.innerHTML = q.isCorrect ? `${Icons.check(14)} Chính xác (+${ptsDisp} điểm)` : `${Icons.x(14)} Chưa chính xác (0 điểm)`;
                }
                header.insertAdjacentElement('afterend', badge);
            }

            if (q.type === 'truefalse') {
                q.options.forEach(opt => {
                    const row = document.getElementById(`tf-row-${qId}-${opt.letter}`);
                    if (!row) return;
                    row.classList.add('tf-graded');
                    const toggleGroup = row.querySelector('.tf-toggle-group');
                    if (toggleGroup) toggleGroup.style.display = 'none';

                    const userChoice = q.userTFAnswers ? q.userTFAnswers[opt.letter] : undefined;
                    const isRight = userChoice === opt.isDung;
                    row.classList.add(isRight ? 'tf-correct' : 'tf-incorrect');

                    let badgeGroup = row.querySelector('.tf-result-badge-group');
                    if (!badgeGroup) {
                        badgeGroup = document.createElement('div');
                        badgeGroup.className = 'tf-result-badge-group';
                        row.appendChild(badgeGroup);
                    }
                    const userPill = userChoice === undefined
                        ? `<span class="tf-result-pill user-wrong">Chưa chọn</span>`
                        : (isRight
                            ? `<span class="tf-result-pill user-correct">Chọn: ${userChoice ? 'Đúng' : 'Sai'}</span>`
                            : `<span class="tf-result-pill user-wrong">Chọn: ${userChoice ? 'Đúng' : 'Sai'}</span>`);
                    badgeGroup.innerHTML = `${userPill} <span class="tf-result-pill correct-key">Đáp án: ${opt.isDung ? 'Đúng' : 'Sai'}</span>`;
                });
            } else if (q.type === 'fill') {
                const input = document.getElementById(`fill-input-${qId}`);
                if (input) input.disabled = true;
                if (!q.isCorrect) {
                    const container = card.querySelector('.fill-container');
                    if (container && !card.querySelector('.correct-ans-display')) {
                        const ansDisp = document.createElement('div');
                        ansDisp.className = 'correct-ans-display';
                        ansDisp.innerHTML = `Đáp án chuẩn: <strong>${escapeHTML(q.fillAnswer)}</strong>`;
                        container.appendChild(ansDisp);
                        renderMathInElementSafe(ansDisp);
                    }
                }
            } else {
                card.querySelectorAll('.option-item').forEach(optLabel => {
                    const input = optLabel.querySelector('input');
                    if (!input) return;
                    const val = input.value;
                    const isSelected = q.userAnswers.includes(val);
                    const isKey = q.correctAnswers.includes(val);
                    input.checked = isSelected;
                    input.disabled = true;
                    optLabel.classList.add('disabled-click');
                    const old = optLabel.querySelector('.opt-badge');
                    if (old) old.remove();

                    if (isKey) {
                        optLabel.classList.add('correct-opt');
                        const b = document.createElement('span');
                        b.className = isSelected ? 'opt-badge opt-badge-correct' : 'opt-badge opt-badge-correct-key';
                        b.textContent = isSelected ? 'Bạn chọn đúng' : 'Đáp án chuẩn';
                        optLabel.appendChild(b);
                    } else if (isSelected) {
                        optLabel.classList.add('incorrect-opt');
                        const b = document.createElement('span');
                        b.className = 'opt-badge opt-badge-wrong';
                        b.textContent = 'Bạn chọn sai';
                        optLabel.appendChild(b);
                    }
                });
            }

            const zone = card.querySelector('.btn-action-zone');
            if (zone) zone.style.display = 'none';
            const expDiv = document.getElementById(`exp-${qId}`);
            if (expDiv) expDiv.style.display = 'block';
        }

        updateProgress();
        saveCurrentProgress();
    }

    function submitQuiz() {
        if (!currentQuestions.length || isQuizSubmitted) return;
        const unanswered = currentQuestions.filter(q => !isQuestionAnswered(q)).length;
        if (unanswered > 0) {
            window.showConfirmModal(
                'Xác nhận nộp bài',
                `Bạn còn ${unanswered} câu chưa trả lời. Bạn có chắc muốn nộp bài ngay bây giờ?`,
                'Nộp bài ngay',
                (ok) => { if (ok) executeSubmitQuiz(); }
            );
            return;
        }
        executeSubmitQuiz();
    }

    async function executeSubmitQuiz() {
        stopTimer();
        currentQuestions.forEach(q => { if (!q.isGraded) gradeIndividualQuestion(q.id); });
        isQuizSubmitted = true;
        clearCurrentProgress();

        const res = calculateScore10System(currentQuestions);
        const total = currentQuestions.length;
        const fullCorrectCount = currentQuestions.filter(q => q.isCorrect).length;

        const scoreEl = document.getElementById('summary-score-text');
        const cEl = document.getElementById('summary-correct-count');
        const wEl = document.getElementById('summary-incorrect-count');
        const summary = document.getElementById('score-summary');

        if (scoreEl) scoreEl.textContent = `${res.score10} / 10 Điểm`;
        if (res.numTF > 0) {
            if (cEl) cEl.textContent = `Trắc nghiệm: ${res.mcCorrectCount}/${res.numMC} câu (${res.mcEarnedPoints} đ)`;
            if (wEl) wEl.textContent = `Đúng/Sai: ${res.tfEarnedPoints} / ${(res.numTF * 1.0).toFixed(1)} đ`;
        } else {
            if (cEl) cEl.textContent = `${res.mcCorrectCount} câu đúng`;
            if (wEl) wEl.textContent = `${res.numMC - res.mcCorrectCount} câu sai`;
        }
        if (summary) {
            summary.classList.remove('hidden');
            summary.scrollIntoView({ behavior: 'smooth' });
        }

        const bottomSubmit = document.querySelector('.quiz-bottom-submit-zone');
        if (bottomSubmit) bottomSubmit.remove();
        updateProgress();

        await saveAttemptAndWrongBank(res, fullCorrectCount, total);
    }

    function renderSidebarNav() {
        const navGrid = document.getElementById('q-nav-grid');
        const mobileStrip = document.getElementById('mobile-q-strip');
        if (!navGrid || !mobileStrip) return;
        navGrid.innerHTML = '';
        mobileStrip.innerHTML = '';

        currentQuestions.forEach(q => {
            const btn = document.createElement('button');
            btn.id = `nav-btn-${q.id}`;
            btn.textContent = q.id;
            btn.onclick = () => scrollToQuestion(q.id);
            navGrid.appendChild(btn);

            const mBtn = document.createElement('button');
            mBtn.id = `mobile-nav-btn-${q.id}`;
            mBtn.textContent = q.id;
            mBtn.onclick = () => scrollToQuestion(q.id);
            mobileStrip.appendChild(mBtn);
        });
        updateProgress();
    }

    function updateProgress() {
        const total = currentQuestions.length;
        let answeredCount = 0;

        currentQuestions.forEach(q => {
            const btn = document.getElementById(`nav-btn-${q.id}`);
            const mBtn = document.getElementById(`mobile-nav-btn-${q.id}`);
            const answered = isQuestionAnswered(q);
            const state = q.isGraded
                ? ((q.isCorrect || (q.type === 'truefalse' && (q.pointsEarned || 0) > 0)) ? 'correct' : 'incorrect')
                : (answered ? 'answered' : '');
            if (btn) btn.className = `q-nav-btn ${state}`.trim();
            if (mBtn) mBtn.className = `q-nav-btn ${state}`.trim();
            if (answered) answeredCount++;
        });

        const pct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;
        const txt = `${answeredCount}/${total} (${pct}%)`;
        const shortTxt = `${answeredCount}/${total}`;
        const pBadge = document.getElementById('progress-badge');
        const mpText = document.getElementById('mobile-progress-text');
        const fProg = document.getElementById('floating-progress');
        const pBar = document.getElementById('progress-bar');

        if (pBadge) pBadge.textContent = txt;
        if (mpText) mpText.textContent = shortTxt;
        if (fProg) fProg.textContent = shortTxt;
        if (pBar) pBar.style.width = `${pct}%`;

        const submitBtn = document.getElementById('btn-submit-quiz');
        if (submitBtn) submitBtn.classList.toggle('hidden', isQuizSubmitted);
        const mobileSubmit = document.getElementById('mobile-floating-submit');
        if (mobileSubmit) mobileSubmit.classList.toggle('hidden', isQuizSubmitted);
        const handleSubmit = document.getElementById('mobile-handle-submit');
        if (handleSubmit) handleSubmit.classList.toggle('hidden', isQuizSubmitted);
    }

    function setMobileNavVisibility(visible) {
        const sidebar = document.getElementById('quiz-sidebar');
        const floatingBar = document.getElementById('mobile-floating-bar');
        const backdrop = document.getElementById('mobile-sheet-backdrop');
        const expandBtn = document.getElementById('mobile-toggle-expand-btn');
        const quizView = document.getElementById('view-quiz');
        const isQuizActive = quizView && !quizView.classList.contains('hidden');

        if (visible && isQuizActive) {
            if (sidebar) sidebar.classList.remove('nav-hidden');
            if (floatingBar) floatingBar.classList.add('hidden');
            document.body.classList.add('has-mobile-nav');
        } else {
            if (sidebar) {
                sidebar.classList.add('nav-hidden');
                sidebar.classList.remove('drawer-expanded');
            }
            if (backdrop) backdrop.classList.add('hidden');
            if (expandBtn) expandBtn.textContent = 'Mở rộng';
            if (floatingBar && isQuizActive) floatingBar.classList.remove('hidden');
            document.body.classList.remove('has-mobile-nav');
        }
    }

    function toggleMobileExpand(forceState) {
        const sidebar = document.getElementById('quiz-sidebar');
        const btn = document.getElementById('mobile-toggle-expand-btn');
        const backdrop = document.getElementById('mobile-sheet-backdrop');
        if (!sidebar) return;
        const expanded = typeof forceState === 'boolean'
            ? (sidebar.classList.toggle('drawer-expanded', forceState), forceState)
            : sidebar.classList.toggle('drawer-expanded');
        if (btn) btn.textContent = expanded ? 'Thu gọn' : 'Mở rộng';
        if (backdrop) backdrop.classList.toggle('hidden', !expanded);
    }

    function scrollToQuestion(qId) {
        const sidebar = document.getElementById('quiz-sidebar');
        if (sidebar && sidebar.classList.contains('drawer-expanded')) {
            toggleMobileExpand(false);
        }
        const card = document.getElementById(`card-${qId}`);
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        card.classList.remove('highlight-flash');
        void card.offsetWidth;
        card.classList.add('highlight-flash');
    }

    function resetQuiz() {
        currentQuestions.forEach(q => {
            q.userAnswers = [];
            q.userTFAnswers = {};
            q.isGraded = false;
            q.isCorrect = false;
            q.pointsEarned = 0;
            q.tfCorrectCount = 0;
        });
        isQuizSubmitted = false;
        clearCurrentProgress();
        const summary = document.getElementById('score-summary');
        if (summary) summary.classList.add('hidden');
        renderQuestions();
        renderSidebarNav();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (currentTimeLimitMins > 0) startTimer(currentTimeLimitMins);
        if (currentSessionKind === 'mock' || currentSessionKind === 'retake') {
            saveCurrentProgress();
        }
    }

    function reportQuestionError(qId) {
        const q = currentQuestions.find(item => String(item.id) === String(qId));
        const snippet = q && q.question
            ? String(q.question).replace(/\s+/g, ' ').trim().slice(0, 120)
            : '';
        window.AppUI && window.AppUI.openFeedbackModal({
            category: 'question_error',
            courseId: currentCourse ? currentCourse.id : null,
            courseTitle: currentCourse ? cleanLabel(currentCourse.title) : '',
            lessonId: currentLessonId || null,
            lessonTitle: currentQuizTitle || '',
            questionRef: snippet ? `Câu ${qId}: ${snippet}${snippet.length >= 120 ? '...' : ''}` : `Câu ${qId}`
        });
    }

    window.addEventListener('pagehide', () => {
        if (hasActiveQuiz()) saveCurrentProgress();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && hasActiveQuiz()) saveCurrentProgress();
    });

    window.QuizEngine = {
        loadAndStartLessonQuiz,
        startMockExam,
        startRetakeWrong,
        resumeSavedSession,
        cleanup,
        saveCurrentProgress,
        getLessonProgressSummary,
        getCourseSavedSessions,
        clearSavedSession,
        hasActiveQuiz,
        handleUserSelection,
        handleMultipleSelection,
        handleFillInput,
        handleFillKeyPress,
        handleTFSelection,
        gradeIndividualQuestion,
        submitQuiz,
        resetQuiz,
        setMobileNavVisibility,
        toggleMobileExpand,
        reportQuestionError,
        getCourseWrongBank,
        getCourseHistory,
        clearCourseWrongBank
    };
})();
