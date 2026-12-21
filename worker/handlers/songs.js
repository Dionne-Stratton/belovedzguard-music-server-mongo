const { toObjectId } = require("../db");
const { isAdmin } = require("../admin");
const { deleteSongAssets } = require("../../api/utils/r2");
const { normalizeYouTubeUrl, INVALID_YOUTUBE_LINK } = require("../../api/utils/youtube");

function slugifyTitle(title) {
  return title
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/['’']/g, "")
    .replace(/\s+/g, "-");
}

const BANDCAMP_BASE_URL = "https://belovedzguard.bandcamp.com/track";
const ASSET_FIELD_CONFIG = [
  { assetKey: "mp3", keyField: "mp3Key" },
  { assetKey: "songThumbnail", keyField: "songThumbnailKey" },
  { assetKey: "animatedSongThumbnail", keyField: "animatedSongThumbnailKey" },
  { assetKey: "videoThumbnail", keyField: "videoThumbnailKey" },
  { assetKey: "lyrics", keyField: "lyricsKey" },
];

function extractAssetFields(body = {}) {
  const assets = body.assets;
  if (!assets || typeof assets !== "object") return {};

  return ASSET_FIELD_CONFIG.reduce((acc, { assetKey, keyField }) => {
    const payload = assets[assetKey];
    if (payload && typeof payload === "object") {
      if (Object.prototype.hasOwnProperty.call(payload, "publicUrl")) {
        acc[assetKey] = payload.publicUrl;
      }
      if (Object.prototype.hasOwnProperty.call(payload, "key")) {
        acc[keyField] = payload.key;
      }
    }
    return acc;
  }, {});
}

function withAssetDefaults(body = {}) {
  const assetsFromPayload = extractAssetFields(body);
  const base = {};

  ASSET_FIELD_CONFIG.forEach(({ assetKey, keyField }) => {
    if (!Object.prototype.hasOwnProperty.call(assetsFromPayload, assetKey)) {
      if (Object.prototype.hasOwnProperty.call(body, assetKey)) {
        base[assetKey] = body[assetKey];
      }
    }

    if (!Object.prototype.hasOwnProperty.call(assetsFromPayload, keyField)) {
      if (Object.prototype.hasOwnProperty.call(body, keyField)) {
        base[keyField] = body[keyField];
      }
    }
  });

  return { ...base, ...assetsFromPayload };
}

function buildBandcampUrl(title) {
  return `${BANDCAMP_BASE_URL}/${slugifyTitle(title)}`;
}

function publishedFilter() {
  return { isDraft: { $ne: true } };
}

async function createSong(c, db) {
  try {
    const body = await c.req.json();
    const { title, genre, youTube, description, verse } = body;
    const rawIsDraft = body.isDraft ?? false;
    const isDraft =
      typeof rawIsDraft === "string"
        ? rawIsDraft === "true"
        : Boolean(rawIsDraft);
    const auth0Id = c.get("auth0Id");

    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }
    if (!isAdmin(auth0Id)) {
      return c.json({ error: "Admin access required" }, 403);
    }
    if (!title || !genre) {
      return c.json({ error: "Title and genre are required" }, 400);
    }

    const normalizedYouTube = normalizeYouTubeUrl(youTube);
    if (youTube !== undefined && normalizedYouTube === undefined) {
      return c.json({ error: INVALID_YOUTUBE_LINK }, 400);
    }

    const assetFields = withAssetDefaults(body);
    const doc = {
      title,
      genre,
      youTube: normalizedYouTube,
      description,
      verse,
      ...assetFields,
      bandcamp: buildBandcampUrl(title),
      isDraft,
      __v: 0,
    };

    const result = await db.collection("songs").insertOne(doc);
    return c.json({ ...doc, _id: result.insertedId }, 201);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function getAllSongs(c, db) {
  try {
    const includeDrafts = isAdmin(c.get("auth0Id"));
    const filter = includeDrafts ? {} : publishedFilter();
    const allData = await db
      .collection("songs")
      .find(filter)
      .sort({ _id: -1 })
      .toArray();
    return c.json(allData);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function getSongById(c, db) {
  try {
    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Song not found" }, 404);

    const singleSong = await db.collection("songs").findOne({ _id: id });
    const includeDrafts = isAdmin(c.get("auth0Id"));
    if (!singleSong || (singleSong.isDraft && !includeDrafts)) {
      return c.json({ error: "Song not found" }, 404);
    }
    return c.json(singleSong);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function updateSong(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }
    if (!isAdmin(auth0Id)) {
      return c.json({ error: "Admin access required" }, 403);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Song not found" }, 404);

    const body = await c.req.json();
    const updates = { ...body };
    if (Object.prototype.hasOwnProperty.call(updates, "youTube")) {
      const normalizedYouTube = normalizeYouTubeUrl(updates.youTube);
      if (normalizedYouTube === undefined) {
        return c.json({ error: INVALID_YOUTUBE_LINK }, 400);
      }
      updates.youTube = normalizedYouTube;
    }

    const assetUpdates = withAssetDefaults(updates);
    delete updates.assets;
    Object.assign(updates, assetUpdates);

    if (
      Object.prototype.hasOwnProperty.call(updates, "title") &&
      !Object.prototype.hasOwnProperty.call(updates, "bandcamp")
    ) {
      updates.bandcamp = buildBandcampUrl(updates.title);
    }

    const song = await db
      .collection("songs")
      .findOneAndUpdate(
        { _id: id },
        { $set: updates },
        { returnDocument: "after" }
      );

    // mongodb driver v6 returns the document directly from findOneAndUpdate
    const updated = song && song.value !== undefined ? song.value : song;
    if (!updated) return c.json({ error: "Song not found" }, 404);
    return c.json(updated);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function deleteSong(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }
    if (!isAdmin(auth0Id)) {
      return c.json({ error: "Admin access required" }, 403);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Song not found" }, 404);

    const song = await db.collection("songs").findOne({ _id: id });
    if (!song) return c.json({ error: "Song not found" }, 404);

    const assetCleanup = await deleteSongAssets(song);
    await db.collection("songs").deleteOne({ _id: id });

    return c.json({
      message: "Song deleted",
      deletedAssets: assetCleanup.deleted,
      failedAssets: assetCleanup.failed,
    });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

module.exports = {
  createSong,
  getAllSongs,
  getSongById,
  updateSong,
  deleteSong,
  publishedFilter,
};
