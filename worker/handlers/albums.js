const { toObjectId } = require("../db");
const { isAdmin } = require("../admin");
const { publishedFilter } = require("./songs");

async function loadSongsByIds(db, songIds, includeDrafts) {
  const ids = (songIds || []).map((id) => toObjectId(id)).filter(Boolean);
  if (!ids.length) return new Map();

  const filter = { _id: { $in: ids } };
  if (!includeDrafts) {
    Object.assign(filter, publishedFilter());
  }

  const docs = await db.collection("songs").find(filter).toArray();
  return new Map(docs.map((d) => [String(d._id), d]));
}

function mapSongsInOrder(songIds, byId) {
  return (songIds || [])
    .map((id) => byId.get(String(id)))
    .filter(Boolean);
}

async function createAlbum(c, db) {
  try {
    const body = await c.req.json();
    const { title, songs } = body;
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
    if (!title || !songs) {
      return c.json({ error: "Title and songs are required" }, 400);
    }
    if (!Array.isArray(songs) || songs.length === 0) {
      return c.json({ error: "Songs must be a non-empty array" }, 400);
    }

    const now = new Date();
    const songObjectIds = songs.map((id) => toObjectId(id)).filter(Boolean);
    const doc = {
      title,
      songs: songObjectIds,
      isDraft,
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };

    const result = await db.collection("albums").insertOne(doc);
    return c.json({ ...doc, _id: result.insertedId }, 201);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function getAllAlbums(c, db) {
  try {
    const includeDrafts = isAdmin(c.get("auth0Id"));
    const filter = includeDrafts ? {} : publishedFilter();
    const albums = await db.collection("albums").find(filter).toArray();

    const allSongIds = albums.flatMap((album) => album.songs || []);
    const byId = await loadSongsByIds(db, allSongIds, includeDrafts);

    const populated = albums.map((album) => ({
      ...album,
      songs: mapSongsInOrder(album.songs, byId),
    }));

    return c.json(populated);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function getAlbumById(c, db) {
  try {
    const includeDrafts = isAdmin(c.get("auth0Id"));
    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Album not found" }, 404);

    const album = await db.collection("albums").findOne({ _id: id });
    if (!album || (album.isDraft && !includeDrafts)) {
      return c.json({ error: "Album not found" }, 404);
    }

    const byId = await loadSongsByIds(db, album.songs, includeDrafts);
    return c.json({
      ...album,
      songs: mapSongsInOrder(album.songs, byId),
    });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function updateAlbum(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }
    if (!isAdmin(auth0Id)) {
      return c.json({ error: "Admin access required" }, 403);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Album not found" }, 404);

    const body = await c.req.json();
    const updates = { ...body, updatedAt: new Date() };
    if (Array.isArray(updates.songs)) {
      updates.songs = updates.songs.map((s) => toObjectId(s)).filter(Boolean);
    }

    const result = await db
      .collection("albums")
      .findOneAndUpdate(
        { _id: id },
        { $set: updates },
        { returnDocument: "after" }
      );
    const album = result && result.value !== undefined ? result.value : result;
    if (!album) return c.json({ error: "Album not found" }, 404);
    return c.json(album);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function deleteAlbum(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }
    if (!isAdmin(auth0Id)) {
      return c.json({ error: "Admin access required" }, 403);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Album not found" }, 404);

    const result = await db.collection("albums").findOneAndDelete({ _id: id });
    const album = result && result.value !== undefined ? result.value : result;
    if (!album) return c.json({ error: "Album not found" }, 404);
    return c.json({ message: "Album deleted" });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

module.exports = {
  createAlbum,
  getAllAlbums,
  getAlbumById,
  updateAlbum,
  deleteAlbum,
};
