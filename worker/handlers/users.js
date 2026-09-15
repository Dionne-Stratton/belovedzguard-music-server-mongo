const { toObjectId, ObjectId } = require("../db");

async function getCurrentUser(c, db) {
  const userId = c.get("userId");

  if (!userId) {
    return c.json({ error: "No user ID provided" }, 401);
  }
  if (!ObjectId.isValid(userId)) {
    return c.json({ error: "Invalid user ID format" }, 400);
  }

  try {
    const currentUser = await db
      .collection("musicusers")
      .findOne({ _id: toObjectId(userId) });
    if (!currentUser) {
      return c.json({ error: "User not found" }, 404);
    }
    return c.json(currentUser, 200);
  } catch (error) {
    console.error("Error fetching user:", error);
    return c.json({ error: error.message }, 500);
  }
}

async function updateCurrentUser(c, db) {
  const userId = c.get("userId");

  if (!userId) {
    return c.json({ error: "No user ID provided" }, 401);
  }
  if (!ObjectId.isValid(userId)) {
    return c.json({ error: "Invalid user ID format" }, 400);
  }

  try {
    const body = await c.req.json();
    const result = await db.collection("musicusers").findOneAndUpdate(
      { _id: toObjectId(userId) },
      { $set: { ...body, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    const updatedUser =
      result && result.value !== undefined ? result.value : result;

    if (!updatedUser) {
      return c.json({ error: "User not found" }, 404);
    }

    return c.json(updatedUser, 200);
  } catch (error) {
    console.error("Error updating user:", error);
    return c.json({ error: error.message }, 500);
  }
}

async function deleteCurrentUser(c, db) {
  const userId = c.get("userId");

  if (!userId) {
    return c.json({ error: "No user ID provided" }, 401);
  }
  if (!ObjectId.isValid(userId)) {
    return c.json({ error: "Invalid user ID format" }, 400);
  }

  try {
    const result = await db
      .collection("musicusers")
      .findOneAndDelete({ _id: toObjectId(userId) });
    const deletedUser =
      result && result.value !== undefined ? result.value : result;

    if (!deletedUser) {
      return c.json({ error: "User not found" }, 404);
    }

    return c.json({ message: `User ${deletedUser._id} deleted` }, 200);
  } catch (error) {
    console.error("Error deleting user:", error);
    return c.json({ error: error.message }, 500);
  }
}

module.exports = {
  getCurrentUser,
  updateCurrentUser,
  deleteCurrentUser,
};
