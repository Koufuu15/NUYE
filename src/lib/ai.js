import { supabase } from './supabase';

export async function generateArticleSummary(content) {
    if (!supabase)
        throw new Error('AI概要の生成にはSupabaseの設定とログインが必要です。');
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error)
        throw error;
    if (!session)
        throw new Error('AI概要を生成するにはログインしてください。');
    const response = await fetch('/api/generate-summary', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error(result.error || 'AI概要を生成できませんでした。');
    if (typeof result.summary !== 'string' || !result.summary.trim())
        throw new Error('AIから有効な概要が返されませんでした。');
    return result.summary.trim();
}

export async function generateArticleTransformation(title, content, style) {
    if (!supabase)
        throw new Error('記事のAI変換にはSupabaseの設定とログインが必要です。');
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error)
        throw error;
    if (!session)
        throw new Error('記事をAI変換するにはログインしてください。');
    const response = await fetch('/api/transform-article', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title, content, style }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error(result.error || '記事をAI変換できませんでした。');
    if (typeof result.text !== 'string' || !result.text.trim())
        throw new Error('AIから有効な文章が返されませんでした。');
    return result.text.trim();
}

export async function generateDiagramSuggestion(sceneGraph, revision) {
    if (!supabase)
        throw new Error('図解分析にはSupabaseの設定とログインが必要です。');
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error)
        throw error;
    if (!session)
        throw new Error('図解分析を実行するにはログインしてください。');
    const response = await fetch('/api/generate-diagram', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sceneGraph, revision }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error(result.error || '図解の提案を生成できませんでした。');
    return result;
}

export async function editSelectedText(content, instruction, mode) {
    if (!supabase)
        throw new Error('選択範囲のAI編集にはSupabaseの設定とログインが必要です。');
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error)
        throw error;
    if (!session)
        throw new Error('選択範囲をAI編集するにはログインしてください。');
    const response = await fetch('/api/edit-selection', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content, instruction, mode }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error(result.error || '選択範囲をAI編集できませんでした。');
    if (typeof result.text !== 'string' || !result.text.trim())
        throw new Error('AIから有効な文章が返されませんでした。');
    return result.text.trim();
}

export async function chatAboutMemo(memo, messages) {
    if (!supabase)
        throw new Error('下書きAIチャットにはSupabaseの設定とログインが必要です。');
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error)
        throw error;
    if (!session)
        throw new Error('下書きAIチャットを利用するにはログインしてください。');
    const response = await fetch('/api/chat-memo', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ memo, messages }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error(result.error || '下書きAIチャットに失敗しました。');
    if (typeof result.text !== 'string' || !result.text.trim())
        throw new Error('AIから有効な回答が返されませんでした。');
    return result.text.trim();
}
