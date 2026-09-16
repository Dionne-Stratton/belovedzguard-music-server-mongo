const { S3Client, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const SONG_KEY_FIELDS = [
  "mp3Key",
  "songThumbnailKey",
  "animatedSongThumbnailKey",
  "videoThumbnailKey",
  "lyricsKey",
];

const SONG_URL_FIELDS = [
  "mp3",
  "songThumbnail",
  "animatedSongThumbnail",
  "videoThumbnail",
  "lyrics",
];

let r2Client;

function getR2Client() {
  if (r2Client) return r2Client;

  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  const endpoint = process.env.CLOUDFLARE_R2_ENDPOINT;

  if (!accessKeyId || !secretAccessKey || !endpoint) {
    throw new Error(
      "Missing Cloudflare R2 credentials or endpoint configuration."
    );
  }

  r2Client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return r2Client;
}

function keyFromPublicUrl(url) {
  if (!url || typeof url !== "string") return null;

  const base = (process.env.CLOUDFLARE_R2_PUBLIC_BASE_URL || "").replace(
    /\/+$/,
    ""
  );
  if (!base) return null;

  if (url.startsWith(`${base}/`)) {
    return url.slice(base.length + 1);
  }

  return null;
}

/**
 * Collect R2 object keys for a song from explicit *Key fields and/or public URLs.
 */
function collectSongAssetKeys(song = {}) {
  const keys = new Set();

  for (const field of SONG_KEY_FIELDS) {
    const key = song[field];
    if (typeof key === "string" && key.trim()) {
      keys.add(key.trim());
    }
  }

  for (const field of SONG_URL_FIELDS) {
    const derived = keyFromPublicUrl(song[field]);
    if (derived) {
      keys.add(derived);
    }
  }

  return [...keys];
}

/**
 * Delete all known R2 assets for a song. Missing objects are ignored.
 * Returns { deleted, failed }.
 */
async function deleteSongAssets(song) {
  const keys = collectSongAssetKeys(song);
  if (!keys.length) {
    return { deleted: [], failed: [] };
  }

  const bucket = process.env.CLOUDFLARE_R2_BUCKET;
  if (!bucket) {
    throw new Error("Missing environment variable: CLOUDFLARE_R2_BUCKET");
  }

  const client = getR2Client();
  const deleted = [];
  const failed = [];

  await Promise.all(
    keys.map(async (key) => {
      try {
        await client.send(
          new DeleteObjectCommand({
            Bucket: bucket,
            Key: key,
          })
        );
        deleted.push(key);
      } catch (error) {
        // R2/S3 delete of a missing key is typically success; treat real errors as failed.
        console.error(`Failed to delete R2 object "${key}":`, error.message);
        failed.push({ key, error: error.message });
      }
    })
  );

  return { deleted, failed };
}

module.exports = {
  getR2Client,
  collectSongAssetKeys,
  deleteSongAssets,
};
