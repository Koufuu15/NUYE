export const mockMode = import.meta.env.VITE_NUYE_MOCK !== 'false';
export const webUrl = import.meta.env.VITE_NUYE_WEB_URL || 'https://nuye.example'; // TODO(NUYE)
export async function lookup(term) {
  if (mockMode) return { term, explanation: 'これは動作確認用のサンプルです。AIによる実際の解説ではありません。', category: '未分類', relatedTerms: [] };
  // TODO(NUYE): Implement Supabase PKCE login, refresh and JWT retrieval before enabling live mode.
  throw new Error('本番認証とAPIは未接続です。');
  // API contract: POST /api/v1/terms/lookup, Authorization: Bearer JWT, JSON { term }.
  // The server must validate JWT, generate explanation and persist user history.
}
