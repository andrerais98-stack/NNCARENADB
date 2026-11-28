export const IMGBB_UPLOAD_ENDPOINT = 'https://api.imgbb.com/1/upload';
export const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const DEFAULT_TIMEOUT_MS = 30_000;

export interface ImgbbUploadResult {
  url: string;
  displayUrl?: string;
  deleteUrl?: string;
}

export interface ImgbbUploadOptions {
  maxSizeBytes?: number;
  apiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class ImgbbUploadError extends Error {
  readonly code:
    | 'MISSING_API_KEY'
    | 'INVALID_FILE_TYPE'
    | 'FILE_TOO_LARGE'
    | 'EMPTY_FILE'
    | 'NETWORK_ERROR'
    | 'TIMEOUT'
    | 'API_ERROR'
    | 'INVALID_RESPONSE';

  constructor(code: ImgbbUploadError['code'], message: string) {
    super(message);
    this.name = 'ImgbbUploadError';
    this.code = code;
  }
}

export function getImgbbApiKey(): string {
  const raw = (import.meta.env?.VITE_IMGBB_API_KEY as string | undefined) ?? '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_IMGBB_API_KEY') {
    return '';
  }
  return trimmed;
}

export function isSafeHttpsImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length < 10 || url.length > 2048) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateImageFile(
  file: File,
  maxSizeBytes: number = DEFAULT_MAX_IMAGE_BYTES
): ImgbbUploadError | null {
  if (!file || file.size <= 0) {
    return new ImgbbUploadError(
      'EMPTY_FILE',
      'File gambar kosong atau rusak. Silakan pilih file gambar lain.'
    );
  }

  if (file.type && !file.type.startsWith('image/')) {
    return new ImgbbUploadError(
      'INVALID_FILE_TYPE',
      'Format file tidak didukung. Pilih file gambar (JPG, PNG, WEBP, atau GIF).'
    );
  }

  if (file.size > maxSizeBytes) {
    const maxMb = Number((maxSizeBytes / (1024 * 1024)).toFixed(1));
    const currentMb = Number((file.size / (1024 * 1024)).toFixed(1));
    return new ImgbbUploadError(
      'FILE_TOO_LARGE',
      `Ukuran file terlalu besar (${currentMb} MB). Maksimal ukuran gambar adalah ${maxMb} MB.`
    );
  }

  return null;
}

/**
 * Uploads an image File to ImgBB using multipart FormData via POST
 * to `https://api.imgbb.com/1/upload?key=${apiKey}` and returns the
 * permanent `response.data.url`.
 */
export async function uploadImageToImgbb(
  file: File,
  options: ImgbbUploadOptions = {}
): Promise<ImgbbUploadResult> {
  const maxSizeBytes = options.maxSizeBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const validationError = validateImageFile(file, maxSizeBytes);
  if (validationError) {
    throw validationError;
  }

  const apiKey = (options.apiKey !== undefined ? options.apiKey.trim() : getImgbbApiKey());
  if (!apiKey || apiKey === 'MY_IMGBB_API_KEY') {
    throw new ImgbbUploadError(
      'MISSING_API_KEY',
      'API Key ImgBB (VITE_IMGBB_API_KEY) belum dikonfigurasi. Tambahkan VITE_IMGBB_API_KEY pada pengaturan environment aplikasi.'
    );
  }

  const formData = new FormData();
  formData.append('image', file);

  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const endpoint = `${IMGBB_UPLOAD_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ImgbbUploadError(
        'TIMEOUT',
        'Waktu unggah gambar habis (timeout). Periksa koneksi internet Anda lalu coba lagi.'
      );
    }
    throw new ImgbbUploadError(
      'NETWORK_ERROR',
      'Koneksi gagal saat mengunggah gambar ke ImgBB. Periksa koneksi internet Anda lalu coba lagi.'
    );
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  let json: {
    success?: boolean;
    status?: number;
    data?: {
      url?: string;
      display_url?: string;
      delete_url?: string;
    };
    error?: {
      message?: string;
      code?: number;
    };
  } | null = null;

  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok || !json?.success) {
    const serverMessage = json?.error?.message ?? '';
    if (
      response.status === 413 ||
      /too large|exceed|size|limit/i.test(serverMessage)
    ) {
      throw new ImgbbUploadError(
        'FILE_TOO_LARGE',
        'Ukuran file terlalu besar untuk diproses server ImgBB. Silakan kompres atau pilih gambar yang lebih kecil.'
      );
    }
    if (
      response.status === 401 ||
      response.status === 403 ||
      /invalid api|api.*key|v1 key/i.test(serverMessage)
    ) {
      throw new ImgbbUploadError(
        'API_ERROR',
        'API Key ImgBB tidak valid atau ditolak server. Periksa konfigurasi VITE_IMGBB_API_KEY.'
      );
    }
    throw new ImgbbUploadError(
      'API_ERROR',
      serverMessage
        ? `Gagal mengunggah gambar ke ImgBB: ${serverMessage}`
        : `Gagal mengunggah gambar (HTTP ${response.status}). Silakan coba lagi.`
    );
  }

  const permanentUrl = json.data?.url;
  if (!isSafeHttpsImageUrl(permanentUrl)) {
    throw new ImgbbUploadError(
      'INVALID_RESPONSE',
      'Respons dari ImgBB tidak memuat URL gambar HTTPS yang valid. Silakan coba lagi.'
    );
  }

  return {
    url: permanentUrl,
    displayUrl: isSafeHttpsImageUrl(json.data?.display_url) ? json.data?.display_url : undefined,
    deleteUrl: isSafeHttpsImageUrl(json.data?.delete_url) ? json.data?.delete_url : undefined,
  };
}
