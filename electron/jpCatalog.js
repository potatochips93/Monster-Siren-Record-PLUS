const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { app } = require('electron');

function resolveYtDlpPath() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'yt-dlp.exe') : null,
    path.join(__dirname, '..', 'resources', 'bin', 'yt-dlp.exe'),
    'C:\\yt-dlp\\yt-dlp.exe',
    'yt-dlp',
  ].filter(Boolean);

  for (const c of candidates) {
    if (c === 'yt-dlp') return c;
    if (fs.existsSync(c)) return c;
  }
  return 'yt-dlp';
}

function cleanTopicArtist(raw) {
  if (!raw || /^Release\s*-\s*Topic$/i.test(raw.trim())) {
    return 'Yostar / Arknights JP';
  }
  return raw.replace(/\s*-\s*Topic$/i, '').trim();
}

// Curated built-in Yostar JP-exclusive YouTube Music releases (NexTone Inc. distribution)
const BUILTIN_JP_ALBUMS = [
  {
    cid: 'jp_anniv_6',
    playlistId: 'OLAK5uy_lptynVwdC1Agd2EkTKeGdBmbH8lB3ax-c',
    name: 'Arknights 6th anniversary songs',
    releaseDate: '2026-01-12',
    intro: 'アークナイツ 日本版6周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）',
    coverUrl: 'https://i.ytimg.com/vi/9XNknOOL4Iw/maxresdefault.jpg',
    songs: [
      { cid: 'ytm_9XNknOOL4Iw', videoId: '9XNknOOL4Iw', trackNumber: 1, name: 'Mutual trust', artists: ['Lemuen(CV:Nakamura Eriko)'] },
      { cid: 'ytm_LvQ6NM1bpQ0', videoId: 'LvQ6NM1bpQ0', trackNumber: 2, name: '孤独な協奏曲', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_aNDukoSlmrM', videoId: 'aNDukoSlmrM', trackNumber: 3, name: 'ココロ、アンロック', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_stOGd27hIGo', videoId: 'stOGd27hIGo', trackNumber: 4, name: '明日をてらして', artists: ['Amiya(CV:Kurosawa Tomoyo)', "Kal'tsit(CV:Hikasa Yoko)", 'Mon3tr(CV:Izumi Fuka)'] },
    ],
  },
  {
    cid: 'jp_amiya_tmtd',
    playlistId: 'OLAK5uy_m-IIy0rdlcFuwHnsb8_hPsR9qPwKGcbQ0',
    name: 'To Mark the Day',
    releaseDate: '2025-12-24',
    intro: 'アークナイツ アーミヤ特別楽曲「今日をしるして」（Yostar / NexTone Inc.）',
    coverUrl: 'https://i.ytimg.com/vi/qOFXhqMT8jo/maxresdefault.jpg',
    songs: [
      { cid: 'ytm_qOFXhqMT8jo', videoId: 'qOFXhqMT8jo', trackNumber: 1, name: '今日をしるして', artists: ['Amiya(CV:Kurosawa Tomoyo)'] },
    ],
  },
  {
    cid: 'jp_anniv_5',
    playlistId: 'OLAK5uy_kbL7CaCDxyvJCGgIUYWkKfo8XFj6-QedA',
    name: 'Arknights 5th anniversary songs',
    releaseDate: '2025-01-11',
    intro: 'アークナイツ 日本版5周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）',
    coverUrl: 'https://i.ytimg.com/vi/vdvRMLCg_Wo/maxresdefault.jpg',
    songs: [
      { cid: 'ytm_vdvRMLCg_Wo', videoId: 'vdvRMLCg_Wo', trackNumber: 1, name: 'アマイロ', artists: ['Tequila(CV:Shimazaki Nobunaga)'] },
      { cid: 'ytm_GLcU2cljCT8', videoId: 'GLcU2cljCT8', trackNumber: 2, name: '焦がれるひととき', artists: ['Eyjafjalla(CV:Taneda Risa)'] },
      { cid: 'ytm_JgzbM8Qpsag', videoId: 'JgzbM8Qpsag', trackNumber: 3, name: 'Peaceful days', artists: ['Позёмка(CV:Anzai Chika)'] },
      { cid: 'ytm_VMNpaHdJZxk', videoId: 'VMNpaHdJZxk', trackNumber: 4, name: 'Just got emo!', artists: ['W(CV:Taketatsu Ayana)'] },
      { cid: 'ytm_sQRTbhkJTvk', videoId: 'sQRTbhkJTvk', trackNumber: 5, name: 'Faraway Holiday', artists: ['Tequila(CV:Shimazaki Nobunaga)'] },
    ],
  },
  {
    cid: 'jp_anniv_4',
    playlistId: 'OLAK5uy_nCY9koMhPVYbONu5BjkZhsQu1EOrVrcrA',
    name: 'Arknights 4th anniversary songs',
    releaseDate: '2024-01-13',
    intro: 'アークナイツ 日本版4周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）',
    coverUrl: 'https://i.ytimg.com/vi/XJvZYe8WELo/maxresdefault.jpg',
    songs: [
      { cid: 'ytm_XJvZYe8WELo', videoId: 'XJvZYe8WELo', trackNumber: 1, name: '金色のマーチ', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_uPe5GIAybhU', videoId: 'uPe5GIAybhU', trackNumber: 2, name: 'Steam Light', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_bMnKXLwcYz8', videoId: 'bMnKXLwcYz8', trackNumber: 3, name: '緑雨の言葉', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_9eCcvJhxeFA', videoId: '9eCcvJhxeFA', trackNumber: 4, name: '明日へのパレード', artists: ['Yostar / Arknights JP'] },
    ],
  },
  {
    cid: 'jp_anniv_3',
    playlistId: 'OLAK5uy_ltBwCtotv4LxHdVqk1THGODeHj4vfBJmY',
    name: 'Arknights 3rd anniversary songs',
    releaseDate: '2023-01-15',
    intro: 'アークナイツ 日本版3周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）',
    coverUrl: 'https://i.ytimg.com/vi/7NY3W0uUc2Q/maxresdefault.jpg',
    songs: [
      { cid: 'ytm_7NY3W0uUc2Q', videoId: '7NY3W0uUc2Q', trackNumber: 1, name: '長い夜は明ける', artists: ['Amiya(CV:Kurosawa Tomoyo)'] },
      { cid: 'ytm_I86bxSJBlU0', videoId: 'I86bxSJBlU0', trackNumber: 2, name: 'えがおの花束', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_oGUGhFrWgXs', videoId: 'oGUGhFrWgXs', trackNumber: 3, name: 'はにーふぁにーでいず', artists: ['Yostar / Arknights JP'] },
      { cid: 'ytm_NFM67R2h3uQ', videoId: 'NFM67R2h3uQ', trackNumber: 4, name: 'ミナモト', artists: ['Amiya(CV:Kurosawa Tomoyo)'] },
    ],
  },
];

function runYtDlpJson(args, timeoutMs = 20000) {
  const ytdlp = resolveYtDlpPath();
  return new Promise((resolve, reject) => {
    execFile(
      ytdlp,
      args,
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return reject(err);
        try {
          resolve(JSON.parse(stdout));
        } catch (parseErr) {
          reject(parseErr);
        }
      }
    );
  });
}

class JpCatalog {
  constructor() {
    this.cacheFile = path.join(app.getPath('userData'), 'cache', 'jp-discovered.json');
    this.discovered = this._loadDiscovered();
    this._discovering = false;
  }

  _loadDiscovered() {
    try {
      if (fs.existsSync(this.cacheFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.cacheFile, 'utf8'));
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore
    }
    return [];
  }

  _saveDiscovered() {
    try {
      fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true });
      fs.writeFileSync(this.cacheFile, JSON.stringify(this.discovered, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  getAllJpAlbums() {
    const byCid = new Map();
    for (const a of BUILTIN_JP_ALBUMS) byCid.set(a.cid, a);
    for (const a of this.discovered) {
      if (!byCid.has(a.cid)) byCid.set(a.cid, a);
    }
    return [...byCid.values()];
  }

  isJpAlbumCid(cid) {
    return String(cid || '').startsWith('jp_');
  }

  isJpSongCid(cid) {
    return String(cid || '').startsWith('ytm_');
  }

  getAlbumDetail(albumCid) {
    const alb = this.getAllJpAlbums().find((a) => a.cid === String(albumCid));
    if (!alb) return null;
    return {
      cid: alb.cid,
      name: alb.name,
      intro: alb.intro || '',
      coverUrl: alb.coverUrl,
      coverDeUrl: alb.coverUrl,
      isJpExclusive: true,
      source: 'ytm',
      songs: (alb.songs || []).map((s, idx) => ({
        cid: s.cid,
        videoId: s.videoId,
        trackNumber: s.trackNumber || idx + 1,
        name: s.name,
        albumCid: alb.cid,
        artists: s.artists || ['Yostar / Arknights JP'],
        isInstrumental: false,
        source: 'ytm',
      })),
    };
  }

  getSongDetail(songCid) {
    const target = String(songCid);
    for (const alb of this.getAllJpAlbums()) {
      const s = (alb.songs || []).find((x) => x.cid === target);
      if (s) {
        return {
          cid: s.cid,
          videoId: s.videoId,
          name: s.name,
          albumCid: alb.cid,
          source: 'ytm',
          sourceUrl: `https://music.youtube.com/watch?v=${s.videoId}`,
          lyricUrl: null,
          artists: s.artists || ['Yostar / Arknights JP'],
          isInstrumental: false,
        };
      }
    }
    return null;
  }

  // Auto-discover future JP-exclusive Arknights anniversary albums (7th, 8th, ...) distributed by NexTone Inc.
  async discoverNewJpAlbums() {
    if (this._discovering) return 0;
    this._discovering = true;
    let added = 0;

    try {
      const existingNames = new Set(this.getAllJpAlbums().map((a) => a.name.toLowerCase()));
      const currentYear = new Date().getFullYear();
      // JP Anniversary #1 was Jan 2021; #6 was Jan 2026 -> estimate max anniversary number
      const maxAnniv = Math.max(7, currentYear - 2020 + 1);

      for (let n = 7; n <= maxAnniv; n++) {
        const albumTitle = `Arknights ${n}th anniversary songs`;
        if (existingNames.has(albumTitle.toLowerCase())) continue;

        try {
          const searchRes = await runYtDlpJson([
            '--flat-playlist',
            '--dump-single-json',
            '--no-warnings',
            `ytsearch5:${albumTitle} NexTone`,
          ]);
          const entries = searchRes?.entries || [];
          const verifiedTracks = [];

          for (const e of entries) {
            if (!e?.id) continue;
            try {
              const info = await runYtDlpJson([
                '--dump-single-json',
                '--no-warnings',
                `https://music.youtube.com/watch?v=${e.id}`,
              ]);
              const desc = info?.description || '';
              if (
                /Provided to YouTube by NexTone Inc\./i.test(desc) &&
                new RegExp(`Arknights\\s+${n}th\\s+anniversary\\s+songs`, 'i').test(
                  `${info.album || ''} ${desc}`
                )
              ) {
                if (!verifiedTracks.some((t) => t.videoId === e.id)) {
                  verifiedTracks.push({
                    cid: `ytm_${e.id}`,
                    videoId: e.id,
                    trackNumber: verifiedTracks.length + 1,
                    name: info.track || info.title || e.title,
                    artists: [cleanTopicArtist(info.artist || info.channel)],
                    cover: info.thumbnail || '',
                    releaseDate: info.release_date || `${currentYear}-01-15`,
                  });
                }
              }
            } catch {
              // ignore individual probe failures
            }
          }

          if (verifiedTracks.length > 0) {
            const newAlb = {
              cid: `jp_anniv_${n}`,
              name: albumTitle,
              releaseDate: verifiedTracks[0].releaseDate,
              intro: `アークナイツ 日本版${n}周年記念キャラクターソングアルバム（Yostar / NexTone Inc. 自動取得）`,
              coverUrl: verifiedTracks[0].cover,
              songs: verifiedTracks.map(({ cid, videoId, trackNumber, name, artists }) => ({
                cid,
                videoId,
                trackNumber,
                name,
                artists,
              })),
            };
            this.discovered.unshift(newAlb);
            this._saveDiscovered();
            added++;
          }
        } catch {
          // ignore search failures offline
        }
      }
    } finally {
      this._discovering = false;
    }

    return added;
  }
}

module.exports = {
  JpCatalog,
  resolveYtDlpPath,
};
