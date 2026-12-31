/**
 * Registro en memoria de objetos de medios locales (File -> blob: URL).
 * Las blob: URLs mueren al recargar, así que el store persiste solo los
 * metadatos + un `mediaId`; la URL viva se resuelve aquí durante la sesión.
 */

const objectUrls = new Map<string, string>();

export function registerMedia(mediaId: string, file: File): string {
  const existing = objectUrls.get(mediaId);
  if (existing) URL.revokeObjectURL(existing);
  const url = URL.createObjectURL(file);
  objectUrls.set(mediaId, url);
  return url;
}

export function getMediaUrl(mediaId?: string | null): string | null {
  if (!mediaId) return null;
  return objectUrls.get(mediaId) ?? null;
}

export function hasMedia(mediaId?: string | null): boolean {
  return Boolean(mediaId && objectUrls.has(mediaId));
}

export function revokeMedia(mediaId: string): void {
  const url = objectUrls.get(mediaId);
  if (url) {
    URL.revokeObjectURL(url);
    objectUrls.delete(mediaId);
  }
}

export function newMediaId(): string {
  return `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
