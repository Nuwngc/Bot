const express = require("express");
const auth = require("./auth");
const { encrypt, decrypt } = require("./crypto");
const { dq, MAX_PER_USER, canCreate, normalizeToken, welcomeOf, inviteUrl } = require("./discordBots");
const { aiConfig } = require("./fbBots");
const manager = require("../src/bot/discordManager");
const { checkToken } = require("../src/adapters/discord");
const { MAX_MESSAGE } = require("../src/core/welcome");
const { getSetting } = require("./db");

const router = express.Router();
router.use(auth.requireLogin);

/** Admin an ca muc nay -> nguoi dung thuong khong goi duoc API nua (admin van dung binh thuong) */
router.use((req, res, next) => {
  if (req.user.role !== "admin" && getSetting("hide_discord") === "1") {
    return res.status(404).json({ error: "Muc nay hien khong kha dung" });
  }
  next();
});

/**
 * Lay bot cua chinh nguoi dang dang nhap, khong thi 404.
 * write = true: bot bi khoa -> nguoi dung thuong khong duoc sua / bat / tat / xoa.
 */
function ownBot(req, res, write = false) {
  const bot = dq.byId.get(Number(req.params.id));
  const isAdmin = req.user.role === "admin";
  if (!bot || bot.user_id !== req.user.id) {
    res.status(404).json({ error: "Khong tim thay bot" });
    return null;
  }
  if (write && bot.locked && !isAdmin) {
    res.status(403).json({ error: "Bot nay da bi quan tri vien khoa, ban khong the thay doi." });
    return null;
  }
  return bot;
}

function view(b, user) {
  const st = manager.status(b.id);
  return {
    id: b.id,
    name: b.name,
    prefix: b.prefix,
    autostart: !!b.autostart,
    locked: !!b.locked && user.role !== "admin",
    hasLogin: !!b.token_enc,
    inviteUrl: inviteUrl(b.bot_uid),
    welcome: welcomeOf(b),
    // Muc Discord chua tinh phi theo bot: luon "khong gioi han" de giao dien khong hien han dung
    plan: { active: true, unlimited: true, expires: null, daysLeft: null },
    pendingOrder: null,
    ...st,
    // Chua chay thi lay ten bot da luu o DB (st.botTag la null khi bot tat)
    botTag: st.botTag || b.bot_tag,
    botUid: st.botUid || b.bot_uid,
  };
}

router.get("/bots", (req, res) => {
  res.json({
    bots: dq.byUser.all(req.user.id).map((b) => view(b, req.user)),
    limit: req.user.role === "admin" ? null : MAX_PER_USER,
    unlimited: req.user.role === "admin",
    slots: { running: manager.runningCount(), max: manager.MAX_CONCURRENT },
  });
});

router.post("/bots", (req, res) => {
  const n = dq.countByUser.get(req.user.id).n;
  if (!canCreate(req.user, n)) {
    return res.status(400).json({ error: `Moi tai khoan toi da ${MAX_PER_USER} bot Discord` });
  }
  const name = String(req.body?.name || "").trim().slice(0, 40) || `Bot Discord ${n + 1}`;
  const info = dq.insert.run(req.user.id, name);
  res.json({ ok: true, id: Number(info.lastInsertRowid) });
});

router.delete("/bots/:id", (req, res) => {
  const bot = ownBot(req, res, true);
  if (!bot) return;
  manager.forget(bot.id);
  dq.del.run(bot.id);
  res.json({ ok: true });
});

router.post("/bots/:id/settings", (req, res) => {
  const bot = ownBot(req, res, true);
  if (!bot) return;
  const b = req.body || {};
  // Gui thieu truong nao thi giu nguyen gia tri cu (cap nhat tung phan)
  const name = b.name !== undefined ? String(b.name).trim().slice(0, 40) || bot.name : bot.name;
  const prefix = b.prefix !== undefined ? String(b.prefix).trim().slice(0, 3) || "!" : bot.prefix;
  const autostart = b.autostart !== undefined ? (b.autostart ? 1 : 0) : bot.autostart;
  dq.setSettings.run(name, prefix, autostart, bot.id);

  // Loi chao thanh vien moi: ap dung ngay, khong can tat bat bot (adapter doc lai tu DB moi lan co nguoi vao)
  const w = b.welcome;
  if (w && typeof w === "object") {
    const message = String(w.message || "").trim();
    if (message.length > MAX_MESSAGE) {
      return res.status(400).json({ error: `Noi dung loi chao toi da ${MAX_MESSAGE} ky tu` });
    }
    dq.setWelcome.run(w.enabled ? 1 : 0, String(w.channel || "").trim().slice(0, 100), message, bot.id);
  }
  res.json({ ok: true });
});

router.post("/bots/:id/token", async (req, res) => {
  const bot = ownBot(req, res, true);
  if (!bot) return;
  let token;
  try {
    token = normalizeToken(req.body?.token);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  try {
    const who = await checkToken(token); // hoi Discord xem token co that khong
    manager.stop(bot.id);
    dq.setToken.run(encrypt(token), who.username, who.id, bot.id);
    res.json({ ok: true, botTag: who.username, botUid: who.id });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.delete("/bots/:id/token", (req, res) => {
  const bot = ownBot(req, res, true);
  if (!bot) return;
  manager.stop(bot.id);
  dq.setToken.run(null, null, null, bot.id);
  dq.setSettings.run(bot.name, bot.prefix, 0, bot.id);
  res.json({ ok: true });
});

router.post("/bots/:id/start", async (req, res) => {
  const bot = ownBot(req, res, true);
  if (!bot) return;
  const token = decrypt(bot.token_enc);
  if (!token) return res.status(400).json({ error: "Bot nay chua co token Discord" });

  // Tra loi ngay, ket noi chay nen - giao dien tu cap nhat trang thai
  const p = manager.start(bot.id, {
    token,
    ownerId: req.user.id,
    prefix: bot.prefix,
    // Doc lai tu DB moi lan -> sua loi chao tren web co hieu luc ngay
    welcome: () => welcomeOf(dq.byId.get(bot.id)),
    ...aiConfig(req.user.id),
  });
  p.then((r) => {
    if (r && !r.cancelled) dq.setInfo.run(r.botUid, r.botTag || null, bot.id);
  }).catch(() => {});

  // Loi kiem tra truoc (dang chay, het cho, trung token) bao ngay
  const early = await Promise.race([p.then(() => null, (e) => e), new Promise((r) => setTimeout(() => r(null), 300))]);
  if (early && manager.status(bot.id).status !== "starting") {
    return res.status(400).json({ error: early.message });
  }
  res.json({ ok: true });
});

router.post("/bots/:id/stop", (req, res) => {
  const bot = ownBot(req, res, true);
  if (!bot) return;
  manager.stop(bot.id);
  res.json({ ok: true });
});

router.get("/bots/:id/logs", (req, res) => {
  const bot = ownBot(req, res);
  if (!bot) return;
  res.json({ logs: manager.logs(bot.id) });
});

module.exports = router;
