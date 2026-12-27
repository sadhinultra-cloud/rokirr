import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
}

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const searchCache = new Map<string, { expiresAt: number; results: YouTubeSearchItem[] }>();

function extractText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string'
        ? String((r as Record<string, unknown>).text)
        : ''))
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
      const views = extractText(vr.shortViewCountText).trim() || extractText(vr.viewCountText).trim();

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

async function searchYouTubeVideos(query: string): Promise<YouTubeSearchItem[]> {
  const cacheKey = query.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    // Hardcoded YouTube host & path — never fetches arbitrary user-supplied URLs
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
      return [];
    }

    const parsed: unknown = JSON.parse(match[1]);
    const results: YouTubeSearchItem[] = [];
    const seen = new Set<string>();
    collectVideoRenderers(parsed, results, seen, 12);

    if (searchCache.size >= 40) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey) searchCache.delete(oldestKey);
    }
    searchCache.set(cacheKey, {
      expiresAt: Date.now() + 2 * 60 * 1000,
      results,
    });

    return results;
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.get('/api/youtube/search', async (req, res) => {
    const rawQ = req.query.q;
    if (typeof rawQ !== 'string') {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    const query = rawQ.trim();
    if (query.length === 0 || query.length > 120) {
      res.status(400).json({ error: 'Search query must be between 1 and 120 characters.' });
      return;
    }

    try {
      const results = await searchYouTubeVideos(query);
      res.json({ results });
    } catch {
      res.status(502).json({ error: 'YouTube search is temporarily unavailable. Try pasting a YouTube link directly.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BEAT SYNC server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
