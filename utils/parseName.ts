import ptn from "parse-torrent-name";

// Function to determine type and parse name
export function parseName(name: string) {
  const parsed = ptn(name);
  if (parsed.season || parsed.episode) {
    return { type: "series", title: parsed.title };
  } else {
    return { type: "movie", title: parsed.title };
  }
}