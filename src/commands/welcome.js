/**
 * !welcome - cai dat loi chao thanh vien moi cho TUNG server Discord.
 * Chi co tren Discord (router bo qua module nay o Messenger) va chi nguoi co quyen Quan ly may chu dung duoc.
 */

const { settingsFor, resolveChannel, buildWelcome, DEFAULT_MESSAGE, MAX_MESSAGE } = require("../core/welcome");

module.exports = {
  name: "Chào mừng thành viên mới",
  command: "welcome",
  aliases: ["chaomung"],
  group: "tien-ich",
  kind: "command",
  platforms: ["discord"],
  description: "Cài đặt lời chào thành viên mới (cần quyền Quản lý máy chủ)",

  async run(args, msg, adapter, ctx) {
    const say = (t) => adapter.send(msg.threadId, t, { replyTo: msg.messageId });
    if (!msg.guildId) return say("Lệnh này chỉ dùng trong server.");
    if (!msg.canManage) return say("Chỉ người có quyền Quản lý máy chủ (hoặc Quản trị viên) mới dùng được lệnh này.");

    const store = ctx.store("dc_welcome");
    const base = ctx.welcomeBase ? ctx.welcomeBase() : {};
    const over = store.get(msg.guildId, {}) || {};
    const save = (patch) => store.set(msg.guildId, { ...over, ...patch });
    const p = ctx.prefix;
    const sub = String(args[0] || "").toLowerCase();

    if (["bat", "on"].includes(sub)) {
      save({ enabled: true });
      return say("Đã bật lời chào thành viên mới cho server này.");
    }
    if (["tat", "off"].includes(sub)) {
      save({ enabled: false });
      return say("Đã tắt lời chào thành viên mới cho server này.");
    }
    if (["kenh", "channel"].includes(sub)) {
      save({ channelId: msg.threadId });
      return say(`Đã đặt kênh này (<#${msg.threadId}>) làm nơi chào thành viên mới. Nhớ bật lời chào bằng ${p}welcome bat nếu chưa bật.`);
    }
    if (["noidung", "msg", "message"].includes(sub)) {
      const text = args.slice(1).join(" ").trim();
      if (!text) {
        save({ message: "" });
        return say("Đã đưa nội dung lời chào về mặc định.");
      }
      if (text.length > MAX_MESSAGE) return say(`Nội dung quá dài (tối đa ${MAX_MESSAGE} ký tự).`);
      save({ message: text });
      return say("Đã lưu nội dung lời chào. Gõ " + p + "welcome thu để xem thử.");
    }
    if (["thu", "test"].includes(sub)) {
      const r = buildWelcome({ adapter, guildId: msg.guildId, user: { id: msg.senderId, name: msg.senderName }, base, override: over, prefix: p, force: true });
      if (r.skip) return say(`Không gửi thử được: ${r.skip}.`);
      return adapter.send(r.channelId, r.text, { replyTo: r.channelId === msg.threadId ? msg.messageId : undefined });
    }

    const s = settingsFor(base, over);
    const info = adapter.guildInfo(msg.guildId);
    const ch = resolveChannel(info, s.channel);
    return say(
      [
        `Lời chào thành viên mới: ${s.enabled ? "BẬT" : "TẮT"}`,
        `Kênh: ${ch ? `<#${ch}>` : "chưa có (server không có kênh hệ thống)"}`,
        `Nội dung: ${s.message === DEFAULT_MESSAGE ? "(mặc định) " : ""}${s.message}`,
        "",
        `${p}welcome bat | tat - bật / tắt`,
        `${p}welcome kenh - dùng kênh hiện tại để chào`,
        `${p}welcome noidung <văn bản> - đổi nội dung. Dùng {user} {name} {server} {count}`,
        `${p}welcome thu - gửi thử`,
      ].join("\n")
    );
  },
};
