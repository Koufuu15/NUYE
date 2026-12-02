<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { lookup, mockMode, webUrl } from '../../lib/lookup.js';

const term = ref('');
const history = ref([]);
const result = ref(null);
const error = ref('');
const busy = ref(false);
let key = '';
let alive = true;
let lastRequest = '';
let queue = Promise.resolve();

function runSearch(query) {
  const value = query.trim().slice(0, 300);
  if (!value) return;
  busy.value = true;
  queue = queue.then(async () => {
    error.value = '';
    result.value = null;
    try {
      const item = { ...await lookup(value), lookedUpAt: new Date().toISOString() };
      const stored = await browser.storage.local.get('nuyeHistory');
      // TODO(NUYE): Replace local mock history with authenticated server history.
      const next = [item, ...(stored.nuyeHistory ?? []).filter(x => x.term.toLowerCase() !== item.term.toLowerCase())].slice(0, 500);
      await browser.storage.local.set({ nuyeHistory: next });
      history.value = next;
      result.value = item;
    } catch (e) { error.value = e.message ?? String(e); }
  });
  const current = queue;
  void current.finally(() => { if (queue === current) busy.value = false; });
}
function apply(request) {
  if (!alive || !request?.term || !request.id || request.id === lastRequest) return;
  lastRequest = request.id;
  term.value = request.term;
  runSearch(request.term);
}
function changed(changes, area) {
  if (area !== 'local') return;
  if (changes.nuyeHistory) history.value = changes.nuyeHistory.newValue ?? [];
  if (key && changes[key]) apply(changes[key].newValue);
}
onMounted(async () => {
  browser.storage.onChanged.addListener(changed);
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    key = `nuyeRequest:${tab?.id}`;
    const data = await browser.storage.local.get([key, 'nuyeHistory']);
    if (!alive) return;
    history.value = data.nuyeHistory ?? [];
    apply(data[key]);
  } catch (e) { error.value = e.message ?? String(e); }
});
onUnmounted(() => { alive = false; browser.storage.onChanged.removeListener(changed); });
async function clearHistory() {
  try { await browser.storage.local.remove('nuyeHistory'); history.value = []; result.value = null; }
  catch (e) { error.value = e.message ?? String(e); }
}
function showItem(item) { term.value = item.term; result.value = item; }
</script>

<template>
  <main>
    <h1>NUYE AI</h1>
    <p v-if="mockMode" class="notice">開発モード：AI・アカウント未接続</p>
    <form @submit.prevent="runSearch(term)">
      <label for="term">調べる用語</label>
      <input id="term" v-model="term" maxlength="300" />
      <button :disabled="busy || !term.trim()">{{ busy ? '検索中…' : '調べる' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <section v-if="result">
      <h2>{{ result.term }}</h2>
      <p>{{ result.explanation }}</p>
      <small>{{ result.category }}</small>
      <p>端末内に保存しました</p>
    </section>
    <section>
      <h2>検索履歴</h2>
      <button :disabled="busy" @click="clearHistory">履歴を削除</button>
      <ul><li v-for="item in history" :key="item.term"><button class="link" @click="showItem(item)">{{ item.term }}</button></li></ul>
    </section>
    <a :href="webUrl" target="_blank" rel="noreferrer">NUYEを開く</a>
  </main>
</template>
