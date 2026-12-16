import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export const MAX_CHAT_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024;
const FIREBASE_STORAGE_ENABLED = import.meta.env.VITE_FIREBASE_STORAGE_ENABLED === 'true';

export type MediaUploadStage =
  | 'idle'
  | 'preparing'
  | 'uploading'
  | 'processing'
  | 'verifying'
  | 'ready'
  | 'error';

const BLOCKED_ATTACHMENT_EXTS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.apk',
  '.dmg',
  '.dll',
]);

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif']);
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.3gp', '.3g2', '.mkv', '.ogv', '.avi', '.ts', '.mpeg', '.mpg']);
const ALLOWED_AUDIO_EXTS = new Set([
  '.webm',
  '.weba',
  '.m4a',
  '.mp4',
  '.ogg',
  '.oga',
  '.mp3',
  '.wav',
  '.aac',
  '.opus',
  '.flac',
]);
const ALLOWED_DOC_EXTS = new Set([
  '.pdf',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
]);

const EXT_FALLBACK_MIMES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.3gp': 'video/3gpp',
  '.3g2': 'video/3gpp2',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.flac': 'audio/flac',
};

export function getFileExtension(fileName?: string): string {
  if (!fileName) return '';
  const clean = fileName.trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx) : '';
}

export function classifyStudioMedia(
  file: File | Blob,
  fileName?: string
): { kind: 'video' | 'photo' | 'unsupported'; mimeType: string; error?: string } {
  const rawMime = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = getFileExtension(fileName || (file instanceof File ? file.name : ''));

  if (file.size <= 0) {
    return { kind: 'unsupported', mimeType: rawMime, error: 'Selected file is empty (0 bytes).' };
  }
  if (ext && BLOCKED_ATTACHMENT_EXTS.has(ext)) {
    return {
      kind: 'unsupported',
      mimeType: rawMime,
      error: `File format ${ext} is not supported.`,
    };
  }
  if (rawMime.startsWith('video/') || ALLOWED_VIDEO_EXTS.has(ext)) {
    return {
      kind: 'video',
      mimeType: rawMime && rawMime !== 'application/octet-stream' ? rawMime : EXT_FALLBACK_MIMES[ext] || 'video/mp4',
    };
  }
  if ((rawMime.startsWith('image/') && rawMime !== 'image/svg+xml') || ALLOWED_IMAGE_EXTS.has(ext)) {
    return {
      kind: 'photo',
      mimeType: rawMime && rawMime !== 'application/octet-stream' ? rawMime : EXT_FALLBACK_MIMES[ext] || 'image/jpeg',
    };
  }
  return {
    kind: 'unsupported',
    mimeType: rawMime,
    error: 'Please choose an MP4, MOV, WebM, 3GP video or JPG, PNG, WebP photo.',
  };
}

export function classifyChatAttachment(
  file: File | Blob,
  fileName?: string
): {
  valid: boolean;
  kind: 'image' | 'video' | 'voice' | 'file';
  error?: string;
} {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = getFileExtension(fileName || (file instanceof File ? file.name : ''));

  if (file.size <= 0) {
    return { valid: false, kind: 'file', error: 'Selected file is empty.' };
  }
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
    return {
      valid: false,
      kind: 'file',
      error: 'File exceeds the 25 MB maximum upload limit.',
    };
  }
  if (ext && BLOCKED_ATTACHMENT_EXTS.has(ext)) {
    return {
      valid: false,
      kind: 'file',
      error: `File type ${ext} is blocked for security reasons.`,
    };
  }
  if (mime === 'image/svg+xml' || mime === 'text/html' || mime === 'application/javascript') {
    return {
      valid: false,
      kind: 'file',
      error: `MIME type ${mime} is blocked for security reasons.`,
    };
  }

  if (mime.startsWith('image/') && mime !== 'image/svg+xml') {
    return { valid: true, kind: 'image' };
  }
  if (mime.startsWith('audio/')) {
    return { valid: true, kind: 'voice' };
  }
  if (mime.startsWith('video/')) {
    return { valid: true, kind: 'video' };
  }
  if (ALLOWED_DOC_MIMES.has(mime)) {
    return { valid: true, kind: 'file' };
  }

  if (ALLOWED_IMAGE_EXTS.has(ext)) {
    return { valid: true, kind: 'image' };
  }
  if (ALLOWED_VIDEO_EXTS.has(ext)) {
    return { valid: true, kind: 'video' };
  }
  if (ALLOWED_AUDIO_EXTS.has(ext)) {
    return { valid: true, kind: 'voice' };
  }
  if (ALLOWED_DOC_EXTS.has(ext)) {
    return { valid: true, kind: 'file' };
  }

  return {
    valid: false,
    kind: 'file',
    error: 'Unsupported file format. Supported: JPG, PNG, WebP, MP4, WebM, MOV, MP3/M4A/OGG, PDF, Office docs, TXT, CSV, ZIP.',
  };
}

export function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface MediaUploadResult {
  url: string;
  verifiedPlaybackUrl?: string;
  mediaId?: string;
  storagePath?: string;
  originalStoragePath?: string;
  posterUrl?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioCodec?: string;
  transcoded?: boolean;
  deduplicated?: boolean;
  videoStatus?: 'processing' | 'ready' | 'failed';
  sha256?: string;
  storageProvider?: string;
  privateEncrypted?: boolean;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  storageBacked: boolean;
}

export async function requestPrivateMediaStreamUrl(
  privateUrl: string,
  getAuthToken?: () => Promise<string | null>
): Promise<string | null> {
  if (!privateUrl || !privateUrl.startsWith('/api/media/private/')) return null;
  if (!getAuthToken) return null;
  const token = await getAuthToken().catch(() => null);
  if (!token) return null;
  try {
    const cleanPath = privateUrl.split('?')[0];
    const res = await fetch('/api/media/stream-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ url: cleanPath }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { url?: string };
    return typeof data.url === 'string' && data.url.startsWith('/api/media/private/')
      ? data.url
      : null;
  } catch {
    return null;
  }
}

export async function verifyUploadedVideoUrl(
  url: string,
  options?: {
    isPrivate?: boolean;
    verifiedPlaybackUrl?: string;
    getAuthToken?: () => Promise<string | null>;
  }
): Promise<{
  ok: boolean;
  playableUrl?: string;
  contentType?: string;
  sizeBytes?: number;
  supportsRange?: boolean;
  error?: string;
}> {
  if (!url || url.startsWith('blob:') || url.startsWith('javascript:')) {
    return { ok: false, error: 'Video URL is temporary or invalid (must be stored permanently).' };
  }
  let targetUrl = options?.verifiedPlaybackUrl || url;
  if ((options?.isPrivate || targetUrl.startsWith('/api/media/private/')) && !targetUrl.includes('?st=')) {
    const signed = await requestPrivateMediaStreamUrl(targetUrl, options?.getAuthToken);
    if (!signed) {
      return { ok: false, error: 'Could not obtain authorized stream URL to verify private video.' };
    }
    targetUrl = signed;
  }

  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const probeUrl = `${targetUrl}${sep}_v=${Date.now()}`;
    const res = await fetch(probeUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-15' },
      cache: 'no-store',
    });
    if (res.status !== 200 && res.status !== 206) {
      return {
        ok: false,
        error: `Uploaded video playback verification failed (HTTP ${res.status}).`,
      };
    }
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('video/')) {
      return {
        ok: false,
        error: `Storage returned unexpected content type (${contentType || 'unknown'}) instead of video/mp4.`,
      };
    }
    const acceptRanges = (res.headers.get('accept-ranges') || '').toLowerCase();
    const contentRange = res.headers.get('content-range') || '';
    const totalMatch = /\/(\d+)$/.exec(contentRange);
    const contentLength = Number(res.headers.get('content-length') || 0);
    const sizeBytes = totalMatch ? Number(totalMatch[1]) : contentLength;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0) {
      return { ok: false, error: 'Uploaded video returned 0 bytes during playback check.' };
    }
    return {
      ok: true,
      playableUrl: targetUrl,
      contentType,
      sizeBytes: Number.isFinite(sizeBytes) && sizeBytes > 0 ? sizeBytes : buf.byteLength,
      supportsRange: res.status === 206 || acceptRanges.includes('bytes'),
    };
  } catch {
    return { ok: false, error: 'Network error verifying uploaded video playback stream.' };
  }
}

export async function extractVideoPoster(fileOrUrl: File | Blob): Promise<{
  posterUrl?: string;
  durationSec?: number;
}> {
  if (typeof document === 'undefined') return {};
  const objectUrl = URL.createObjectURL(fileOrUrl);
  const video = document.createElement('video');
  try {
    const result = await new Promise<{ posterUrl?: string; durationSec?: number }>(
      (resolve) => {
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        video.src = objectUrl;

        const timeout = window.setTimeout(() => {
          resolve({
            durationSec: Number.isFinite(video.duration) && video.duration > 0
              ? Math.round(video.duration)
              : undefined,
          });
        }, 2000);

        const cleanup = () => window.clearTimeout(timeout);

        video.onloadeddata = () => {
          const seekTarget =
            video.duration && Number.isFinite(video.duration)
              ? Math.min(0.4, video.duration * 0.25)
              : 0.2;
          try {
            video.currentTime = seekTarget;
          } catch {
            cleanup();
            resolve({ durationSec: Math.round(video.duration || 0) });
          }
        };

        video.onseeked = () => {
          try {
            const w = Math.min(540, video.videoWidth || 360);
            const h = Math.round((w * (video.videoHeight || 640)) / (video.videoWidth || 360));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, w, h);
              const posterUrl = canvas.toDataURL('image/jpeg', 0.78);
              cleanup();
              resolve({
                posterUrl,
                durationSec: Number.isFinite(video.duration)
                  ? Math.round(video.duration)
                  : undefined,
              });
              return;
            }
          } catch {
            // Canvas tainted or unavailable
          }
          cleanup();
          resolve({});
        };

        video.onerror = () => {
          cleanup();
          resolve({});
        };
      }
    );
    return result;
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // ignore decoder cleanup error
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Image load error'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

async function uploadToServerMediaEndpoint(params: {
  file: File | Blob;
  fileName?: string;
  token: string;
  visibility?: 'public' | 'private';
  threadId?: string;
  recipientHandle?: string;
  e2eeEncrypted?: boolean;
  isVideo?: boolean;
  onProgress?: (pct: number) => void;
  onStage?: (stage: MediaUploadStage) => void;
}): Promise<{
  ok: boolean;
  mediaId?: string;
  url?: string;
  verifiedPlaybackUrl?: string;
  storagePath?: string;
  originalStoragePath?: string;
  posterUrl?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  audioCodec?: string;
  transcoded?: boolean;
  deduplicated?: boolean;
  videoStatus?: 'processing' | 'ready' | 'failed';
  sha256?: string;
  storageProvider?: string;
  privateEncrypted?: boolean;
  storageBacked?: boolean;
  error?: string;
  status?: number;
}> {
  const {
    file,
    fileName,
    token,
    visibility,
    threadId,
    recipientHandle,
    e2eeEncrypted,
    isVideo,
    onProgress,
    onStage,
  } = params;
  if (typeof XMLHttpRequest === 'undefined') {
    return { ok: false, error: 'Upload transport unavailable in this environment.' };
  }

  return new Promise((resolve) => {
    try {
      const ext = getFileExtension(fileName || (file instanceof File ? file.name : ''));
      const resolvedMime =
        (file.type && file.type !== 'application/octet-stream' ? file.type : '') ||
        EXT_FALLBACK_MIMES[ext] ||
        'application/octet-stream';
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/upload', true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', resolvedMime);
      if (fileName) {
        xhr.setRequestHeader(
          'X-File-Name',
          fileName.replace(/[^a-zA-Z0-9._\-() ]/g, '_').slice(0, 120)
        );
      }
      if (visibility) {
        xhr.setRequestHeader('X-Media-Visibility', visibility);
      }
      if (threadId) {
        xhr.setRequestHeader('X-Thread-Id', threadId.slice(0, 80));
      }
      if (recipientHandle) {
        xhr.setRequestHeader('X-Recipient-Handle', recipientHandle.slice(0, 60));
      }
      if (e2eeEncrypted) {
        xhr.setRequestHeader('X-E2EE-Encrypted', 'true');
      }

      onStage?.('uploading');
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const ceiling = isVideo ? 78 : 94;
          const pct = Math.round(15 + (ev.loaded / ev.total) * (ceiling - 15));
          onProgress?.(Math.min(ceiling, pct));
        }
      };

      xhr.upload.onload = () => {
        if (isVideo) {
          onStage?.('processing');
          onProgress?.(84);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as {
              mediaId?: string;
              url?: string;
              verifiedPlaybackUrl?: string;
              storagePath?: string;
              originalStoragePath?: string;
              posterUrl?: string;
              fileName?: string;
              mimeType?: string;
              sizeBytes?: number;
              durationSec?: number;
              width?: number;
              height?: number;
              videoCodec?: string;
              audioCodec?: string;
              transcoded?: boolean;
              deduplicated?: boolean;
              videoStatus?: 'processing' | 'ready' | 'failed';
              sha256?: string;
              storageProvider?: string;
              privateEncrypted?: boolean;
              storageBacked?: boolean;
            };
            if (parsed.url && !parsed.url.startsWith('blob:') && parsed.storageBacked !== false) {
              onProgress?.(isVideo ? 92 : 100);
              resolve({
                ok: true,
                mediaId: parsed.mediaId,
                url: parsed.url,
                verifiedPlaybackUrl: parsed.verifiedPlaybackUrl || parsed.url,
                storagePath: parsed.storagePath,
                originalStoragePath: parsed.originalStoragePath,
                posterUrl: parsed.posterUrl,
                fileName: parsed.fileName || fileName,
                mimeType: parsed.mimeType || file.type || 'application/octet-stream',
                sizeBytes: parsed.sizeBytes ?? file.size,
                durationSec: parsed.durationSec,
                width: parsed.width,
                height: parsed.height,
                videoCodec: parsed.videoCodec,
                audioCodec: parsed.audioCodec,
                transcoded: parsed.transcoded,
                deduplicated: parsed.deduplicated,
                videoStatus: parsed.videoStatus ?? 'ready',
                sha256: parsed.sha256,
                storageProvider: parsed.storageProvider || 'vybe_persistent_server',
                privateEncrypted: parsed.privateEncrypted,
                storageBacked: true,
              });
              return;
            }
          } catch {
            // invalid JSON
          }
        }
        let serverError = `Upload failed (HTTP ${xhr.status})`;
        try {
          const errJson = JSON.parse(xhr.responseText) as { error?: string };
          if (errJson?.error) serverError = errJson.error;
        } catch {
          // ignore
        }
        resolve({ ok: false, error: serverError, status: xhr.status });
      };

      xhr.onerror = () => resolve({ ok: false, error: 'Network error while uploading file. Please check your connection and retry.' });
      xhr.onabort = () => resolve({ ok: false, error: 'Upload was interrupted before completing. Please retry.' });
      xhr.ontimeout = () => resolve({ ok: false, error: 'Upload or video conversion timed out. Try a shorter clip or retry.' });
      xhr.timeout = isVideo ? 180_000 : 60_000;
      xhr.send(file);
    } catch {
      resolve({ ok: false, error: 'Could not initialize file upload.' });
    }
  });
}

export async function uploadMediaWithFallback(params: {
  file: File | Blob;
  folder: 'videos' | 'images' | 'audio' | 'artwork' | 'models3d' | 'documents';
  uid: string | null;
  fileName?: string;
  authToken?: string | null;
  getAuthToken?: () => Promise<string | null>;
  preferServerUpload?: boolean;
  requirePersistent?: boolean;
  throwOnServerError?: boolean;
  visibility?: 'public' | 'private';
  threadId?: string;
  recipientHandle?: string;
  e2eeEncrypted?: boolean;
  onProgress?: (pct: number) => void;
  onStage?: (stage: MediaUploadStage) => void;
}): Promise<MediaUploadResult> {
  const {
    file,
    folder,
    uid,
    fileName,
    authToken,
    getAuthToken,
    preferServerUpload = false,
    requirePersistent = false,
    throwOnServerError = false,
    visibility = 'public',
    threadId,
    recipientHandle,
    e2eeEncrypted,
    onProgress,
    onStage,
  } = params;

  const ext = getFileExtension(fileName || (file instanceof File ? file.name : ''));
  const isDocument = folder === 'documents';
  const isModel3d =
    folder === 'models3d' ||
    Boolean(fileName && /\.(glb|gltf)$/i.test(fileName));
  const isVideo =
    !isModel3d &&
    !isDocument &&
    !e2eeEncrypted &&
    (file.type.startsWith('video/') || ALLOWED_VIDEO_EXTS.has(ext) || folder === 'videos');
  const isImage =
    !isModel3d &&
    !isDocument &&
    !e2eeEncrypted &&
    (file.type.startsWith('image/') || ALLOWED_IMAGE_EXTS.has(ext) || folder === 'images' || folder === 'artwork');

  if (file.size <= 0) {
    onStage?.('error');
    throw new Error('Selected file is empty (0 bytes).');
  }

  const maxAllowedBytes = isVideo ? MAX_VIDEO_UPLOAD_BYTES : MAX_CHAT_ATTACHMENT_BYTES;
  if (file.size > maxAllowedBytes) {
    onStage?.('error');
    const limitMb = Math.round(maxAllowedBytes / (1024 * 1024));
    throw new Error(
      isVideo
        ? `Video exceeds the ${limitMb} MB maximum upload limit.`
        : `File exceeds the ${limitMb} MB maximum upload limit.`
    );
  }

  onStage?.('preparing');
  onProgress?.(8);

  let clientPosterUrl: string | undefined;
  let clientDurationSec: number | undefined;

  if (isVideo) {
    const meta = await extractVideoPoster(file);
    clientPosterUrl = meta.posterUrl;
    clientDurationSec = meta.durationSec;
    onProgress?.(14);
  }

  const resolvedToken =
    authToken || (getAuthToken ? await getAuthToken().catch(() => null) : null);

  const mustUseServer =
    requirePersistent || preferServerUpload || visibility === 'private' || isVideo || !FIREBASE_STORAGE_ENABLED;

  if (mustUseServer) {
    if (!resolvedToken) {
      if (requirePersistent || visibility === 'private') {
        onStage?.('error');
        throw new Error('Please sign in so your media can be uploaded to persistent storage.');
      }
    } else {
      const serverResult = await uploadToServerMediaEndpoint({
        file,
        fileName,
        token: resolvedToken,
        visibility,
        threadId,
        recipientHandle,
        e2eeEncrypted,
        isVideo,
        onProgress,
        onStage,
      });

      if (serverResult.ok && serverResult.url && serverResult.storageBacked) {
        let verifiedPlayableUrl = serverResult.verifiedPlaybackUrl || serverResult.url;
        if (isVideo) {
          if (serverResult.videoStatus !== 'ready') {
            onStage?.('error');
            throw new Error('Server video processing did not finish cleanly. Please retry.');
          }
          onStage?.('verifying');
          onProgress?.(95);
          const check = await verifyUploadedVideoUrl(serverResult.url, {
            isPrivate: visibility === 'private',
            verifiedPlaybackUrl: serverResult.verifiedPlaybackUrl,
            getAuthToken: getAuthToken || (async () => resolvedToken),
          });
          if (!check.ok) {
            onStage?.('error');
            throw new Error(check.error || 'Uploaded video failed playback verification.');
          }
          verifiedPlayableUrl = check.playableUrl || verifiedPlayableUrl;
        }

        onProgress?.(100);
        onStage?.('ready');
        return {
          url: serverResult.url,
          verifiedPlaybackUrl: verifiedPlayableUrl,
          mediaId: serverResult.mediaId,
          storagePath: serverResult.storagePath,
          originalStoragePath: serverResult.originalStoragePath,
          // Prefer permanent server-extracted JPEG thumbnail URL over inline base64 canvas snapshot
          posterUrl: serverResult.posterUrl || clientPosterUrl,
          durationSec: serverResult.durationSec ?? clientDurationSec,
          width: serverResult.width,
          height: serverResult.height,
          videoCodec: serverResult.videoCodec,
          audioCodec: serverResult.audioCodec,
          transcoded: serverResult.transcoded,
          deduplicated: serverResult.deduplicated,
          videoStatus: serverResult.videoStatus ?? 'ready',
          sha256: serverResult.sha256,
          storageProvider: serverResult.storageProvider || 'vybe_persistent_server',
          privateEncrypted: Boolean(serverResult.privateEncrypted),
          fileName: serverResult.fileName || fileName,
          mimeType: serverResult.mimeType || file.type || 'application/octet-stream',
          fileSize: serverResult.sizeBytes ?? file.size,
          storageBacked: true,
        };
      }

      if (requirePersistent || visibility === 'private' || throwOnServerError) {
        onStage?.('error');
        throw new Error(serverResult.error || 'Persistent media upload failed. Please retry.');
      }
    }
  }

  // Optional direct Firebase Storage path (only when explicitly enabled via VITE_FIREBASE_STORAGE_ENABLED=true)
  if (uid && FIREBASE_STORAGE_ENABLED) {
    try {
      const cleanName = (fileName || `vybe_${Date.now()}`)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 64);
      const storageRef = ref(
        storage,
        `vybe-uploads/${folder}/${uid}/${Date.now()}_${cleanName}`
      );

      const url = await new Promise<string>((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, file, {
          contentType: file.type || undefined,
        });
        const abortTimer = window.setTimeout(() => {
          try {
            task.cancel();
          } catch {
            // ignore
          }
          reject(new Error('Storage upload timed out'));
        }, 8000);

        task.on(
          'state_changed',
          (snap) => {
            const pct =
              snap.totalBytes > 0
                ? Math.round(35 + (snap.bytesTransferred / snap.totalBytes) * 60)
                : 70;
            onProgress?.(pct);
          },
          (err) => {
            window.clearTimeout(abortTimer);
            reject(err);
          },
          async () => {
            window.clearTimeout(abortTimer);
            try {
              const dl = await getDownloadURL(task.snapshot.ref);
              resolve(dl);
            } catch (e) {
              reject(e);
            }
          }
        );
      });

      onProgress?.(100);
      onStage?.('ready');
      return {
        url,
        posterUrl: clientPosterUrl,
        durationSec: clientDurationSec,
        fileName,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        storageBacked: true,
        storageProvider: 'firebase_storage',
      };
    } catch {
      if (requirePersistent) {
        onStage?.('error');
        throw new Error('Cloud storage upload failed. Please retry.');
      }
    }
  }

  if (requirePersistent) {
    onStage?.('error');
    throw new Error('Could not verify persistent media upload. Temporary browser storage is disabled for posts.');
  }

  // Non-post local preview fallback (e.g., offline avatar draft)
  onProgress?.(85);
  let fallbackUrl: string;
  if (isImage && file instanceof File) {
    try {
      fallbackUrl = await compressImageToDataUrl(file);
    } catch {
      fallbackUrl = URL.createObjectURL(file);
    }
  } else {
    fallbackUrl = URL.createObjectURL(file);
  }

  onProgress?.(100);
  return {
    url: fallbackUrl,
    posterUrl: clientPosterUrl,
    durationSec: clientDurationSec,
    fileName,
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size,
    storageBacked: false,
  };
}
