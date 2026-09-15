const { Hono } = require("hono");
const { cors } = require("hono/cors");
const { requireAuth } = require("./middleware/requireAuth");
const { contactFormLimiter } = require("./middleware/rateLimiter");
const { withMongo } = require("./db");

const songs = require("./handlers/songs");
const albums = require("./handlers/albums");
const users = require("./handlers/users");
const playlists = require("./handlers/playlists");
const uploads = require("./handlers/uploads");
const contact = require("./handlers/contact");

function withDb(handler) {
  return async (c) =>
    withMongo(process.env.MONGODB_URL, (db) => handler(c, db));
}

function createApp() {
  const app = new Hono();

  app.use("*", cors());

  app.get("/", (c) => c.text("Welcome to my API!!"));

  // Public routes — same mount as Express `/api/public`
  const publicApi = new Hono();
  publicApi.get("/albums", withDb(albums.getAllAlbums));
  publicApi.get("/albums/:id", withDb(albums.getAlbumById));
  publicApi.get("/songs", withDb(songs.getAllSongs));
  publicApi.get("/songs/:id", withDb(songs.getSongById));
  publicApi.get("/playlists/:id", withDb(playlists.getUserPlaylistById));
  publicApi.post("/contact", contactFormLimiter, (c) =>
    contact.sendContactEmail(c)
  );
  app.route("/api/public", publicApi);

  // Authenticated route groups — mirror Express mounts
  const songsApi = new Hono();
  songsApi.use("*", requireAuth);
  songsApi.post("/", withDb(songs.createSong));
  songsApi.get("/", withDb(songs.getAllSongs));
  songsApi.get("/:id", withDb(songs.getSongById));
  songsApi.put("/:id", withDb(songs.updateSong));
  songsApi.delete("/:id", withDb(songs.deleteSong));
  app.route("/api/songs", songsApi);

  const albumsApi = new Hono();
  albumsApi.use("*", requireAuth);
  albumsApi.post("/", withDb(albums.createAlbum));
  albumsApi.get("/", withDb(albums.getAllAlbums));
  albumsApi.get("/:id", withDb(albums.getAlbumById));
  albumsApi.put("/:id", withDb(albums.updateAlbum));
  albumsApi.delete("/:id", withDb(albums.deleteAlbum));
  app.route("/api/albums", albumsApi);

  const usersApi = new Hono();
  usersApi.use("*", requireAuth);
  usersApi.get("/", withDb(users.getCurrentUser));
  usersApi.put("/", withDb(users.updateCurrentUser));
  usersApi.delete("/", withDb(users.deleteCurrentUser));
  usersApi.post("/playlists", withDb(playlists.createPlaylist));
  usersApi.get("/playlists", withDb(playlists.getUserPlaylists));
  usersApi.get("/playlists/:id", withDb(playlists.getUserPlaylistById));
  usersApi.put("/playlists/:id", withDb(playlists.updateUserPlaylist));
  usersApi.delete("/playlists/:id", withDb(playlists.deleteUserPlaylist));
  usersApi.patch(
    "/playlists/:id/addSong",
    withDb(playlists.addSongToPlaylist)
  );
  app.route("/api/users", usersApi);

  const uploadsApi = new Hono();
  uploadsApi.use("*", requireAuth);
  uploadsApi.post("/presign", (c) => uploads.createPresignedUpload(c));
  app.route("/api/uploads", uploadsApi);

  app.onError((err, c) => {
    console.error("Worker error:", err);
    return c.json(
      { message: err.message, stack: err.stack },
      err.status || 500
    );
  });

  app.notFound((c) => c.json({ message: "Not Found" }, 404));

  return app;
}

module.exports = { createApp };
