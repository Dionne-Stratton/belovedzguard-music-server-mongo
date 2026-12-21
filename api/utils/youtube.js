const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

const INVALID_YOUTUBE_LINK = "Enter a valid YouTube video link or embed code.";

function normalizeYouTubeUrl(input) {
  if (input == null) return input;
  if (typeof input !== "string") return undefined;

  const value = input.trim();
  if (value === "") return "";

  const iframe = value.match(/^<iframe\b[^>]*\s+src\s*=\s*(["'])(.*?)\1/i);
  const source = iframe ? iframe[2].replace(/&amp;/gi, "&") : value;

  let url;
  try {
    url = new URL(source);
  } catch {
    return undefined;
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) {
    return undefined;
  }

  let videoId;
  let pathMatch;
  if (url.hostname === "youtu.be") {
    videoId = url.pathname.match(/^\/([^/]+)\/?$/)?.[1];
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    pathMatch = url.pathname.match(/^\/(embed|shorts|live)\/([^/]+)\/?$/);
    videoId = url.pathname === "/watch" ? url.searchParams.get("v") : pathMatch?.[2];
  }

  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return undefined;

  // Preserve existing embed options and privacy-enhanced hosts.
  if (pathMatch?.[1] === "embed") {
    url.protocol = "https:";
    return url.href;
  }

  return `https://www.youtube.com/embed/${videoId}`;
}

module.exports = { normalizeYouTubeUrl, INVALID_YOUTUBE_LINK };
