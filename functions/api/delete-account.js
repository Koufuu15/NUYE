import { getAuthenticatedUser } from '../_shared/auth.js';

export async function onRequestPost({ request, env }) {
    const auth = await getAuthenticatedUser(request, env);
    if (auth.response)
        return auth.response;
    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceRoleKey)
        return Response.json({ error: 'アカウント削除用のサーバー設定がありません。' }, { status: 503 });
    const response = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(auth.user.id)}`, {
        method: 'DELETE',
        headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
        },
    });
    if (!response.ok)
        return Response.json({ error: 'アカウントを削除できませんでした。時間をおいて再度お試しください。' }, { status: 502 });
    return Response.json({ success: true });
}
