export const glossaryEntries = [
    { term: 'コンポーネント', definition: 'UIを独立した部品として再利用できるようにした設計単位です。', topic: 'UI設計', keywords: ['UI', 'フロントエンド', 'React', 'Vue'] },
    { term: '状態管理', definition: 'UIの値や表示が変わるときに、その変化を管理する考え方です。', topic: 'アプリ設計', keywords: ['状態', 'フロントエンド', 'アプリ設計'] },
    { term: 'API', definition: 'アプリと外部サービスのやり取りをつなぐ窓口です。', topic: 'API・バックエンド', keywords: ['API', 'バックエンド', 'サーバー'] },
    { term: 'SSR', definition: 'サーバー側でHTMLを生成して返すレンダリング方式です。', topic: '表示最適化', keywords: ['SSR', '表示速度', 'レンダリング'] },
];
const HISTORY_KEY = 'NUYE.history.v1';
const GLOSSARY_KEY = 'NUYE.saved-glossary.v1';
const LEARNING_KEY = 'NUYE.learning-signals.v1';
export const articleStyles = [
    { id: 'report', label: 'レポート風', description: '要点と根拠を整理して、簡潔にまとめる' },
    { id: 'textbook', label: '参考書風', description: '用語や仕組みを順を追って丁寧に解説する' },
    { id: 'manga', label: '漫画風', description: '会話や場面描写を使って、親しみやすく伝える' },
];

function readLearningSignals() {
    const stored = JSON.parse(localStorage.getItem(LEARNING_KEY) ?? '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
        throw new Error('学習記録の形式が正しくありません。');
    }
    const termStates = stored.termStates ?? {};
    const styleCounts = stored.styleCounts ?? {};
    if (!termStates || typeof termStates !== 'object' || Array.isArray(termStates) ||
        Object.values(termStates).some((state) => !['unsure', 'known'].includes(state))) {
        throw new Error('用語の理解度記録の形式が正しくありません。');
    }
    if (!styleCounts || typeof styleCounts !== 'object' || Array.isArray(styleCounts) ||
        Object.values(styleCounts).some((count) => !Number.isInteger(count) || count < 0)) {
        throw new Error('記事の文体記録の形式が正しくありません。');
    }
    return { termStates, styleCounts };
}

export function getGlossaryKnowledge() {
    return { ...readLearningSignals().termStates };
}

export function setGlossaryKnowledge(term, state) {
    if (!glossaryEntries.some((entry) => entry.term === term) || !['unsure', 'known'].includes(state)) {
        throw new Error('用語または理解度の指定が正しくありません。');
    }
    const signals = readLearningSignals();
    const termStates = { ...signals.termStates, [term]: state };
    localStorage.setItem(LEARNING_KEY, JSON.stringify({ ...signals, termStates }));
    return termStates;
}

export function getArticleStylePreference() {
    const { styleCounts } = readLearningSignals();
    return articleStyles
        .map((style, index) => ({ ...style, count: styleCounts[style.id] ?? 0, index }))
        .filter((style) => style.count > 0)
        .sort((left, right) => right.count - left.count || left.index - right.index)[0]?.id ?? null;
}

export function recordArticleStyle(style) {
    if (!articleStyles.some((item) => item.id === style)) {
        throw new Error('記事の文体指定が正しくありません。');
    }
    const signals = readLearningSignals();
    const styleCounts = {
        ...signals.styleCounts,
        [style]: (signals.styleCounts[style] ?? 0) + 1,
    };
    localStorage.setItem(LEARNING_KEY, JSON.stringify({ ...signals, styleCounts }));
    return styleCounts;
}

export function getRecentArticles() {
    const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(stored))
        throw new Error('閲覧履歴の形式が正しくありません。');
    return stored.map((item) => {
        if (typeof item === 'string') {
            const separator = item.lastIndexOf('|');
            if (separator < 0)
                throw new Error('閲覧履歴の形式が正しくありません。');
            return { title: item.slice(0, separator), slug: item.slice(separator + 1) };
        }
        if (item && typeof item === 'object' && 'title' in item && 'slug' in item &&
            typeof item.title === 'string' && typeof item.slug === 'string') {
            return {
                title: item.title,
                slug: item.slug,
                ...('readAt' in item && typeof item.readAt === 'string' ? { readAt: item.readAt } : {}),
            };
        }
        throw new Error('閲覧履歴の形式が正しくありません。');
    });
}
export function recordRecentArticle(article) {
    const recent = getRecentArticles().filter((item) => item.slug !== article.slug);
    recent.unshift({ ...article, readAt: new Date().toISOString() });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(recent));
}
export function getSavedGlossaryTerms() {
    const stored = JSON.parse(localStorage.getItem(GLOSSARY_KEY) ?? '[]');
    if (!Array.isArray(stored) || stored.some((term) => typeof term !== 'string')) {
        throw new Error('保存した用語の形式が正しくありません。');
    }
    return stored;
}
export function toggleSavedGlossaryTerm(term) {
    const saved = getSavedGlossaryTerms();
    const next = saved.includes(term) ? saved.filter((item) => item !== term) : [...saved, term];
    localStorage.setItem(GLOSSARY_KEY, JSON.stringify(next));
    return next;
}
