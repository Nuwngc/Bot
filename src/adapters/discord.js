/**
 * Adapter Discord: noi chuyen voi Discord bang Gateway (WebSocket) + REST.
 * Khong can thu vien ngoai: Node >= 22 co san WebSocket va fetch.
 *
 * Cung giao dien voi adapter Messenger de dung chung router / game:
 *   { botId, selfName, send, dm, getName, sendImage, onMessage, stop, ... }
 *
 * Tin nhan chuan hoa gui cho router:
 *   { platform: "discord", threadId (= id kenh), senderId, senderName, text, messageId,
 *     isGroup (true khi trong server), mentionedIds, mentionsBot, guildId, canManage }
 * Su kien thanh vien moi:
 *   { isEvent: true, kind: "join", guildId, guildName, memberCount, user: { id, name, bot }, addedIds }
 *
 * Intents: GUILDS, GUILD_MEMBERS (dac quyen - can cho loi chao), GUILD_MESSAGES, DIRECT_MESSAGES,
 * MESSAGE_CONTENT (dac quyen - can de doc lenh). Chua bat intent dac quyen trong Developer Portal thi
 * Discord dong ket noi (ma 4014): adapter tu ha cap va ghi ro vao nhat ky tinh nang nao dang tat.
 */

const API_DEFAULT = "https://discord.com/api/v10";
const GATEWAY_QS = "?v=10&encoding=json";
const MAX_LEN = 1990; // gioi han Discord la 2000 ky tu / tin

const INTENT = {
  GUILDS: 1 << 0,
  GUILD_MEMBERS: 1 << 1,
  GUILD_MESSAGES: 1 << 9,
  DIRECT_MESSAGES: 1 << 12,
  MESSAGE_CONTENT: 1 << 15,
};

/** Thu lan luot tu day du den toi thieu khi bi 4014 (intent dac quyen chua bat) */
const LEVELS = [
  { members: true, content: true },
  { members: false, content: true },
  { members: true, content: false },
  { members: false, content: false },
];
const intentsOf = (lv) =>
  INTENT.GUILDS | INTENT.GUILD_MESSAGES | INTENT.DIRECT_MESSAGES | (lv.members ? INTENT.GUILD_MEMBERS : 0) | (lv.content ? INTENT.MESSAGE_CONTENT : 0);

const PERM_ADMIN = 0x8n;
const PERM_MANAGE_GUILD = 0x20n;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cat noi dung dai thanh cac doan <= MAX_LEN, uu tien cat o dong moi */
function splitText(text) {
  const s = String(text ?? "");
  if (s.length <= MAX_LEN) return [s];
  const out = [];
  let rest = s;
  while (rest.length > MAX_LEN) {
    let cut = rest.lastIndexOf("\n", MAX_LEN);
    if (cut < MAX_LEN * 0.5) cut = rest.lastIndexOf(" ", MAX_LEN);
    if (cut < MAX_LEN * 0.5) cut = MAX_LEN;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, "");
  }
  if (rest) out.push(rest);
  return out;
}

class FatalError extends Error {}

/**
 * @param {object} o
 * @param {string} o.token        Token bot
 * @param {(lvl:string,text:string)=>void} [o.onLog]
 * @param {string} [o.activity]   Dong trang thai "Dang choi ..." (vi du "!help")
 * @param {(err:Error)=>void} [o.onFatal]  Goi khi bot bi ngat han (token bi thu hoi...) SAU khi da chay
 * @param {string} [o.apiBase] @param {string} [o.gatewayUrl]  (dung cho kiem thu)
 */
function createAdapter({ token, onLog = () => {}, activity = "", onFatal = () => {}, apiBase, gatewayUrl, WebSocketImpl }) {
  const API = apiBase || process.env.DISCORD_API || API_DEFAULT;
  const WS = WebSocketImpl || globalThis.WebSocket;
  if (!WS) return Promise.reject(new Error("Node can ban >= 22 (can WebSocket co san) de chay bot Discord."));

  /* ---------------- REST ---------------- */

  async function rest(method, path, body, attempt = 0) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: {
          authorization: `Bot ${token}`,
          "content-type": "application/json",
          "user-agent": "DiscordBot (https://github.com/Nuwngc/Bot, 1.0)",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch (e) {
      if (attempt < 2) {
        await sleep(800 * (attempt + 1));
        return rest(method, path, body, attempt + 1);
      }
      throw new Error(`Khong goi duoc Discord: ${e?.message || e}`);
    }
    if (res.status === 429 && attempt < 4) {
      const j = await res.json().catch(() => ({}));
      await sleep(Math.min(Number(j.retry_after) || 1, 30) * 1000 + 50);
      return rest(method, path, body, attempt + 1);
    }
    if (res.status >= 500 && attempt < 2) {
      await sleep(800 * (attempt + 1));
      return rest(method, path, body, attempt + 1);
    }
    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401) throw new FatalError("Token bot khong hop le hoac da bi thu hoi.");
      const err = new Error(`Discord loi ${res.status}${data?.message ? ": " + data.message : ""}`);
      err.status = res.status;
      err.code = data?.code;
      throw err;
    }
    return data;
  }

  /* ---------------- Bo nho dem ---------------- */

  const guilds = new Map(); // id -> { id, name, member_count, system_channel_id, owner_id, channels: Map, roles: Map }
  const names = new Map(); // userId -> ten hien thi
  const dmChannels = new Map(); // userId -> channelId
  let me = { id: "", username: "" };

  const displayName = (u, nick) => nick || u?.global_name || u?.username || String(u?.id || "");
  const remember = (u, nick) => {
    if (u?.id) names.set(String(u.id), displayName(u, nick));
  };

  function putGuild(d) {
    const g = guilds.get(d.id) || { id: d.id, channels: new Map(), roles: new Map() };
    if (d.name !== undefined) g.name = d.name;
    if (d.member_count !== undefined) g.member_count = d.member_count;
    if (d.system_channel_id !== undefined) g.system_channel_id = d.system_channel_id;
    if (d.owner_id !== undefined) g.owner_id = d.owner_id;
    if (Array.isArray(d.channels)) for (const c of d.channels) g.channels.set(c.id, { id: c.id, name: c.name, type: c.type });
    if (Array.isArray(d.roles)) for (const r of d.roles) g.roles.set(r.id, { id: r.id, permissions: r.permissions });
    guilds.set(d.id, g);
    return g;
  }

  /** Nguoi nay co quyen Quan ly may chu / Quan tri vien (hoac la chu may chu) khong? */
  function canManage(guildId, userId, roleIds = []) {
    const g = guilds.get(guildId);
    if (!g) return false;
    if (g.owner_id && String(g.owner_id) === String(userId)) return true;
    let perms = 0n;
    const everyone = g.roles.get(guildId);
    if (everyone) perms |= BigInt(everyone.permissions || 0);
    for (const rid of roleIds) {
      const r = g.roles.get(rid);
      if (r) perms |= BigInt(r.permissions || 0);
    }
    return (perms & PERM_ADMIN) !== 0n || (perms & PERM_MANAGE_GUILD) !== 0n;
  }

  /* ---------------- Gui tin ---------------- */

  const ALLOWED = { parse: ["users"], replied_user: false }; // khong cho @everyone / @here / role

  async function sendOne(channelId, payload) {
    return rest("POST", `/channels/${channelId}/messages`, { allowed_mentions: ALLOWED, ...payload });
  }

  async function send(threadId, text, opts = {}) {
    const payload = typeof text === "string" ? { content: text } : { ...text };
    if (payload.body !== undefined) {
      payload.content = payload.body;
      delete payload.body;
    }
    delete payload.attachment; // Discord khong nhan luong tep kieu Messenger
    delete payload.mentions;
    try {
      const chunks = splitText(payload.content ?? "");
      let last = null;
      for (let i = 0; i < chunks.length; i++) {
        const part = { ...payload, content: chunks[i] };
        if (i > 0) delete part.embeds;
        if (i === 0 && opts.replyTo) part.message_reference = { message_id: String(opts.replyTo), fail_if_not_exists: false };
        if (!part.content && !part.embeds) continue;
        last = await sendOne(threadId, part);
      }
      return last;
    } catch (e) {
      if (e instanceof FatalError) throw e;
      onLog("error", `Gui that bai toi kenh ${threadId}: ${e?.message || e}`);
    }
  }

  async function dm(userId, text) {
    try {
      let ch = dmChannels.get(String(userId));
      if (!ch) {
        const c = await rest("POST", "/users/@me/channels", { recipient_id: String(userId) });
        ch = c.id;
        dmChannels.set(String(userId), ch);
      }
      return await send(ch, text);
    } catch (e) {
      onLog("error", `Khong nhan tin rieng duoc cho ${userId}: ${e?.message || e} (nguoi do co the da tat tin nhan rieng tu thanh vien server)`);
    }
  }

  async function sendImage(threadId, url, text = "", opts = {}) {
    return send(threadId, { content: text || "", embeds: [{ image: { url: String(url) } }] }, opts);
  }

  async function getName(userId) {
    const id = String(userId);
    if (names.has(id)) return names.get(id);
    try {
      const u = await rest("GET", `/users/${id}`);
      remember(u);
    } catch (_) {}
    return names.get(id) || id;
  }

  /* ---------------- Gateway ---------------- */

  let ws = null;
  let stopped = false;
  let level = 0;
  let seq = null;
  let sessionId = null;
  let resumeUrl = null;
  let hbTimer = null;
  let hbFirst = null;
  let ackOk = true;
  let backoff = 0;
  let reconnectTimer = null;
  let ready = false;
  let handler = null;
  let readyResolve, readyReject;
  const readyPromise = new Promise((res, rej) => {
    readyResolve = res;
    readyReject = rej;
  });
  const features = { members: true, content: true };

  const fatal = (err) => {
    stopped = true;
    clearTimers();
    try {
      ws?.close(1000);
    } catch (_) {}
    if (!ready) readyReject(err);
    else {
      onLog("error", err.message);
      try {
        onFatal(err);
      } catch (_) {}
    }
  };

  function clearTimers() {
    clearInterval(hbTimer);
    clearTimeout(hbFirst);
    clearTimeout(reconnectTimer);
    hbTimer = hbFirst = reconnectTimer = null;
  }

  const wsSend = (op, d) => {
    try {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ op, d }));
    } catch (_) {}
  };

  async function baseGatewayUrl() {
    if (gatewayUrl) return gatewayUrl;
    const g = await rest("GET", "/gateway");
    return g.url;
  }

  async function connect() {
    if (stopped) return;
    let url;
    try {
      url = (sessionId && resumeUrl) || (await baseGatewayUrl());
    } catch (e) {
      if (e instanceof FatalError) return fatal(e);
      return scheduleReconnect(`khong lay duoc dia chi gateway: ${e?.message || e}`);
    }
    if (stopped) return;
    const sock = new WS(url.includes("?") ? url : url + GATEWAY_QS);
    ws = sock;
    sock.onmessage = (ev) => {
      if (ws !== sock) return;
      let p;
      try {
        p = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data));
      } catch (_) {
        return;
      }
      onPayload(p);
    };
    sock.onclose = (ev) => {
      if (ws !== sock) return;
      onClose(ev?.code || 0, ev?.reason || "");
    };
    sock.onerror = () => {}; // onclose se xu ly
  }

  function scheduleReconnect(why) {
    if (stopped) return;
    clearTimers();
    backoff = Math.min(backoff ? backoff * 2 : 1000, 30000);
    onLog("info", `Mat ket noi Discord (${why}), thu lai sau ${Math.round(backoff / 1000)}s...`);
    reconnectTimer = setTimeout(connect, backoff);
  }

  function onClose(code, reason) {
    clearInterval(hbTimer);
    clearTimeout(hbFirst);
    if (stopped) return;
    if (code === 4004) return fatal(new FatalError("Token bot khong hop le (Discord tu choi dang nhap)."));
    if (code === 4014) {
      // Intent dac quyen chua bat trong Developer Portal -> ha cap
      if (level < LEVELS.length - 1) {
        level++;
        sessionId = null;
        resumeUrl = null;
        seq = null;
        return connect();
      }
      return fatal(new FatalError("Discord khong cho phep intent. Hay bat Message Content Intent trong Developer Portal."));
    }
    if ([4010, 4011, 4012, 4013].includes(code)) return fatal(new FatalError(`Discord tu choi ket noi (ma ${code}).`));
    if (code === 4007 || code === 4009) {
      sessionId = null;
      resumeUrl = null;
      seq = null;
    }
    scheduleReconnect(`ma ${code}${reason ? " - " + reason : ""}`);
  }

  function identify() {
    const lv = LEVELS[level];
    wsSend(2, {
      token,
      intents: intentsOf(lv),
      properties: { os: "linux", browser: "bot-panel", device: "bot-panel" },
      presence: {
        status: "online",
        afk: false,
        activities: activity ? [{ name: String(activity).slice(0, 100), type: 0 }] : [],
      },
    });
  }

  function onPayload(p) {
    if (typeof p.s === "number") seq = p.s;
    switch (p.op) {
      case 10: {
        const every = Number(p.d?.heartbeat_interval) || 41250;
        ackOk = true;
        clearInterval(hbTimer);
        clearTimeout(hbFirst);
        hbFirst = setTimeout(() => {
          wsSend(1, seq);
          hbTimer = setInterval(() => {
            if (!ackOk) {
              try {
                ws?.close(4000);
              } catch (_) {}
              return;
            }
            ackOk = false;
            wsSend(1, seq);
          }, every);
        }, Math.floor(every * Math.random()));
        if (sessionId) wsSend(6, { token, session_id: sessionId, seq });
        else identify();
        return;
      }
      case 11:
        ackOk = true;
        return;
      case 1:
        wsSend(1, seq);
        return;
      case 7:
        try {
          ws?.close(4000);
        } catch (_) {}
        return;
      case 9:
        // Phien khong con hop le: d = true thi con the resume, nguoc lai dang nhap lai tu dau
        if (!p.d) {
          sessionId = null;
          resumeUrl = null;
          seq = null;
        }
        setTimeout(() => (sessionId ? wsSend(6, { token, session_id: sessionId, seq }) : identify()), 1000 + Math.random() * 4000);
        return;
      case 0:
        return onDispatch(p.t, p.d);
      default:
    }
  }

  function onDispatch(t, d) {
    switch (t) {
      case "READY": {
        sessionId = d.session_id;
        resumeUrl = d.resume_gateway_url || null;
        me = { id: d.user.id, username: displayName(d.user) };
        remember(d.user);
        backoff = 0;
        features.members = LEVELS[level].members;
        features.content = LEVELS[level].content;
        if (!ready) {
          ready = true;
          readyResolve();
        }
        return;
      }
      case "RESUMED":
        backoff = 0;
        onLog("info", "Da ket noi lai Discord (khoi phuc phien).");
        return;
      case "GUILD_CREATE":
      case "GUILD_UPDATE":
        putGuild(d);
        return;
      case "GUILD_DELETE":
        if (!d.unavailable) guilds.delete(d.id);
        return;
      case "CHANNEL_CREATE":
      case "CHANNEL_UPDATE":
        if (d.guild_id && guilds.has(d.guild_id)) guilds.get(d.guild_id).channels.set(d.id, { id: d.id, name: d.name, type: d.type });
        return;
      case "CHANNEL_DELETE":
        if (d.guild_id && guilds.has(d.guild_id)) guilds.get(d.guild_id).channels.delete(d.id);
        return;
      case "GUILD_ROLE_CREATE":
      case "GUILD_ROLE_UPDATE":
        if (guilds.has(d.guild_id)) guilds.get(d.guild_id).roles.set(d.role.id, { id: d.role.id, permissions: d.role.permissions });
        return;
      case "GUILD_ROLE_DELETE":
        if (guilds.has(d.guild_id)) guilds.get(d.guild_id).roles.delete(d.role_id);
        return;
      case "GUILD_MEMBER_ADD": {
        const g = guilds.get(d.guild_id);
        if (g && typeof g.member_count === "number") g.member_count++;
        remember(d.user, d.nick);
        emit({
          isEvent: true,
          kind: "join",
          platform: "discord",
          guildId: d.guild_id,
          guildName: g?.name || "",
          memberCount: g?.member_count || 0,
          threadId: g?.system_channel_id || "",
          user: { id: d.user.id, name: displayName(d.user, d.nick), bot: !!d.user.bot },
          authorId: d.user.id,
          addedIds: [String(d.user.id)],
        });
        return;
      }
      case "GUILD_MEMBER_REMOVE": {
        const g = guilds.get(d.guild_id);
        if (g && typeof g.member_count === "number" && g.member_count > 0) g.member_count--;
        emit({ isEvent: true, kind: "leave", platform: "discord", guildId: d.guild_id, threadId: g?.system_channel_id || "", leftId: String(d.user?.id || "") });
        return;
      }
      case "MESSAGE_CREATE":
        return onMessageCreate(d);
      default:
    }
  }

  function emit(msg) {
    if (!handler) return;
    Promise.resolve()
      .then(() => handler(msg))
      .catch((err) => onLog("error", `handler: ${err?.message || err}`));
  }

  function onMessageCreate(d) {
    if (!d || !d.author || d.author.bot) return; // bo qua bot khac (ke ca chinh minh) de khong lap vo han
    if (d.type !== 0 && d.type !== 19) return; // chi tin thuong va tra loi
    remember(d.author, d.member?.nick);
    for (const m of d.mentions || []) remember(m, m.member?.nick);

    const mentions = (d.mentions || []).map((m) => String(m.id));
    const mentionsBot = mentions.includes(me.id);
    // <@id> -> @Ten (giong Messenger, de lenh doc so tien khong nham voi id); mention bot thi bo han
    let text = String(d.content || "")
      .replace(/<@!?(\d+)>/g, (_, id) => (id === me.id ? "" : "@" + (names.get(id) || "user")))
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return;

    const guildId = d.guild_id ? String(d.guild_id) : "";
    emit({
      platform: "discord",
      threadId: String(d.channel_id),
      senderId: String(d.author.id),
      senderName: displayName(d.author, d.member?.nick),
      text,
      messageId: String(d.id),
      isGroup: !!guildId,
      mentionedIds: mentions,
      mentionsBot,
      guildId,
      canManage: guildId ? canManage(guildId, d.author.id, d.member?.roles || []) : false,
    });
  }

  /* ---------------- Giao dien cong khai ---------------- */

  const adapter = {
    platform: "discord",
    get botId() {
      return me.id;
    },
    get selfName() {
      return me.username;
    },
    features,
    send,
    dm,
    sendImage,
    getName,
    rest,

    /** Thong tin mot server (de gui loi chao): ten, so thanh vien, kenh he thong, danh sach kenh chu */
    guildInfo(guildId) {
      const g = guilds.get(String(guildId));
      if (!g) return null;
      return {
        id: g.id,
        name: g.name || "",
        memberCount: g.member_count || 0,
        systemChannelId: g.system_channel_id || "",
        channels: [...g.channels.values()].filter((c) => c.type === 0 || c.type === 5),
      };
    },
    guildCount: () => guilds.size,

    async onMessage(fn) {
      handler = fn;
    },

    stop() {
      stopped = true;
      clearTimers();
      try {
        ws?.close(1000);
      } catch (_) {}
      ws = null;
      if (!ready) readyReject(new Error("Da dung bot"));
    },
  };

  connect();

  // Cho READY (toi da 30s) roi tra adapter
  return Promise.race([
    readyPromise.then(() => adapter),
    sleep(30000).then(() => {
      throw new Error("Qua 30 giay ma Discord chua tra loi. Kiem tra mang hoac token.");
    }),
  ]).catch((e) => {
    stopped = true;
    clearTimers();
    try {
      ws?.close(1000);
    } catch (_) {}
    throw e;
  });
}

/** Kiem tra token nhanh (khi nguoi dung luu token): tra ve { id, username } hoac nem loi */
async function checkToken(token, apiBase) {
  const API = apiBase || process.env.DISCORD_API || API_DEFAULT;
  let res;
  try {
    res = await fetch(API + "/users/@me", {
      headers: { authorization: `Bot ${token}`, "user-agent": "DiscordBot (https://github.com/Nuwngc/Bot, 1.0)" },
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new Error("Khong goi duoc Discord de kiem tra token: " + (e?.message || e));
  }
  if (res.status === 401) throw new Error("Token khong dung hoac da bi reset. Lay lai token trong Developer Portal.");
  if (!res.ok) throw new Error(`Discord tra loi loi ${res.status}`);
  const u = await res.json();
  return { id: String(u.id), username: u.global_name || u.username };
}

module.exports = { createAdapter, checkToken, splitText, INTENT, LEVELS };
