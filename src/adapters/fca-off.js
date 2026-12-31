/* Gói @dongdev/fca-unofficial chứa mã độc (GHSA-9x74-jqxc-vx35), đã gỡ. Bot Messenger tạm tắt. */
module.exports = function login(_cred, opts, cb) {
  (typeof opts === "function" ? opts : cb)(new Error("Bot Messenger tạm tắt: thư viện cũ chứa mã độc và đã bị gỡ."));
};
