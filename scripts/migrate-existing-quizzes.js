/**
 * Import existing local quiz catalog (quizzes.json + .txt files) into Supabase.
 * Usage:
 *   SUPABASE_SECRET_KEY=... node scripts/migrate-existing-quizzes.js
 * Optional:
 *   --force   Replace existing courses with the same slug
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://sialanjahpdhsvvpzdxy.supabase.co';
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
const FORCE = process.argv.includes('--force');

if (!SUPABASE_SECRET_KEY) {
    console.error('Missing SUPABASE_SECRET_KEY environment variable.');
    process.exit(1);
}

const rootDir = path.resolve(__dirname, '..');

// Load parseQuizText from js/parser.js
const parserCtx = {};
vm.runInNewContext(fs.readFileSync(path.join(rootDir, 'js/parser.js'), 'utf8'), parserCtx);
const { parseQuizText } = parserCtx;

const COURSE_META = {
    cnxh: {
        slug: 'cnxh-hnue',
        title: 'Chủ nghĩa Xã hội Khoa học (CNXH)',
        school: 'HNUE',
        description: 'Hệ thống câu hỏi trắc nghiệm ôn tập & thi thử môn Chủ nghĩa Xã hội Khoa học theo giáo trình chuẩn HNUE.',
        icon: '📕',
        accent_color: '#dc2626',
        sort_order: 1
    },
    gdh: {
        slug: 'giao-duc-hoc-hnue',
        title: 'Giáo dục học',
        school: 'HNUE',
        description: 'Trọn bộ 19 chương trắc nghiệm Cơ bản, Nâng cao (kèm câu Đúng/Sai chuẩn đề thi 34 câu) và bộ đề tổng hợp HNUE.',
        icon: '🎓',
        accent_color: '#2563eb',
        sort_order: 2
    },
    qth: {
        slug: 'quan-tri-hoc-dai-cuong-hust',
        title: 'Quản trị học đại cương',
        school: 'HUST',
        description: '10 bộ đề trắc nghiệm theo chương, Quiz LMS và Đề thi thử tổng hợp (đã lọc trùng) môn Quản trị học đại cương HUST.',
        icon: '💼',
        accent_color: '#0f766e',
        sort_order: 3
    },
    tkxhh: {
        slug: 'thong-ke-xa-hoi-hoc-hnue',
        title: 'Thống kê Xã hội học',
        school: 'HNUE',
        description: 'Ôn tập Xác suất cổ điển, công thức Bernoulli và Thống kê Xã hội học HNUE hỗ trợ hiển thị công thức LaTeX chuẩn.',
        icon: '📊',
        accent_color: '#7c3aed',
        sort_order: 4
    }
};

async function sbFetch(endpoint, options = {}) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
        ...options,
        headers: {
            'apikey': SUPABASE_SECRET_KEY,
            'Authorization': `Bearer ${SUPABASE_SECRET_KEY}`,
            'Content-Type': 'application/json',
            ...(options.headers || {})
        }
    });
    const text = await res.text();
    if (!res.ok) {
        throw new Error(`Supabase REST ${options.method || 'GET'} ${endpoint} failed (${res.status}): ${text}`);
    }
    return text ? JSON.parse(text) : null;
}

async function main() {
    const categories = JSON.parse(fs.readFileSync(path.join(rootDir, 'quizzes.json'), 'utf8'));
    let totalCourses = 0;
    let totalSections = 0;
    let totalLessons = 0;
    let totalQuestions = 0;

    for (const cat of categories) {
        const meta = COURSE_META[cat.subjectId] || {
            slug: cat.subjectId,
            title: cat.category.replace(/^[^\p{L}\p{N}]+/u, '').trim(),
            school: cat.category.includes('HUST') ? 'HUST' : 'HNUE',
            description: `Khóa học trắc nghiệm ${cat.category}`,
            icon: '📚',
            accent_color: '#1d4ed8',
            sort_order: 99
        };

        const existing = await sbFetch(`courses?slug=eq.${encodeURIComponent(meta.slug)}&select=id`);
        if (existing && existing.length > 0) {
            if (!FORCE) {
                console.log(`[SKIP] Course "${meta.title}" (${meta.slug}) already exists. Use --force to overwrite.`);
                continue;
            }
            console.log(`[FORCE] Removing existing course "${meta.title}" (${meta.slug})...`);
            await sbFetch(`courses?id=eq.${existing[0].id}`, { method: 'DELETE' });
        }

        const [course] = await sbFetch('courses', {
            method: 'POST',
            headers: { 'Prefer': 'return=representation' },
            body: JSON.stringify({
                slug: meta.slug,
                title: meta.title,
                school: meta.school,
                description: meta.description,
                icon: meta.icon,
                accent_color: meta.accent_color,
                price_points: 0,
                is_published: true,
                sort_order: meta.sort_order
            })
        });
        totalCourses++;
        console.log(`\nCreated course: ${course.title} (${course.school})`);

        // Group quizzes by folder
        const sectionMap = new Map();
        let sectionOrder = 0;
        for (const qItem of cat.quizzes || []) {
            const folderName = qItem.folder || 'Tổng hợp';
            if (!sectionMap.has(folderName)) {
                sectionOrder++;
                const [sec] = await sbFetch('course_sections', {
                    method: 'POST',
                    headers: { 'Prefer': 'return=representation' },
                    body: JSON.stringify({
                        course_id: course.id,
                        title: folderName,
                        sort_order: sectionOrder
                    })
                });
                sectionMap.set(folderName, sec);
                totalSections++;
                console.log(`  Section: ${sec.title}`);
            }
        }

        // Insert lessons & questions
        let lessonOrder = 0;
        for (const qItem of cat.quizzes || []) {
            lessonOrder++;
            const folderName = qItem.folder || 'Tổng hợp';
            const sec = sectionMap.get(folderName);
            const txtPath = path.join(rootDir, qItem.file.replace(/\.enc$/i, '.txt'));

            if (!fs.existsSync(txtPath)) {
                console.warn(`  [WARN] Missing source txt: ${txtPath}`);
                continue;
            }

            const rawText = fs.readFileSync(txtPath, 'utf8');
            const parsedQuestions = parseQuizText(rawText);

            const [lesson] = await sbFetch('lessons', {
                method: 'POST',
                headers: { 'Prefer': 'return=representation' },
                body: JSON.stringify({
                    course_id: course.id,
                    section_id: sec.id,
                    type: 'quiz',
                    title: qItem.title,
                    description: qItem.description || '',
                    icon: qItem.icon || '📝',
                    question_count: parsedQuestions.length,
                    sort_order: lessonOrder,
                    is_published: true
                })
            });
            totalLessons++;

            // Prepare question rows
            const rows = parsedQuestions.map((q, idx) => {
                const formattedOptions = (q.options || []).map(o => {
                    if (q.type === 'truefalse') {
                        return { letter: o.letter, text: o.text, isDung: Boolean(o.isDung) };
                    }
                    return {
                        letter: o.letter,
                        text: o.text,
                        isCorrect: (q.correctAnswers || []).includes(o.letter)
                    };
                });

                return {
                    lesson_id: lesson.id,
                    sort_order: idx + 1,
                    question_type: q.type || 'single',
                    question_text: q.question || '',
                    image_url: null,
                    options: formattedOptions,
                    fill_answer: q.fillAnswer || '',
                    explanation: q.explanation || '',
                    explanation_image_url: null
                };
            });

            // Batch insert 150 at a time
            const BATCH = 150;
            for (let i = 0; i < rows.length; i += BATCH) {
                const chunk = rows.slice(i, i + BATCH);
                await sbFetch('questions', {
                    method: 'POST',
                    headers: { 'Prefer': 'return=minimal' },
                    body: JSON.stringify(chunk)
                });
            }
            totalQuestions += rows.length;
            console.log(`    Quiz: ${lesson.title} (${rows.length} câu)`);
        }
    }

    console.log('\n=== MIGRATION COMPLETE ===');
    console.log(`Courses: ${totalCourses} | Sections: ${totalSections} | Lessons: ${totalLessons} | Questions: ${totalQuestions}`);
}

main().catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
});
