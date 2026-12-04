export async function getAuthenticatedUser(request, env) {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token)
        return { response: Response.json({ error: 'ログインが必要です。' }, { status: 401 }) };
    const supabaseUrl = env.SUPABASE_URL?.replace(/\/+$/, '');
    const anonKey = env.SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey)
        return { response: Response.json({ error: 'Supabaseのサーバー設定がありません。' }, { status: 503 }) };
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
    if (!response.ok)
        return { response: Response.json({ error: 'ログイン状態を確認できませんでした。' }, { status: 401 }) };
    return { user: await response.json() };
}
