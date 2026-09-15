const { toObjectId } = require("../db");

async function populatePlaylistSongs(db, songIds) {
  const ids = (songIds || []).filter(Boolean);
  if (!ids.length) return [];
  const docs = await db
    .collection("songs")
    .find({ _id: { $in: ids } })
    .toArray();
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return ids.map((id) => byId.get(String(id))).filter(Boolean);
}

function stripOwner(playlist) {
  if (!playlist) return playlist;
  const { owner, ...rest } = playlist;
  return rest;
}

async function createPlaylist(c, db) {
  try {
    const body = await c.req.json();
    const { name, songs } = body;
    const auth0Id = c.get("auth0Id");

    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }
    if (!name || name.trim() === "" || !Array.isArray(songs)) {
      return c.json({ error: "Playlist name and songs are required" }, 400);
    }

    const now = new Date();
    const doc = {
      ...body,
      name,
      songs: songs.map((id) => toObjectId(id)).filter(Boolean),
      owner: auth0Id,
      theme: body.theme || "Faith",
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };

    const result = await db.collection("playlists").insertOne(doc);
    return c.json(stripOwner({ ...doc, _id: result.insertedId }), 201);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function getUserPlaylists(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }

    const playlists = await db
      .collection("playlists")
      .find({ owner: auth0Id })
      .sort({ _id: -1 })
      .toArray();

    const populated = await Promise.all(
      playlists.map(async (playlist) =>
        stripOwner({
          ...playlist,
          songs: await populatePlaylistSongs(db, playlist.songs),
        })
      )
    );

    return c.json(populated || []);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function getUserPlaylistById(c, db) {
  try {
    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Playlist not found" }, 404);

    const playlist = await db.collection("playlists").findOne({ _id: id });
    if (!playlist) return c.json({ error: "Playlist not found" }, 404);

    return c.json(
      stripOwner({
        ...playlist,
        songs: await populatePlaylistSongs(db, playlist.songs),
      })
    );
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function updateUserPlaylist(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Playlist not found" }, 404);

    const playlist = await db.collection("playlists").findOne({ _id: id });
    if (!playlist) return c.json({ error: "Playlist not found" }, 404);
    if (playlist.owner !== auth0Id) {
      return c.json({ error: "Not authorized" }, 403);
    }

    const body = await c.req.json();
    const updates = { ...body, updatedAt: new Date() };
    delete updates.owner;
    if (Array.isArray(updates.songs)) {
      updates.songs = updates.songs.map((s) => toObjectId(s)).filter(Boolean);
    }

    const result = await db
      .collection("playlists")
      .findOneAndUpdate(
        { _id: id },
        { $set: updates },
        { returnDocument: "after" }
      );
    const updated = result && result.value !== undefined ? result.value : result;
    return c.json(stripOwner(updated));
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function deleteUserPlaylist(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Playlist not found" }, 404);

    const playlist = await db.collection("playlists").findOne({ _id: id });
    if (!playlist) return c.json({ error: "Playlist not found" }, 404);
    if (playlist.owner !== auth0Id) {
      return c.json({ error: "Not authorized" }, 403);
    }

    await db.collection("playlists").deleteOne({ _id: id });
    return c.json({ message: "Playlist deleted" });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
}

async function addSongToPlaylist(c, db) {
  try {
    const auth0Id = c.get("auth0Id");
    if (!auth0Id) {
      return c.json({ error: "Missing Auth0 user ID" }, 401);
    }

    const id = toObjectId(c.req.param("id"));
    if (!id) return c.json({ error: "Playlist not found" }, 404);

    const body = await c.req.json();
    const { songId } = body;
    if (!songId) {
      return c.json({ error: "Song ID is required" }, 400);
    }

    const songObjectId = toObjectId(songId);
    if (!songObjectId) {
      return c.json({ error: "Song ID is required" }, 400);
    }

    const playlist = await db.collection("playlists").findOne({
      _id: id,
      owner: auth0Id,
    });
    if (!playlist) {
      return c.json({ error: "Playlist not found" }, 404);
    }

    const result = await db.collection("playlists").findOneAndUpdate(
      { _id: id },
      { $push: { songs: songObjectId }, $set: { updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    const updated = result && result.value !== undefined ? result.value : result;

    return c.json(
      stripOwner({
        ...updated,
        songs: await populatePlaylistSongs(db, updated.songs),
      })
    );
  } catch (error) {
    console.error("Error adding song to playlist:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
}

module.exports = {
  createPlaylist,
  getUserPlaylists,
  getUserPlaylistById,
  updateUserPlaylist,
  deleteUserPlaylist,
  addSongToPlaylist,
};
