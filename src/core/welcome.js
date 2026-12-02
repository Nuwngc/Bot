/**
 * Loi chao thanh vien moi (Discord).
 *
 * Hai tang cai dat:
 *  - mac dinh cua bot (luu trong DB, sua tren web panel): bat/tat, kenh, noi dung
 *  - rieng tung server (lenh !welcome trong Discord): ghi de len mac dinh
 *
 * Noi dung ho tro: {user} (nhac ten nguoi moi), {name} (ten, khong nhac), {server}, {count}, {prefix}
 */

const DEFAULT_MESSAGE =
  "Chào mừng {user} đã đến với {server}! Bạn là thành viên thứ {count}. Gõ {prefix}help để xem các lệnh của bot.";
const MAX_MESSAGE = 1000;

const render = (tpl, vars) =>
  String(tpl || DEFAULT_MESSAGE).replace(/\{(user|name|server|count|prefix)\}/gi, (_, k) => String(vars[k.toLowerCase()] ?? ""));

/** Gop mac dinh cua bot voi cai dat rieng cua server (override: { enabled?, channelId?, message? }) */
function settingsFor(base = {}, override = {}) {
  return {
    enabled: override.enabled !== undefined ? !!override.enabled : !!base.enabled,
    channel: override.channelId || base.channel || "",
    message: override.message || base.message || DEFAULT_MESSAGE,
  };
}

/** channel: id, <#id>, #ten hoac ten kenh. Khong khop / de trong -> kenh he thong cua server */
function resolveChannel(info, channel) {
  const raw = String(channel || "").trim();
  if (raw) {
    const m = raw.match(/^<#(\d+)>$/);
    const id = m ? m[1] : raw;
    const byId = (info?.channels || []).find((c) => String(c.id) === id);
    if (byId) return byId.id;
    if (/^\d{15,25}$/.test(id)) return id;   // id kenh dang so (kenh chua co trong bo nho dem van gui duoc)
    const name = raw.replace(/^#/, "").toLowerCase();
    const hit = (info?.channels || []).find((c) => String(c.name).toLowerCase() === name);
    if (hit) return hit.id;
  }
  return info?.systemChannelId || "";
}

/** Tra ve { channelId, text } de gui, hoac { skip: "ly do" } neu khong gui */
function buildWelcome({ adapter, guildId, user, base, override, prefix = "!", force = false }) {
  const s = settingsFor(base, override);
  if (!s.enabled && !force) return { skip: "loi chao dang tat" };
  const info = adapter.guildInfo(guildId);
  if (!info) return { skip: "khong co thong tin server" };
  const channelId = resolveChannel(info, s.channel);
  if (!channelId) return { skip: "server khong co kenh he thong, hay dat kenh chao mung" };
  const text = render(s.message, {
    user: `<@${user.id}>`,
    name: user.name,
    server: info.name,
    count: info.memberCount,
    prefix,
  });
  return { channelId, text };
}

module.exports = { DEFAULT_MESSAGE, MAX_MESSAGE, render, settingsFor, resolveChannel, buildWelcome };
