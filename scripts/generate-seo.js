#!/usr/bin/env node
/**
 * Generate static SEO course landing pages (khoa-hoc/<slug>.html)
 * and sitemap.xml directly from live public Supabase catalog.
 *
 * Usage: node scripts/generate-seo.js
 */
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const SITE_URL = 'https://hunghust5100.github.io/hnue-tracnghiem';
const SITE_NAME = 'Làm Chủ Một Đêm';
const SUPABASE_URL = 'https://sialanjahpdhsvvpzdxy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_KR7Ez2FyIWkjAaUvb6peUw_T9gGZsyA';
const CSS_VER = '18';

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function cleanLabel(text) {
    if (!text) return '';
    return String(text)
        .replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D\s]+/gu, '')
        .trim() || String(text).trim();
}

function formatNumber(n) {
    return Number(n || 0).toLocaleString('vi-VN');
}

async function sbRpc(fn, body = {}) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: {
            apikey: SUPABASE_ANON_KEY,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`RPC ${fn} failed: ${res.status}`);
    return res.json();
}

async function sbSelect(table, query) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
        headers: { apikey: SUPABASE_ANON_KEY }
    });
    if (!res.ok) throw new Error(`SELECT ${table} failed: ${res.status}`);
    return res.json();
}

function buildCoursePageHtml(course, sections, lessons, allCourses) {
    const titleClean = cleanLabel(course.title);
    const school = (course.school || 'HNUE').toUpperCase();
    const qCount = formatNumber(course.total_questions);
    const quizCount = Number(course.quiz_count || 0);
    const theoryCount = Number(course.theory_count || 0);
    const sectionCount = Number(course.section_count || sections.length || 0);
    const isFree = Number(course.price_points || 0) === 0;
    const trialLimit = Number(course.free_trial_limit || 0);
    const canonical = `${SITE_URL}/khoa-hoc/${encodeURIComponent(course.slug)}`;
    const ogImage = course.cover_image_url || `${SITE_URL}/assets/og-cover.png`;

    const metaTitle = `${titleClean} (${school}) — Trắc nghiệm & Thi thử | ${SITE_NAME}`;
    const metaDesc = course.description
        ? `${course.description} Gồm ${quizCount} bộ đề, ${qCount} câu hỏi ôn tập có đáp án và giải thích chi tiết trên ${SITE_NAME}.`
        : `Ôn thi trắc nghiệm môn ${titleClean} (${school}) gồm ${quizCount} bộ đề và ${qCount} câu hỏi có đáp án, giải thích chi tiết trên ${SITE_NAME}.`;

    const bySection = new Map();
    sections.forEach(s => bySection.set(s.id, []));
    const ungrouped = [];
    lessons.forEach(l => {
        if (l.section_id && bySection.has(l.section_id)) bySection.get(l.section_id).push(l);
        else ungrouped.push(l);
    });

    const renderLessonRow = (l, idx) => {
        const isTheory = l.type === 'theory';
        const lTitle = cleanLabel(l.title);
        const targetHref = isFree
            ? (isTheory ? `../#/lesson/${l.id}` : `../#/quiz/${l.id}?mode=instant`)
            : `../#/course/${encodeURIComponent(course.slug)}`;
        const numStr = String(idx + 1).padStart(2, '0');
        return `
            <a href="${targetHref}" class="lesson-item-card">
                <div class="lesson-item-left">
                    <span class="lesson-num">${numStr}</span>
                    <div class="lesson-item-info">
                        <div class="lesson-item-title">
                            <span>${escapeHtml(lTitle)}</span>
                            ${isTheory ? '<span class="badge badge-info">Lý thuyết</span>' : ''}
                        </div>
                        ${!isTheory && l.question_count ? `<div class="lesson-item-desc">${formatNumber(l.question_count)} câu hỏi</div>` : ''}
                    </div>
                </div>
                <div class="lesson-item-right">
                    <span class="lesson-cta"><span class="lesson-cta-text">${isTheory ? 'Đọc bài' : 'Làm bài'}</span> &rarr;</span>
                </div>
            </a>`;
    };

    const sectionsHtml = sections.map(sec => {
        const items = bySection.get(sec.id) || [];
        return `
            <section class="course-section-accordion open">
                <div class="cs-acc-header" style="cursor:default;">
                    <div class="cs-acc-left">
                        <h2 style="font-size:0.96rem; font-weight:700;">${escapeHtml(cleanLabel(sec.title))}</h2>
                        <span class="cs-acc-count">${items.length}</span>
                    </div>
                </div>
                <div class="cs-acc-body" style="display:flex;">
                    ${items.map((item, i) => renderLessonRow(item, i)).join('')}
                </div>
            </section>`;
    }).join('');

    const ungroupedHtml = ungrouped.length ? `
        <section class="course-section-accordion open">
            <div class="cs-acc-header" style="cursor:default;">
                <div class="cs-acc-left">
                    <h2 style="font-size:0.96rem; font-weight:700;">Nội dung khóa học</h2>
                    <span class="cs-acc-count">${ungrouped.length}</span>
                </div>
            </div>
            <div class="cs-acc-body" style="display:flex;">
                ${ungrouped.map((item, i) => renderLessonRow(item, i)).join('')}
            </div>
        </section>` : '';

    const otherCourses = allCourses.filter(c => c.slug !== course.slug);
    const relatedHtml = otherCourses.length ? `
        <section style="margin-top:28px;">
            <div class="curriculum-bar">
                <h2 class="curriculum-heading">Các khóa học khác</h2>
                <a href="../" style="font-size:0.84rem; font-weight:700; color:var(--primary);">Xem tất cả &rarr;</a>
            </div>
            <div class="courses-square-grid" style="grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));">
                ${otherCourses.map(oc => `
                    <a href="./${encodeURIComponent(oc.slug)}" class="course-square-card">
                        <div class="course-card-body">
                            <div style="margin-bottom:8px;"><span class="badge badge-neutral">${escapeHtml(oc.school)}</span></div>
                            <h3 class="course-card-title">${escapeHtml(cleanLabel(oc.title))}</h3>
                            <div class="course-card-stats">
                                <span>${oc.quiz_count} đề</span>
                                <span class="stat-dot">&middot;</span>
                                <span>${formatNumber(oc.total_questions)} câu hỏi</span>
                            </div>
                        </div>
                        <div class="course-card-footer">
                            <span>Xem khóa học</span>
                            <span>&rarr;</span>
                        </div>
                    </a>
                `).join('')}
            </div>
        </section>` : '';

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Course',
                name: `${titleClean} (${school})`,
                description: metaDesc,
                url: canonical,
                inLanguage: 'vi',
                provider: {
                    '@type': 'Organization',
                    name: SITE_NAME,
                    url: `${SITE_URL}/`
                },
                offers: {
                    '@type': 'Offer',
                    price: Number(course.price_points || 0),
                    priceCurrency: 'VND',
                    availability: 'https://schema.org/InStock',
                    category: isFree ? 'Free' : 'Paid'
                }
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Khóa học', item: `${SITE_URL}/` },
                    { '@type': 'ListItem', position: 2, name: `${titleClean} (${school})`, item: canonical }
                ]
            },
            {
                '@type': 'FAQPage',
                mainEntity: [
                    {
                        '@type': 'Question',
                        name: `Khóa học trắc nghiệm ${titleClean} (${school}) có bao nhiêu câu hỏi?`,
                        acceptedAnswer: {
                            '@type': 'Answer',
                            text: `Khóa học gồm ${sectionCount} phần, ${quizCount} bộ đề trắc nghiệm${theoryCount > 0 ? `, ${theoryCount} bài đọc lý thuyết` : ''} với tổng cộng ${qCount} câu hỏi kèm đáp án và giải thích chi tiết.`
                        }
                    },
                    {
                        '@type': 'Question',
                        name: `Khóa học ${titleClean} có miễn phí hoặc học thử không?`,
                        acceptedAnswer: {
                            '@type': 'Answer',
                            text: isFree
                                ? `Khóa học ${titleClean} hoàn toàn miễn phí trên Làm Chủ Một Đêm, hỗ trợ luyện từng chương và thi thử tính giờ.`
                                : (trialLimit > 0
                                    ? `Khóa học có học phí ${formatNumber(course.price_points)} Point (1.000 Point = 1.000 VNĐ) và hỗ trợ ${trialLimit} lượt học thử miễn phí sau khi đăng nhập Google.`
                                    : `Khóa học có học phí ${formatNumber(course.price_points)} Point (1.000 Point = 1.000 VNĐ) trên Làm Chủ Một Đêm.`)
                        }
                    }
                ]
            }
        ]
    };

    return `<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>${escapeHtml(metaTitle)}</title>
    <meta name="description" content="${escapeHtml(metaDesc)}">
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
    <meta name="theme-color" content="#ffffff">
    <link rel="canonical" href="${canonical}">

    <!-- Open Graph / Zalo / Facebook -->
    <meta property="og:type" content="website">
    <meta property="og:locale" content="vi_VN">
    <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">
    <meta property="og:title" content="${escapeHtml(metaTitle)}">
    <meta property="og:description" content="${escapeHtml(metaDesc)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${escapeHtml(ogImage)}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${escapeHtml(titleClean)} — ${escapeHtml(SITE_NAME)}">

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(metaTitle)}">
    <meta name="twitter:description" content="${escapeHtml(metaDesc)}">
    <meta name="twitter:image" content="${escapeHtml(ogImage)}">

    <!-- Icons -->
    <link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
    <link rel="apple-touch-icon" sizes="180x180" href="../assets/apple-touch-icon.png">
    <link rel="manifest" href="../site.webmanifest">

    <!-- Fonts & Styles -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../css/styles.css?v=${CSS_VER}">

    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
    <header class="site-header">
        <div class="container header-inner">
            <a href="../" class="header-brand">
                <img src="../assets/logo.svg" alt="Logo ${escapeHtml(SITE_NAME)}" class="header-logo" width="36" height="36">
                <span class="brand-title">${escapeHtml(SITE_NAME)}</span>
            </a>
            <nav class="header-nav" aria-label="Điều hướng chính">
                <a href="../" class="header-nav-link active">Khóa học</a>
                <a href="../#/nap-point" class="header-nav-link">Ủng hộ &amp; Nạp Point</a>
            </nav>
            <div class="header-right">
                <a href="../#/course/${encodeURIComponent(course.slug)}" class="btn btn-primary btn-sm">Vào học ngay</a>
            </div>
        </div>
    </header>

    <main class="app-main">
        <div class="container">
            <nav class="breadcrumb" aria-label="Breadcrumb">
                <a href="../">Khóa học</a>
                <span class="crumb-sep">/</span>
                <span>${escapeHtml(school)}</span>
                <span class="crumb-sep">/</span>
                <span class="crumb-current">${escapeHtml(titleClean)}</span>
            </nav>

            <div class="course-detail-layout">
                <div class="course-main-col">
                    <div class="course-header-block">
                        <div class="course-hero-badges">
                            <span class="badge badge-neutral">${escapeHtml(school)}</span>
                            ${isFree ? '<span class="badge badge-success">Miễn phí</span>' : `<span class="badge badge-warning">${formatNumber(course.price_points)} Point</span>`}
                            ${!isFree && trialLimit > 0 ? `<span class="badge badge-primary">Học thử ${trialLimit} lượt</span>` : ''}
                        </div>
                        <h1 class="course-hero-title">${escapeHtml(titleClean)}</h1>
                        ${course.description ? `<p class="course-hero-desc">${escapeHtml(course.description)}</p>` : ''}
                        <div class="course-hero-stats">
                            <span><strong>${sectionCount}</strong> phần</span>
                            <span class="stat-dot">&middot;</span>
                            <span><strong>${quizCount}</strong> bộ đề</span>
                            ${theoryCount > 0 ? `<span class="stat-dot">&middot;</span><span><strong>${theoryCount}</strong> bài đọc</span>` : ''}
                            <span class="stat-dot">&middot;</span>
                            <span><strong>${qCount}</strong> câu hỏi</span>
                        </div>
                    </div>

                    <div class="course-curriculum-wrap">
                        <div class="curriculum-bar">
                            <h2 class="curriculum-heading">Danh sách bộ đề &amp; chương học</h2>
                            <span class="admin-cell-sub">${lessons.length} bài học</span>
                        </div>
                        ${sectionsHtml}
                        ${ungroupedHtml}
                    </div>
                </div>

                <aside class="course-side-col">
                    <div class="course-side-card">
                        <div class="course-side-body">
                            <div class="course-price-block">
                                <div class="course-price-value ${isFree ? 'is-free' : ''}">${isFree ? 'Miễn phí' : `${formatNumber(course.price_points)} Point`}</div>
                                <div class="course-price-sub">${isFree ? 'Truy cập toàn bộ nội dung' : '1.000 Point = 1.000 VNĐ'}</div>
                            </div>
                            ${!isFree && trialLimit > 0 ? `<div class="course-side-notice">Đăng nhập Google để nhận <strong>${trialLimit} lượt học thử</strong> miễn phí.</div>` : ''}
                            <div class="course-side-actions">
                                <a href="../#/course/${encodeURIComponent(course.slug)}" class="btn btn-primary">Mở phòng luyện đề &amp; Thi thử</a>
                                ${!isFree ? `<a href="../#/nap-point" class="btn btn-secondary">Hướng dẫn nạp Point</a>` : `<a href="../" class="btn btn-secondary">Xem các khóa học khác</a>`}
                            </div>
                            <div class="course-facts-list">
                                <div class="course-fact-row"><span class="course-fact-label">Trường</span><span class="course-fact-val">${escapeHtml(school)}</span></div>
                                <div class="course-fact-row"><span class="course-fact-label">Số phần</span><span class="course-fact-val">${sectionCount}</span></div>
                                <div class="course-fact-row"><span class="course-fact-label">Bộ đề trắc nghiệm</span><span class="course-fact-val">${quizCount}</span></div>
                                <div class="course-fact-row"><span class="course-fact-label">Tổng câu hỏi</span><span class="course-fact-val">${qCount}</span></div>
                            </div>
                        </div>
                    </div>
                </aside>
            </div>

            ${relatedHtml}
        </div>
    </main>

    <footer class="site-footer">
        <div class="container footer-minimal">
            <span>&copy; 2026 ${escapeHtml(SITE_NAME)}</span>
            <div class="footer-links">
                <a href="../#/nap-point">Ủng hộ &amp; Nạp Point</a>
                <a href="../policy">Chính sách bảo mật</a>
                <a href="../terms">Điều khoản sử dụng</a>
            </div>
        </div>
    </footer>
</body>
</html>
`;
}

async function main() {
    const courses = await sbRpc('get_courses_catalog');
    const outDir = path.join(REPO_ROOT, 'khoa-hoc');
    fs.mkdirSync(outDir, { recursive: true });

    const today = new Date().toISOString().slice(0, 10);
    const sitemapEntries = [
        { loc: `${SITE_URL}/`, lastmod: today, changefreq: 'weekly', priority: '1.0' }
    ];

    for (const c of courses) {
        const [sections, lessons] = await Promise.all([
            sbSelect('course_sections', `course_id=eq.${c.id}&order=sort_order.asc`),
            sbRpc('get_course_outline', { p_course_id: c.id })
        ]);
        const html = buildCoursePageHtml(c, sections || [], lessons || [], courses);
        const filePath = path.join(outDir, `${c.slug}.html`);
        fs.writeFileSync(filePath, html, 'utf8');
        console.log(`Generated khoa-hoc/${c.slug}.html (${(lessons || []).length} lessons)`);

        sitemapEntries.push({
            loc: `${SITE_URL}/khoa-hoc/${encodeURIComponent(c.slug)}`,
            lastmod: today,
            changefreq: 'weekly',
            priority: '0.9'
        });
    }

    sitemapEntries.push(
        { loc: `${SITE_URL}/policy`, lastmod: today, changefreq: 'yearly', priority: '0.3' },
        { loc: `${SITE_URL}/terms`, lastmod: today, changefreq: 'yearly', priority: '0.3' }
    );

    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;

    fs.writeFileSync(path.join(REPO_ROOT, 'sitemap.xml'), sitemapXml, 'utf8');
    console.log(`Generated sitemap.xml (${sitemapEntries.length} URLs)`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
