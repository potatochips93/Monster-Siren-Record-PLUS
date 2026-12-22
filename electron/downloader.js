const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { Readable } = require('stream');
const { app } = require('electron');
const { sanitizeFilename } = require('./scanner');
const { resolveYtDlpPath } = require('./jpCatalog');

const SEGMENT_COUNT = 4;
const SEGMENT_MIN_BYTES = 2 * 1024 * 1024; // Use 4-segment IDM mode for files >= 2MB

function resolveFfmpegPath() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'ffmpeg.exe') : null,
    path.join(__dirname, '..', 'resources', 'bin', 'ffmpeg.exe'),
    'C:\\yt-dlp\\ffmpeg\\bin\\ffmpeg.exe',
    'ffmpeg',
  ].filter(Boolean);

  for (const c of candidates) {
    if (c === 'ffmpeg') return c;
    if (fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

function runFfmpeg(ffmpegPath, args, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      ffmpegPath,
      args,
      { windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          if (signal?.aborted) {
            return reject(new Error('ABORTED'));
          }
          return reject(new Error(`FFmpeg failed: ${stderr || err.message}`));
        }
        resolve({ stdout, stderr });
      }
    );

    if (signal) {
      const onAbort = () => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      };
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
        child.once('exit', () => signal.removeEventListener('abort', onAbort));
      }
    }
  });
}

async function streamRangeToFile(url, destPath, rangeHeader, onChunk, signal, stallTimeoutMs = 25000) {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) throw new Error('ABORTED');
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  let stallTimer = null;
  const resetStallTimer = () => {
    if (stallTimer) clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      controller.abort(new Error('STALL_TIMEOUT'));
    }, stallTimeoutMs);
  };

  try {
    resetStallTimer();
    const headers = { 'User-Agent': 'MSRP/1.0' };
    if (rangeHeader) headers.Range = rangeHeader;

    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading audio`);
    }
    if (rangeHeader && res.status !== 206) {
      throw new Error('RANGE_NOT_SUPPORTED');
    }

    const total = parseInt(res.headers.get('content-length') || '0', 10);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const writeStream = fs.createWriteStream(destPath);
    const bodyStream = Readable.fromWeb(res.body);

    let loaded = 0;

    await new Promise((resolve, reject) => {
      let settled = false;
      const done = (err) => {
        if (settled) return;
        settled = true;
        if (stallTimer) clearTimeout(stallTimer);
        if (err) {
          bodyStream.destroy();
          writeStream.destroy();
          reject(err);
        } else {
          resolve();
        }
      };

      bodyStream.on('data', (chunk) => {
        resetStallTimer();
        loaded += chunk.length;
        onChunk?.(chunk.length, loaded, total);
      });

      bodyStream.on('error', (err) => done(err));
      writeStream.on('error', (err) => done(err));
      writeStream.on('finish', () => done(null));

      bodyStream.pipe(writeStream);
    });

    return { contentType, size: loaded };
  } catch (err) {
    if (signal?.aborted) {
      throw new Error('ABORTED');
    }
    throw err;
  } finally {
    if (stallTimer) clearTimeout(stallTimer);
    if (signal) signal.removeEventListener('abort', onParentAbort);
  }
}

async function concatFilesStreaming(segmentPaths, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const out = fs.createWriteStream(destPath);
  try {
    for (const segPath of segmentPaths) {
      await new Promise((resolve, reject) => {
        const inp = fs.createReadStream(segPath);
        inp.on('error', reject);
        inp.on('end', resolve);
        inp.pipe(out, { end: false });
      });
    }
    await new Promise((resolve, reject) => {
      out.on('error', reject);
      out.end(resolve);
    });
  } catch (err) {
    out.destroy();
    throw err;
  }
}

// IDM-style 4-segment parallel Range download (2x speed on Monster Siren CDN) with per-segment independent retries
async function downloadAudioSmart(url, partPath, tempPrefix, onProgress, signal) {
  let contentLength = 0;
  let contentType = '';
  let supportsRanges = false;

  try {
    const headCtrl = new AbortController();
    const headTimer = setTimeout(() => headCtrl.abort(), 10000);
    const onAbort = () => headCtrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const headRes = await fetch(url, {
        method: 'HEAD',
        signal: headCtrl.signal,
        headers: { 'User-Agent': 'MSRP/1.0' },
      });
      if (headRes.ok) {
        contentLength = parseInt(headRes.headers.get('content-length') || '0', 10);
        contentType = (headRes.headers.get('content-type') || '').toLowerCase();
        supportsRanges = (headRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');
      }
    } finally {
      clearTimeout(headTimer);
      signal?.removeEventListener('abort', onAbort);
    }
  } catch {
    if (signal?.aborted) throw new Error('ABORTED');
  }

  const safeUnlink = (p) => {
    try {
      if (p && fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore
    }
  };

  // Use 4-segment parallel download when supported and file >= 2MB
  if (supportsRanges && contentLength >= SEGMENT_MIN_BYTES) {
    const segSize = Math.ceil(contentLength / SEGMENT_COUNT);
    const segPaths = [];
    const segLoaded = new Array(SEGMENT_COUNT).fill(0);

    let lastReportTime = Date.now();
    let lastReportBytes = 0;
    const reportProgress = (force = false) => {
      const now = Date.now();
      const loaded = segLoaded.reduce((a, b) => a + b, 0);
      if (force || now - lastReportTime >= 140) {
        const dt = (now - lastReportTime) / 1000;
        const speed = dt > 0 ? Math.max(0, (loaded - lastReportBytes) / dt) : 0;
        lastReportTime = now;
        lastReportBytes = loaded;
        onProgress?.({ loaded, total: contentLength, speed });
      }
    };

    try {
      const workers = [];
      for (let i = 0; i < SEGMENT_COUNT; i++) {
        const start = i * segSize;
        const end = Math.min(contentLength - 1, start + segSize - 1);
        if (start > end) break;
        const segPath = `${tempPrefix}.seg${i}`;
        segPaths.push(segPath);
        const segIdx = i;

        workers.push(
          (async () => {
            const maxAttempts = 4;
            for (let attempt = 1; attempt <= maxAttempts; attempt++) {
              if (signal?.aborted) throw new Error('ABORTED');
              segLoaded[segIdx] = 0;
              try {
                await streamRangeToFile(
                  url,
                  segPath,
                  `bytes=${start}-${end}`,
                  (_delta, loadedInSeg) => {
                    segLoaded[segIdx] = loadedInSeg;
                    reportProgress(false);
                  },
                  signal
                );
                const expectedLen = end - start + 1;
                const actualLen = fs.statSync(segPath).size;
                if (actualLen !== expectedLen) {
                  throw new Error(`Segment ${segIdx} incomplete (${actualLen}/${expectedLen})`);
                }
                return;
              } catch (err) {
                safeUnlink(segPath);
                if (err.message === 'ABORTED' || signal?.aborted) throw new Error('ABORTED');
                if (attempt === maxAttempts) throw err;
                await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt - 1)));
              }
            }
          })()
        );
      }

      await Promise.all(workers);
      reportProgress(true);
      if (signal?.aborted) throw new Error('ABORTED');

      await concatFilesStreaming(segPaths, partPath);
      for (const sp of segPaths) safeUnlink(sp);
      return { contentType, size: contentLength };
    } catch (err) {
      for (const sp of segPaths) safeUnlink(sp);
      if (err.message === 'ABORTED' || signal?.aborted) throw new Error('ABORTED');
      // If Range failed unexpectedly, fall through cleanly to single-stream download
      if (err.message !== 'RANGE_NOT_SUPPORTED') {
        console.warn('[Downloader] Segmented download failed, falling back to single stream:', err.message);
      }
    }
  }

  // Single-stream fallback with automatic retry
  const maxAttempts = 4;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) throw new Error('ABORTED');
    let lastReportTime = Date.now();
    let lastReportBytes = 0;
    try {
      const res = await streamRangeToFile(
        url,
        partPath,
        null,
        (_delta, loaded, total) => {
          const now = Date.now();
          if (now - lastReportTime >= 150) {
            const dt = (now - lastReportTime) / 1000;
            const speed = dt > 0 ? Math.max(0, (loaded - lastReportBytes) / dt) : 0;
            lastReportTime = now;
            lastReportBytes = loaded;
            onProgress?.({ loaded, total: total || contentLength, speed });
          }
        },
        signal
      );
      onProgress?.({ loaded: res.size, total: res.size, speed: 0 });
      return { contentType: res.contentType || contentType, size: res.size };
    } catch (err) {
      safeUnlink(partPath);
      if (err.message === 'ABORTED' || signal?.aborted) throw new Error('ABORTED');
      if (attempt === maxAttempts) throw err;
      await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
    }
  }
}

function downloadViaYtDlp(ytdlpPath, url, destBasePath, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const outTemplate = `${destBasePath}.%(ext)s`;
    const args = [
      '-f',
      'bestaudio/best',
      '--no-playlist',
      '--newline',
      '--no-warnings',
      '-o',
      outTemplate,
      url,
    ];
    const child = spawn(ytdlpPath, args, { windowsHide: true });

    let stderrBuf = '';
    const onAbort = () => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return reject(new Error('ABORTED'));
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        // Example: [download]  42.3% of 4.12MiB at 2.34MiB/s ETA 00:01
        const pctMatch = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (pctMatch) {
          const percent = Math.min(99, Math.round(parseFloat(pctMatch[1])));
          let speed = 0;
          const spdMatch = line.match(/at\s+([\d.]+)(Ki|Mi|Gi)?B\/s/i);
          if (spdMatch) {
            const val = parseFloat(spdMatch[1]);
            const unit = (spdMatch[2] || '').toLowerCase();
            speed = unit === 'mi' ? val * 1024 * 1024 : unit === 'ki' ? val * 1024 : unit === 'gi' ? val * 1024 * 1024 * 1024 : val;
          }
          onProgress?.({ percent, speed });
        }
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', (c) => {
      stderrBuf += c.toString('utf8');
    });

    child.on('error', (err) => {
      signal?.removeEventListener('abort', onAbort);
      reject(err);
    });

    child.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) return reject(new Error('ABORTED'));
      if (code !== 0) {
        return reject(new Error(`yt-dlp exited ${code}: ${stderrBuf.slice(-240)}`));
      }
      // Locate actual downloaded file matching `${destBasePath}.*`
      const dir = path.dirname(destBasePath);
      const base = path.basename(destBasePath) + '.';
      const found = fs
        .readdirSync(dir)
        .find((f) => f.startsWith(base) && !f.endsWith('.part') && !f.endsWith('.ytdl'));
      if (!found) {
        return reject(new Error('yt-dlp did not produce an audio file'));
      }
      const fullPath = path.join(dir, found);
      const stat = fs.statSync(fullPath);
      resolve({ filePath: fullPath, size: stat.size });
    });
  });
}

class DownloadManager {
  constructor({ store, api, onProgress, onComplete }) {
    this.store = store;
    this.api = api;
    this.onProgress = onProgress;
    this.onComplete = onComplete;
    this.ffmpegPath = resolveFfmpegPath();
    this.ytdlpPath = resolveYtDlpPath();
    this.tempDir = path.join(app.getPath('userData'), 'temp');
    fs.mkdirSync(this.tempDir, { recursive: true });

    this.queue = [];
    this.active = new Map();
    this.states = new Map();
    this.coverCache = new Map();
  }

  getStates() {
    return Object.fromEntries(this.states.entries());
  }

  _emit(songCid, state) {
    const cid = String(songCid);
    const payload = { songCid: cid, ...state, updatedAt: Date.now() };
    this.states.set(cid, payload);
    this.onProgress?.(payload);
  }

  enqueue(tasks) {
    for (const raw of tasks) {
      const songCid = String(raw.songCid);
      if (this.active.has(songCid)) continue;
      if (this.queue.some((t) => t.songCid === songCid)) continue;

      const task = {
        songCid,
        albumCid: String(raw.albumCid),
        songName: raw.songName || '',
        albumName: raw.albumName || '',
        trackNumber: raw.trackNumber || null,
      };
      this.queue.push(task);
      this._emit(songCid, {
        albumCid: task.albumCid,
        status: 'queued',
        percent: 0,
        loaded: 0,
        total: 0,
        speed: 0,
        error: null,
      });
    }
    this._pump();
  }

  cancelSong(songCid) {
    const cid = String(songCid);
    const idx = this.queue.findIndex((t) => t.songCid === cid);
    if (idx !== -1) {
      const removed = this.queue.splice(idx, 1)[0];
      this._emit(cid, { albumCid: removed.albumCid, status: 'cancelled', percent: 0 });
      this.states.delete(cid);
      return;
    }
    const running = this.active.get(cid);
    if (running) {
      running.abortController.abort();
    }
  }

  cancelAll() {
    const queued = this.queue.splice(0, this.queue.length);
    for (const t of queued) {
      this._emit(t.songCid, { albumCid: t.albumCid, status: 'cancelled', percent: 0 });
      this.states.delete(t.songCid);
    }
    for (const [, running] of this.active.entries()) {
      running.abortController.abort();
    }
  }

  _pump() {
    const limit = Math.max(1, Math.min(6, Number(this.store.get('concurrency')) || 3));
    while (this.active.size < limit && this.queue.length > 0) {
      const task = this.queue.shift();
      this._startTask(task);
    }
  }

  async _ensureCover(albumCid, coverUrl) {
    if (!coverUrl) return null;
    const cid = String(albumCid);
    if (this.coverCache.has(cid)) {
      return this.coverCache.get(cid);
    }
    const promise = (async () => {
      try {
        const res = await fetch(coverUrl, { headers: { 'User-Agent': 'MSRP/1.0' } });
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || 'image/jpeg').toLowerCase();
        let ext = 'jpg';
        if (ct.includes('png')) ext = 'png';
        else if (ct.includes('webp')) ext = 'webp';
        const coverPath = path.join(this.tempDir, `cover_${cid}.${ext}`);
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(coverPath, buf);
        return { path: coverPath, ext };
      } catch (err) {
        console.error('[Downloader] Cover download failed:', err.message);
        return null;
      }
    })();
    this.coverCache.set(cid, promise);
    return promise;
  }

  async _startTask(task) {
    const abortController = new AbortController();
    const { signal } = abortController;
    this.active.set(task.songCid, { task, abortController });

    const tempFilesToClean = [];
    const safeUnlink = (p) => {
      try {
        if (p && fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // ignore
      }
    };

    try {
      this._emit(task.songCid, {
        albumCid: task.albumCid,
        status: 'downloading',
        percent: 0,
        loaded: 0,
        total: 0,
        speed: 0,
        error: null,
      });

      const [songDetail, albumDetail] = await Promise.all([
        this.api.getSongDetail(task.songCid),
        this.api.getAlbumDetail(task.albumCid),
      ]);

      if (signal.aborted) throw new Error('ABORTED');
      if (!songDetail.sourceUrl) {
        throw new Error('官方 API 未提供音訊連結');
      }

      const songTitle = songDetail.name || task.songName || task.songCid;
      const albumTitle = albumDetail?.name || task.albumName || task.albumCid;
      const artists =
        songDetail.artists && songDetail.artists.length > 0
          ? songDetail.artists.join(' / ')
          : '塞壬唱片-MSR';

      let trackNumber = task.trackNumber;
      if (!trackNumber && albumDetail?.songs) {
        const idx = albumDetail.songs.findIndex((s) => String(s.cid) === task.songCid);
        if (idx !== -1) trackNumber = idx + 1;
      }

      const safeAlbumDir = sanitizeFilename(albumTitle);
      const safeSongName = sanitizeFilename(songTitle);
      const trackPrefix = trackNumber ? `${String(trackNumber).padStart(2, '0')} - ` : '';
      const baseFileName = `${trackPrefix}${safeSongName}`;

      const downloadDir = this.store.get('downloadDir');
      const albumDir = path.join(downloadDir, safeAlbumDir);
      fs.mkdirSync(albumDir, { recursive: true });

      const coverPromise = this._ensureCover(task.albumCid, albumDetail?.coverUrl);
      const lrcPathTarget = path.join(albumDir, `${baseFileName}.lrc`);
      let savedLrcPath = null;

      const lyricsPromise = (async () => {
        if (!songDetail.lyricUrl) return;
        try {
          const res = await fetch(songDetail.lyricUrl, { signal });
          if (res.ok) {
            const text = await res.text();
            if (text && text.trim()) {
              fs.writeFileSync(lrcPathTarget, text, 'utf8');
              savedLrcPath = lrcPathTarget;
            }
          }
        } catch {
          // non-fatal
        }
      })();

      const rawUrl = songDetail.sourceUrl;
      const isYtm = songDetail.source === 'ytm';
      const tempPrefix = path.join(this.tempDir, `dl_${task.songCid}_${Date.now()}`);
      let partPath = '';
      let streamResult = null;

      if (isYtm) {
        const ytmRes = await downloadViaYtDlp(
          this.ytdlpPath,
          rawUrl,
          tempPrefix,
          ({ percent, speed }) => {
            this._emit(task.songCid, {
              albumCid: task.albumCid,
              status: 'downloading',
              percent,
              loaded: 0,
              total: 0,
              speed,
              error: null,
            });
          },
          signal
        );
        partPath = ytmRes.filePath;
        tempFilesToClean.push(partPath);
        streamResult = { contentType: 'audio/webm', size: ytmRes.size };
      } else {
        const urlExtMatch = rawUrl.split('?')[0].match(/\.(wav|mp3|flac)$/i);
        const guessedExt = urlExtMatch ? urlExtMatch[1].toLowerCase() : 'wav';
        partPath = `${tempPrefix}.${guessedExt}.part`;
        tempFilesToClean.push(partPath);

        streamResult = await downloadAudioSmart(
          rawUrl,
          partPath,
          tempPrefix,
          ({ loaded, total, speed }) => {
            const percent = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
            this._emit(task.songCid, {
              albumCid: task.albumCid,
              status: 'downloading',
              percent,
              loaded,
              total,
              speed,
              error: null,
            });
          },
          signal
        );
      }

      const [coverInfo] = await Promise.all([coverPromise, lyricsPromise]);
      if (signal.aborted) throw new Error('ABORTED');

      const ct = streamResult?.contentType || '';
      const isMp3 = !isYtm && (ct.includes('mpeg') || ct.includes('mp3') || rawUrl.split('?')[0].toLowerCase().endsWith('.mp3'));
      const finalExt = isMp3 ? 'mp3' : 'flac';
      const finalPath = path.join(albumDir, `${baseFileName}.${finalExt}`);
      const tempOutPath = path.join(albumDir, `.${baseFileName}.${Date.now()}.tmp.${finalExt}`);
      tempFilesToClean.push(tempOutPath);

      this._emit(task.songCid, {
        albumCid: task.albumCid,
        status: 'converting',
        percent: 100,
        loaded: streamResult?.size || 0,
        total: streamResult?.size || 0,
        speed: 0,
        error: null,
      });

      const ffArgs = ['-y', '-loglevel', 'error', '-i', partPath];
      const hasCover = Boolean(coverInfo && coverInfo.path && fs.existsSync(coverInfo.path));

      if (hasCover) {
        ffArgs.push('-i', coverInfo.path);
        ffArgs.push('-map', '0:a', '-map', '1:v');
      } else {
        ffArgs.push('-map', '0:a');
      }

      if (isMp3) {
        ffArgs.push('-c:a', 'copy', '-id3v2_version', '3');
      } else {
        ffArgs.push('-c:a', 'flac', '-compression_level', '8');
      }

      if (hasCover) {
        if (isYtm) {
          // Center-crop YouTube 16:9 thumbnail cleanly to crisp 1:1 album art
          ffArgs.push('-vf', 'crop=min(iw\\,ih):min(iw\\,ih)', '-c:v', 'mjpeg', '-q:v', '2');
        } else if (coverInfo.ext === 'webp') {
          ffArgs.push('-c:v', 'mjpeg');
        } else {
          ffArgs.push('-c:v', 'copy');
        }
        ffArgs.push('-disposition:v', 'attached_pic');
        ffArgs.push('-metadata:s:v', 'title=Album cover');
        ffArgs.push('-metadata:s:v', 'comment=Cover (front)');
      }

      ffArgs.push('-metadata', `title=${songTitle}`);
      ffArgs.push('-metadata', `artist=${artists}`);
      ffArgs.push('-metadata', `album=${albumTitle}`);
      if (trackNumber) {
        ffArgs.push('-metadata', `track=${trackNumber}`);
      }
      ffArgs.push(tempOutPath);

      await runFfmpeg(this.ffmpegPath, ffArgs, signal);
      if (signal.aborted) throw new Error('ABORTED');

      if (fs.existsSync(finalPath)) {
        fs.unlinkSync(finalPath);
      }
      fs.renameSync(tempOutPath, finalPath);
      safeUnlink(partPath);

      const stat = fs.statSync(finalPath);
      const localRecord = {
        filePath: finalPath,
        lrcPath: savedLrcPath,
        format: finalExt.toUpperCase(),
        size: stat.size,
      };

      this._emit(task.songCid, {
        albumCid: task.albumCid,
        status: 'done',
        percent: 100,
        loaded: stat.size,
        total: stat.size,
        speed: 0,
        error: null,
        localRecord,
      });

      this.onComplete?.(task.songCid, localRecord);

      setTimeout(() => {
        const cur = this.states.get(task.songCid);
        if (cur && cur.status === 'done') {
          this.states.delete(task.songCid);
        }
      }, 2000);
    } catch (err) {
      for (const p of tempFilesToClean) safeUnlink(p);

      if (err.message === 'ABORTED' || signal.aborted) {
        this._emit(task.songCid, {
          albumCid: task.albumCid,
          status: 'cancelled',
          percent: 0,
        });
        this.states.delete(task.songCid);
      } else {
        console.error(`[Downloader] Failed song ${task.songCid}:`, err.message);
        this._emit(task.songCid, {
          albumCid: task.albumCid,
          status: 'error',
          percent: 0,
          error: err.message || '下載失敗',
        });
      }
    } finally {
      this.active.delete(task.songCid);
      this._pump();
    }
  }
}

module.exports = DownloadManager;
