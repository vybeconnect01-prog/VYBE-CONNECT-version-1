import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';

function resolveMediaBinary(envValue: string | undefined, fallbackCmd: string): string {
  const trimmed = (envValue || '').trim();
  if (!trimmed) return fallbackCmd;
  if (path.isAbsolute(trimmed) || trimmed.includes(path.sep)) {
    return fs.existsSync(trimmed) ? trimmed : fallbackCmd;
  }
  return trimmed;
}

const FFMPEG_BIN = resolveMediaBinary(process.env.FFMPEG_PATH, 'ffmpeg');
const FFPROBE_BIN = (() => {
  const configured = (process.env.FFPROBE_PATH || '').trim();
  if (configured) return resolveMediaBinary(configured, 'ffprobe');
  if (path.isAbsolute(FFMPEG_BIN)) {
    const siblingProbe = path.join(path.dirname(FFMPEG_BIN), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
    if (fs.existsSync(siblingProbe)) return siblingProbe;
  }
  return 'ffprobe';
})();

const PROBE_TIMEOUT_MS = 20_000;
const TRANSCODE_TIMEOUT_MS = 150_000;
const THUMB_TIMEOUT_MS = 20_000;
const MAX_BUFFER_BYTES = 4 * 1024 * 1024;

export interface VideoProbeResult {
  ok: boolean;
  formatName?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  pixFmt?: string;
  audioCodec?: string;
  hasVideo: boolean;
  hasAudio: boolean;
  sizeBytes?: number;
  proberUnavailable?: boolean;
  error?: string;
}

export interface ProcessPublicVideoOptions {
  inputBuffer: Buffer;
  originalExt: string;
  uploadsDir: string;
  originalsDir: string;
  thumbsDir: string;
  baseId: string;
  preserveOriginal?: boolean;
}

export interface ProcessPublicVideoResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
  outputFileName?: string;
  outputFullPath?: string;
  storagePath?: string;
  originalStoragePath?: string;
  thumbnailFileName?: string;
  thumbnailFullPath?: string;
  thumbnailStoragePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioCodec?: string;
  pixFmt?: string;
  transcoded?: boolean;
  originalCodec?: string;
  originalFormat?: string;
}

export interface ProcessPrivateVideoOptions {
  inputBuffer: Buffer;
  originalExt: string;
  workDir: string;
  baseId: string;
}

export interface ProcessPrivateVideoResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
  mp4Buffer?: Buffer;
  thumbBuffer?: Buffer;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioCodec?: string;
  pixFmt?: string;
  transcoded?: boolean;
  originalCodec?: string;
  originalFormat?: string;
}

function isBinaryUnavailableError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  return code === 'ENOENT' || code === 'EACCES';
}

interface DirectVideoContainerInfo {
  ok: boolean;
  directPlayable: boolean;
  ext: string;
  mimeType: string;
  formatName: string;
}

function inspectVideoContainerHeader(filePath: string, hintExt: string): DirectVideoContainerInfo | null {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(32);
    const bytesRead = fs.readSync(fd, header, 0, 32, 0);
    if (bytesRead < 8) return null;

    // Reject disguised images, HTML, SVG, or archives
    if (
      (header[0] === 0x89 && header.subarray(1, 4).toString('ascii') === 'PNG') ||
      (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) ||
      header.subarray(0, 4).toString('ascii') === 'GIF8' ||
      header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return null;
    }
    const textPrefix = header.subarray(0, Math.min(bytesRead, 24)).toString('utf8').trimStart().toLowerCase();
    if (textPrefix.startsWith('<!doctype') || textPrefix.startsWith('<html') || textPrefix.startsWith('<svg') || textPrefix.startsWith('<?xml')) {
      return null;
    }

    // ISO BMFF / MP4 / M4V / MOV / 3GP
    if (bytesRead >= 12 && header.subarray(4, 8).toString('ascii') === 'ftyp') {
      const brand = header.subarray(8, 12).toString('ascii').toLowerCase();
      if (brand === 'qt  ' || hintExt === '.mov') {
        return { ok: true, directPlayable: true, ext: '.mov', mimeType: 'video/quicktime', formatName: 'mov,mp4' };
      }
      if (brand.startsWith('3gp') || brand.startsWith('3g2') || hintExt === '.3gp' || hintExt === '.3g2') {
        const ext = hintExt === '.3g2' ? '.3g2' : '.3gp';
        return { ok: true, directPlayable: true, ext, mimeType: ext === '.3g2' ? 'video/3gpp2' : 'video/3gpp', formatName: '3gp' };
      }
      if (hintExt === '.m4v' || brand === 'm4v ') {
        return { ok: true, directPlayable: true, ext: '.m4v', mimeType: 'video/mp4', formatName: 'mp4' };
      }
      return { ok: true, directPlayable: true, ext: '.mp4', mimeType: 'video/mp4', formatName: 'mp4' };
    }

    // Matroska / WebM EBML header
    if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) {
      if (hintExt === '.webm') {
        return { ok: true, directPlayable: true, ext: '.webm', mimeType: 'video/webm', formatName: 'webm' };
      }
      return { ok: true, directPlayable: false, ext: '.mkv', mimeType: 'video/x-matroska', formatName: 'matroska' };
    }

    // Ogg video
    if (header.subarray(0, 4).toString('ascii') === 'OggS' && (hintExt === '.ogv' || hintExt === '.ogg')) {
      return { ok: true, directPlayable: true, ext: '.ogv', mimeType: 'video/ogg', formatName: 'ogg' };
    }

    return null;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close error
      }
    }
  }
}

function runBinary(
  bin: string,
  args: string[],
  timeoutMs: number,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        timeout: timeoutMs,
        maxBuffer: MAX_BUFFER_BYTES,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        if (err) {
          const message = (stderr || err.message || 'Media processing failed').trim();
          const wrapped = new Error(message);
          (wrapped as NodeJS.ErrnoException).code = (err as NodeJS.ErrnoException).code;
          reject(wrapped);
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      },
    );
  });
}

export function sanitizeVideoExtension(ext: string): string {
  const cleaned = String(ext || '')
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '');
  const allowed = new Set([
    '.mp4',
    '.m4v',
    '.mov',
    '.webm',
    '.mkv',
    '.3gp',
    '.3g2',
    '.ogv',
    '.ogg',
    '.avi',
    '.ts',
    '.mpeg',
    '.mpg',
  ]);
  if (allowed.has(cleaned)) return cleaned;
  return '.bin';
}

export function safeUnlink(targetPath: string | undefined | null): void {
  if (!targetPath) return;
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // Best-effort temp file cleanup
  }
}

export function resolveInsideDirectory(baseDir: string, ...segments: string[]): string | null {
  const resolvedBase = path.resolve(baseDir);
  const candidate = path.resolve(resolvedBase, ...segments);
  if (candidate === resolvedBase) return null;
  if (!candidate.startsWith(resolvedBase + path.sep)) return null;
  return candidate;
}

/**
 * Inspect whether an MP4 buffer starts its `moov` atom before `mdat` (faststart / progressive playback).
 */
export function hasFastStartMoovFirst(filePath: string): boolean {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const stat = fs.fstatSync(fd);
    const total = stat.size;
    let offset = 0;
    const header = Buffer.alloc(16);
    let sawMoov = false;
    while (offset + 8 <= total) {
      const bytesRead = fs.readSync(fd, header, 0, Math.min(16, total - offset), offset);
      if (bytesRead < 8) break;
      let atomSize = header.readUInt32BE(0);
      const atomType = header.toString('ascii', 4, 8);
      if (atomSize === 1 && bytesRead >= 16) {
        const bigSize = header.readBigUInt64BE(8);
        atomSize = Number(bigSize);
      } else if (atomSize === 0) {
        atomSize = total - offset;
      }
      if (!Number.isFinite(atomSize) || atomSize < 8) break;
      if (atomType === 'moov') {
        sawMoov = true;
        return true;
      }
      if (atomType === 'mdat') {
        return sawMoov;
      }
      offset += atomSize;
    }
    return sawMoov;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close errors
      }
    }
  }
}

export async function probeMediaFile(filePath: string): Promise<VideoProbeResult> {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size === 0) {
      return { ok: false, hasVideo: false, hasAudio: false, error: 'Uploaded video file is empty.' };
    }
    const { stdout } = await runBinary(
      FFPROBE_BIN,
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      PROBE_TIMEOUT_MS,
    );
    const parsed = JSON.parse(stdout || '{}') as {
      format?: { format_name?: string; duration?: string; size?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        pix_fmt?: string;
        width?: number;
        height?: number;
        duration?: string;
        disposition?: { attached_pic?: number };
      }>;
    };
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find(
      (s) => s.codec_type === 'video' && !s.disposition?.attached_pic,
    );
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    if (!videoStream) {
      return {
        ok: false,
        hasVideo: false,
        hasAudio: Boolean(audioStream),
        error: 'The uploaded file does not contain a valid video track.',
      };
    }

    const rawDuration = Number(parsed.format?.duration ?? videoStream.duration ?? 0);
    const durationSec = Number.isFinite(rawDuration) && rawDuration >= 0
      ? Math.round(rawDuration * 100) / 100
      : undefined;
    const width = typeof videoStream.width === 'number' && videoStream.width > 0
      ? videoStream.width
      : undefined;
    const height = typeof videoStream.height === 'number' && videoStream.height > 0
      ? videoStream.height
      : undefined;

    // Guard against still images disguised with a video extension
    const formatName = String(parsed.format?.format_name || '').toLowerCase();
    const disallowedImageCodecs = new Set(['mjpeg', 'png', 'gif', 'webp', 'bmp', 'tiff']);
    if (
      disallowedImageCodecs.has(String(videoStream.codec_name || '').toLowerCase()) &&
      !audioStream &&
      (formatName.includes('pipe') || formatName.includes('image') || (durationSec ?? 0) < 0.05)
    ) {
      return {
        ok: false,
        hasVideo: false,
        hasAudio: false,
        error: 'Uploaded file appears to be an image rather than a playable video.',
      };
    }

    return {
      ok: true,
      formatName,
      durationSec,
      width,
      height,
      videoCodec: videoStream.codec_name ? String(videoStream.codec_name).toLowerCase() : undefined,
      pixFmt: videoStream.pix_fmt ? String(videoStream.pix_fmt).toLowerCase() : undefined,
      audioCodec: audioStream?.codec_name ? String(audioStream.codec_name).toLowerCase() : undefined,
      hasVideo: true,
      hasAudio: Boolean(audioStream),
      sizeBytes: stat.size,
    };
  } catch (err) {
    if (isBinaryUnavailableError(err)) {
      const hintExt = sanitizeVideoExtension(path.extname(filePath));
      const container = inspectVideoContainerHeader(filePath, hintExt);
      if (container?.ok) {
        const stat = fs.statSync(filePath);
        return {
          ok: true,
          formatName: container.formatName,
          hasVideo: true,
          hasAudio: true,
          sizeBytes: stat.size,
          proberUnavailable: true,
        };
      }
    }
    return {
      ok: false,
      hasVideo: false,
      hasAudio: false,
      error: 'Unsupported, corrupted, or unreadable video file. Please upload a valid video.',
    };
  }
}

function isMobileMp4Compatible(probe: VideoProbeResult): boolean {
  if (!probe.ok || !probe.hasVideo) return false;
  const fmt = probe.formatName || '';
  const hasMp4Container = fmt.split(',').some((token) =>
    token === 'mp4' || token === 'isom' || token === 'mp42' || token === 'm4v',
  );
  // Keep mobile compatibility strict: H.264 8-bit 4:2:0 + AAC audio (or silent)
  const videoOk = probe.videoCodec === 'h264' && probe.pixFmt === 'yuv420p';
  const audioOk = !probe.hasAudio || probe.audioCodec === 'aac';
  // Also ensure even dimensions (required by many Android hardware decoders)
  const dimsOk =
    typeof probe.width === 'number' &&
    typeof probe.height === 'number' &&
    probe.width % 2 === 0 &&
    probe.height % 2 === 0 &&
    probe.width <= 1920 &&
    probe.height <= 1920;
  return hasMp4Container && videoOk && audioOk && dimsOk;
}

async function remuxFastStartMp4(inputPath: string, outputPath: string, hasAudio: boolean): Promise<void> {
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-map',
    '0:v:0',
  ];
  if (hasAudio) {
    args.push('-map', '0:a:0?');
  }
  args.push('-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', outputPath);
  await runBinary(FFMPEG_BIN, args, TRANSCODE_TIMEOUT_MS);
}

async function transcodeToMobileMp4(
  inputPath: string,
  outputPath: string,
  hasAudio: boolean,
): Promise<void> {
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-map',
    '0:v:0',
  ];
  if (hasAudio) {
    args.push('-map', '0:a:0?');
  }
  args.push(
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-profile:v',
    'main',
    '-level',
    '3.1',
    '-pix_fmt',
    'yuv420p',
    '-vf',
    "scale='min(1280,trunc(iw/2)*2)':-2:force_original_aspect_ratio=decrease",
    '-vsync',
    'vfr',
    '-movflags',
    '+faststart',
  );
  if (hasAudio) {
    args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2');
  } else {
    args.push('-an');
  }
  args.push('-f', 'mp4', outputPath);
  await runBinary(FFMPEG_BIN, args, TRANSCODE_TIMEOUT_MS);
}

async function extractPosterThumbnail(
  videoPath: string,
  thumbPath: string,
  durationSec?: number,
): Promise<boolean> {
  const targetSec =
    typeof durationSec === 'number' && durationSec > 0.6
      ? Math.min(0.5, Math.max(0.1, durationSec * 0.2))
      : 0;
  const attempts = targetSec > 0 ? [targetSec.toFixed(2), '0'] : ['0'];
  for (const ts of attempts) {
    try {
      await runBinary(
        FFMPEG_BIN,
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-ss',
          ts,
          '-i',
          videoPath,
          '-frames:v',
          '1',
          '-vf',
          "scale='min(540,iw)':-2",
          '-q:v',
          '4',
          '-f',
          'image2',
          thumbPath,
        ],
        THUMB_TIMEOUT_MS,
      );
      if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size > 0) {
        return true;
      }
    } catch {
      safeUnlink(thumbPath);
    }
  }
  return false;
}

async function convertBufferToMobileMp4InTmp(params: {
  inputBuffer: Buffer;
  originalExt: string;
  tmpDir: string;
  baseId: string;
}): Promise<
  | {
      ok: true;
      inputTmpPath: string;
      outputTmpPath: string;
      outputExt: string;
      mimeType: string;
      thumbTmpPath: string | null;
      finalProbe: VideoProbeResult;
      sourceProbe: VideoProbeResult;
      transcoded: boolean;
      safeExt: string;
    }
  | {
      ok: false;
      statusCode: number;
      error: string;
      cleanup: () => void;
    }
> {
  fs.mkdirSync(params.tmpDir, { recursive: true, mode: 0o700 });
  const safeExt = sanitizeVideoExtension(params.originalExt);
  const nonce = crypto.randomBytes(6).toString('hex');
  const safeBase = params.baseId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `vid_${nonce}`;
  const inputTmpPath = resolveInsideDirectory(params.tmpDir, `${safeBase}_${nonce}_in${safeExt}`);
  const outputTmpPath = resolveInsideDirectory(params.tmpDir, `${safeBase}_${nonce}_out.mp4`);
  const thumbTmpPath = resolveInsideDirectory(params.tmpDir, `${safeBase}_${nonce}_thumb.jpg`);

  const cleanup = () => {
    safeUnlink(inputTmpPath);
    safeUnlink(outputTmpPath);
    safeUnlink(thumbTmpPath);
  };

  if (!inputTmpPath || !outputTmpPath || !thumbTmpPath) {
    return { ok: false, statusCode: 400, error: 'Invalid temporary file path.', cleanup };
  }

  try {
    fs.writeFileSync(inputTmpPath, params.inputBuffer, { mode: 0o600 });
  } catch {
    cleanup();
    return { ok: false, statusCode: 500, error: 'Failed to stage video for processing.', cleanup };
  }

  const sourceProbe = await probeMediaFile(inputTmpPath);
  if (!sourceProbe.ok || !sourceProbe.hasVideo) {
    return {
      ok: false,
      statusCode: 422,
      error: sourceProbe.error || 'Invalid or unsupported video file.',
      cleanup,
    };
  }

  const fallbackDirectPassThrough = (
    probeForMeta: VideoProbeResult,
  ):
    | {
        ok: true;
        inputTmpPath: string;
        outputTmpPath: string;
        outputExt: string;
        mimeType: string;
        thumbTmpPath: null;
        finalProbe: VideoProbeResult;
        sourceProbe: VideoProbeResult;
        transcoded: false;
        safeExt: string;
      }
    | { ok: false; statusCode: number; error: string; cleanup: () => void } => {
    const container = inspectVideoContainerHeader(inputTmpPath, safeExt);
    if (container?.ok && container.directPlayable) {
      fs.copyFileSync(inputTmpPath, outputTmpPath);
      const stat = fs.statSync(outputTmpPath);
      return {
        ok: true,
        inputTmpPath,
        outputTmpPath,
        outputExt: container.ext,
        mimeType: container.mimeType,
        thumbTmpPath: null,
        finalProbe: {
          ...probeForMeta,
          ok: true,
          formatName: container.formatName,
          sizeBytes: stat.size,
        },
        sourceProbe: probeForMeta,
        transcoded: false,
        safeExt,
      };
    }
    return {
      ok: false,
      statusCode: 422,
      error: 'Server FFmpeg transcoding is unavailable for this format. Please upload an MP4 or WebM video.',
      cleanup,
    };
  };

  if (sourceProbe.proberUnavailable) {
    return fallbackDirectPassThrough(sourceProbe);
  }

  let transcoded = false;
  if (isMobileMp4Compatible(sourceProbe)) {
    try {
      await remuxFastStartMp4(inputTmpPath, outputTmpPath, sourceProbe.hasAudio);
      if (!fs.existsSync(outputTmpPath) || fs.statSync(outputTmpPath).size === 0 || !hasFastStartMoovFirst(outputTmpPath)) {
        throw new Error('Remux output incomplete');
      }
    } catch (remuxErr) {
      safeUnlink(outputTmpPath);
      if (isBinaryUnavailableError(remuxErr)) {
        return fallbackDirectPassThrough(sourceProbe);
      }
      transcoded = true;
      try {
        await transcodeToMobileMp4(inputTmpPath, outputTmpPath, sourceProbe.hasAudio);
      } catch (transcodeErr) {
        if (isBinaryUnavailableError(transcodeErr)) {
          return fallbackDirectPassThrough(sourceProbe);
        }
        return {
          ok: false,
          statusCode: 422,
          error: 'Could not convert this video to MP4 (H.264/AAC). Please export it as MP4 and retry.',
          cleanup,
        };
      }
    }
  } else {
    transcoded = true;
    try {
      await transcodeToMobileMp4(inputTmpPath, outputTmpPath, sourceProbe.hasAudio);
    } catch (transcodeErr) {
      if (isBinaryUnavailableError(transcodeErr)) {
        return fallbackDirectPassThrough(sourceProbe);
      }
      return {
        ok: false,
        statusCode: 422,
        error: 'Could not transcode this video format into mobile-compatible MP4 (H.264/AAC).',
        cleanup,
      };
    }
  }

  const finalProbe = await probeMediaFile(outputTmpPath);
  if (
    !finalProbe.ok ||
    !finalProbe.hasVideo ||
    finalProbe.videoCodec !== 'h264' ||
    finalProbe.pixFmt !== 'yuv420p' ||
    !finalProbe.sizeBytes ||
    finalProbe.sizeBytes <= 0
  ) {
    return {
      ok: false,
      statusCode: 422,
      error: 'Processed video failed MP4 (H.264/AAC) playback verification.',
      cleanup,
    };
  }

  const hasThumb = await extractPosterThumbnail(outputTmpPath, thumbTmpPath, finalProbe.durationSec);
  if (!hasThumb) {
    safeUnlink(thumbTmpPath);
  }

  return {
    ok: true,
    inputTmpPath,
    outputTmpPath,
    outputExt: '.mp4',
    mimeType: 'video/mp4',
    thumbTmpPath: hasThumb ? thumbTmpPath : null,
    finalProbe,
    sourceProbe,
    transcoded,
    safeExt,
  };
}

export async function processUploadedVideo(
  options: ProcessPublicVideoOptions,
): Promise<ProcessPublicVideoResult> {
  const {
    inputBuffer,
    originalExt,
    uploadsDir,
    originalsDir,
    thumbsDir,
    baseId,
    preserveOriginal = true,
  } = options;

  const tmpDir = path.join(uploadsDir, '.tmp');
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(originalsDir, { recursive: true });
  fs.mkdirSync(thumbsDir, { recursive: true });

  const safeBase = baseId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!safeBase) {
    return { ok: false, statusCode: 400, error: 'Invalid upload identifier.' };
  }

  const converted = await convertBufferToMobileMp4InTmp({
    inputBuffer,
    originalExt,
    tmpDir,
    baseId: safeBase,
  });

  if (!converted.ok) {
    converted.cleanup();
    return { ok: false, statusCode: converted.statusCode, error: converted.error };
  }

  try {
    const outputExt = converted.outputExt || '.mp4';
    const outputFileName = `${safeBase}${outputExt}`;
    const outputFullPath = resolveInsideDirectory(uploadsDir, outputFileName);
    if (!outputFullPath) {
      return { ok: false, statusCode: 400, error: 'Invalid output storage path.' };
    }
    fs.renameSync(converted.outputTmpPath, outputFullPath);

    let originalStoragePath: string | undefined;
    if (preserveOriginal && converted.transcoded) {
      const origExt = converted.safeExt === '.bin' ? '.raw' : converted.safeExt;
      const origFileName = `${safeBase}_orig${origExt}`;
      const origFullPath = resolveInsideDirectory(originalsDir, origFileName);
      if (origFullPath) {
        fs.renameSync(converted.inputTmpPath, origFullPath);
        originalStoragePath = `uploads/originals/${origFileName}`;
      }
    }

    let thumbnailFileName: string | undefined;
    let thumbnailFullPath: string | undefined;
    let thumbnailStoragePath: string | undefined;
    if (converted.thumbTmpPath && fs.existsSync(converted.thumbTmpPath)) {
      const candidateName = `${safeBase}.jpg`;
      const candidatePath = resolveInsideDirectory(thumbsDir, candidateName);
      if (candidatePath) {
        fs.renameSync(converted.thumbTmpPath, candidatePath);
        thumbnailFileName = candidateName;
        thumbnailFullPath = candidatePath;
        thumbnailStoragePath = `uploads/thumbs/${candidateName}`;
      }
    }

    const stat = fs.statSync(outputFullPath);
    if (!stat.isFile() || stat.size <= 0) {
      safeUnlink(outputFullPath);
      return { ok: false, statusCode: 500, error: 'Saved video verification failed (empty file).' };
    }

    return {
      ok: true,
      outputFileName,
      outputFullPath,
      storagePath: `uploads/${outputFileName}`,
      originalStoragePath,
      thumbnailFileName,
      thumbnailFullPath,
      thumbnailStoragePath,
      mimeType: converted.mimeType || 'video/mp4',
      sizeBytes: stat.size,
      durationSec: converted.finalProbe.durationSec,
      width: converted.finalProbe.width,
      height: converted.finalProbe.height,
      videoCodec: converted.finalProbe.videoCodec,
      audioCodec: converted.finalProbe.audioCodec,
      pixFmt: converted.finalProbe.pixFmt,
      transcoded: converted.transcoded,
      originalCodec: converted.sourceProbe.videoCodec,
      originalFormat: converted.sourceProbe.formatName,
    };
  } finally {
    safeUnlink(converted.inputTmpPath);
    safeUnlink(converted.outputTmpPath);
    safeUnlink(converted.thumbTmpPath);
  }
}

export async function processPrivateVideo(
  options: ProcessPrivateVideoOptions,
): Promise<ProcessPrivateVideoResult> {
  const { inputBuffer, originalExt, workDir, baseId } = options;
  const tmpDir = path.join(workDir, '.tmp');
  const converted = await convertBufferToMobileMp4InTmp({
    inputBuffer,
    originalExt,
    tmpDir,
    baseId,
  });

  if (!converted.ok) {
    converted.cleanup();
    return { ok: false, statusCode: converted.statusCode, error: converted.error };
  }

  try {
    const mp4Buffer = fs.readFileSync(converted.outputTmpPath);
    if (!mp4Buffer.length) {
      return { ok: false, statusCode: 500, error: 'Processed private video is empty.' };
    }
    const thumbBuffer =
      converted.thumbTmpPath && fs.existsSync(converted.thumbTmpPath)
        ? fs.readFileSync(converted.thumbTmpPath)
        : undefined;

    return {
      ok: true,
      mp4Buffer,
      thumbBuffer: thumbBuffer && thumbBuffer.length > 0 ? thumbBuffer : undefined,
      mimeType: converted.mimeType || 'video/mp4',
      sizeBytes: mp4Buffer.length,
      durationSec: converted.finalProbe.durationSec,
      width: converted.finalProbe.width,
      height: converted.finalProbe.height,
      videoCodec: converted.finalProbe.videoCodec,
      audioCodec: converted.finalProbe.audioCodec,
      pixFmt: converted.finalProbe.pixFmt,
      transcoded: converted.transcoded,
      originalCodec: converted.sourceProbe.videoCodec,
      originalFormat: converted.sourceProbe.formatName,
    };
  } finally {
    safeUnlink(converted.inputTmpPath);
    safeUnlink(converted.outputTmpPath);
    safeUnlink(converted.thumbTmpPath);
  }
}

export interface ParsedByteRange {
  status: 200 | 206 | 416;
  start: number;
  end: number;
  length: number;
  total: number;
}

export function parseHttpByteRange(rangeHeader: string | undefined, totalSize: number): ParsedByteRange {
  if (totalSize <= 0) {
    return { status: rangeHeader ? 416 : 200, start: 0, end: 0, length: 0, total: 0 };
  }
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) {
    return { status: 200, start: 0, end: totalSize - 1, length: totalSize, total: totalSize };
  }
  const firstSpec = rangeHeader.slice('bytes='.length).split(',')[0]?.trim() || '';
  const match = /^(\d*)-(\d*)$/.exec(firstSpec);
  if (!match || (match[1] === '' && match[2] === '')) {
    return { status: 416, start: 0, end: 0, length: 0, total: totalSize };
  }

  let start: number;
  let end: number;
  if (match[1] === '') {
    // Suffix byte range: bytes=-500
    const suffix = Number.parseInt(match[2], 10);
    if (!Number.isFinite(suffix) || suffix <= 0) {
      return { status: 416, start: 0, end: 0, length: 0, total: totalSize };
    }
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(match[1], 10);
    end = match[2] === '' ? totalSize - 1 : Number.parseInt(match[2], 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
      return { status: 416, start: 0, end: 0, length: 0, total: totalSize };
    }
    end = Math.min(end, totalSize - 1);
  }

  return {
    status: 206,
    start,
    end,
    length: end - start + 1,
    total: totalSize,
  };
}

export function sendBufferWithByteRange(
  req: Request,
  res: Response,
  buffer: Buffer,
  contentType: string,
  extraHeaders: Record<string, string> = {},
): void {
  const total = buffer.length;
  const parsed = parseHttpByteRange(
    typeof req.headers.range === 'string' ? req.headers.range : undefined,
    total,
  );

  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.setHeader('Accept-Ranges', 'bytes');

  if (parsed.status === 416) {
    res.setHeader('Content-Range', `bytes */${total}`);
    res.status(416).end();
    return;
  }

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', String(parsed.length));
  if (parsed.status === 206) {
    res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${parsed.total}`);
  }
  res.status(parsed.status);

  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  if (parsed.status === 206) {
    res.end(buffer.subarray(parsed.start, parsed.end + 1));
    return;
  }
  res.end(buffer);
}

export function sendFileWithByteRange(
  req: Request,
  res: Response,
  filePath: string,
  contentType: string,
  extraHeaders: Record<string, string> = {},
): void {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
  } catch {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }

  const total = stat.size;
  const parsed = parseHttpByteRange(
    typeof req.headers.range === 'string' ? req.headers.range : undefined,
    total,
  );

  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('ETag', `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`);
  res.setHeader('Last-Modified', stat.mtime.toUTCString());

  if (parsed.status === 416) {
    res.setHeader('Content-Range', `bytes */${total}`);
    res.status(416).end();
    return;
  }

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', String(parsed.length));
  if (parsed.status === 206) {
    res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${parsed.total}`);
  }
  res.status(parsed.status);

  if (req.method === 'HEAD' || parsed.length === 0) {
    res.end();
    return;
  }

  const stream = fs.createReadStream(
    filePath,
    parsed.status === 206 ? { start: parsed.start, end: parsed.end } : undefined,
  );
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to stream media file.' });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}
