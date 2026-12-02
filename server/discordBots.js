/**
 * Nhieu bot Discord cho moi tai khoan web.
 *
 * Bang discord_bots giu token (ma hoa nhu cookie cua bot khac), ky tu lenh, tu bat va cai dat
 * loi chao thanh vien moi cua TUNG bot. Chua tinh phi theo bot: muc Discord mac dinh dang AN voi
 * nguoi dung thuong (setting hide_discord) - admin bat khi san sang cho mo.
 */

const { db } = require("./db");

db.exec(`
  CREATE TABLE IF NOT EXISTS discord_bots (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name             TEXT NOT NULL DEFAULT 'Bot Discord',
    token_enc        TEXT,
    prefix           TEXT NOT NULL DEFAULT '!',
    autostart        INTEGER NOT NULL DEFAULT 0,
    locked           INTEGER NOT NULL DEFAULT 0,
    bot_tag          TEXT,
    bot_uid          TEXT,
    welcome_enabled  INTEGER NOT NULL DEFAULT 0,
    welcome_channel  TEXT NOT NULL DEFAULT '',
    welcome_message  TEXT NOT NULL DEFAULT '',
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at       TEXT
  );
  CREATE INDEX IF NOT EXISTS discord_bots_user ON discord_bots(user_id);
`);

const dq = {
  byId: db.prepare("SELECT * FROM discord_bots WHERE id = ?"),
  byUser: db.prepare("SELECT * FROM discord_bots WHERE user_id = ? ORDER BY id"),
  countByUser: db.prepare("SELECT COUNT(*) AS n FROM discord_bots WHERE user_id = ?"),
  insert: db.prepare("INSERT INTO discord_bots (user_id, name, updated_at) VALUES (?, ?, datetime('now'))"),
  setToken: db.prepare("UPDATE discord_bots SET token_enc = ?, bot_tag = ?, bot_uid = ?, updated_at = datetime('now') WHERE id = ?"),
  setSettings: db.prepare("UPDATE discord_bots SET name = ?, prefix = ?, autostart = ?, updated_at = datetime('now') WHERE id = ?"),
  setWelcome: db.prepare(
    "UPDATE discord_bots SET welcome_enabled = ?, welcome_channel = ?, welcome_message = ?, updated_at = datetime('now') WHERE id = ?"
  ),
  setInfo: db.prepare("UPDATE discord_bots SET bot_uid = ?, bot_tag = ? WHERE id = ?"),
  setFlags: db.prepare("UPDATE discord_bots SET locked = ? WHERE id = ?"),
  del: db.prepare("DELETE FROM discord_bots WHERE id = ?"),
  delByUser: db.prepare("DELETE FROM discord_bots WHERE user_id = ?"),
  allAutostart: db.prepare("SELECT * FROM discord_bots WHERE autostart = 1 AND token_enc IS NOT NULL"),
};

/** So bot Discord moi tai khoan duoc tao (admin khong gioi han) */
const MAX_PER_USER = Number(process.env.MAX_DISCORD_PER_USER || 2);

const canCreate = (user, count) => user.role === "admin" || count < MAX_PER_USER;

/** Token bot co dang 3 phan cach nhau dau cham. Chap nhan co / khong co tien to "Bot " va dau nhay */
function normalizeToken(raw) {
  const s = String(raw || "")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^Bot\s+/i, "")
    .trim();
  if (!s) throw new Error("Chua nhap token");
  if (!/^[A-Za-z0-9_-]{18,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{20,}$/.test(s)) {
    throw new Error("Token khong dung dinh dang. Token bot Discord gom 3 doan cach nhau dau cham, lay o muc Bot trong Developer Portal.");
  }
  return s;
}

/** Cai dat loi chao cua bot, dua cho adapter / router */
const welcomeOf = (row) => ({
  enabled: !!row?.welcome_enabled,
  channel: row?.welcome_channel || "",
  message: row?.welcome_message || "",
});

/** Link moi bot vao server: chi xin quyen can thiet (xem kenh, gui tin, nhung link, doc lich su) */
const INVITE_PERMISSIONS = 1024 + 2048 + 16384 + 65536;
const inviteUrl = (botUid) =>
  botUid ? `https://discord.com/oauth2/authorize?client_id=${botUid}&permissions=${INVITE_PERMISSIONS}&scope=bot` : null;

module.exports = { dq, MAX_PER_USER, canCreate, normalizeToken, welcomeOf, inviteUrl };
