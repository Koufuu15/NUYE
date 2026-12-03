const YOUTUBE_ID_PATTERN = /^[\w-]{11}$/;

export function getVideoSource(value) {
    if (typeof value !== 'string' || !value.trim())
        return null;

    let url;
    try {
        url = new URL(value.trim());
    }
    catch {
        return null;
    }
    if (url.protocol !== 'https:' || url.username || url.password)
        return null;

    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
        const segments = url.pathname.split('/').filter(Boolean);
        const id = host === 'youtu.be'
            ? segments[0]
            : url.searchParams.get('v') ?? (['embed', 'shorts', 'live'].includes(segments[0]) ? segments[1] : undefined);
        if (!id || !YOUTUBE_ID_PATTERN.test(id))
            return null;
        return { kind: 'embed', src: `https://www.youtube-nocookie.com/embed/${id}` };
    }

    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
        const id = url.pathname.split('/').filter(Boolean).find((segment) => /^\d+$/.test(segment));
        if (!id)
            return null;
        return { kind: 'embed', src: `https://player.vimeo.com/video/${id}` };
    }

    if (/\.(mp4|m4v|webm|ogv|ogg)$/i.test(url.pathname))
        return { kind: 'video', src: url.href };
    return null;
}

export function normalizeVideoUrl(value) {
    const source = getVideoSource(value);
    if (!source)
        throw new Error('YouTube、Vimeo、またはHTTPSの動画ファイルURLを入力してください。');
    return value.trim();
}
