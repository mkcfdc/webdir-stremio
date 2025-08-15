const VIDEO_EXTENSIONS = ['.mp4', '.mkv', '.avi', '.mov', '.flv', '.webm', '.ts'] as const;

export function isAVideoFile(filename: string): boolean {
  if (typeof filename !== 'string' || !filename) {
    return false;
  }
  const lower = filename.toLowerCase();
  return VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
}

export function toBase64(str: string): string {
  if (typeof str !== 'string') {
    throw new TypeError('Input must be a string');
  }
  try {
    return btoa(str);
  } catch (err) {
    throw new Error(`Failed to encode to Base64: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }
}

export function fromBase64(str: string): string {
  if (typeof str !== 'string') {
    throw new TypeError('Input must be a string');
  }
  try {
    return atob(str);
  } catch (err) {
    throw new Error(`Failed to decode from Base64: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }
}