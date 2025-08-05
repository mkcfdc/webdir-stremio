export function isAVideoFile(filename: string): boolean {
  const exts = [".mp4", ".mkv", ".avi", ".mov", ".flv", ".webm", ".ts"];
  const lower = filename.toLowerCase();
  return exts.some((e) => lower.endsWith(e));
}

export function toBase64(str: string): string {
  return btoa(str);
}

export function fromBase64(str: string): string {
  return atob(str);
}
