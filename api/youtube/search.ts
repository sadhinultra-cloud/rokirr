import type { IncomingMessage, ServerResponse } from 'http';

interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
}

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function extractText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) =>
        r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string'
          ? String((r as Record<string, unknown>).text)
          : ''
      )
      .join('');
  }
  return '';
}

function collectVideoRenderers(
  node: unknown,
  results: YouTubeSearchItem[],
  seen: Set<string>,
  limit: number
): void {
  if (!node || typeof node !== 'object' || results.length >= limit) return;

  if (Array.isArray(node)) {
    for (const item of node) {
      if (results.length >= limit) break;
      collectVideoRenderers(item, results, seen, limit);
    }
    return;
  }

  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    const vr = obj.videoRenderer as Record<string, unknown>;
    const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
    if (VIDEO_ID_RE.test(videoId) && !seen.has(videoId)) {
      const title = extractText(vr.title).trim();
      const channel =
        extractText(vr.ownerText).trim() || extractText(vr.longBylineText).trim() || 'YouTube';
      const duration = extractText(vr.lengthText).trim() || 'LIVE';
      const views =
        extractText(vr.shortViewCountText).trim() || extractText(vr.viewCountText).trim();

      if (title) {
        seen.add(videoId);
        results.push({
          videoId,
          title,
          channel,
          duration,
          views,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        });
      }
    }
    return;
  }

  for (const key of Object.keys(obj)) {
    if (results.length >= limit) break;
    collectVideoRenderers(obj[key], results, seen, limit);
  }
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[] | undefined> },
  res: ServerResponse & { status?: (code: number) => { json: (body: unknown) => void } }
) {
  const sendJson = (statusCode: number, body: unknown) => {
    if (typeof res.status === 'function') {
      res.status(statusCode).json(body);
      return;
    }
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  let rawQ = req.query?.q;
  if (rawQ === undefined && req.url) {
    try {
      const parsedUrl = new URL(req.url, 'http://localhost');
      rawQ = parsedUrl.searchParams.get('q') ?? undefined;
    } catch {
      rawQ = undefined;
    }
  }

  if (typeof rawQ !== 'string') {
    sendJson(400, { error: 'Search query is required.' });
    return;
  }

  const query = rawQ.trim();
  if (query.length === 0 || query.length > 120) {
    sendJson(400, { error: 'Search query must be between 1 and 120 characters.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const targetUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (!response.ok) {
      throw new Error(`YouTube search returned HTTP ${response.status}`);
    }

    const html = await response.text();
    const match =
      html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/) ||
      html.match(/window\["ytInitialData"\] = (\{[\s\S]*?\});/);

    if (!match?.[1]) {
      sendJson(200, { results: [] });
      return;
    }

    const parsed: unknown = JSON.parse(match[1]);
    const results: YouTubeSearchItem[] = [];
    const seen = new Set<string>();
    collectVideoRenderers(parsed, results, seen, 12);

    res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
    sendJson(200, { results });
  } catch {
    sendJson(502, {
      error: 'YouTube search is temporarily unavailable. Try pasting a YouTube link directly.',
    });
  } finally {
    clearTimeout(timeout);
  }
}
