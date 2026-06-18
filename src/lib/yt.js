// © RyZe | » Subido por Ado 
// • YouTube Downloader

import { gotScraping } from 'got-scraping';
import { CookieJar } from 'tough-cookie';

const URL = 'https://youtube.com/shorts/T6lHd8ntx6Y?si=e4jM-o7JZD9pEtIF'; // Pega aquí el enlace del vídeo a descargar :D
const TYPE = 'video'; // video | audio

class Downr {
	constructor() {
		this.base = 'https://downr.org';
		this.analytics = `${this.base}/.netlify/functions/analytics`;
		this.endpoint = `${this.base}/.netlify/functions/nyt`;
	}

	async scrape(url = URL, type = TYPE) {
		try {
			if (!url) throw new Error('url is required');

			type = String(type).toLowerCase().trim();

			if (!['video', 'audio'].includes(type)) {
				throw new Error('type must be video or audio');
			}

			const jar = await this.createSession();
			const data = await this.fetchInfo(url, jar);

			const medias = Array.isArray(data?.medias) ? data.medias : [];

			const filtered = medias.filter((media) => {
				if (type === 'audio') return this.isAudio(media);
				return this.isVideo(media);
			});

			if (!filtered.length) {
				throw new Error(`No se encontraron formatos de ${type}`);
			}

			const media = this.pickBest(filtered, type);

			return {
				status: true,
				title: this.clean(data.title) || 'download',
				source: url,
				type,
				thumbnail: data.thumbnail || data.image || data.cover || null,
				media: this.format(media),
				all: filtered.map((item) => this.format(item)),
			};
		} catch (e) {
			return {
				status: false,
				msg: e instanceof Error ? e.message : String(e),
			};
		}
	}

	async createSession() {
		const jar = new CookieJar();

		await gotScraping(this.analytics, {
			cookieJar: jar,
			throwHttpErrors: false,
			headerGeneratorOptions: {
				browsers: ['chrome'],
				operatingSystems: ['windows'],
			},
			headers: {
				Referer: `${this.base}/`,
				Origin: this.base,
				Accept: '*/*',
			},
			timeout: {
				request: 30000,
			},
		});

		return jar;
	}

	async fetchInfo(url, jar, retry = false) {
		const response = await gotScraping(this.endpoint, {
			method: 'POST',
			cookieJar: jar,
			throwHttpErrors: false,
			headerGeneratorOptions: {
				browsers: ['chrome'],
				operatingSystems: ['windows'],
			},
			headers: {
				Referer: `${this.base}/`,
				Origin: this.base,
				Accept: '*/*',
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ url }),
			timeout: {
				request: 60000,
			},
		});

		if (response.statusCode === 403 && !retry) {
			const newJar = await this.createSession();
			return this.fetchInfo(url, newJar, true);
		}

		if (response.statusCode === 429) {
			throw new Error('Rate limited');
		}

		if (response.statusCode !== 200) {
			throw new Error(`HTTP ${response.statusCode}`);
		}

		const data = this.json(response.body);

		if (!data) {
			throw new Error('Respuesta inválida del servidor');
		}

		if (data.error) {
			throw new Error(data.message || 'URL inválida o no soportada');
		}

		return data;
	}

	isAudio(media = {}) {
		const type = this.lower(media.type);
		const ext = this.lower(media.ext);
		const mime = this.lower(media.mime || media.mimetype || this.mimeFromUrl(media.url));

		return (
			type === 'audio' ||
			mime.startsWith('audio/') ||
			['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'].includes(ext)
		);
	}

	isVideo(media = {}) {
		const type = this.lower(media.type);
		const ext = this.lower(media.ext);
		const mime = this.lower(media.mime || media.mimetype || this.mimeFromUrl(media.url));

		return (
			type === 'video' ||
			mime.startsWith('video/') ||
			['mp4', 'webm', 'mov', 'mkv'].includes(ext)
		);
	}

	pickBest(list = [], type = 'video') {
		const sorted = [...list].sort((a, b) => {
			if (type === 'audio') {
				return this.num(b.bitrate) - this.num(a.bitrate);
			}

			const audioB = b.is_audio ? 1 : 0;
			const audioA = a.is_audio ? 1 : 0;

			if (audioB !== audioA) {
				return audioB - audioA;
			}

			const heightB = this.num(b.height);
			const heightA = this.num(a.height);

			if (heightB !== heightA) {
				return heightB - heightA;
			}

			return this.num(b.bitrate) - this.num(a.bitrate);
		});

		return sorted[0] || null;
	}

	format(media = {}) {
		return {
			url: media.url || null,
			type: media.type || null,
			ext: media.ext || null,
			quality: media.quality || media.label || null,
			height: media.height || null,
			width: media.width || null,
			bitrate: media.bitrate || null,
			size: media.size || media.filesize || media.fileSize || null,
			audio: Boolean(media.is_audio),
		};
	}

	mimeFromUrl(url) {
		try {
			return new URL(url).searchParams.get('mime') || '';
		} catch {
			return '';
		}
	}

	json(text) {
		try {
			return JSON.parse(text);
		} catch {
			return null;
		}
	}

	clean(value) {
		if (value == null) return null;

		const text = String(value).trim();

		return text || null;
	}

	lower(value) {
		return String(value || '').toLowerCase().trim();
	}

	num(value) {
		const n = Number(value);
		return Number.isFinite(n) ? n : 0;
	}
}

const downr = new Downr();
const result = await downr.scrape(URL, TYPE);

console.log(JSON.stringify(result, null, 2));