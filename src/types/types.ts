export interface FolderMeta {
  id: string;
  type: "movie" | "tv" | "other";
  name: string;
  poster: string;
  background?: string;
  description?: string;
  files: string[];
  releaseDate?: string;
  genres?: string[];
}

export interface VideoEntry {
  id: string;
  title: string;
}

// Define the structure of the meta response
export interface Meta {
  id: string;
  type: string;
  name: string;
  poster: string;
  background?: string;
  description?: string;
  genres?: string[];
  videos: VideoEntry[];
}

export interface Stream {
  title: string;
  url: string;
}

export interface StreamResponse {
  streams: Stream[];
}

export interface SeedboxFile {
  name: string;
  url: string;
  mtime: number;
}

export interface CacheEntry {
  timestamp: number;
  files: SeedboxFile[];
  fileMap: Record<string, string>;
}

export interface Config {
  dashboardUrl: string;
  username: string;
  password: string;
}