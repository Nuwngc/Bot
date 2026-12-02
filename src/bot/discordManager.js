/**
 * Quan ly vong doi bot Discord, theo TUNG BOT (mot tai khoan web co the co nhieu bot).
 * Dung chung router / game voi bot Messenger; khac o adapter (src/adapters/discord.js)
 * va co them loi chao thanh vien moi.
 *
 *  - Moi lan bat co ma the he (gen): bam tat trong luc dang ket noi thi phien do bi huy ngay khi xong.
 *  - Mot token khong duoc chay o 2 bot cung luc (Discord se ngat phien cu).
 */

const crypto = require("crypto");
const { createAdapter } = require("../adapters/discord");
const { createRouter } = require("../core/router");
const { makeStore } = require("../core/store");
const { buildWelcome } = require("../core/welcome");

const MAX_LOG = 200;
const MAX_CONCURRENT = Number(process.env.MAX_DISCORD || 5);

/** botId -> { status, adapter, router, logs[], startedAt, botTag, botUid, error, gen, tokenKey, ownerId } */
const instances = new Map();

function get(botId) {
  if (!instances.has(botId)) {
    instances.set(botId, {
      status: "stopped",
      adapter: null,
      router: null,
      logs: [],
      startedAt: null,
      botTag: null,
      botUid: null,
      guilds: 0,
      error: null,
      gen: 0,
      tokenKey: null,
      ownerId: null,
    });
  }
  return instances.get(botId);
}

function log(botId, level, text) {
  const inst = get(botId);
  inst.logs.push({ t: new Date().toISOString(), level, text: String(text).slice(0, 500) });
  while (inst.logs.length > MAX_LOG) inst.logs.shift();
  if (level === "error") console.error(`[discord:${botId}]`, text);
}

const busy = (s) => s === "running" || s === "starting";

function runningCount() {
  let n = 0;
  for (const i of instances.values()) if (busy(i.status)) n++;
  return n;
}

function activeCount() {
  let n = 0;
  for (const i of instances.values()) if (i.status === "running") n++;
  return n;
}

/**
 * @param {number} botId
 * @param {object} cfg { token, ownerId, prefix, aiKey, aiModel, aiSystem, welcome: () => ({enabled, channel, message}), adapterOpts }
 */
async function start(botId, cfg) {
  const inst = get(botId);
  if (busy(inst.status)) throw new Error("Bot nay dang chay roi.");
  if (runningCount() >= MAX_CONCURRENT) throw new Error(`Server chi cho phep ${MAX_CONCURRENT} bot Discord chay cung luc.`);

  const tokenKey = crypto.createHash("sha256").update(cfg.token).digest("hex");
  for (const [id, other] of instances) {
    if (id !== botId && busy(other.status) && other.tokenKey === tokenKey) {
      throw new Error("Token nay dang chay o mot bot khac. Tat bot do truoc.");
    }
  }

  const gen = ++inst.gen;
  const cancelled = () => inst.gen !== gen;
  const prefix = cfg.prefix || "!";

  inst.status = "starting";
  inst.error = null;
  inst.tokenKey = tokenKey;
  inst.ownerId = cfg.ownerId;
  log(botId, "info", "Dang ket noi Discord...");

  try {
    const adapter = await createAdapter({
      token: cfg.token,
      activity: `${prefix}help`,
      onLog: (lvl, text) => log(botId, lvl, text),
      // Bi ngat han sau khi da chay (token bi reset...) -> bao loi, khong de bot "ma"
      onFatal: (err) => {
        if (inst.gen !== gen) return;
        inst.status = "error";
        inst.error = err.message;
        inst.adapter = null;
        inst.router = null;
        inst.startedAt = null;
      },
      ...(cfg.adapterOpts || {}),
    });

    if (cancelled()) {
      try {
        adapter.stop();
      } catch (_) {}
      return { cancelled: true };
    }

    const welcomeBase = () => (cfg.welcome ? cfg.welcome() : {});
    const router = createRouter({
      prefix,
      aiKey: cfg.aiKey,
      aiModel: cfg.aiModel,
      aiSystem: cfg.aiSystem,
      ownerId: cfg.ownerId, // du lieu game (xu, diem...) dung chung cho moi bot cua cung tai khoan
      onLog: (lvl, text) => log(botId, lvl, text),
      platform: "discord",
      ext: { welcomeBase },
    });
    const welcomeStore = makeStore(cfg.ownerId, "dc_welcome");

    async function onJoin(ev) {
      if (ev.user?.bot) return;
      const r = buildWelcome({
        adapter,
        guildId: ev.guildId,
        user: ev.user,
        base: welcomeBase(),
        override: welcomeStore.get(ev.guildId, {}) || {},
        prefix,
      });
      if (r.skip) {
        if (r.skip !== "loi chao dang tat") log(botId, "info", `Khong chao ${ev.user.name}: ${r.skip}.`);
        return;
      }
      await adapter.send(r.channelId, r.text);
      log(botId, "info", `Da chao thanh vien moi ${ev.user.name} vao ${ev.guildName || ev.guildId}.`);
    }

    await adapter.onMessage(async (msg) => {
      try {
        if (msg.isEvent) {
          if (msg.kind === "join") await onJoin(msg);
          return;
        }
        log(botId, "msg", `[${msg.isGroup ? "server" : "rieng"}] ${msg.senderName}: ${msg.text}`);
        await router.handleMessage(msg, adapter);
      } catch (err) {
        log(botId, "error", `xu ly tin nhan: ${err?.message || err}`);
      }
    });

    inst.adapter = adapter;
    inst.router = router;
    inst.status = "running";
    inst.startedAt = Date.now();
    inst.botUid = adapter.botId;
    inst.botTag = adapter.selfName || null;
    inst.guilds = 0;
    log(botId, "info", `Da ket noi: ${inst.botTag} (${adapter.botId})`);
    if (!adapter.features.content) {
      log(botId, "error", "Chua bat 'Message Content Intent' trong Developer Portal: bot khong doc duoc lenh trong server (chi doc duoc khi duoc nhac ten va tin nhan rieng).");
    }
    if (!adapter.features.members) {
      log(botId, "error", "Chua bat 'Server Members Intent' trong Developer Portal: loi chao thanh vien moi se khong hoat dong.");
    }
    return { botUid: adapter.botId, botTag: inst.botTag };
  } catch (err) {
    if (cancelled()) return { cancelled: true };
    inst.status = "error";
    inst.error = err?.message || String(err);
    log(botId, "error", `Ket noi that bai: ${inst.error}`);
    throw err;
  }
}

function stop(botId) {
  const inst = get(botId);
  const was = inst.status;
  inst.gen++; // huy moi phien dang ket noi do
  if (inst.adapter) {
    try {
      inst.adapter.stop();
    } catch (_) {}
  }
  inst.adapter = null;
  inst.router = null;
  inst.status = "stopped";
  inst.startedAt = null;
  if (was !== "stopped") log(botId, "info", "Da dung bot.");
}

function status(botId) {
  const inst = get(botId);
  return {
    status: inst.status,
    error: inst.error,
    botTag: inst.botTag,
    botUid: inst.botUid,
    guilds: inst.adapter ? inst.adapter.guildCount() : 0,
    uptimeSec: inst.startedAt ? Math.floor((Date.now() - inst.startedAt) / 1000) : 0,
    activeGames: inst.router ? inst.router.activeGames.size : 0,
  };
}

const logs = (botId) => get(botId).logs;

function forget(botId) {
  stop(botId);
  instances.delete(botId);
}

function stopAll() {
  for (const id of instances.keys()) {
    try {
      stop(id);
    } catch (_) {}
  }
}

module.exports = { start, stop, status, logs, log, forget, stopAll, runningCount, activeCount, MAX_CONCURRENT };
