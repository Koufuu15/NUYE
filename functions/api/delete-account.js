import { getAuthenticatedUser } from '../_shared/auth.js';

async function removeUserImages(supabaseUrl, serviceRoleKey, userId) {
    const headers = {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
    };
    const paths = [];
    const limit = 1000;
    let offset = 0;
    while (true) {
        const response = await fetch(`${supabaseUrl}/storage/v1/object/list/article-images`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ prefix: `${userId}/`, limit, offset }),
        });
        if (!response.ok)
            return false;
        const objects = await response.json();
        if (!Array.isArray(objects))
            return false;
        paths.push(...objects
            .filter((object) => typeof object?.id === 'string' && typeof object.name === 'string')
            .map((object) => object.name.startsWith(`${userId}/`) ? object.name : `${userId}/${object.name}`));
        if (paths.length > 10000)
            return false;
        if (objects.length < limit)
            break;
        offset += limit;
    }
    for (let index = 0; index < paths.length; index += limit) {
        const response = await fetch(`${supabaseUrl}/storage/v1/object/article-images`, {
            method: 'DELETE',
            headers,
            body: JSON.stringify({ prefixes: paths.slice(index, index + limit) }),
        });
        if (!response.ok)
            return false;
    }
    return true;
}

export async function onRequestPost({ request, env }) {
    const auth = await getAuthenticatedUser(request, env);
    if (auth.response)
        return auth.response;
    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceRoleKey)
        return Response.json({ error: 'アカウント削除用のサーバー設定がありません。' }, { status: 503 });
    const imagesRemoved = await removeUserImages(supabaseUrl, serviceRoleKey, auth.user.id);
    if (!imagesRemoved)
        return Response.json({ error: '画像データを削除できなかったため、アカウントは削除されていません。' }, { status: 502 });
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
