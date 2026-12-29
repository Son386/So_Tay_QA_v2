/* Lớp lưu trữ Supabase: cung cấp window.claude.use("db"|"assets"|"downloads") cho phần giao diện. */
(() => {
  const BUCKET = "qa-photos", TABLE = "qa_docs";
  const $ = s => document.querySelector(s);
  let sb, uid, ready;
  const readyP = new Promise(r => (ready = r));
  const err = e => Object.assign(new Error(e.message || "lỗi"), { code: /quota|exceeded/i.test(e.message || "") ? "quota_exceeded" : "unavailable" });
  const ok = r => { if (r.error) throw err(r.error); return r.data; };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- dữ liệu ---------- */
  const cache = new Map();   // col -> Map(id -> data)
  const loading = new Map();
  const subs = new Set();    // {col, run}
  async function fetchCol(col) {
    const m = new Map();
    for (let from = 0; ; from += 1000) {
      const rows = ok(await sb.from(TABLE).select("id,data").eq("col", col).order("id").range(from, from + 999));
      rows.forEach(r => m.set(r.id, r.data));
      if (rows.length < 1000) break;
    }
    cache.set(col, m);
    return m;
  }
  function refresh(col) {
    const prev = loading.get(col) || Promise.resolve();
    const p = prev.catch(() => {}).then(() => fetchCol(col));
    loading.set(col, p);
    return p;
  }
  const emit = col => subs.forEach(s => s.col === col && s.run());
  const docSnap = (id, data) => ({ id, exists: data !== undefined, data: () => (data === undefined ? undefined : { ...data }), metadata: { fromCache: false } });
  function subscribe(col, make, cb, fail) {
    let last = null;
    const s = { col, run: () => { const m = cache.get(col); if (!m) return; const snap = make(m); const sig = JSON.stringify(snap.raw); if (sig !== last) { last = sig; cb(snap); } } };
    subs.add(s);
    refresh(col).then(s.run, e => fail && fail(e));
    return () => subs.delete(s);
  }
  function query(col, o = {}) {
    const make = m => {
      let list = [...m].map(([id, d]) => [id, d]);
      (o.where || []).forEach(([f, , v]) => (list = list.filter(([, d]) => d[f] === v)));
      if (o.order) { const [f, dir] = o.order, k = dir === "desc" ? -1 : 1; list.sort((a, b) => k * String(a[1][f] ?? "").localeCompare(String(b[1][f] ?? ""))); }
      if (o.limit) list = list.slice(0, o.limit);
      return { raw: list, docs: list.map(([id, d]) => docSnap(id, d)), metadata: { fromCache: false } };
    };
    return {
      limit: n => query(col, { ...o, limit: n }),
      orderBy: (f, dir) => query(col, { ...o, order: [f, dir] }),
      where: (f, op, v) => query(col, { ...o, where: [...(o.where || []), [f, op, v]] }),
      get: async () => make(await refresh(col)),
      onSnapshot: (cb, fail) => subscribe(col, make, cb, fail)
    };
  }
  async function put(col, id, data) {
    ok(await sb.from(TABLE).upsert({ owner: uid, col, id, data, updated_at: new Date().toISOString() }));
    cache.get(col)?.set(id, data); emit(col);
  }
  function docRef(col, id) {
    return {
      id,
      set: d => put(col, id, JSON.parse(JSON.stringify(d))),
      update: async patch => {
        const row = ok(await sb.from(TABLE).select("data").eq("col", col).eq("id", id).maybeSingle());
        if (!row) throw err({ message: "không còn bản ghi" });
        await put(col, id, { ...row.data, ...patch });
      },
      delete: async () => { ok(await sb.from(TABLE).delete().eq("col", col).eq("id", id)); cache.get(col)?.delete(id); emit(col); },
      get: async () => docSnap(id, (await refresh(col)).get(id)),
      onSnapshot: (cb, fail) => subscribe(col, m => ({ raw: m.get(id) ?? null, ...docSnap(id, m.get(id)) }), cb, fail)
    };
  }
  const db = {
    collection: col => ({ ...query(col), doc: id => docRef(col, id || newId()), add: async d => { const r = docRef(col, newId()); await r.set(d); return r; } }),
    // ghi nhiều bản ghi một lượt (nhập Excel)
    bulk: async (col, sets, dels = []) => {
      for (let i = 0; i < sets.length; i += 200) ok(await sb.from(TABLE).upsert(sets.slice(i, i + 200).map(r => ({ owner: uid, col, id: r.id, data: r.data, updated_at: new Date().toISOString() }))));
      for (let i = 0; i < dels.length; i += 100) ok(await sb.from(TABLE).delete().eq("col", col).in("id", dels.slice(i, i + 100)));
      await refresh(col); emit(col);
    },
    doc: path => { const i = path.lastIndexOf("/"); return docRef(path.slice(0, i), path.slice(i + 1)); }
  };
  const resync = () => new Set([...subs].map(s => s.col)).forEach(c => refresh(c).then(() => emit(c), () => {}));

  /* ---------- ảnh ---------- */
  const key = p => uid + "/" + p.replace(/^\//, "");
  const urls = new Map();    // đường dẫn -> {url, t}
  let pending = new Set(), timer;
  const GONE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#e6ebf8"/><text x="60" y="56" font-family="sans-serif" font-size="13" text-anchor="middle" fill="#28468f">Ảnh đã dọn</text><text x="60" y="76" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#5d6780">xem bản sao lưu</text></svg>');
  async function signPending() {
    const want = [...pending]; pending = new Set();
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(want.map(key), 3600);
    if (error) return;
    data.forEach((r, i) => urls.set(want[i], { url: r.signedUrl || GONE, t: Date.now() }));
    paint();
  }
  function paint() {
    document.querySelectorAll("img[data-p]").forEach(im => {
      const p = im.dataset.p; if (!p) return;
      const c = urls.get(p);
      if (c && Date.now() - c.t < 3000e3) { if (im.getAttribute("src") !== c.url) im.src = c.url; }
      else { pending.add(p); clearTimeout(timer); timer = setTimeout(signPending, 30); }
    });
  }
  const upload = async (p, blob) => ok(await sb.storage.from(BUCKET).upload(key(p), blob, { upsert: true, contentType: blob.type || "image/jpeg" }));
  const assets = { upload: async blob => { const id = newId() + ".jpg"; await upload("/_blob/" + id, blob); return { id, url: "/_blob/" + id }; } };

  /* ---------- tải file ---------- */
  function saveBlob(name, blob) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const downloads = { save: async ({ filename, data }) => saveBlob(filename, data instanceof Blob ? data : new Blob([data])) };

  /* ---------- tài liệu quy trình (nằm trong kho riêng, chỉ tài khoản này xem được) ---------- */
  const files = {
    put: upload,
    url: async (p, downloadName) => ok(await sb.storage.from(BUCKET).createSignedUrl(key(p), 3600, downloadName ? { download: downloadName } : undefined)).signedUrl,
    remove: async p => { ok(await sb.storage.from(BUCKET).remove([key(p)])); }
  };

  window.claude = { use: n => readyP.then(() => ({ db, assets, downloads, files })[n] || null) };

  /* ---------- nạp dữ liệu cũ / sao lưu ---------- */
  async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const x = items[i++]; for (let t = 0; ; t++) { try { await fn(x); break; } catch (e) { if (t >= 3) throw e; await new Promise(r => setTimeout(r, 1000 * (t + 1))); } } } })); }
  async function importZip(file, say) {
    const zip = await JSZip.loadAsync(file);
    const entry = zip.file("data.json"); if (!entry) throw new Error("File này không phải gói dữ liệu (thiếu data.json).");
    const rows = JSON.parse(await entry.async("string"));
    const have = new Set();
    for (let from = 0; ; from += 1000) { const r = ok(await sb.from(TABLE).select("col,id").order("col").order("id").range(from, from + 999)); r.forEach(x => have.add(x.col + "/" + x.id)); if (r.length < 1000) break; }
    const pics = Object.values(zip.files).filter(f => !f.dir && /^(img|_blob)\/[\w.\-]+$/.test(f.name));
    let n = 0;
    await pool(pics, 4, async f => { await upload(f.name, new Blob([await f.async("arraybuffer")], { type: "image/jpeg" })); say(`Đang tải ảnh ${++n}/${pics.length}. Giữ trang mở.`); });
    // bản ghi đã có thì giữ nguyên để không đè lên chỉnh sửa mới
    const todo = rows.filter(r => !have.has(r.col + "/" + r.id));
    for (let i = 0; i < todo.length; i += 200) { ok(await sb.from(TABLE).upsert(todo.slice(i, i + 200).map(r => ({ owner: uid, col: r.col, id: r.id, data: r.data })))); say(`Đang nạp dữ liệu ${Math.min(i + 200, todo.length)}/${todo.length}…`); }
    say(`Xong: ${todo.length} bản ghi mới, ${pics.length} ảnh.`);
    setTimeout(() => location.reload(), 1500);
  }
  const QUOTA = 1024 * 1024 * 1024, WARN = 0.8;
  const mb = n => (n / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " MB";
  async function allRows() {
    const rows = [];
    for (let from = 0; ; from += 1000) { const r = ok(await sb.from(TABLE).select("col,id,data").order("col").order("id").range(from, from + 999)); rows.push(...r); if (r.length < 1000) return rows; }
  }
  // đường dẫn ảnh -> số byte đang nằm trên kho
  async function fileSizes() {
    const m = new Map();
    for (const dir of ["img", "_blob", "docs"]) for (let offset = 0; ; offset += 1000) {
      const list = ok(await sb.storage.from(BUCKET).list(uid + "/" + dir, { limit: 1000, offset }));
      list.forEach(f => f.metadata && m.set((dir === "_blob" ? "/_blob/" : dir + "/") + f.name, f.metadata.size || 0));
      if (list.length < 1000) break;
    }
    return m;
  }
  // scope: "" = toàn bộ, "2026" = năm, "2026-12" = tháng
  const dayOf = r => r.col.startsWith("logs/") ? r.col.slice(5, 12) : r.col === "finals" || r.col === "samples" ? String(r.data.date || "") : null;
  const inScope = (r, scope) => { const d = dayOf(r); return !scope || d === null || d.startsWith(scope); };
  const photosOf = rows => [...new Set(rows.flatMap(r => r.data.photos || []))];
  const label = s => !s ? "Toàn bộ" : s.length === 4 ? "Năm " + s : "Tháng " + s.slice(5) + "/" + s.slice(0, 4);

  async function backup(say, scope) {
    const rows = (await allRows()).filter(r => inScope(r, scope));
    const zip = new JSZip(); zip.file("data.json", JSON.stringify(rows));
    const have = await fileSizes(), all = photosOf(rows), pics = all.filter(p => have.has(p));
    let n = 0;
    await pool(pics, 4, async p => { zip.file(p.replace(/^\//, ""), ok(await sb.storage.from(BUCKET).download(key(p)))); say(`Đang gom ảnh ${++n}/${pics.length}…`); });
    const d = new Date(), stamp = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
    saveBlob(`sao-luu-QA-${scope || "toan-bo"}-luu-${stamp}.zip`, await zip.generateAsync({ type: "blob" }));
    const gone = all.length - pics.length;
    say(`Đã tạo file sao lưu (${label(scope).toLowerCase()}): ${rows.length} bản ghi, ${pics.length} ảnh${gone ? `. ${gone} ảnh đã dọn trước đó nên không có trong file` : ""}. Hãy cất file vào OneDrive.`);
    return pics;
  }

  // chỉ xóa file ảnh; chữ và liên kết ảnh giữ nguyên, nạp lại file sao lưu là ảnh hiện lại
  async function cleanPhotos(pics, scope) {
    const keep = new Set(photosOf((await allRows()).filter(r => (r.col.startsWith("logs/") || r.col === "samples") && !inScope(r, scope))));
    const del = pics.filter(p => !keep.has(p));
    for (let i = 0; i < del.length; i += 100) ok(await sb.storage.from(BUCKET).remove(del.slice(i, i + 100).map(key)));
    del.forEach(p => urls.set(p, { url: GONE, t: Date.now() })); paint();
    return del.length;
  }

  async function usage() {
    const sizes = await fileSizes();
    let used = 0; sizes.forEach(v => (used += v));
    return { sizes, used };
  }

  /* ---------- màn hình đăng nhập và nút tài khoản ---------- */
  function gate(html) { let g = $("#gate"); if (!g) { g = document.createElement("div"); g.id = "gate"; document.body.append(g); } g.innerHTML = `<form class="card">${html}</form>`; return g.firstElementChild; }
  function login() {
    const f = gate(`<h2>Sổ tay QA may mặc</h2><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Mật khẩu<input name="pass" type="password" autocomplete="current-password" required></label><p id="msg" role="alert"></p><button class="btn pri">Đăng nhập</button>`);
    f.onsubmit = async e => {
      e.preventDefault(); $("#msg").textContent = "Đang đăng nhập…";
      const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.pass.value });
      if (error) { const m = error.message || "";
        $("#msg").textContent = (/invalid login credentials/i.test(m) ? "Sai email hoặc mật khẩu." : /api key/i.test(m) ? "Khóa trong config.js chưa đúng." : /not confirmed/i.test(m) ? "Tài khoản chưa được xác nhận email." : "Chưa đăng nhập được.") + " (Supabase: " + m + ")"; return; }
      enter(data.session);
    };
  }
  function menu() {
    const b = document.createElement("button"); b.id = "acct"; b.type = "button"; b.className = "btn"; b.textContent = "⚙";
    b.setAttribute("aria-label", "Dữ liệu và tài khoản"); document.querySelector(".wrap h1").after(b);
    b.onclick = () => {
      const d = document.createElement("dialog"); d.id = "acctDlg";
      d.innerHTML = `<h2>Dữ liệu và tài khoản</h2>
        <div class="use"><span id="useTxt">Đang tính dung lượng ảnh…</span><meter id="useBar" min="0" max="1" low="0.6" high="0.8" optimum="0" value="0"></meter></div>
        <label class="scope">Chọn phạm vi<select></select></label>
        <button type="button" class="btn" data-a="bk">Sao lưu (tải file .zip)</button>
        <button type="button" class="btn" data-a="clean" disabled>Dọn ảnh đã sao lưu</button>
        <small id="cleanHint"></small>
        <label class="btn">Nạp gói dữ liệu / khôi phục (.zip)<input type="file" accept=".zip" hidden></label>
        <button type="button" class="btn" data-a="out">Đăng xuất</button>
        <p role="status"></p><button type="button" class="btn pri" data-a="x">Đóng</button>`;
      document.body.append(d); d.showModal();
      const say = m => (d.querySelector("p").textContent = m);
      const sel = d.querySelector("select"), cleanBtn = d.querySelector('[data-a="clean"]'), hint = d.querySelector("#cleanHint");
      let saved = null, busy = false;   // saved = {scope, pics} sau khi sao lưu thành công
      const thisMonth = () => { const n = new Date(); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0"); };
      // chỉ dọn kỳ đã qua hẳn
      const past = s => !!s && s < thisMonth().slice(0, s.length);
      function state() {
        const s = sel.value, ready = saved && saved.scope === s && past(s) && saved.pics.length;
        cleanBtn.disabled = busy || !ready;
        d.querySelector('[data-a="bk"]').disabled = busy;
        hint.textContent = !past(s) ? "Chỉ dọn được ảnh của tháng hoặc năm đã qua." : ready ? "" : "Sao lưu phạm vi này trước, sau đó mới dọn được ảnh.";
      }
      async function refreshInfo() {
        const [rows, u] = [await allRows(), await usage()];
        d.querySelector("#useTxt").textContent = `Đã dùng (ảnh và tài liệu) ${mb(u.used)} trên 1 GB (${Math.round(u.used / QUOTA * 100)}%)` + (u.used >= QUOTA * WARN ? ". Sắp đầy, nên sao lưu rồi dọn ảnh cũ." : "");
        d.querySelector("#useBar").value = u.used / QUOTA;
        const months = [...new Set(rows.map(dayOf).filter(x => x && x.length >= 7).map(x => x.slice(0, 7)))].sort().reverse();
        const years = [...new Set(months.map(m => m.slice(0, 4)))];
        const info = s => { const p = photosOf(rows.filter(r => (r.col.startsWith("logs/") || r.col === "samples") && inScope(r, s))).filter(x => u.sizes.has(x)); return `${label(s)} · ${p.length} ảnh · ${mb(p.reduce((t, x) => t + u.sizes.get(x), 0))}`; };
        const cur = sel.value || thisMonth();
        sel.replaceChildren(...["", ...years, ...months].map(s => new Option(info(s), s)));
        sel.value = [...sel.options].some(o => o.value === cur) ? cur : "";
        state();
      }
      const run = async f => {
        busy = true; state();
        try { await f(); } catch (e) { say("Chưa xong: " + e.message + " Bạn có thể bấm làm lại."); }
        busy = false; state();
      };
      sel.onchange = () => { say(""); state(); };
      d.querySelector("input").onchange = e => { const file = e.target.files[0]; if (file) run(() => importZip(file, say)); e.target.value = ""; };
      d.onclick = async e => {
        const a = e.target.dataset.a; e.stopPropagation();
        if (a === "x") d.close();
        else if (a === "out") { await sb.auth.signOut(); location.reload(); }
        else if (a === "bk") run(async () => { const s = sel.value; saved = null; saved = { scope: s, pics: await backup(say, s) }; });
        else if (a === "clean") {
          const s = sel.value;
          if (!confirm(`Xóa ${saved.pics.length} ảnh của ${label(s).toLowerCase()} khỏi app?\n\nChữ vẫn giữ nguyên. Chỉ bấm OK khi file sao lưu .zip đã tải xong và bạn đã cất vào OneDrive.`)) return;
          run(async () => { const n = await cleanPhotos(saved.pics, s); saved = null; await refreshInfo(); say(`Đã dọn ${n} ảnh. Muốn xem lại trên app thì nạp file sao lưu.`); });
        }
      };
      d.onclose = () => d.remove();
      sel.append(new Option("Đang tải…", ""));
      run(refreshInfo);
    };
  }
  let started = false;
  function enter(session) {
    if (started) return; started = true; uid = session.user.id; $("#gate")?.remove(); menu();
    new MutationObserver(paint).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-p"] });
    sb.channel("qa").on("postgres_changes", { event: "*", schema: "public", table: TABLE }, () => { clearTimeout(enter.t); enter.t = setTimeout(resync, 600); }).subscribe();
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && resync());
    window.addEventListener("online", resync);
    ready();
    usage().then(u => {
      if (u.used < QUOTA * WARN) return;
      const t = $("#toast"); if (!t) return;
      t.textContent = `Kho đã dùng ${Math.round(u.used / QUOTA * 100)}%. Bấm ⚙ để sao lưu và dọn ảnh cũ.`; t.hidden = false; setTimeout(() => (t.hidden = true), 8000);
    }, () => {});
  }
  async function start() {
    const c = window.QA_CONFIG || {};
    if (!c.url || !c.key) return gate(`<h2>Chưa cấu hình</h2><p>Mở file <b>config.js</b> trên GitHub, dán địa chỉ và khóa publishable của Supabase rồi tải lại trang.</p>`);
    if (!window.supabase) return gate(`<h2>Không tải được thư viện</h2><p>Kiểm tra mạng rồi tải lại trang.</p>`);
    sb = window.supabase.createClient(c.url.trim(), c.key.trim());
    const { data } = await sb.auth.getSession();
    data.session ? enter(data.session) : login();
  }
  addEventListener("DOMContentLoaded", start);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
