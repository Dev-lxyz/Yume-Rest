const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { recognizeBytes } = await import('shazamio-core');

const SHAZAM_DISCOVERY_URL = 'https://amp.shazam.com/discovery/v5/';
const APPLE_TO_SHAZAM_URL = 'https://www.shazam.com/services/sd/s/a2st/';
const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';

const DEFAULT_HEADERS = {
  'User-Agent': 'Shazam/14.1.0 (iPhone; iOS 14.4; Scale/3.00)',
  'X-Shazam-Platform': 'IPHONE',
  'X-Shazam-AppVersion': '14.1.0',
  'Accept': 'application/json',
  'Content-Language': 'id_ID'
};

function formatDuration(ms) {
  if (!ms || typeof ms !== 'number') return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

async function resolveAudioBuffer(input) {
  if (Buffer.isBuffer(input) || input instanceof Uint8Array) {
    return input;
  }

  if (typeof input === 'string') {
    if (input.startsWith('http://') || input.startsWith('https://')) {
      const res = await fetch(input);
      if (!res.ok) {
        throw new Error(`Failed to fetch audio from URL (${res.status})`);
      }
      const arrayBuffer = await res.arrayBuffer();
      return new Uint8Array(arrayBuffer);
    }

    const fileBuffer = await fs.readFile(input);
    return new Uint8Array(fileBuffer);
  }

  throw new Error('Unsupported audio input: must be file path, URL, Buffer, or Uint8Array');
}

export async function recognize(audioInput, options = {}) {
  const bytes = await resolveAudioBuffer(audioInput);
  const offset = options.offset || 0;
  const seconds = options.seconds || 12;
  const timezone = options.timezone || 'Asia/Jakarta';
  const country = options.country || 'ID';
  const language = options.language || 'id-ID';

  const signatures = recognizeBytes(bytes, offset, seconds);
  if (!signatures || signatures.length === 0) {
    throw new Error('Failed to generate Shazam audio signature from input');
  }

  const sig = signatures[0];
  const uuid1 = crypto.randomUUID().toUpperCase();
  const uuid2 = crypto.randomUUID().toLowerCase();

  const url = `${SHAZAM_DISCOVERY_URL}${language}/${country}/android/-/tag/${uuid1}/${uuid2}?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&video=v3`;

  const payload = {
    timezone,
    signature: {
      uri: sig.uri,
      samplems: sig.samplems
    },
    timestamp: Date.now(),
    context: {},
    geolocation: {}
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...DEFAULT_HEADERS,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw new Error(`Shazam recognize request failed (${res.status})`);
  }

  const data = await res.json();
  const track = data.track;

  if (!track) {
    return {
      success: false,
      message: 'No matching song found in Shazam database',
      matches: []
    };
  }

  let albumName = null;
  let labelName = null;
  let releaseYear = null;
  let lyrics = null;

  if (Array.isArray(track.sections)) {
    for (const section of track.sections) {
      if (section.type === 'SONG' && Array.isArray(section.metadata)) {
        for (const meta of section.metadata) {
          const title = (meta.title || '').toLowerCase();
          if (title === 'album') albumName = meta.text;
          if (title === 'label') labelName = meta.text;
          if (title === 'released' || title === 'dirilis') releaseYear = meta.text;
        }
      }
      if (section.type === 'LYRICS' && Array.isArray(section.text)) {
        lyrics = section.text.join('\n');
      }
    }
  }

  const appleMusicUrl = track.hub?.options?.[0]?.actions?.[0]?.uri || track.url || null;
  let spotifyUrl = null;
  if (Array.isArray(track.hub?.providers)) {
    const spotifyProvider = track.hub.providers.find((p) => p.type === 'SPOTIFY');
    if (spotifyProvider?.actions?.[0]?.uri) {
      spotifyUrl = spotifyProvider.actions[0].uri;
    }
  }

  return {
    success: true,
    track: {
      id: track.key,
      title: track.title,
      artist: track.subtitle,
      album: albumName,
      label: labelName,
      release_year: releaseYear,
      genres: track.genres?.primary || null,
      cover: track.images?.coverarthq || track.images?.coverart || null,
      share_url: track.share?.href || null,
      apple_music_url: appleMusicUrl,
      spotify_url: spotifyUrl,
      has_lyrics: Boolean(lyrics),
      lyrics
    },
    matches: data.matches || [],
    raw: data
  };
}

export async function getTrack(trackId, options = {}) {
  if (!trackId) {
    throw new Error('trackId is required');
  }

  const country = options.country || 'ID';
  const language = options.language || 'id-ID';

  const url = `${SHAZAM_DISCOVERY_URL}${language}/${country}/iphone/-/track/${trackId}?shazamapiversion=v3&video=v3`;
  const res = await fetch(url, { headers: DEFAULT_HEADERS });

  if (!res.ok) {
    throw new Error(`Failed to fetch Shazam track details (${res.status})`);
  }

  const track = await res.json();
  let albumName = null;
  let labelName = null;
  let releaseYear = null;
  let lyrics = null;

  if (Array.isArray(track.sections)) {
    for (const section of track.sections) {
      if (section.type === 'SONG' && Array.isArray(section.metadata)) {
        for (const meta of section.metadata) {
          const title = (meta.title || '').toLowerCase();
          if (title === 'album') albumName = meta.text;
          if (title === 'label') labelName = meta.text;
          if (title === 'released' || title === 'dirilis') releaseYear = meta.text;
        }
      }
      if (section.type === 'LYRICS' && Array.isArray(section.text)) {
        lyrics = section.text.join('\n');
      }
    }
  }

  const appleMusicUrl = track.hub?.options?.[0]?.actions?.[0]?.uri || track.url || null;

  return {
    success: true,
    id: track.key,
    title: track.title,
    artist: track.subtitle,
    album: albumName,
    label: labelName,
    release_year: releaseYear,
    genres: track.genres?.primary || null,
    cover: track.images?.coverarthq || track.images?.coverart || null,
    share_url: track.share?.href || null,
    apple_music_url: appleMusicUrl,
    has_lyrics: Boolean(lyrics),
    lyrics,
    raw: track
  };
}

export async function search(query, options = {}) {
  if (!query || typeof query !== 'string') {
    throw new Error('Search query is required');
  }

  const limit = options.limit || 5;
  const country = options.country || 'ID';
  const language = options.language || 'id-ID';

  const searchParams = new URLSearchParams({
    term: query,
    entity: 'song',
    country,
    limit: String(limit)
  });

  const res = await fetch(`${ITUNES_SEARCH_URL}?${searchParams.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to search tracks (${res.status})`);
  }

  const data = await res.json();
  const itunesResults = data.results || [];
  if (itunesResults.length === 0) {
    return [];
  }

  const appleIds = itunesResults.map((r) => r.trackId).join(',');
  let shazamIdMap = {};
  try {
    const mapRes = await fetch(`${APPLE_TO_SHAZAM_URL}${country}/${language}/${appleIds}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (mapRes.ok) {
      shazamIdMap = await mapRes.json();
    }
  } catch {}

  const mapValues = Object.values(shazamIdMap);

  return itunesResults.map((item, index) => {
    const shazamKey = shazamIdMap[String(item.trackId)] || mapValues[index] || mapValues[0] || null;
    const coverHd = item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '800x800bb') : null;

    return {
      shazam_id: shazamKey,
      apple_id: item.trackId,
      title: item.trackName,
      artist: item.artistName,
      album: item.collectionName,
      release_date: item.releaseDate ? item.releaseDate.split('T')[0] : null,
      duration: item.trackTimeMillis,
      duration_formatted: formatDuration(item.trackTimeMillis),
      genre: item.primaryGenreName,
      preview_url: item.previewUrl,
      cover: coverHd,
      apple_music_url: item.trackViewUrl
    };
  });
}

export default {
  recognize,
  getTrack,
  search
};