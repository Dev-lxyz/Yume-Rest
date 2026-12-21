import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const BASE_URL = 'https://www.threads.com';
const DEFAULT_USER_AGENT = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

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

const fetchPage = async (path, options = {}) => {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'user-agent': options.userAgent ?? DEFAULT_USER_AGENT,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': options.language ?? 'en-US,en;q=0.9',
      ...options.headers
    }
  });
  if (!response.ok) throw new Error(`Threads HTTP ${response.status} for ${path}`);
  return response.text();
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
    const response = await fetch(target.url, { headers: { 'user-agent': options.userAgent ?? DEFAULT_USER_AGENT } });
    if (!response.ok) throw new Error(`Threads media HTTP ${response.status}: ${target.url}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const file = join(directory, `${target.name}${extensionFor(target.url, response.headers.get('content-type'), target.kind === 'video' ? '.mp4' : '.jpg')}`);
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