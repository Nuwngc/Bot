/* Trang Dashboard: số liệu thật lấy từ /api/billing và /api/wallet */
(() => {
  const box = document.getElementById("tab-home");
  const num = (n) => Number(n || 0).toLocaleString("vi-VN");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const tabBtn = (n) => document.querySelector(`#tabs button[data-tab="${n}"]`);
  const allowed = (n) => tabBtn(n) && !tabBtn(n).hidden;
  const gates = () => box.querySelectorAll("[data-go]").forEach((b) => (b.hidden = !allowed(b.dataset.go)));
  async function load() {
    gates();
    const [b, w] = await Promise.all([api("/billing"), api("/wallet").catch(() => null)]);
    const bots = b.bots || [];
    const wait = (w?.pending || []).reduce((s, d) => s + Number(d.amount || 0), 0);
    document.getElementById("hmStats").innerHTML = [
      ["Tổng số bot", num(bots.length)],
      ["Bot còn hạn", num(bots.filter((x) => x.active).length)],
      ["Nạp trong tháng", num(w?.monthDeposited) + " coin"],
      ["Số dư tài khoản", num(b.wallet) + " coin"],
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
    document.getElementById("hmPay").textContent = wait ? `Đang chờ xác nhận: ${num(wait)} coin` : "Chuyển khoản theo mã QR để cộng coin vào ví.";
    box.querySelector(".hm-pay").hidden = !allowed("wallet");
    document.getElementById("hmPrices").innerHTML = ["zalo", "fb"].filter(allowed).flatMap((p) =>
      (b.prices?.[p] || []).map((g) => `<div class="hm-plan"><span>${p === "fb" ? "Facebook" : "Zalo"}: ${esc(g.name)}</span><b>${num(g.amount)}đ</b><small>${num(g.days)} ngày</small></div>`)
    ).join("") || "<p>Chưa có gói giá.</p>";
    gates();
  }
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) showTab(b.dataset.go); });
  const run = () => { if (!box.hidden) load().catch((e) => (document.getElementById("hmPay").textContent = e.message)); };
  new MutationObserver(run).observe(box, { attributes: true, attributeFilter: ["hidden"] });
  addEventListener("load", run);
})();
