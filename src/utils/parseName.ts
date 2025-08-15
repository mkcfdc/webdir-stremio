import ptn from "parse-torrent-name";

export function parseName(name: string) {
  const parsed = ptn(name);

  let formattedTitle = parsed.title || name; 

  const details = [];

  if (parsed.quality) {
    details.push(parsed.quality);
  }

  if (parsed.source) {
    details.push(parsed.source);
  }

  if (parsed.codec) {
    details.push(parsed.codec);
  }

  if (parsed.title) {
    if (parsed.season && parsed.episode) {
      const season = String(parsed.season).padStart(2, '0');
      const episode = String(parsed.episode).padStart(2, '0');
      formattedTitle = `${parsed.title} S${season}E${episode}`;
    } else if (parsed.year) {
      formattedTitle = `${parsed.title} (${parsed.year})`;
    }
  }

  if (details.length > 0) {
    formattedTitle += ` - [${details.join(' ')}]`;
  }

  const type = (parsed.season || parsed.episode) ? "series" : "movie";

  return { type, parsed, formattedTitle };
}