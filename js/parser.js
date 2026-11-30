/* ========================================================
   QUESTION TEXT PARSER, LATEX & MARKDOWN HELPERS
======================================================== */
function parseQuizText(rawText) {
    const normalized = String(rawText || '').replace(/\r\n/g, '\n');
    const sections = normalized.split(/(?=^Câu\s+\d+:)/m);
    const parsedQuestions = [];

    sections.forEach(section => {
        const content = section.trim();
        if (!content) return;

        const headerMatch = content.match(/^Câu\s+(\d+):\s*([\s\S]*?)$/m);
        if (!headerMatch) return;
        const qId = headerMatch[1];

        let mainPart = content;
        let explanation = "";
        const expIndex = content.search(/Giải thích:/i);
        if (expIndex !== -1) {
            explanation = content.substring(expIndex + "Giải thích:".length).trim();
            mainPart = content.substring(0, expIndex).trim();
        }

        // Optional inline image tags: [IMG: https://...]
        let imageUrl = null;
        let explanationImageUrl = null;
        const qImgMatch = mainPart.match(/\[IMG:\s*(https?:\/\/[^\]\s]+)\s*\]/i);
        if (qImgMatch) {
            imageUrl = qImgMatch[1].trim();
            mainPart = mainPart.replace(qImgMatch[0], '').trim();
        }
        const eImgMatch = explanation.match(/\[IMG:\s*(https?:\/\/[^\]\s]+)\s*\]/i);
        if (eImgMatch) {
            explanationImageUrl = eImgMatch[1].trim();
            explanation = explanation.replace(eImgMatch[0], '').trim();
        }

        const lines = mainPart.split('\n').map(l => l.trim());
        let questionText = "";
        let options = [];
        let correctAnswers = [];
        let fillAnswer = "";
        let isFillType = false;

        if (/Đáp số:/i.test(mainPart)) {
            isFillType = true;
            const fillMatch = mainPart.match(/Đáp số:\s*([\s\S]*?)$/i);
            if (fillMatch) fillAnswer = fillMatch[1].trim();

            const qBodyLines = [];
            for (let line of lines) {
                if (/^Đáp số:/i.test(line)) break;
                if (/^Câu\s+\d+:/i.test(line)) {
                    qBodyLines.push(line.replace(/^Câu\s+\d+:\s*/i, ""));
                } else { qBodyLines.push(line); }
            }
            questionText = qBodyLines.join('\n').trim();
        } else {
            const isTrueFalseFormat = lines.some(l => /^\*?[a-zA-Z]\)\s+/i.test(l));

            if (isTrueFalseFormat) {
                const qBodyLines = [];
                for (let line of lines) {
                    const tfMatch = line.match(/^(\*?)([a-zA-Z])\)\s+([\s\S]*)$/);
                    if (tfMatch) {
                        const isCorrectTF = tfMatch[1] === '*';
                        const letter = tfMatch[2].toUpperCase();
                        let optText = tfMatch[3].trim();
                        let isDung = false;

                        const dungMatch = optText.match(/->\s*\[?(ĐÚNG|SAI)\]?/i) || optText.match(/\s*\[?(ĐÚNG|SAI)\]?\s*$/i);
                        if (dungMatch) {
                            isDung = dungMatch[1].toUpperCase() === 'ĐÚNG';
                            optText = optText.replace(/->\s*\[?(ĐÚNG|SAI)\]?/i, '').replace(/\s*\[?(ĐÚNG|SAI)\]?\s*$/i, '').trim();
                        } else {
                            isDung = isCorrectTF;
                        }

                        options.push({ letter: letter, text: optText, isDung: isDung });
                        if (isDung) correctAnswers.push(letter);
                    } else {
                        if (/^Câu\s+\d+:/i.test(line)) {
                            qBodyLines.push(line.replace(/^Câu\s+\d+:\s*/i, ""));
                        } else { qBodyLines.push(line); }
                    }
                }
                questionText = qBodyLines.join('\n').trim();
            } else {
                const qBodyLines = [];
                for (let line of lines) {
                    const optMatch = line.match(/^(\*?)([A-Fa-f])\.\s*([\s\S]*)$/);
                    if (optMatch) {
                        const isCorrect = optMatch[1] === '*';
                        const letter = optMatch[2].toUpperCase();
                        const optText = optMatch[3].trim();
                        options.push({ letter: letter, text: optText, isCorrect: isCorrect });
                        if (isCorrect) correctAnswers.push(letter);
                    } else {
                        if (/^Câu\s+\d+:/i.test(line)) {
                            qBodyLines.push(line.replace(/^Câu\s+\d+:\s*/i, ""));
                        } else { qBodyLines.push(line); }
                    }
                }
                questionText = qBodyLines.join('\n').trim();
            }
        }

        let finalType = "single";
        if (isFillType) finalType = "fill";
        else if (options.length > 0 && options.every(o => typeof o.isDung === 'boolean')) finalType = "truefalse";
        else if (correctAnswers.length > 1) finalType = "multiple";

        parsedQuestions.push({
            id: qId,
            type: finalType,
            question: questionText,
            image_url: imageUrl,
            options: options,
            correctAnswers: correctAnswers,
            fillAnswer: fillAnswer,
            explanation: explanation,
            explanation_image_url: explanationImageUrl,
            userAnswers: [],
            userTFAnswers: {},
            isGraded: false,
            isCorrect: false
        });
    });
    return parsedQuestions;
}

/* Convert database question row into runtime quiz question object */
function dbQuestionToRuntime(row, index) {
    const type = row.question_type || 'single';
    const rawOptions = Array.isArray(row.options) ? row.options : [];
    const options = rawOptions.map(o => ({
        letter: String(o.letter || '').toUpperCase(),
        text: String(o.text || ''),
        isCorrect: Boolean(o.isCorrect),
        isDung: typeof o.isDung === 'boolean' ? o.isDung : undefined,
        image_url: o.image_url || null
    }));

    const correctAnswers = [];
    if (type === 'truefalse') {
        options.forEach(o => { if (o.isDung) correctAnswers.push(o.letter); });
    } else if (type !== 'fill') {
        options.forEach(o => { if (o.isCorrect) correctAnswers.push(o.letter); });
    }

    return {
        dbId: row.id || null,
        id: String(index + 1),
        type,
        question: row.question_text || '',
        image_url: row.image_url || null,
        options,
        correctAnswers,
        fillAnswer: row.fill_answer || '',
        explanation: row.explanation || '',
        explanation_image_url: row.explanation_image_url || null,
        userAnswers: [],
        userTFAnswers: {},
        isGraded: false,
        isCorrect: false
    };
}

function normalizeString(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/,/g, ".")
        .replace(/\s+/g, "");
}

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function slugifyVN(text) {
    return String(text || '')
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || ('course-' + Date.now());
}

function formatTextWithLineBreaks(rawText) {
    const normalized = String(rawText || '')
        .replace(/\r\n?/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n');

    // Protect multi-line display math blocks ($$...$$ and \[...\]) so KaTeX parses them intact
    const mathTokens = [];
    const withPlaceholders = normalized.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]/g, (match) => {
        const idx = mathTokens.length;
        mathTokens.push(escapeHTML(match));
        return `@@EXP_MATH_${idx}@@`;
    });

    const escaped = escapeHTML(withPlaceholders).replace(/\n/g, '<br>');
    return escaped.replace(/@@EXP_MATH_(\d+)@@/g, (_, idx) => mathTokens[Number(idx)] || '');
}

function formatExplanationHTML(expText) {
    if (!expText || !String(expText).trim()) {
        return '<div class="exp-plain-text">Không có giải thích cụ thể.</div>';
    }

    const cleaned = String(expText)
        .replace(/\r\n?/g, '\n')
        .replace(/\n+\s*---\s*$/, '')
        .trim();

    if (!cleaned) {
        return '<div class="exp-plain-text">Không có giải thích cụ thể.</div>';
    }

    const hasItems = /(?:^|\n)\s*(?:-\s*)?[a-d]\)|\s+-\s*[a-d]\)/i.test(cleaned);

    if (hasItems) {
        const parts = cleaned
            .split(/(?=(?:^|\n)\s*(?:-\s*)?[a-d]\)|\s+-\s*[a-d]\))/i)
            .filter(p => p && p.trim());
        let html = '<div class="exp-structured-list">';

        parts.forEach(part => {
            const cleanPart = part.replace(/^\s*-\s*/, '').trim();
            const itemMatch = cleanPart.match(/^([a-d]\))\s*(ĐÚNG|SAI)?[.:]?\s*([\s\S]*)$/i);

            if (itemMatch) {
                const letter = itemMatch[1].toLowerCase();
                const keyWord = itemMatch[2] ? itemMatch[2].toUpperCase() : '';
                const detail = itemMatch[3].trim();

                let keyBadge = '';
                if (keyWord === 'ĐÚNG') {
                    keyBadge = `<span class="exp-key-badge exp-badge-dung">✓ ĐÚNG</span>`;
                } else if (keyWord === 'SAI') {
                    keyBadge = `<span class="exp-key-badge exp-badge-sai">✕ SAI</span>`;
                }

                html += `
                    <div class="exp-structured-item">
                        <div class="exp-item-header">
                            <span class="exp-item-letter">${letter}</span>
                            ${keyBadge}
                        </div>
                        <div class="exp-item-text">${formatTextWithLineBreaks(detail)}</div>
                    </div>`;
            } else {
                html += `<div class="exp-plain-text">${formatTextWithLineBreaks(cleanPart)}</div>`;
            }
        });

        html += '</div>';
        return html;
    }

    return `<div class="exp-plain-text">${formatTextWithLineBreaks(cleaned)}</div>`;
}

/* Safe KaTeX rendering helper */
function renderMathInElementSafe(targetEl) {
    if (typeof window.renderMathInElement !== 'function') return;
    const el = targetEl || document.getElementById('app-main');
    if (!el) return;
    try {
        window.renderMathInElement(el, {
            delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '\\[', right: '\\]', display: true },
                { left: '$', right: '$', display: false },
                { left: '\\(', right: '\\)', display: false }
            ],
            ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'annotation'],
            throwOnError: false,
            strict: false
        });
    } catch (e) {
        console.warn('KaTeX render warning:', e);
    }
}

/* Render Markdown safely while protecting LaTeX expressions from Markdown parsing */
function renderMarkdownWithMath(mdText) {
    const raw = String(mdText || '');
    if (!raw.trim()) return '<p class="empty-note">Nội dung bài đọc đang được cập nhật.</p>';

    // Protect fenced code blocks and math blocks before marked() parses underscores/asterisks
    const mathTokens = [];
    let protectedText = raw.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?!\s)\$/g, (match) => {
        const idx = mathTokens.length;
        mathTokens.push(match);
        return `@@MATH_TOKEN_${idx}@@`;
    });

    let html = '';
    if (typeof window.marked !== 'undefined' && typeof window.marked.parse === 'function') {
        html = window.marked.parse(protectedText, { breaks: true, gfm: true });
    } else {
        html = `<div style="white-space: pre-wrap;">${escapeHTML(protectedText)}</div>`;
    }

    if (typeof window.DOMPurify !== 'undefined' && typeof window.DOMPurify.sanitize === 'function') {
        html = window.DOMPurify.sanitize(html, {
            ADD_ATTR: ['target', 'rel', 'loading']
        });
    }

    // Restore math tokens safely (HTML-escaped so < and > inside math stay valid DOM text)
    html = html.replace(/@@MATH_TOKEN_(\d+)@@/g, (_, idx) => escapeHTML(mathTokens[Number(idx)] || ''));
    return html;
}
