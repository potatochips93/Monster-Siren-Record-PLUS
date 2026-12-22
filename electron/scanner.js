const fs = require('fs');
const path = require('path');

const CHAR_MAP = {
  '\\': '＼',
  '/': '／',
  ':': '：',
  '*': '＊',
  '?': '？',
  '"': '＂',
  '<': '＜',
  '>': '＞',
  '|': '｜',
};

function sanitizeFilename(str) {
  if (!str) return 'Untitled';
  return (
    String(str)
      .trim()
      .replace(/[\\/:*?"<>|]/g, (ch) => CHAR_MAP[ch] || '_')
      .replace(/\.+$/g, '')
      .trim() || 'Untitled'
  );
}

function normalizeForMatch(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\\/:*?"<>|＼／：＊？＂＜＞｜]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Parse legacy "[Album] Song" safely even when Album or Song contains nested brackets
// e.g. "[[classified]entity.dominion.turmoil] [classified]entity.dominion.turmoil"
function parseLegacyBracketPrefix(rawBase, dirName) {
  if (!rawBase.startsWith('[')) return null;

  // Priority 1: Exact "[dirName] rest" match
  if (dirName) {
    const exactPrefix = `[${dirName}]`;
    if (rawBase.toLowerCase().startsWith(exactPrefix.toLowerCase())) {
      const rest = rawBase.slice(exactPrefix.length).trim();
      if (rest) return { albumPart: dirName, songPart: rest };
    }
  }

  // Priority 2: Balanced bracket depth scan
  let depth = 0;
  for (let i = 0; i < rawBase.length; i++) {
    if (rawBase[i] === '[') depth++;
    else if (rawBase[i] === ']') {
      depth--;
      if (depth === 0) {
        const albumPart = rawBase.slice(1, i).trim();
        const songPart = rawBase.slice(i + 1).trim();
        if (albumPart && songPart) {
          return { albumPart, songPart };
        }
        break;
      }
    }
  }

  return null;
}

const AUDIO_EXT_PRIORITY = {
  '.flac': 3,
  '.wav': 2,
  '.mp3': 1,
};

function walkAudioFiles(dir, out = []) {
  if (!dir || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === 'tmp' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkAudioFiles(full, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (AUDIO_EXT_PRIORITY[ext]) {
        try {
          const stat = fs.statSync(full);
          if (stat.size > 1024) {
            out.push({
              fullPath: full,
              dirName: path.basename(path.dirname(full)),
              baseName: path.basename(entry.name, ext),
              ext,
              format: ext.slice(1).toUpperCase(),
              priority: AUDIO_EXT_PRIORITY[ext],
              size: stat.size,
              mtimeMs: stat.mtimeMs,
            });
          }
        } catch {
          // ignore unreadable files
        }
      }
    }
  }
  return out;
}

function scanLibrary(downloadDir, catalog) {
  const downloadedMap = {}; // { [songCid]: { filePath, lrcPath, format, size } }
  if (!downloadDir || !catalog || !catalog.songsByCid) return downloadedMap;

  const files = walkAudioFiles(downloadDir);
  if (files.length === 0) return downloadedMap;

  const albumNameByCid = {};
  for (const a of catalog.albums || []) {
    albumNameByCid[String(a.cid)] = a.name;
  }

  const byAlbumAndSong = new Map();
  const byLegacyBracket = new Map();
  const bySongOnly = new Map();

  const putBest = (map, key, fileObj) => {
    const existing = map.get(key);
    if (!existing || fileObj.priority > existing.priority) {
      map.set(key, fileObj);
    }
  };

  for (const f of files) {
    const dirNorm = normalizeForMatch(f.dirName);
    const rawBase = f.baseName;

    // Strip leading "01 - " or "01. " track prefix
    const strippedBase = rawBase.replace(/^\d{1,3}\s*[-._]\s*/, '');
    const songNorm = normalizeForMatch(strippedBase);
    const rawNorm = normalizeForMatch(rawBase);

    putBest(byAlbumAndSong, `${dirNorm}::${songNorm}`, f);
    putBest(byAlbumAndSong, `${dirNorm}::${rawNorm}`, f);

    // Balanced legacy "[Album] Song" parser (supports nested brackets like [[classified]...]!)
    const legacy = parseLegacyBracketPrefix(rawBase, f.dirName);
    if (legacy) {
      const bAlbum = normalizeForMatch(legacy.albumPart);
      const bSong = normalizeForMatch(legacy.songPart);
      putBest(byLegacyBracket, `${bAlbum}::${bSong}`, f);
      putBest(byAlbumAndSong, `${dirNorm}::${bSong}`, f);
      putBest(bySongOnly, bSong, f);
    }

    putBest(bySongOnly, songNorm, f);
    putBest(bySongOnly, rawNorm, f);
  }

  const titleFrequency = new Map();
  for (const s of Object.values(catalog.songsByCid)) {
    const sn = normalizeForMatch(s.name);
    titleFrequency.set(sn, (titleFrequency.get(sn) || 0) + 1);
  }

  for (const song of Object.values(catalog.songsByCid)) {
    const cid = String(song.cid);
    const albumName = albumNameByCid[String(song.albumCid)] || '';
    const albumNorm = normalizeForMatch(albumName);
    const songNorm = normalizeForMatch(song.name);

    let matched =
      byAlbumAndSong.get(`${albumNorm}::${songNorm}`) ||
      byLegacyBracket.get(`${albumNorm}::${songNorm}`);

    if (!matched && titleFrequency.get(songNorm) === 1) {
      matched = bySongOnly.get(songNorm);
    }

    if (matched) {
      const candidateLrc = matched.fullPath.replace(/\.(flac|wav|mp3)$/i, '.lrc');
      const lrcPath = fs.existsSync(candidateLrc) ? candidateLrc : null;
      downloadedMap[cid] = {
        filePath: matched.fullPath,
        lrcPath,
        format: matched.format,
        size: matched.size,
      };
    }
  }

  return downloadedMap;
}

function readLyricsFile(lrcPath) {
  if (!lrcPath || !fs.existsSync(lrcPath)) return null;
  try {
    return fs.readFileSync(lrcPath, 'utf8');
  } catch {
    return null;
  }
}

function deleteLocalSong(filePath, lrcPath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    if (lrcPath && fs.existsSync(lrcPath)) {
      fs.unlinkSync(lrcPath);
    }
    if (filePath) {
      const parentDir = path.dirname(filePath);
      try {
        const remaining = fs.readdirSync(parentDir);
        if (remaining.length === 0) {
          fs.rmdirSync(parentDir);
        }
      } catch {
        // ignore
      }
    }
    return true;
  } catch (err) {
    console.error('[Scanner] Failed to delete song:', err);
    return false;
  }
}

module.exports = {
  sanitizeFilename,
  scanLibrary,
  readLyricsFile,
  deleteLocalSong,
};
