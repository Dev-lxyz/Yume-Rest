// threads.js
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { gotScraping } from 'got-scraping';

const BASE_URL = 'https://www.threads.com';
const CRAWLER_UA = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

const jsonScripts = (html) => [...html.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)]
  .flatMap(([, body]) => {
    try {
      return [JSON.parse(body)];
    } catch {
      return [];
    }
  });

const walk = (value, visit) => {
  if (Array.isArray(value)) return value.forEach((item) => walk(item, visit));
  if (!value || typeof value !== 'object') return;
  visit(value);
  Object.values(value).forEach((child) => walk(child, visit));
};

// ✅ Cliente got-scraping configurado para Threads
// - User-Agent de crawler (Googlebot) para obtener HTML con datos SSR
// - Headers Sec-Fetch-* completos para evitar shell vacía
// - HTTP/2 forzado para fingerprint coherente
const threadsClient = gotScraping.extend({
  http2: true,
  useHeaderGenerator: false, // Desactivamos el generador automático
  headers: {
    'user-agent': CRAWLER_UA,
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'sec-fetch-user': '?1',
  },
  timeout: { request: 30000 },
  retry: {
    limit: 3,
    statusCodes: [403, 429, 500, 502, 503],
  },
});

const fetchPage = async (path, options = {}) => {
  const url = `${BASE_URL}${path}`;
  try {
    const response = await threadsClient.get(url, {
      headers: {
        ...(options.language ? { 'accept-language': options.language } : {}),
        ...options.headers,
      },
    });
    return response.body;
  } catch (err) {
    if (err.response) {
      throw new Error(`Threads HTTP ${err.response.statusCode} for ${path}`);
    }
    throw err;
  }
};

const largest = (candidates = []) => [...candidates]
  .sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))[0]?.url ?? null;

const bestImage = (media) => largest(media?.image_versions2?.candidates);

const videoUrls = (media) => [...new Set((media?.video_versions ?? []).map((version) => version.url).filter(Boolean))];

const mediaItem = (media) => ({
  id: media.pk ?? media.id ?? null,
  type: media.media_type === 2 ? 'video' : 'image',
  image: bestImage(media),
  videos: videoUrls(media)
});

const normalizePost = (post) => ({
  id: post.pk ?? null,
  code: post.code ?? null,
  url: post.permalink ? (post.permalink.startsWith('http') ? post.permalink : `${BASE_URL}${post.permalink}`) : null,
  takenAt: post.taken_at ?? null,
  type: post.media_type === 2 ? 'video' : post.media_type === 8 ? 'carousel' : 'image',
  likeCount: post.like_count ?? null,
  caption: post.caption?.text ?? null,
  user: {
    id: post.user?.pk ?? null,
    username: post.user?.username ?? null,
    fullName: post.user?.full_name ?? null,
    avatar: post.user?.profile_pic_url ?? null,
    verified: post.user?.is_verified ?? false,
    private: post.user?.text_post_app_is_private ?? false
  },
  image: bestImage(post),
  videos: videoUrls(post),
  carousel: (post.carousel_media ?? []).map((media, index) => ({ index, ...mediaItem(media) }))
});

const collectThreads = (documents) => {
  const posts = new Map();
  documents.forEach((document) => walk(document, (node) => {
    if (!Array.isArray(node.thread_items)) return;
    node.thread_items.forEach((item) => {
      if (item?.post?.pk) posts.set(item.post.pk, item.post);
    });
  }));
  return [...posts.values()];
};

const collectUsers = (documents) => {
  const users = new Map();
  documents.forEach((document) => walk(document, (node) => {
    if (typeof node.username === 'string' && typeof node.follower_count === 'number') {
      users.set(node.username.toLowerCase(), node);
    }
  }));
  return users;
};

export const stalk = async (username, options = {}) => {
  const handle = String(username).replace(/^@/, '').toLowerCase();
  const documents = jsonScripts(await fetchPage(`/@${encodeURIComponent(handle)}/`, options));
  const user = collectUsers(documents).get(handle);
  if (!user) throw new Error(`Threads profile not found: @${handle}`);
  const threads = collectThreads(documents).map(normalizePost);
  return {
    user: {
      id: user.pk ?? null,
      username: user.username,
      fullName: user.full_name ?? null,
      bio: user.biography ?? null,
      followers: user.follower_count ?? null,
      avatar: largest(user.hd_profile_pic_versions) ?? user.profile_pic_url ?? null,
      verified: user.is_verified ?? false,
      private: user.text_post_app_is_private ?? false
    },
    threads,
    count: threads.length
  };
};

export const search = async (query, options = {}) => {
  const documents = jsonScripts(await fetchPage(`/search?q=${encodeURIComponent(query)}`, options));
  const threads = collectThreads(documents).map(normalizePost);
  const users = [...new Map(threads.filter((thread) => thread.user.username).map((thread) => [thread.user.username, thread.user])).values()];
  return { query, users, threads, count: threads.length };
};

const extensionFor = (url, contentType, fallback) => {
  const fromPath = extname(new URL(url).pathname);
  if (fromPath && fromPath.length <= 5) return fromPath;
  if (contentType?.includes('mp4')) return '.mp4';
  if (contentType?.includes('webp')) return '.webp';
  if (contentType?.includes('png')) return '.png';
  return fallback;
};

// ✅ Descarga de media también con got-scraping (misma huella TLS/HTTP2)
const mediaClient = gotScraping.extend({
  http2: true,
  useHeaderGenerator: false,
  headers: {
    'user-agent': CRAWLER_UA,
  },
  timeout: { request: 60000 },
  retry: { limit: 2, statusCodes: [403, 429, 500, 502, 503] },
});

export const download = async (username, directory, options = {}) => {
  const { user, threads } = await stalk(username, options);
  const targets = new Map();
  const add = (name, url, kind) => {
    if (url && !targets.has(url)) targets.set(url, { name, url, kind });
  };
  if (options.avatar !== false) add(`${user.username}_avatar`, user.avatar, 'image');
  threads.forEach((thread, threadIndex) => {
    const items = thread.carousel.length ? thread.carousel : [{ index: 0, image: thread.image, videos: thread.videos }];
    items.forEach((item) => {
      const base = `${thread.code ?? thread.id ?? threadIndex}_${item.index ?? 0}`;
      add(`${base}_image`, item.image, 'image');
      item.videos.forEach((url, videoIndex) => add(`${base}_video${videoIndex ? `_${videoIndex}` : ''}`, url, 'video'));
    });
  });
  await mkdir(directory, { recursive: true });
  const saved = [];
  for (const target of targets.values()) {
    if (options.limit != null && saved.length >= options.limit) break;
    const response = await mediaClient.get(target.url, { responseType: 'buffer' });
    const buffer = response.body;
    const file = join(directory, `${target.name}${extensionFor(target.url, response.headers['content-type'], target.kind === 'video' ? '.mp4' : '.jpg')}`);
    await writeFile(file, buffer);
    saved.push({ file, kind: target.kind, url: target.url, bytes: buffer.length });
  }
  return saved;
};

export default {
  stalk,
  search,
  download
};