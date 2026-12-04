<script setup>
import { computed, onMounted, ref } from 'vue';
import { ArrowRight, BookOpen, Compass, Sparkles, Target } from 'lucide-vue-next';
import ArticleCard from '../components/ArticleCard.vue';
import { listArticles } from '../lib/articles';
import {
    articleStyles,
    getArticleStylePreference,
    getGlossaryKnowledge,
    getRecentArticles,
    getSavedGlossaryTerms,
    glossaryEntries,
} from '../lib/userLibrary';

const articles = ref([]);
const recentArticles = ref([]);
const knowledge = ref({});
const savedTerms = ref([]);
const preferredStyle = ref(null);
const loading = ref(true);
const errorText = ref('');

onMounted(async () => {
    try {
        const [articleResult, historyResult, knowledgeResult, savedResult, styleResult] = await Promise.all([
            listArticles(),
            Promise.resolve().then(getRecentArticles),
            Promise.resolve().then(getGlossaryKnowledge),
            Promise.resolve().then(getSavedGlossaryTerms),
            Promise.resolve().then(getArticleStylePreference),
        ]);
        articles.value = articleResult;
        recentArticles.value = historyResult;
        knowledge.value = knowledgeResult;
        savedTerms.value = savedResult;
        preferredStyle.value = styleResult;
    }
    catch (error) {
        errorText.value = error instanceof Error ? error.message : '学習分析を読み込めませんでした。';
        console.error('学習分析を読み込めませんでした。', error);
    }
    finally {
        loading.value = false;
    }
});

const unknownTerms = computed(() => glossaryEntries.filter((entry) => (
    knowledge.value[entry.term] === 'unsure' ||
    (knowledge.value[entry.term] !== 'known' && savedTerms.value.includes(entry.term))
)));
const knownTerms = computed(() => glossaryEntries.filter((entry) => knowledge.value[entry.term] === 'known'));
const weakTopics = computed(() => {
    const counts = new Map();
    for (const entry of unknownTerms.value) {
        counts.set(entry.topic, (counts.get(entry.topic) ?? 0) + 1);
    }
    return [...counts.entries()]
        .map(([topic, count]) => ({ topic, count }))
        .sort((left, right) => right.count - left.count);
});
const readingInterests = computed(() => {
    const articleBySlug = new Map(articles.value.map((article) => [article.slug, article]));
    const counts = new Map();
    for (const historyItem of recentArticles.value) {
        const article = articleBySlug.get(historyItem.slug);
        if (!article)
            continue;
        for (const label of new Set([article.category, ...article.tags].filter(Boolean))) {
            counts.set(label, (counts.get(label) ?? 0) + 1);
        }
    }
    return [...counts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((left, right) => right.count - left.count)
        .slice(0, 5);
});
const recommendations = computed(() => {
    const viewed = new Set(recentArticles.value.map((item) => item.slug));
    const interests = new Map(readingInterests.value.map((item) => [item.label, item.count]));
    return articles.value
        .filter((article) => !viewed.has(article.slug))
        .map((article) => {
            const text = `${article.category} ${article.title} ${article.summary} ${article.tags.join(' ')}`.toLocaleLowerCase();
            let score = 0;
            for (const entry of unknownTerms.value) {
                if (entry.keywords.some((keyword) => text.includes(keyword.toLocaleLowerCase())))
                    score += 3;
            }
            for (const label of new Set([article.category, ...article.tags])) {
                score += interests.get(label) ?? 0;
            }
            return { article, score };
        })
        .filter((item) => item.score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, 3)
        .map((item) => item.article);
});
const styleRecommendation = computed(() => {
    const id = preferredStyle.value
        ?? (unknownTerms.value.length >= 3 ? 'manga' : unknownTerms.value.length ? 'textbook' : 'report');
    return articleStyles.find((style) => style.id === id) ?? articleStyles[0];
});
const styleRecommendationReason = computed(() => preferredStyle.value
    ? 'これまでに選んだ回数が多いスタイルです。'
    : unknownTerms.value.length
        ? 'まだ不安な用語を、順を追って学べるスタイルです。'
        : '学習記録が少ないため、要点をつかみやすいスタイルを提案しています。');
</script>

<template>
  <section class="insights-page section-wrap">
    <div class="eyebrow"><span class="eyebrow-line"></span> YOUR LEARNING PROFILE</div>
    <div class="insights-title-row">
      <div><h1>学びのプロフィール</h1><p>用語の理解度と閲覧履歴から、あなたの関心や次の一歩をまとめました。</p></div>
      <RouterLink to="/me" class="text-link">マイページ <ArrowRight :size="15" /></RouterLink>
    </div>

    <p v-if="errorText" class="personal-library-error" role="alert">{{ errorText }}</p>
    <div v-if="loading" class="loading-note">学習記録を分析しています…</div>
    <template v-else>
      <div class="insights-metrics">
        <article class="insight-metric"><span class="insight-metric-icon insight-icon-warm"><Target :size="18" /></span><div><small>まだ不安な用語</small><strong>{{ unknownTerms.length }}<i> / {{ glossaryEntries.length }} 件</i></strong></div></article>
        <article class="insight-metric"><span class="insight-metric-icon insight-icon-cool"><BookOpen :size="18" /></span><div><small>理解できた用語</small><strong>{{ knownTerms.length }}<i> 件</i></strong></div></article>
        <article class="insight-metric"><span class="insight-metric-icon insight-icon-sage"><Compass :size="18" /></span><div><small>閲覧した記事</small><strong>{{ recentArticles.length }}<i> 件</i></strong></div></article>
      </div>

      <div class="insights-columns">
        <section class="insight-card">
          <div class="insight-section-title"><Target :size="17" /><div><h2>伸ばしたい分野</h2><p>「まだ不安」とした用語の分野です。</p></div></div>
          <ul v-if="weakTopics.length" class="insight-topic-list">
            <li v-for="topic in weakTopics" :key="topic.topic"><span>{{ topic.topic }}</span><b>{{ topic.count }} 用語</b><div class="insight-meter"><span :style="{ width: `${Math.min(100, topic.count / glossaryEntries.length * 100)}%` }"></span></div></li>
          </ul>
          <p v-else class="insight-empty">記事内の用語で「まだ不安」を選ぶと、ここに分野が表示されます。</p>
          <div v-if="unknownTerms.length" class="insight-term-chips"><span v-for="entry in unknownTerms" :key="entry.term">{{ entry.term }}</span></div>
        </section>

        <section class="insight-card">
          <div class="insight-section-title"><Compass :size="17" /><div><h2>関心のあるテーマ</h2><p>最近読んだ記事の分野・タグから推定しています。</p></div></div>
          <div v-if="readingInterests.length" class="insight-interest-list"><span v-for="interest in readingInterests" :key="interest.label">{{ interest.label }}<small>{{ interest.count }}回</small></span></div>
          <p v-else class="insight-empty">記事を読むと、閲覧履歴から関心テーマを推定します。</p>
          <p class="insight-footnote">閲覧履歴 {{ recentArticles.length }} 件をもとにした推定です。</p>
        </section>
      </div>

      <section class="insight-style-card">
        <span class="insight-metric-icon insight-icon-lilac"><Sparkles :size="18" /></span>
        <div><small>あなたへの文体提案</small><h2>{{ styleRecommendation.label }}</h2><p>{{ styleRecommendation.description }}。{{ styleRecommendationReason }}</p></div>
        <RouterLink to="/articles" class="button button-secondary">記事で試す <ArrowRight :size="15" /></RouterLink>
      </section>

      <section class="insight-recommendations">
        <div class="insight-section-title"><Sparkles :size="17" /><div><h2>次に読むおすすめ</h2><p>苦手分野と関心テーマに近い記事を選びました。</p></div></div>
        <div v-if="recommendations.length" class="article-grid">
          <ArticleCard v-for="article in recommendations" :key="article.id" :article="article" />
        </div>
        <p v-else class="insight-empty">{{ articles.length ? '閲覧履歴や用語の理解度が増えると、あなたに合った記事を提案します。' : 'おすすめできる記事がまだありません。' }}</p>
      </section>
      <p class="insight-disclaimer">分析はこの端末に保存された理解度・閲覧履歴に基づく目安です。学習記録はいつでも更新できます。</p>
    </template>
  </section>
</template>
