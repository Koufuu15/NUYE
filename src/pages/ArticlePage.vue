<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { generateHTML } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { getArticle, listArticles } from '../lib/articles';
import { markdownToHtml } from '../lib/markdown';
import { getVideoSource } from '../lib/video';
import { EditableTable, StyledTableCell, StyledTableHeader, StyledTableRow } from '../lib/tableExtensions';
import { HighlightMark, TextStyleMark, UnderlineMark } from '../lib/textStyle';
import { recordRecentArticle } from '../lib/userLibrary';
import {
    articleStyles,
    getArticleStylePreference,
    getGlossaryKnowledge,
    getSavedGlossaryTerms,
    glossaryEntries,
    recordArticleStyle,
    setGlossaryKnowledge,
} from '../lib/userLibrary';
import { generateArticleTransformation } from '../lib/ai';
import CanvasInk from '../components/CanvasInk.vue';
import { BookOpen, Sparkles } from 'lucide-vue-next';
const route = useRoute();
const article = ref();
const loading = ref(true);
const errorText = ref('');
const liked = ref(false);
const bookmarked = ref(false);
const followed = ref(false);
const likesCount = ref(124);
const comments = ref([
    { id: 'demo-1', author: 'なし', body: 'わかりやすい説明で、実装のイメージがつきました。', createdAt: '2026-11-05T09:15:00.000Z' },
    { id: 'demo-2', author: 'ケース', body: '次は実例のコードまで見るとさらに助かります。', createdAt: '2026-11-06T10:10:00.000Z' },
]);
const commentDraft = ref('');
const related = ref([]);
const quizQuestions = ref([]);
const quizResponses = ref({});
const glossaryKnowledge = ref({});
const savedGlossaryTerms = ref([]);
const selectedStyle = ref('textbook');
const preferredStyle = ref(null);
const transformedText = ref('');
const transformBusy = ref(false);
const transformError = ref('');
const learningError = ref('');
const articleId = computed(() => String(route.params.slug));
function collectArticleText(value) {
    if (Array.isArray(value))
        return value.map(collectArticleText).filter(Boolean).join(' ');
    if (!value || typeof value !== 'object')
        return '';
    const parts = [];
    if (typeof value.text === 'string')
        parts.push(value.text);
    if (typeof value.content === 'string')
        parts.push(value.content);
    else if (value.content)
        parts.push(collectArticleText(value.content));
    for (const [key, child] of Object.entries(value)) {
        if (key !== 'text' && key !== 'content')
            parts.push(collectArticleText(child));
    }
    return parts.filter(Boolean).join(' ');
}
const articlePlainText = computed(() => article.value
    ? collectArticleText([article.value.content, article.value.canvas])
    : '');
const detectedGlossaryEntries = computed(() => {
    const content = articlePlainText.value.toLocaleLowerCase();
    return glossaryEntries.filter((entry) => content.includes(entry.term.toLocaleLowerCase()));
});
const unsureGlossaryCount = computed(() => glossaryEntries.filter((entry) => (
    glossaryKnowledge.value[entry.term] === 'unsure' ||
    (glossaryKnowledge.value[entry.term] !== 'known' && savedGlossaryTerms.value.includes(entry.term))
)).length);
const recommendedStyle = computed(() => preferredStyle.value
    ?? (unsureGlossaryCount.value >= 3 ? 'manga' : unsureGlossaryCount.value ? 'textbook' : 'report'));
const contentHtml = computed(() => article.value ? generateHTML(article.value.content, [StarterKit, HighlightMark, TextStyleMark, UnderlineMark, Image, EditableTable, StyledTableRow, StyledTableHeader, StyledTableCell]) : '');
const fullPageCanvas = computed(() => article.value?.canvas?.mode === 'full-page');
const articleCanvasStrokes = computed(() => Array.isArray(article.value?.canvas?.strokes) ? article.value.canvas.strokes : []);
const canvasAppearance = computed(() => {
    const background = article.value?.canvas?.background;
    return {
        color: /^#[\da-f]{6}$/i.test(background?.color) ? background.color : '#fffdfa',
        pattern: ['plain', 'grid', 'dots'].includes(background?.pattern) ? background.pattern : 'plain',
    };
});
const articleCanvasItems = computed(() => {
    const items = [...(article.value?.canvas?.items ?? [])];
    const placedQuestions = new Set(items.map((item) => item.questionId).filter((id) => Boolean(id)));
    let nextY = Math.max(fullPageCanvas.value ? 24 : 520, ...items.map((item) => item.y + item.h + 24));
    for (const question of publicQuizQuestions.value) {
        if (placedQuestions.has(question.id))
            continue;
        items.push({
            id: `quiz-${question.id}`,
            type: 'quiz',
            questionId: question.id,
            x: 24,
            y: nextY,
            w: 300,
            h: 220,
            content: '',
        });
        nextY += 244;
    }
    return items;
});
const articleCanvasHeight = computed(() => Math.max(
    fullPageCanvas.value ? 830 : 0,
    article.value?.canvas?.body ? article.value.canvas.body.y + article.value.canvas.body.h + 58 : 0,
    ...articleCanvasItems.value.map((item) => item.y + item.h + 24),
    ...articleCanvasStrokes.value.flatMap((stroke) => (stroke.points ?? []).map((point) => point.y + 58)),
));
const hasArticleBody = computed(() => Boolean(article.value?.content?.content?.length));
const articleBodyStyle = computed(() => {
    if (fullPageCanvas.value)
        return undefined;
    const body = article.value?.canvas?.body;
    return body ? {
        position: 'absolute',
        left: `${body.x}px`,
        top: `${body.y}px`,
        width: `${body.w}px`,
        minHeight: `${body.h}px`,
        padding: '0',
    } : undefined;
});
const publicQuizQuestions = computed(() => quizQuestions.value.filter((question) => {
    if (!question.prompt.trim())
        return false;
    if (question.type === 'text')
        return Boolean(question.answerText?.trim());
    return question.options.length >= 2 && question.options.every((option) => option.trim()) && question.answerIndex >= 0 && question.answerIndex < question.options.length;
}));
function getPublicQuizQuestion(item) {
    const question = quizQuestions.value.find((entry) => entry.id === item.questionId);
    return question && publicQuizQuestions.value.includes(question) ? question : undefined;
}
function getCanvasTextHtml(item) {
    return item.richContent
        ? generateHTML(item.richContent, [StarterKit, HighlightMark, TextStyleMark, UnderlineMark, Image, EditableTable, StyledTableRow, StyledTableHeader, StyledTableCell])
        : markdownToHtml(item.content);
}
onMounted(async () => {
    try {
        article.value = await getArticle(articleId.value);
        if (!article.value || article.value.status !== 'published') {
            errorText.value = 'この記事は見つかりませんでした。';
            return;
        }
        quizQuestions.value = article.value.quizQuestions ?? [];
        try {
            glossaryKnowledge.value = getGlossaryKnowledge();
            savedGlossaryTerms.value = getSavedGlossaryTerms();
            preferredStyle.value = getArticleStylePreference();
            selectedStyle.value = recommendedStyle.value;
        }
        catch (error) {
            learningError.value = error instanceof Error ? error.message : '学習記録を読み込めませんでした。';
            console.error('学習記録を読み込めませんでした。', error);
        }
        quizResponses.value = Object.fromEntries(quizQuestions.value.map((question) => [
            question.id,
            { selectedIndex: null, text: '', submitted: false },
        ]));
        recordRecentArticle(article.value);
        const storedComments = JSON.parse(localStorage.getItem(`NUYE.comments.${article.value.id}`) ?? 'null');
        if (storedComments && storedComments.length)
            comments.value = storedComments;
        const allArticles = await listArticles();
        related.value = allArticles.filter((item) => item.id !== article.value?.id && item.category === article.value?.category).slice(0, 3);
        if (!related.value.length) {
            related.value = allArticles.filter((item) => item.id !== article.value?.id).slice(0, 3);
        }
    }
    catch (error) {
        errorText.value = error instanceof Error ? error.message : '記事を読み込めませんでした。';
    }
    finally {
        loading.value = false;
    }
});
function updateGlossaryKnowledge(term, state) {
    try {
        glossaryKnowledge.value = setGlossaryKnowledge(term, state);
        learningError.value = '';
    }
    catch (error) {
        learningError.value = error instanceof Error ? error.message : '用語の理解度を保存できませんでした。';
        console.error('用語の理解度を保存できませんでした。', error);
    }
}
function getGlossaryStatus(term) {
    return glossaryKnowledge.value[term]
        ?? (savedGlossaryTerms.value.includes(term) ? 'unsure' : '');
}
async function transformArticle() {
    if (!article.value)
        return;
    transformBusy.value = true;
    transformError.value = '';
    transformedText.value = '';
    try {
        const content = [article.value.title, article.value.summary, articlePlainText.value]
            .filter(Boolean)
            .join('\n\n');
        transformedText.value = await generateArticleTransformation(article.value.title, content, selectedStyle.value);
        try {
            recordArticleStyle(selectedStyle.value);
            preferredStyle.value = getArticleStylePreference();
        }
        catch (error) {
            transformError.value = error instanceof Error ? error.message : '文体の利用記録を保存できませんでした。';
            console.error('文体の利用記録を保存できませんでした。', error);
        }
    }
    catch (error) {
        transformError.value = error instanceof Error ? error.message : '記事をAI変換できませんでした。';
    }
    finally {
        transformBusy.value = false;
    }
}
async function copyLink() {
    try {
        await navigator.clipboard.writeText(window.location.href);
        window.alert('記事URLをコピーしました。');
    }
    catch (error) {
        console.error('URLをコピーできませんでした。', error);
    }
}
function toggleLike() {
    liked.value = !liked.value;
    likesCount.value += liked.value ? 1 : -1;
}
function toggleBookmark() {
    bookmarked.value = !bookmarked.value;
}
function toggleFollow() {
    followed.value = !followed.value;
}
function addComment() {
    if (!commentDraft.value.trim())
        return;
    comments.value.unshift({
        id: crypto.randomUUID(),
        author: 'あなた',
        body: commentDraft.value.trim(),
        createdAt: new Date().toISOString(),
    });
    localStorage.setItem(`NUYE.comments.${article.value?.id ?? articleId.value}`, JSON.stringify(comments.value));
    commentDraft.value = '';
}
function submitQuiz(question) {
    const response = quizResponses.value[question.id];
    if (!response)
        return;
    response.submitted = true;
}
function isQuizCorrect(question) {
    const response = quizResponses.value[question.id];
    if (!response)
        return false;
    return question.type === 'text'
        ? response.text.trim().toLocaleLowerCase() === (question.answerText ?? '').trim().toLocaleLowerCase()
        : response.selectedIndex === question.answerIndex;
}
</script>

<template>
  <section v-if="loading" class="article-loading">記事を読み込んでいます…</section>
  <section v-else-if="errorText || !article" class="article-loading">
    <p>{{ errorText }}</p>
    <RouterLink to="/articles" class="text-link"><ArrowLeft :size="15" />記事一覧へ戻る</RouterLink>
  </section>
  <article v-else class="reader">
    <RouterLink to="/articles" class="back-link"><ArrowLeft :size="15" />記事一覧へ戻る</RouterLink>
    <div class="reader-article-sheet" :style="{ minHeight: `${articleCanvasHeight}px` }">
      <div class="reader-category">{{ article.category }} <span>·</span> 5分で読める</div>
      <h1>{{ article.title }}</h1>
      <section class="summary-box article-summary">
        <h2>記事の要約</h2>
        <p>{{ article.summary }}</p>
      </section>

      <section v-if="detectedGlossaryEntries.length" class="article-learning-panel">
        <div class="article-learning-heading"><BookOpen :size="17" /><div><h2>この記事の用語</h2><p>理解度を選ぶと、あなたに合った記事や文体の提案に活用します。</p></div></div>
        <p v-if="learningError" class="form-error" role="alert">{{ learningError }}</p>
        <ul class="article-learning-terms">
          <li v-for="entry in detectedGlossaryEntries" :key="entry.term">
            <div><strong>{{ entry.term }}</strong><p>{{ entry.definition }}</p></div>
            <div class="article-learning-actions" :aria-label="`${entry.term}の理解度`">
              <button type="button" :class="{ active: getGlossaryStatus(entry.term) === 'unsure' }" @click="updateGlossaryKnowledge(entry.term, 'unsure')">まだ不安</button>
              <button type="button" :class="{ active: getGlossaryStatus(entry.term) === 'known' }" @click="updateGlossaryKnowledge(entry.term, 'known')">理解できた</button>
            </div>
          </li>
        </ul>
      </section>

      <section class="article-transform-panel">
        <div class="article-transform-heading"><Sparkles :size="18" /><div><h2>AIで読み方を変える</h2><p>記事の内容を保ったまま、好みのスタイルに書き換えます。</p></div></div>
        <div class="article-transform-controls">
          <label for="article-transform-style">変換スタイル</label>
          <select id="article-transform-style" v-model="selectedStyle">
            <option v-for="style in articleStyles" :key="style.id" :value="style.id">{{ style.label }}</option>
          </select>
          <span class="article-transform-recommendation">おすすめ：{{ articleStyles.find((style) => style.id === recommendedStyle)?.label }}</span>
          <button type="button" class="button button-primary" :disabled="transformBusy" @click="transformArticle">
            <Sparkles :size="15" />{{ transformBusy ? '変換しています…' : 'この記事を変換' }}
          </button>
        </div>
        <p v-if="transformError" class="form-error" role="alert">{{ transformError }}</p>
        <div v-if="transformedText" class="article-transform-result">
          <h3>{{ articleStyles.find((style) => style.id === selectedStyle)?.label }}に変換した記事</h3>
          <pre>{{ transformedText }}</pre>
        </div>
      </section>

      <div v-if="hasArticleBody" class="reader-content" :style="articleBodyStyle" v-html="contentHtml"></div>
      <div
        v-if="fullPageCanvas || articleCanvasItems.length || articleCanvasStrokes.length"
        class="reader-canvas"
        :class="[{ 'reader-canvas-full-page': fullPageCanvas }, `canvas-background-${canvasAppearance.pattern}`]"
        :style="fullPageCanvas ? { height: `${articleCanvasHeight}px`, backgroundColor: canvasAppearance.color } : undefined"
      >
      <CanvasInk :strokes="articleCanvasStrokes" :height="articleCanvasHeight" />
      <div v-for="(item, index) in articleCanvasItems" :key="item.id" class="reader-canvas-item" :class="[`canvas-item-${item.type}`, `canvas-shape-${item.shape ?? 'rectangle'}`]" :style="{ left: `${item.x}px`, top: `${item.y}px`, width: `${item.w}px`, height: `${item.h}px`, zIndex: item.zIndex ?? index + 1, color: item.textColor || '#3a3430', fontSize: `${item.fontSize ?? 14}px` }">
        <div v-if="item.type === 'text' || item.type === 'quote' || item.type === 'table'" :class="item.type === 'table' ? 'canvas-rich-text' : 'canvas-rich-text reader-canvas-markdown canvas-markdown-preview'" :style="{ color: item.textColor || '#3a3430', fontSize: `${item.fontSize ?? 14}px` }" v-html="getCanvasTextHtml(item)"></div>
        <pre v-else-if="item.type === 'code'">{{ item.content }}</pre>
        <img v-else-if="item.type === 'image' && item.content" class="canvas-image-preview" :src="item.content" :alt="item.alt || ''" />
        <div v-else-if="item.type === 'image'" class="reader-canvas-placeholder">{{ item.content }}</div>
        <div v-else-if="item.type === 'video' && getVideoSource(item.content)" class="canvas-video-frame">
          <video v-if="getVideoSource(item.content)?.kind === 'video'" :src="getVideoSource(item.content).src" controls preload="metadata"></video>
          <iframe v-else-if="getVideoSource(item.content)?.kind === 'embed'" :src="getVideoSource(item.content).src" title="埋め込み動画" loading="lazy" allow="fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation" allowfullscreen></iframe>
        </div>
        <svg v-else-if="item.type === 'shape'" class="canvas-shape" :style="{ stroke: item.color || '#b96c50', fill: item.fillColor || 'rgba(198,111,81,.08)', strokeWidth: item.strokeWidth ?? 2 }" viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true">
          <rect v-if="item.shape === 'rectangle'" x="12" y="12" width="136" height="76" :rx="item.cornerRadius ?? 8" />
          <ellipse v-else-if="item.shape === 'ellipse'" cx="80" cy="50" rx="66" ry="36" />
          <polygon v-else-if="item.shape === 'triangle'" points="80,10 148,88 12,88" />
          <line v-else-if="item.shape === 'line'" x1="12" y1="50" x2="148" y2="50" />
          <g v-else><line x1="12" y1="50" x2="138" y2="50" /><polyline points="116,28 140,50 116,72" /></g>
        </svg>
        <svg v-else-if="item.type === 'drawing'" class="reader-canvas-drawing" viewBox="0 0 240 120" preserveAspectRatio="none" aria-label="手書きボックス">
          <polyline v-for="(stroke, index) in item.strokes ?? []" :key="index" :points="stroke.map((point) => `${point.x},${point.y}`).join(' ')" :style="{ stroke: item.color || '#7f6658', strokeWidth: item.strokeWidth ?? 3 }" />
        </svg>
        <div v-if="item.type === 'quiz' && getPublicQuizQuestion(item)" class="reader-canvas-quiz">
          <span>クイズ · {{ getPublicQuizQuestion(item).type === 'text' ? '短答式' : '選択肢式' }}</span>
          <p>{{ getPublicQuizQuestion(item).prompt }}</p>
          <div v-if="getPublicQuizQuestion(item).type !== 'text'" class="quiz-options">
            <button
              v-for="(option, index) in getPublicQuizQuestion(item).options"
              :key="index"
              :class="{ selected: quizResponses[getPublicQuizQuestion(item).id]?.selectedIndex === index, correct: quizResponses[getPublicQuizQuestion(item).id]?.submitted && index === getPublicQuizQuestion(item).answerIndex, wrong: quizResponses[getPublicQuizQuestion(item).id]?.submitted && quizResponses[getPublicQuizQuestion(item).id]?.selectedIndex === index && index !== getPublicQuizQuestion(item).answerIndex }"
              :disabled="quizResponses[getPublicQuizQuestion(item).id]?.submitted"
              @click="quizResponses[getPublicQuizQuestion(item).id].selectedIndex = index"
            >{{ option }}</button>
          </div>
          <textarea v-else v-model="quizResponses[getPublicQuizQuestion(item).id].text" class="quiz-answer-input" rows="2" placeholder="回答を入力してください" :disabled="quizResponses[getPublicQuizQuestion(item).id]?.submitted"></textarea>
          <button class="button button-primary quiz-submit" :disabled="quizResponses[getPublicQuizQuestion(item).id]?.submitted || (getPublicQuizQuestion(item).type === 'text' ? !quizResponses[getPublicQuizQuestion(item).id]?.text.trim() : quizResponses[getPublicQuizQuestion(item).id]?.selectedIndex === null)" @click="submitQuiz(getPublicQuizQuestion(item))">
            {{ quizResponses[getPublicQuizQuestion(item).id]?.submitted ? '提出済み' : '提出' }}
          </button>
          <div v-if="quizResponses[getPublicQuizQuestion(item).id]?.submitted" class="quiz-feedback">
            <strong>{{ isQuizCorrect(getPublicQuizQuestion(item)) ? '正解です！' : '不正解です。' }}</strong>
            <span>答え：{{ getPublicQuizQuestion(item).type === 'text' ? getPublicQuizQuestion(item).answerText : getPublicQuizQuestion(item).options[getPublicQuizQuestion(item).answerIndex] }}</span>
            <span>{{ getPublicQuizQuestion(item).explanation }}</span>
          </div>
        </div>
      </div>
      </div>
    </div>

    <div class="reader-author">
      <span class="avatar">M</span>
      <span>
        <b>{{ article.authorId === 'NUYE' ? 'NUYE編集部' : 'あなた' }}</b>
        <small>{{ new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(article.publishedAt || article.updatedAt)) }}に公開</small>
      </span>
      <button class="follow-button" :class="{ active: followed }" @click="toggleFollow">{{ followed ? 'フォロー中' : 'フォロー' }}</button>
    </div>

    <div class="reader-toolbar">
      <button :class="{ active: liked }" @click="toggleLike"><Heart :size="18" />{{ likesCount }} いいね</button>
      <button :class="{ active: bookmarked }" @click="toggleBookmark"><Bookmark :size="17" />{{ bookmarked ? '保存済み' : '保存' }}</button>
      <button @click="copyLink"><Share2 :size="17" />シェア</button>
    </div>

    <div v-if="article.tags.length" class="reader-tags">
      <span v-for="tag in article.tags" :key="tag"># {{ tag }}</span>
    </div>

    <section class="comments-panel">
      <div class="panel-header"><MessageCircle :size="17" /><h3>コメント</h3></div>
      <div class="comment-form">
        <textarea v-model="commentDraft" rows="3" maxlength="500" placeholder="この記事への感想や質問を共有しましょう"></textarea>
        <div class="comment-form-footer"><small>{{ commentDraft.length }} / 500</small><button class="button button-primary" :disabled="!commentDraft.trim()" @click="addComment">コメントを投稿</button></div>
      </div>
      <ul class="comment-list">
        <li v-for="comment in comments" :key="comment.id">
          <span class="comment-avatar">{{ comment.author.slice(0, 1) }}</span>
          <div class="comment-body"><div class="comment-meta"><span>{{ comment.author }}</span><time>{{ new Intl.DateTimeFormat('ja-JP', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(comment.createdAt)) }}</time></div>
          <p>{{ comment.body }}</p>
          </div>
        </li>
      </ul>
    </section>

    <section class="related-panel">
      <div class="panel-header"><span class="badge">※</span><h3>関連記事</h3></div>
      <div class="related-list">
        <RouterLink v-for="item in related" :key="item.id" :to="`/articles/${item.slug}`" class="related-item">
          <span>{{ item.category }}</span>
          <strong>{{ item.title }}</strong>
          <small>{{ item.summary }}</small>
        </RouterLink>
      </div>
    </section>

    <div class="reader-end">
      <span>✳</span>
      <p>最後まで読んでいただき、ありがとうございます。</p>
      <div>
        <button :class="{ active: liked }" @click="toggleLike"><Heart :size="18" /> いいね</button>
        <button :class="{ active: bookmarked }" @click="toggleBookmark"><Bookmark :size="17" /> 保存</button>
      </div>
    </div>

    <RouterLink to="/articles" class="back-link bottom-back"><ArrowLeft :size="15" />ほかの記事を読む</RouterLink>
  </article>
</template>
