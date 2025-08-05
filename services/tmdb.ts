import { logger } from "../utils/logger.ts";

// Utility function to fetch TMDb data
export async function getTmdbData(query: string, type: "movie" | "tv") {
  const apiKey = Deno.env.get("TMDB_API_KEY"); // Make sure to set this environment variable
  if (!apiKey) {
    logger.error("TMDB_API_KEY not set in environment variables");
    return null;
  }

  const url = `https://api.themoviedb.org/3/search/${type}?api_key=${apiKey}&query=${encodeURIComponent(query)}`;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      logger.error(`TMDb API request failed for ${query}`, { status: response.status });
      return null;
    }
    const data = await response.json();
    return data.results[0] || null; // Return the first result
  } catch (error) {
    logger.error(`Error fetching from TMDb for ${query}`, { error });
    return null;
  }
}