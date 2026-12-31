/* Giao diện: sáng/tối, menu 3 gạch, xem mật khẩu, hiệu ứng gợn sóng.
   File này độc lập, không đụng tới app.js và bots.js. */
(() => {
  const root = document.documentElement, $ = (s) => document.querySelector(s);
  const store = {
    get: () => { try { return localStorage.getItem("theme"); } catch { return null; } },
    set: (v) => { try { localStorage.setItem("theme", v); } catch {} },
  };
  /* Hai kiểu giao diện: "nckx" (mới, mặc định) và "pink" (hồng cũ). Kiểu mới nằm trong /nckx.css; chọn hồng cũ thì tắt file đó đi. */
  const SKINS = {
    nckx: { label: "Giao diện mới", logo: "/logo.svg", icon: "/logo-192.png", color: ["#000000", "#ffffff"] },
    pink: { label: "Giao diện hồng cũ", logo: "/logo-pink.svg", icon: "/logo-192-pink.png", color: ["#0e1124", "#f4f5fb"] },
  };
  const skinStore = {
    get: () => { try { return localStorage.getItem("skin"); } catch { return null; } },
    set: (v) => { try { localStorage.setItem("skin", v); } catch {} },
  };
  const curSkin = () => (root.dataset.skin === "pink" ? "pink" : "nckx");
  const themeColor = () => { const m = $("meta[name=theme-color]"); if (m) m.content = SKINS[curSkin()].color[root.dataset.theme === "light" ? 1 : 0]; };
  const applySkin = (k) => {
    root.dataset.skin = k;
    const css = document.getElementById("nckxCss"); if (css) css.disabled = k === "pink";
    document.querySelectorAll('img[src="/logo.svg"], img[src="/logo-pink.svg"]').forEach((i) => i.setAttribute("src", SKINS[k].logo));
    const fav = $("link[rel=icon]"); if (fav) fav.href = SKINS[k].logo;
    const ap = $("link[rel=apple-touch-icon]"); if (ap) ap.href = SKINS[k].icon;
    const to = SKINS[k === "pink" ? "nckx" : "pink"];
    document.querySelectorAll(".skin-btn").forEach((b) => {
      b.querySelector("span").textContent = to.label;
      b.setAttribute("aria-label", "Chuyển sang " + to.label.toLowerCase()); b.title = "Chuyển sang " + to.label.toLowerCase();
    });
    themeColor();
  };
  const apply = (t) => {
    root.dataset.theme = t;
    document.querySelectorAll(".theme-toggle").forEach((b) => b.setAttribute("aria-checked", t === "light"));
    themeColor();
  };
  root.dataset.skin = skinStore.get() === "pink" ? "pink" : "nckx";
  apply(root.dataset.theme || store.get() || "dark");
  const flip = () => { const t = root.dataset.theme === "light" ? "dark" : "light"; apply(t); store.set(t); };

  const ic = (d) => '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>';
  const ICONS = {
    home: ic("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"),
    fb: ic("M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.7A8 8 0 1 1 21 12z"),
    zalo: ic("M4 5h16v11H9l-5 4V5zM8 9.5h8M8 12.5h5"),
    discord: ic("M7 7h10a4 4 0 0 1 4 4v4a3 3 0 0 1-5.2 2L15 16H9l-.8 1A3 3 0 0 1 3 15v-4a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M16 11.5h.01M18 13.5h.01"),
    wallet: ic("M4 7a2 2 0 0 1 2-2h11v3M4 7v11a2 2 0 0 0 2 2h13V8H6a2 2 0 0 1-2-1zM16 14h2"),
    rank: ic("M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"),
    plan: ic("M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6"),
    profile: ic("M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"),
    stats: ic("M4 20h16M7 20v-7M12 20V5M17 20v-10"),
    tools: ic("M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.7 2.7-2.3-.7-.7-2.3z"),
    admin: ic("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"),
    shop: ic("M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.2a2 2 0 0 0 2-1.5L20 8H6M10 20.5h.01M17 20.5h.01"),
    linkcoin: ic("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"),
  };
  const SUN = '<svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg class="moon" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const btn = (cls, label, html) => { const b = el("button", cls, html); b.type = "button"; b.setAttribute("aria-label", label); return b; };
  const toggle = () => {
    const b = btn("theme-toggle", "Chế độ sáng", '<span class="knob">' + SUN + MOON + "</span>");
    b.setAttribute("role", "switch"); b.setAttribute("aria-checked", root.dataset.theme === "light"); b.onclick = flip; return b;
  };

  const PALETTE = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/></svg>';
  const skinBtn = () => {
    const b = btn("skin-btn", "Đổi giao diện", PALETTE + "<span></span>");
    b.onclick = () => { const k = curSkin() === "pink" ? "nckx" : "pink"; skinStore.set(k); applySkin(k); };
    return b;
  };

  /* Cụm nút góc phải: sáng/tối (+ 3 gạch ở trang bảng điều khiển) */
  const bar = $(".topbar"), actions = el("div", "top-actions" + (bar ? "" : " floating"));
  actions.append(skinBtn(), toggle());
  const chip = document.getElementById("walletChip");
  if (chip) actions.prepend(chip);
  (bar || document.body).append(actions);

  const tabs = document.getElementById("tabs");
  if (tabs) {
    const burger = btn("burger", "Mở menu", "<i></i><i></i><i></i>");
    burger.setAttribute("aria-expanded", "false"); burger.setAttribute("aria-controls", "drawer");
    const h1 = bar && bar.querySelector("h1");
    if (h1) h1.after(burger); else actions.append(burger);
    const pageTitle = el("span", "page-title"); pageTitle.id = "pageTitle";
    burger.after(pageTitle);

    const scrim = el("div", "scrim"), drawer = el("aside", "drawer");
    drawer.id = "drawer"; drawer.setAttribute("aria-label", "Menu");
    const user = el("strong", "drawer-user"), nav = el("nav");
    const close = btn("drawer-close", "Đóng menu", '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>');
    const brand = el("a", "drawer-brand", '<img src="' + SKINS[curSkin()].logo + '" width="32" height="32" alt=""><span class="wm"><b>Bảng điều khiển bot</b><small>Facebook · Zalo</small></span>');
    brand.href = "/dashboard.html"; brand.setAttribute("aria-label", "Tải lại trang");
    const head = el("div", "drawer-head"); head.append(user, close);
    const row = el("div", "drawer-row", "<span>Giao diện sáng</span>"); row.append(toggle());
    const out = btn("danger wide logout-btn", "Đăng xuất", ic("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9") + "<span>Đăng xuất</span>"); out.onclick = () => { set(false); document.getElementById("logout")?.click(); };
    const foot = el("div", "drawer-foot"); foot.append(row, skinBtn(), out);
    drawer.append(brand, head, nav, foot); document.body.append(scrim, drawer);

    /* Nhóm có danh sách sổ xuống: các nút tab có data-group sẽ gom vào một nhóm (hiện nay chỉ có "Quản trị", chỉ admin thấy).
       data-sub (nếu có) là tiêu đề nhỏ chia các mục trong nhóm. */
    const GROUPS = { admin: { title: "Quản trị", icon: ICONS.admin } };
    const CHEV = '<svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
    const openGroups = new Set();
    let lastTab = null;
    const makeGroup = (key) => {
      const box = el("div", "nav-group"), list = el("div", "nav-sub-in"), sub = el("div", "nav-sub");
      sub.id = "ng-" + key; sub.append(list);
      const head = btn("nav-group-head", GROUPS[key].title, GROUPS[key].icon + "<span>" + GROUPS[key].title + "</span>" + CHEV);
      head.setAttribute("aria-controls", sub.id);
      head.onclick = () => {
        const open = !box.classList.contains("open");
        box.classList.toggle("open", open);
        head.setAttribute("aria-expanded", open);
        if (open) { openGroups.add(key); setTimeout(() => head.scrollIntoView({ block: "start", behavior: "smooth" }), 380); } else openGroups.delete(key);
      };
      box.append(head, sub);
      return { key, box, head, list, sub: "", has: false };
    };

    const sync = () => {
      nav.textContent = "";
      const cur = tabs.querySelector("button.on"), curTab = cur ? cur.dataset.tab : "";
      const changed = curTab !== lastTab; lastTab = curTab;
      const groups = {};
      [...tabs.querySelectorAll("button")].filter((b) => !b.hidden).forEach((b, i) => {
        const n = btn(b.classList.contains("on") ? "on" : "", b.textContent.trim(), (ICONS[b.dataset.tab] || b.dataset.icon || "") + "<span></span>");
        n.lastChild.textContent = b.textContent.trim();
        n.style.setProperty("--i", i); n.onclick = () => { b.click(); set(false); };
        const key = b.dataset.group;
        if (!key || !GROUPS[key]) { nav.append(n); return; }
        const g = groups[key] || (groups[key] = makeGroup(key));
        if (!g.box.parentNode) nav.append(g.box);
        if (b.dataset.sub && b.dataset.sub !== g.sub) {
          g.sub = b.dataset.sub;
          g.list.append(el("div", "nav-cap", "")); g.list.lastChild.textContent = g.sub;
        }
        g.list.append(n);
        if (n.classList.contains("on")) g.has = true;
      });
      Object.values(groups).forEach((g) => {
        if (g.has && changed) openGroups.add(g.key);          // chuyển sang một trang trong nhóm thì tự sổ nhóm ra
        const open = openGroups.has(g.key);
        g.box.classList.toggle("open", open);
        g.head.classList.toggle("has-on", g.has);
        g.head.setAttribute("aria-expanded", open);
      });
      const act = nav.querySelector(".on"); if (act && !act.closest(".nav-group:not(.open)")) act.scrollIntoView({ block: "nearest" });
      user.textContent = (document.getElementById("who")?.textContent || "Tài khoản").trim();
      user.dataset.initial = user.textContent.charAt(0);
      pageTitle.textContent = cur ? cur.textContent.trim() : "";
    };
    function set(open) {
      document.body.classList.toggle("menu-open", open);
      burger.setAttribute("aria-expanded", open); burger.setAttribute("aria-label", open ? "Đóng menu" : "Mở menu");
      document.body.style.overflow = open ? "hidden" : "";
      if (open) { sync(); close.focus(); }
    }
    /* Menu luôn được dựng sẵn: trên máy tính nó là thanh cố định bên trái, nên phải cập nhật khi đổi tab, hiện/ẩn tab hoặc có tên người dùng */
    let queued = false;
    const resync = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; sync(); }); };
    sync();
    new MutationObserver(resync).observe(tabs, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });   // childList: tab do JS thêm vào sau (Shop acc, Công cụ, Hướng dẫn) cũng lên menu ngay
    const who = document.getElementById("who");
    if (who) new MutationObserver(resync).observe(who, { childList: true, characterData: true, subtree: true });
    burger.onclick = () => set(!document.body.classList.contains("menu-open"));
    close.onclick = scrim.onclick = () => { set(false); burger.focus(); };
    addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("menu-open")) set(false); });
  }

  /* Nút xem/ẩn mật khẩu */
  const EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  document.querySelectorAll("input[type=password]").forEach((i) => {
    const w = el("span", "pw"); i.before(w); w.append(i);
    const b = btn("eye", "Hiện mật khẩu", EYE);
    b.onclick = () => { const show = i.type === "password"; i.type = show ? "text" : "password"; b.classList.toggle("on", show); b.setAttribute("aria-label", show ? "Ẩn mật khẩu" : "Hiện mật khẩu"); };
    w.append(b);
  });

  /* Gợn sóng khi bấm nút */
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled || b.matches(".burger,.theme-toggle,.eye,.drawer-close")) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), s = el("span", "ripple");
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.append(s); setTimeout(() => s.remove(), 650);
  });

  /* Đánh dấu các dòng "Đang tải…" để hiện vòng quay */
  const mark = () => document.querySelectorAll(".empty").forEach((e) => e.classList.toggle("loading", /^Đang tải/.test(e.textContent.trim())));
  mark();
  new MutationObserver(() => requestAnimationFrame(mark)).observe(document.body, { childList: true, subtree: true, characterData: true });

  /* Bấm logo: xoay nhẹ rồi tải lại trang (giữ nguyên tab đang mở) */
  const logo = document.getElementById("logo");
  if (logo) logo.addEventListener("click", (e) => {
    e.preventDefault();
    logo.classList.add("spin");
    setTimeout(() => location.reload(), 320);
  });

  /* Tách tiêu đề thành từng chữ cho hiệu ứng mở màn (chỉ khi hiệu ứng đang bật) */
  if (root.classList.contains("intro-on")) {
    document.querySelectorAll(".login-card h1, .list-head h2").forEach((h) => {
      if (h.children.length || !h.textContent.trim()) return;
      const text = h.textContent.trim(); let c = 0;
      h.setAttribute("aria-label", text); h.textContent = "";
      text.split(" ").forEach((word, wi, all) => {
        const w = el("span", "w"); w.setAttribute("aria-hidden", "true");
        [...word].forEach((ch) => { const s = el("span", "ch"); s.textContent = ch; s.style.setProperty("--c", c++); w.append(s); });
        h.append(w);
        if (wi < all.length - 1) { h.append(" "); c++; }
      });
    });
  }

  /* Hết hiệu ứng mở màn: bỏ độ trễ để chuyển tab hiện ngay */
  if (root.classList.contains("intro-on")) setTimeout(() => root.classList.add("intro-done"), 2200);

  /* Áp kiểu giao diện đã chọn: đổi logo, nhãn nút, màu thanh trình duyệt */
  applySkin(curSkin());

  /* Nạp các phần tự dựng bằng JS: tab Hướng dẫn, tab Công cụ, nút đăng nhập Zalo bằng QR (mỗi file tự bỏ qua nếu đã được nạp) */
  if (tabs) {
    [["tab-guide", "/guide.js"], ["tab-tools", "/tools.js"], ["zqStart", "/zaloqr.js"]].forEach(([id, src]) => {
      if (document.getElementById(id)) return;
      const s = document.createElement("script");
      s.src = src;
      document.body.append(s);
    });
  }
})();
