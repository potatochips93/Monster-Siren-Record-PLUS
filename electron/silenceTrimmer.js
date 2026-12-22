const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function resolveFfmpegPath() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'ffmpeg.exe') : null,
    path.join(__dirname, '..', 'resources', 'bin', 'ffmpeg.exe'),
    'ffmpeg',
  ].filter(Boolean);

  for (const c of candidates) {
    if (c === 'ffmpeg') return c;
    if (fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

class SilenceTrimmer {
  constructor() {
    this.ffmpegPath = resolveFfmpegPath();
    this.abortController = null;
  }

  cancel() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  _probeTrailingSilence(filePath, noiseDb, minDetectSec, signal) {
    return new Promise((resolve) => {
      if (signal?.aborted) return resolve(null);

      // Decode only the final 30 seconds for blazing-fast scanning (~20ms/FLAC)
      const args = [
        '-hide_banner',
        '-sseof',
        '-30',
        '-i',
        filePath,
        '-af',
        `silencedetect=noise=${noiseDb}dB:d=${minDetectSec}`,
        '-f',
        'null',
        '-',
      ];
      const child = spawn(this.ffmpegPath, args, { windowsHide: true });
      let stderr = '';

      const onAbort = () => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', () => {
        signal?.removeEventListener('abort', onAbort);
        resolve(null);
      });

      child.on('close', () => {
        signal?.removeEventListener('abort', onAbort);
        if (signal?.aborted) return resolve(null);

        const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
        const totalDur = durMatch
          ? Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])
          : 0;
        if (totalDur <= 6) return resolve(null);

        // Actual decoded slice duration (<= 30s)
        const timeMatches = [...stderr.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
        let sliceLen = Math.min(30, totalDur);
        if (timeMatches.length > 0) {
          const last = timeMatches[timeMatches.length - 1];
          sliceLen = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
        }

        const starts = [...stderr.matchAll(/silence_start:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
        const ends = [
          ...stderr.matchAll(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g),
        ].map((m) => ({
          end: parseFloat(m[1]),
          dur: parseFloat(m[2]),
        }));

        let trailingSilence = 0;
        if (starts.length > ends.length) {
          // Audio ended while still inside silence
          trailingSilence = Math.max(0, sliceLen - starts[starts.length - 1]);
        } else if (ends.length > 0) {
          // Silence ended right at EOF (within 0.15s)
          const lastEnd = ends[ends.length - 1];
          if (sliceLen - lastEnd.end < 0.15) {
            trailingSilence = lastEnd.dur;
          }
        }

        resolve({
          totalDur: Number(totalDur.toFixed(2)),
          trailingSilence: Number(trailingSilence.toFixed(2)),
        });
      });
    });
  }

  async scan({ downloadedMap, catalog, minSilenceSec = 2.0, noiseDb = -70, onProgress }) {
    this.cancel();
    const controller = new AbortController();
    this.abortController = controller;
    const { signal } = controller;

    const songsByCid = catalog?.songsByCid || {};
    const albumsByCid = {};
    for (const a of catalog?.albums || []) {
      albumsByCid[a.cid] = a;
    }

    const entries = Object.entries(downloadedMap || {}).filter(
      ([, rec]) => rec?.filePath && fs.existsSync(rec.filePath)
    );

    const total = entries.length;
    let done = 0;
    const hits = [];
    const keepTailSec = 0.5;
    const minDetectSec = Math.max(1.0, Math.min(minSilenceSec, 1.5));

    onProgress?.({ phase: 'scanning', done: 0, total, found: 0 });

    let cursor = 0;
    const CONCURRENCY = 6;
    const worker = async () => {
      while (cursor < total && !signal.aborted) {
        const [songCid, rec] = entries[cursor++];
        const res = await this._probeTrailingSilence(rec.filePath, noiseDb, minDetectSec, signal);
        done++;

        if (res && res.trailingSilence >= minSilenceSec && res.totalDur > res.trailingSilence + 5) {
          const trimTo = Number((res.totalDur - res.trailingSilence + keepTailSec).toFixed(2));
          const cutSeconds = Number((res.totalDur - trimTo).toFixed(2));
          if (cutSeconds >= 1.2 && trimTo > 3) {
            const song = songsByCid[songCid];
            const album = song ? albumsByCid[song.albumCid] : null;
            hits.push({
              songCid,
              songName: song?.name || path.basename(rec.filePath, path.extname(rec.filePath)),
              albumCid: album?.cid || song?.albumCid || '',
              albumName: album?.displayName || album?.name || '',
              category: album?.category || 'ep',
              filePath: rec.filePath,
              format: rec.format || path.extname(rec.filePath).replace('.', '').toUpperCase(),
              totalDur: res.totalDur,
              trailingSilence: res.trailingSilence,
              trimTo,
              cutSeconds,
            });
          }
        }

        if (done % 4 === 0 || done === total) {
          onProgress?.({ phase: 'scanning', done, total, found: hits.length });
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, total)) }, worker));

    if (this.abortController === controller) {
      this.abortController = null;
    }

    hits.sort((a, b) => b.cutSeconds - a.cutSeconds);
    return {
      cancelled: signal.aborted,
      scannedTotal: done,
      items: hits,
    };
  }

  _trimSingleFile(filePath, trimTo, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new Error('ABORTED'));
      if (!fs.existsSync(filePath)) return reject(new Error('File not found'));

      const dir = path.dirname(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const base = path.basename(filePath, ext);
      const tmpPath = path.join(dir, `.${base}.${Date.now()}.trimtmp${ext}`);

      const args = ['-y', '-loglevel', 'error', '-i', filePath, '-t', String(trimTo), '-map', '0', '-map_metadata', '0'];
      if (ext === '.flac') {
        args.push('-c:a', 'flac', '-compression_level', '8', '-c:v', 'copy');
      } else if (ext === '.mp3') {
        args.push('-c:a', 'copy', '-c:v', 'copy', '-id3v2_version', '3');
      } else {
        args.push('-c:a', 'copy');
      }
      args.push(tmpPath);

      const child = spawn(this.ffmpegPath, args, { windowsHide: true });
      let stderr = '';

      const safeUnlink = (p) => {
        try {
          if (p && fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // ignore
        }
      };

      const onAbort = () => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      child.stderr.on('data', (c) => {
        stderr += c.toString('utf8');
      });

      child.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort);
        safeUnlink(tmpPath);
        reject(err);
      });

      child.on('close', (code) => {
        signal?.removeEventListener('abort', onAbort);
        if (signal?.aborted) {
          safeUnlink(tmpPath);
          return reject(new Error('ABORTED'));
        }
        if (code !== 0 || !fs.existsSync(tmpPath)) {
          safeUnlink(tmpPath);
          return reject(new Error(stderr.trim() || `FFmpeg exited ${code}`));
        }
        try {
          const stat = fs.statSync(tmpPath);
          if (stat.size < 1024) {
            safeUnlink(tmpPath);
            return reject(new Error('Output file unexpectedly small'));
          }
          // Replace original safely (Windows rename over existing file)
          fs.unlinkSync(filePath);
          fs.renameSync(tmpPath, filePath);
          resolve({ size: stat.size });
        } catch (fsErr) {
          safeUnlink(tmpPath);
          reject(fsErr);
        }
      });
    });
  }

  async trim({ items, onProgress }) {
    this.cancel();
    const controller = new AbortController();
    this.abortController = controller;
    const { signal } = controller;

    const list = Array.isArray(items) ? items : [];
    const total = list.length;
    let done = 0;
    let succeeded = 0;
    let failed = 0;
    let savedSeconds = 0;
    const trimmedRecords = {};

    onProgress?.({ phase: 'trimming', done: 0, total, succeeded: 0, failed: 0, savedSeconds: 0 });

    let cursor = 0;
    const CONCURRENCY = 3;
    const worker = async () => {
      while (cursor < total && !signal.aborted) {
        const item = list[cursor++];
        try {
          const res = await this._trimSingleFile(item.filePath, item.trimTo, signal);
          succeeded++;
          savedSeconds += Number(item.cutSeconds) || 0;
          trimmedRecords[String(item.songCid)] = { size: res.size };
        } catch (err) {
          if (err.message !== 'ABORTED') {
            failed++;
            console.error(`[SilenceTrimmer] Failed ${item.filePath}:`, err.message);
          }
        }
        done++;
        onProgress?.({
          phase: 'trimming',
          done,
          total,
          succeeded,
          failed,
          savedSeconds: Number(savedSeconds.toFixed(1)),
        });
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, total)) }, worker));

    if (this.abortController === controller) {
      this.abortController = null;
    }

    return {
      cancelled: signal.aborted,
      succeeded,
      failed,
      savedSeconds: Number(savedSeconds.toFixed(1)),
      trimmedRecords,
    };
  }
}

module.exports = SilenceTrimmer;
