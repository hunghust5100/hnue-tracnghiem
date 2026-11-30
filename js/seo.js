/* ========================================================
   DYNAMIC RUNTIME SEO MANAGER (SPA Title, Meta, Canonical,
   Robots, Open Graph, Twitter Card & JSON-LD Structured Data)
======================================================== */
(function () {
    const SITE_URL = 'https://hunghust5100.github.io/hnue-tracnghiem';
    const SITE_NAME = (window.APP_CONFIG && window.APP_CONFIG.SITE_NAME) || 'Làm Chủ Một Đêm';
    const DEFAULT_IMAGE = `${SITE_URL}/assets/og-cover.png`;
    const DEFAULT_TITLE = 'Làm Chủ Một Đêm — Ôn thi Trắc nghiệm & Khóa học HNUE, HUST';
    const DEFAULT_DESC = 'Hệ thống ôn thi trắc nghiệm trực tuyến cho sinh viên HNUE & HUST: Giáo dục học, Chủ nghĩa Xã hội Khoa học (CNXH), Quản trị học đại cương, Thống kê Xã hội học — có giải thích chi tiết và thi thử tính giờ.';

    function setMetaByName(name, content) {
        if (content == null) return;
        let el = document.querySelector(`meta[name="${name}"]`);
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute('name', name);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    }

    function setMetaByProp(prop, content) {
        if (content == null) return;
        let el = document.querySelector(`meta[property="${prop}"]`);
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute('property', prop);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    }

    function setCanonical(url) {
        if (!url) return;
        let link = document.querySelector('link[rel="canonical"]');
        if (!link) {
            link = document.createElement('link');
            link.setAttribute('rel', 'canonical');
            document.head.appendChild(link);
        }
        link.setAttribute('href', url);
    }

    function setJsonLd(graph) {
        let script = document.getElementById('dynamic-seo-ld');
        if (!graph) {
            if (script) script.remove();
            return;
        }
        if (!script) {
            script = document.createElement('script');
            script.type = 'application/ld+json';
            script.id = 'dynamic-seo-ld';
            document.head.appendChild(script);
        }
        script.textContent = JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': Array.isArray(graph) ? graph : [graph]
        });
    }

    function updateMeta({
        title = DEFAULT_TITLE,
        description = DEFAULT_DESC,
        canonical = `${SITE_URL}/`,
        robots = 'index, follow, max-image-preview:large, max-snippet:-1',
        ogType = 'website',
        image = DEFAULT_IMAGE,
        jsonLd = null
    } = {}) {
        document.title = title;
        setMetaByName('description', description);
        setMetaByName('robots', robots);
        setCanonical(canonical);

        setMetaByProp('og:type', ogType);
        setMetaByProp('og:site_name', SITE_NAME);
        setMetaByProp('og:title', title);
        setMetaByProp('og:description', description);
        setMetaByProp('og:url', canonical);
        setMetaByProp('og:image', image || DEFAULT_IMAGE);

        setMetaByName('twitter:title', title);
        setMetaByName('twitter:description', description);
        setMetaByName('twitter:image', image || DEFAULT_IMAGE);

        setJsonLd(jsonLd);
    }

    function setHome(courses = []) {
        const totalQ = courses.reduce((acc, c) => acc + Number(c.total_questions || 0), 0);
        const courseList = courses.map((c, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${SITE_URL}/khoa-hoc/${encodeURIComponent(c.slug)}`,
            name: `${window.cleanLabel ? window.cleanLabel(c.title) : c.title} (${c.school})`
        }));

        updateMeta({
            title: DEFAULT_TITLE,
            description: totalQ > 0
                ? `Ôn thi trắc nghiệm trực tuyến với ${totalQ.toLocaleString('vi-VN')}+ câu hỏi dành cho sinh viên HNUE & HUST: Giáo dục học, CNXH, Quản trị học đại cương, Thống kê Xã hội học.`
                : DEFAULT_DESC,
            canonical: `${SITE_URL}/`,
            jsonLd: courseList.length ? [{
                '@type': 'ItemList',
                name: 'Danh sách khóa học trắc nghiệm Làm Chủ Một Đêm',
                numberOfItems: courseList.length,
                itemListElement: courseList
            }] : null
        });
    }

    function setSchool(school, courses = []) {
        if (!school) return;
        const code = String(school.code || '').toUpperCase();
        const name = school.name || code;
        const totalQ = courses.reduce((acc, c) => acc + Number(c.total_questions || 0), 0);
        const courseList = courses.map((c, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${SITE_URL}/khoa-hoc/${encodeURIComponent(c.slug)}`,
            name: `${window.cleanLabel ? window.cleanLabel(c.title) : c.title} (${code})`
        }));
        const schoolUrl = `${SITE_URL}/#/truong/${encodeURIComponent(school.slug || code.toLowerCase())}`;
        const title = `${code} — ${name} | Khóa học & Ôn thi Trắc nghiệm | ${SITE_NAME}`;
        const description = school.description
            ? `${school.description} Hiện có ${courses.length} khóa học và ${totalQ.toLocaleString('vi-VN')}+ câu hỏi ôn tập.`
            : `Danh sách ${courses.length} khóa học và ${totalQ.toLocaleString('vi-VN')}+ câu hỏi ôn thi trắc nghiệm dành cho sinh viên ${name} (${code}) trên ${SITE_NAME}.`;

        const graph = [
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Khóa học', item: `${SITE_URL}/` },
                    { '@type': 'ListItem', position: 2, name: `${code} — ${name}`, item: schoolUrl }
                ]
            }
        ];
        if (courseList.length) {
            graph.push({
                '@type': 'ItemList',
                name: `Danh sách khóa học ${name} (${code})`,
                numberOfItems: courseList.length,
                itemListElement: courseList
            });
        }

        updateMeta({
            title,
            description,
            canonical: `${SITE_URL}/`,
            jsonLd: graph
        });
    }

    function setCourse(course, schoolObj = null) {
        if (!course) return;
        const cleanTitle = window.cleanLabel ? window.cleanLabel(course.title) : course.title;
        const school = course.school || 'HNUE';
        const schoolFullName = schoolObj && schoolObj.name ? `${school} — ${schoolObj.name}` : school;
        const schoolUrl = `${SITE_URL}/#/truong/${encodeURIComponent((schoolObj && schoolObj.slug) || String(school).toLowerCase())}`;
        const qCount = Number(course.total_questions || 0).toLocaleString('vi-VN');
        const quizCount = Number(course.quiz_count || 0);
        const canonical = `${SITE_URL}/khoa-hoc/${encodeURIComponent(course.slug)}`;
        const title = `${cleanTitle} (${school}) — Trắc nghiệm & Thi thử | ${SITE_NAME}`;
        const description = course.description
            ? `${course.description} (${quizCount} bộ đề, ${qCount} câu hỏi ôn tập có giải thích chi tiết).`
            : `Ôn tập trắc nghiệm môn ${cleanTitle} (${school}) gồm ${quizCount} bộ đề và ${qCount} câu hỏi có đáp án, giải thích chi tiết.`;

        updateMeta({
            title,
            description,
            canonical,
            image: course.cover_image_url || DEFAULT_IMAGE,
            jsonLd: [
                {
                    '@type': 'Course',
                    name: `${cleanTitle} (${school})`,
                    description,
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
                        category: Number(course.price_points || 0) === 0 ? 'Free' : 'Paid'
                    }
                },
                {
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        { '@type': 'ListItem', position: 1, name: 'Khóa học', item: `${SITE_URL}/` },
                        { '@type': 'ListItem', position: 2, name: schoolFullName, item: schoolUrl },
                        { '@type': 'ListItem', position: 3, name: cleanTitle, item: canonical }
                    ]
                }
            ]
        });
    }

    function setQuiz(quizTitle, course) {
        const cleanQuiz = window.cleanLabel ? window.cleanLabel(quizTitle || 'Bài trắc nghiệm') : (quizTitle || 'Bài trắc nghiệm');
        const courseName = course ? (window.cleanLabel ? window.cleanLabel(course.title) : course.title) : '';
        const canonical = course ? `${SITE_URL}/khoa-hoc/${encodeURIComponent(course.slug)}` : `${SITE_URL}/`;
        updateMeta({
            title: courseName ? `${cleanQuiz} — ${courseName} | ${SITE_NAME}` : `${cleanQuiz} | ${SITE_NAME}`,
            description: courseName
                ? `Làm bài trắc nghiệm "${cleanQuiz}" thuộc khóa học ${courseName} trên ${SITE_NAME} — chấm điểm tự động và xem giải thích chi tiết.`
                : `Làm bài trắc nghiệm trực tuyến "${cleanQuiz}" trên ${SITE_NAME}.`,
            canonical
        });
    }

    function setTheory(lesson, course) {
        if (!lesson) return;
        const cleanLesson = window.cleanLabel ? window.cleanLabel(lesson.title) : lesson.title;
        const courseName = course ? (window.cleanLabel ? window.cleanLabel(course.title) : course.title) : '';
        const canonical = course ? `${SITE_URL}/khoa-hoc/${encodeURIComponent(course.slug)}` : `${SITE_URL}/`;
        updateMeta({
            title: courseName ? `${cleanLesson} — ${courseName} | ${SITE_NAME}` : `${cleanLesson} | ${SITE_NAME}`,
            description: lesson.description || `Bài đọc lý thuyết "${cleanLesson}" thuộc khóa học ${courseName} trên ${SITE_NAME}.`,
            canonical,
            ogType: 'article'
        });
    }

    function setSupport() {
        updateMeta({
            title: `Ủng hộ & Nạp Point — ${SITE_NAME}`,
            description: 'Hướng dẫn nạp Point (1.000 Point = 1.000 VNĐ) qua VietQR TPBank và Zalo Admin để mở khóa khóa học trên Làm Chủ Một Đêm.',
            canonical: `${SITE_URL}/`
        });
    }

    function setAdmin() {
        updateMeta({
            title: `Quản trị hệ thống — ${SITE_NAME}`,
            description: 'Trang quản trị nội bộ hệ thống Làm Chủ Một Đêm.',
            canonical: `${SITE_URL}/`,
            robots: 'noindex, nofollow'
        });
    }

    window.AppSEO = {
        SITE_URL,
        updateMeta,
        setHome,
        setSchool,
        setCourse,
        setQuiz,
        setTheory,
        setSupport,
        setAdmin
    };
})();
