/* MotionPro Mini App — без сборщиков и фреймворков.
   Маршруты: #/  #/tpl/<id>  #/order/<id>  #/wallet  #/orders  #/o/<id>  #/admin… (admin.js) */
(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const initData = (tg && tg.initData) || "";
  const $ = (s, el = document) => el.querySelector(s);
  const view = $("#view");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const haptic = (t = "light") => tg?.HapticFeedback?.impactOccurred?.(t);
  const notify = (t = "success") => tg?.HapticFeedback?.notificationOccurred?.(t);
  const S = { cat: null, me: null, draft: null, wallet: null, returnTo: null };

  if (tg) {
    tg.ready(); tg.expand();
    // на телефоне — всегда на весь экран (Bot API 8.0+); отступ сверху — --safe-t в app.css
    try { if (/^(android|ios)$/.test(tg.platform) && tg.isVersionAtLeast?.("8.0") && !tg.isFullscreen) tg.requestFullscreen(); } catch (e) {}
    try { tg.setHeaderColor("#0a0a0f"); tg.setBackgroundColor("#0a0a0f"); tg.disableVerticalSwipes?.(); } catch (e) {}
    tg.BackButton.onClick(() => history.length > 1 ? history.back() : go("#/"));
  }

  // ---------------- API ----------------
  // Приложение может жить на постоянном адресе (GitHub Pages), а сервер — на временном туннеле: API — его адрес.
  let API = "";
  const abs = (u) => (u && u.startsWith("/") ? API + u : u);
  async function resolveApi() {
    if (!/github\.io$/.test(location.hostname)) return "";
    const gh = window.MP_GH || {}, t = Date.now();
    const j = async (url, h) => { const r = await fetch(url, { cache: "no-store", headers: h || {} }); if (!r.ok) throw new Error(r.status); return r.json(); };
    let d = null;
    try { d = await j(`https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/urls.json?ref=main&t=${t}`, { Accept: "application/vnd.github.raw+json" }); } catch (e) {}
    if (!d || !d.motionpro) try { d = await j(`../urls.json?t=${t}`); } catch (e) {}
    return ((d && d.motionpro) || "").replace(/\/+$/, "");
  }
  async function api(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { "X-Init-Data": initData, ...(opts.body && !(opts.body instanceof Blob) && !(opts.body instanceof File) ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `Ошибка ${r.status}`); e.status = r.status; e.data = j; throw e; }
    return j;
  }
  function upload(file, onProgress, url = "/api/upload") {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open("POST", API + url);
      x.setRequestHeader("X-Init-Data", initData);
      x.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      x.onload = () => { try { const j = JSON.parse(x.responseText); x.status === 200 ? res(j) : rej(new Error(j.error || x.status)); } catch (e) { rej(e); } };
      x.onerror = () => rej(new Error("сеть недоступна"));
      x.send(file);
    });
  }
  const toast = (t) => { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2800); };
  const go = (h) => { location.hash = h; };

  // ---------------- общие куски ----------------
  const E = () => S.cat.economy;
  const tpl = (id) => id === "custom" ? S.cat.custom : S.cat.templates.find((t) => t.id === id);
  const rub = (n) => Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ") + " ₽";
  const media = (f) => `${API}/media/previews/${f}`;
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11) ? a : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? b : c;
  const durLabel = (sec) => sec < 60 ? `${sec} сек` : `${Math.floor(sec / 60)} мин${sec % 60 ? " " + (sec % 60) + " сек" : ""}`;
  const tokensFor = (sec) => Math.max(1, Math.ceil(sec / E().seconds));
  const priceTag = () => `1&#8239;${MT} = ${E().seconds} сек`;
  const balance = () => (S.wallet ? S.wallet.balance : S.me ? S.me.balance : 0) || 0;
  const MT = `<svg class="mt" viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3l3 6 3-6M12 21 9 9M12 21l3-12"/></svg>`;

  function cta(text, fn, disabled = false, alt) {
    const box = $("#cta"), b = $("#ctaBtn");
    if (!text) return box.classList.add("hidden");
    box.classList.remove("hidden"); b.textContent = text; b.disabled = disabled; b.classList.toggle("alt", !!alt);
    b.onclick = () => { haptic("medium"); fn(); };
  }
  function chrome(tab, back) {
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    view.classList.toggle("admin-view", tab === "admin");
    document.body.classList.toggle("no-tabs", !!back);
    if (tg) back ? tg.BackButton.show() : tg.BackButton.hide();
    cta(null);
    window.scrollTo(0, 0);
  }
  function mount(html) {
    view.classList.remove("view-enter"); view.innerHTML = html; void view.offsetWidth; view.classList.add("view-enter");
    lazyVideos();
  }
  let io;
  function lazyVideos() {
    io?.disconnect();
    io = new IntersectionObserver((es) => es.forEach((e) => { const v = e.target; if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }), { threshold: 0.35 });
    view.querySelectorAll("video[data-auto]").forEach((v) => io.observe(v));
  }
  function setBalance(b) {
    if (S.me) S.me.balance = b;
    if (S.wallet) S.wallet.balance = b;
    const el = $("#tabBal"); if (el) { el.textContent = b; el.nextSibling.textContent = " " + plural(b, "токен", "токена", "токенов"); }
    document.querySelectorAll("[data-bal]").forEach((x) => x.textContent = b);
  }
  async function refreshMe() {
    if (!initData) return;
    try {
      S.me = await api("/api/me");
      setBalance(S.me.balance);
      $("#ordersDot").classList.toggle("hidden", !S.me.orders.some((o) => o.can_review));
      if (S.me.is_admin) { document.body.classList.add("is-admin"); $("#adminTab").classList.remove("hidden"); }
    } catch (e) {}
  }
  function sheet(html, onMount) {
    const m = $("#modal");
    m.innerHTML = `<div class="sheet">${html}</div>`;
    m.classList.remove("hidden");
    m.onclick = (e) => { if (e.target === m) m.classList.add("hidden"); };
    onMount && onMount(m);
    return () => m.classList.add("hidden");
  }

  // ---------------- главная: «Сделать видео» ----------------
  const KIND_INFO = {
    clip: { icon: "🎵", title: "Клип под музыку", sub: "Для TikTok и Reels", text: "Анимация под ваш трек: каждая строчка — своя сцена, всё точно в такт.", need: "Трек + описание стиля" },
    story: { icon: "🎬", title: "Авторское видео", sub: "Сторителлинг", text: "Короткая история по вашей идее. Например: «Что если вода во всём мире пропадёт?»", need: "Идея + стиль" },
    edit: { icon: "✂️", title: "Монтаж ролика", sub: "YouTube · TikTok · Instagram", text: "Качественный монтаж ваших видео по описанию: темп, музыка, субтитры, эффекты.", need: "Ваши видео + описание" },
  };
  const supportLink = () => S.cat.support ? `https://t.me/${S.cat.support}` : null;
  function openSupport() { const u = supportLink(); if (!u) return; haptic(); tg ? tg.openTelegramLink(u) : window.open(u); }
  const supportFoot = () => S.cat.support ? `<button class="support" data-support>💬 Поддержка: @${esc(S.cat.support)}</button>` : "";
  function bindSupport() { view.querySelectorAll("[data-support]").forEach((b) => b.onclick = openSupport); }
  const perTok = (kind) => kind === "edit" ? Math.round(E().seconds / (E().edit_ratio || 1)) : E().seconds;

  function home() {
    chrome("home");
    const u = initData ? (tg.initDataUnsafe?.user?.first_name || "") : "";
    const rv = S.cat.reviews || {};
    mount(`
      <section class="hero hero-s">
        <div class="brand"><div class="logo"><b>▶</b>${esc(S.cat.brand || "MotionPro").toUpperCase()}</div>
          ${initData ? `<a class="balchip" href="#/wallet">${MT}<b data-bal>${balance()}</b></a>` : ""}</div>
        <h1 class="display">Сделать<br><span class="grad">видео</span></h1>
        <p>${u ? esc(u) + ", в" : "В"}ыберите, что нужно — дальше всё по шагам. ${rv.count ? `<a class="rvchip" href="#/reviews">⭐ ${rv.avg} · ${rv.count} ${plural(rv.count, "отзыв", "отзыва", "отзывов")}</a>` : ""}</p>
      </section>
      <div class="kinds">
        ${Object.entries(KIND_INFO).map(([k, x]) => `
          <a class="kind k-${k}" href="#/make/${k}">
            <span class="kic">${x.icon}</span>
            <span class="kbody"><small>${esc(x.sub)}</small><b>${esc(x.title)}</b><span>${esc(x.text)}</span>
              <em>${esc(x.need)} · 1&#8239;${MT} = ${perTok(k)} сек</em></span><i>›</i>
          </a>`).join("")}
      </div>
      <a class="promo" href="#/wallet">
        <span class="gift">🎁</span>
        <span><b>${E().ref_reward}&#8239;${MT} бесплатно</b><small>Пригласи ${E().ref_need} друзей — получи ${E().seconds} сек видео</small></span><i>›</i>
      </a>
      <div class="section-title"><h2 class="display">Как это работает</h2></div>
      <div class="steps">
        <div class="step"><div><b>Выберите тип и стиль</b><span>Клип, история или монтаж. Стиль — свой по описанию или готовый с примерами</span></div></div>
        <div class="step"><div><b>Опишите, что нужно</b><span>Персонажи, что в каждом кадре, тайминги — чем подробнее, тем точнее</span></div></div>
        <div class="step"><div><b>Укажите формат и длительность</b><span>Цена видна сразу: 1&#8239;${MT} = ${E().seconds} сек</span></div></div>
        <div class="step"><div><b>Получите видео</b><span>Ролик придёт в чат и в «Заказы». Правки — бесплатно</span></div></div>
      </div>
      ${supportFoot()}
      ${docLinks()}`);
    bindSupport();
  }

  // примеры стиля
  function styleSheet(id) {
    const t = tpl(id); if (!t || id === "custom") return;
    haptic();
    const close = sheet(`
      <div class="player sheet-player"><video src="${media(t.preview)}" poster="${media(t.poster)}" autoplay loop playsinline controls></video></div>
      <h2 class="display" style="font-size:28px;margin:14px 0 4px">${t.emoji} ${esc(t.title)}</h2>
      <p class="muted" style="margin:0 0 10px">${esc(t.description || t.tagline)}</p>
      <div class="chips">${(t.best_for || []).map((b) => `<span class="chip">${esc(b)}</span>`).join("")}</div>
      <div class="btn-row"><button class="btn" id="sx">Закрыть</button><button class="btn primary" id="sp">Выбрать стиль</button></div>`);
    $("#sx").onclick = close;
    $("#sp").onclick = () => { close(); if (S.draft) { S.draft.template = id; renderMake(); } };
  }

  // ---------------- форма заказа ----------------
  const HINTS = {
    clip: [["👤 Персонажи", "Персонажи: "], ["🎞 Что в каждом кадре", "Кадры: 1) … 2) … 3) …"], ["⏱ Тайминги", "Тайминги: 0:00–0:10 — …; 0:10–0:20 — …"], ["🎵 Кусок трека", "Взять кусок трека: припев 0:45–1:15"]],
    story: [["👤 Персонажи", "Герои: "], ["🌍 Мир и настроение", "Мир и настроение: "], ["🎞 Сюжет по кадрам", "Сюжет: 1) … 2) … 3) …"], ["⏱ Тайминги", "Тайминги: 0:00–0:10 — завязка; …"], ["🎙 Озвучка и музыка", "Озвучка: нужна / не нужна. Музыка: "]],
    edit: [["📱 Площадка и темп", "Для YouTube / TikTok / Instagram, темп: динамичный"], ["✂️ Что оставить", "Оставить: …; вырезать: …"], ["⏱ Тайминги", "Порядок и тайминги: 0:00–0:15 — …"], ["🔤 Субтитры и эффекты", "Субтитры: да, крупные. Эффекты: "], ["🔗 Ссылка на исходники", "Исходники: https://"]],
  };
  const LABEL = { clip: "Опишите стиль анимации", story: "О чём видео?", edit: "Что смонтировать?" };
  const PH = {
    clip: "Например: войлочная аппликация, главный герой — рэпер в красной шапке. На каждой строчке своя сцена: ночная Москва, баня, дождь из купюр…",
    story: "Например: что если вода во всём мире пропадёт? Пустые реки, люди ищут последнюю бутылку воды, финал — первый дождь. Стиль: акварель.",
    edit: "Например: смонтировать влог из 5 видео для TikTok: динамично, под трендовый бит, крупные субтитры, вырезать паузы.",
  };
  const IDEAS = ["Что если вода во всём мире пропадёт?", "День из жизни кота-космонавта", "Как появился первый город", "Что если люди перестанут спать?", "История одной монеты"];

  function make(kind) {
    if (!KIND_INFO[kind]) return go("#/");
    if (!S.draft || S.draft.kind !== kind) S.draft = { kind, template: "custom", format: "9:16", files: [], prompt: "", duration: 30 };
    renderMake();
  }
  function renderMake() {
    const d = S.draft, kind = d.kind, x = KIND_INFO[kind];
    chrome("home", true);
    const t = tpl(d.template) || S.cat.custom;
    const fmts = kind === "edit" || d.template === "custom" ? Object.keys(S.cat.formats) : t.formats;
    if (!fmts.includes(d.format)) d.format = fmts.includes("9:16") ? "9:16" : fmts[0];
    const durs = (E().durations_by_kind || {})[kind] || E().durations;
    if (!durs.some((z) => z.seconds === d.duration)) d.duration = durs[0].seconds;
    const fmtIcon = { "9:16": [12, 20], "1:1": [17, 17], "16:9": [22, 13] };
    const styleCards = kind === "edit" ? "" : `
        <div class="field"><label><span class="num">1</span>Стиль анимации <small>нажмите ▶, чтобы посмотреть пример</small></label>
          <div class="styles">
            <button class="style ${d.template === "custom" ? "on" : ""}" data-style="custom"><span class="sthumb own">✍️</span><b>Свой стиль</b><small>по описанию</small></button>
            ${S.cat.templates.map((s) => `<button class="style ${d.template === s.id ? "on" : ""}" data-style="${s.id}">
              <span class="sthumb"><img src="${media(s.poster)}" alt="" loading="lazy"><i data-ex="${s.id}">▶</i></span><b>${esc(s.title)}</b><small>${esc(s.formats.join(" · "))}</small></button>`).join("")}
          </div></div>`;
    const n0 = kind === "edit" ? 0 : 1;
    const fileField = kind === "edit"
      ? { label: "Ваши видео", accept: "video/*,.mp4,.mov,.mkv,audio/*,image/*", hint: "До 20 МБ каждое. Большие файлы — ссылкой на Яндекс Диск или Google Drive в описании." }
      : kind === "story" ? { label: "Референсы", accept: "image/*,audio/*,video/*", hint: "Необязательно: фото, эскизы, музыка для фона." }
      : { label: "Трек и фото", accept: "audio/*,video/*,image/*,.txt,.mp3,.m4a,.wav,.ogg,.mp4,.mov", hint: "Песня, голосовое или видео со звуком + фото-референсы. Не загружается — пришлите трек боту в чат после заказа." };
    mount(`
      <section class="form">
        <div class="kicker" style="margin-top:18px">${x.icon} ${esc(x.sub)}</div>
        <h2 class="display">${esc(x.title)}</h2>
        <p class="muted" style="margin:0 0 6px">${esc(x.text)}</p>
        ${styleCards}
        <div class="field"><label><span class="num">${n0 + 1}</span>${LABEL[kind]} <small class="req">обязательно</small></label>
          ${kind === "story" ? `<div class="chips scroll" style="margin:-2px 0 10px">${IDEAS.map((i) => `<button class="chip" data-idea="${esc(i)}">${esc(i)}</button>`).join("")}</div>` : ""}
          <textarea id="prompt" placeholder="${esc(PH[kind])}">${esc(d.prompt)}</textarea>
          <div class="hintchips">${HINTS[kind].map(([a, b]) => `<button class="hchip" data-hint="${esc(b)}">+ ${esc(a)}</button>`).join("")}</div>
          <div class="hint" id="phint"></div></div>
        <div class="field"><label><span class="num">${n0 + 2}</span>Формат</label>
          <div class="seg">${fmts.map((f) => `<button data-fmt="${f}" class="${f === d.format ? "on" : ""}"><i style="width:${fmtIcon[f][0]}px;height:${fmtIcon[f][1]}px"></i>${f}<small>${esc((S.cat.formats[f] || "").split("·")[1] || "")}</small></button>`).join("")}</div></div>
        <div class="field"><label><span class="num">${n0 + 3}</span>Длительность <small>1&#8239;${MT} = ${perTok(kind)} сек</small></label>
          <div class="durs">${durs.map((z) => `<button data-dur="${z.seconds}" class="${z.seconds === d.duration ? "on" : ""}"><b>${esc(z.label)}</b><span>${z.tokens}&#8239;${MT}</span></button>`).join("")}</div></div>
        <div class="field"><label><span class="num">${n0 + 4}</span>${fileField.label} <small>${kind === "clip" ? "трек желателен" : "необязательно"}</small></label>
          <label class="drop wide"><input type="file" id="file" accept="${fileField.accept}" multiple>
            <span class="ic"><svg viewBox="0 0 24 24"><path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
            <span><b>Добавить файлы</b><span>${esc(fileField.hint)}</span></span></label>
          <div class="files" id="files"></div></div>
        <div class="total"><div><span class="muted">Стоимость</span><small id="balLine"></small></div><b id="cost"></b></div>
        ${supportFoot()}
      </section>`);
    bindSupport();
    view.querySelectorAll("[data-style]").forEach((b) => b.onclick = (e) => {
      if (e.target.dataset.ex) return styleSheet(e.target.dataset.ex);
      d.template = b.dataset.style; haptic(); renderMake();
    });
    view.querySelectorAll("[data-fmt]").forEach((b) => b.onclick = () => { d.format = b.dataset.fmt; view.querySelectorAll("[data-fmt]").forEach((y) => y.classList.toggle("on", y === b)); haptic(); });
    view.querySelectorAll("[data-dur]").forEach((b) => b.onclick = () => { d.duration = +b.dataset.dur; view.querySelectorAll("[data-dur]").forEach((y) => y.classList.toggle("on", y === b)); haptic(); validate(); });
    const ta = $("#prompt");
    const addLine = (line) => { ta.value = (ta.value.trim() ? ta.value.trim() + "\n" : "") + line; d.prompt = ta.value; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); validate(); haptic(); };
    view.querySelectorAll("[data-hint]").forEach((b) => b.onclick = () => addLine(b.dataset.hint));
    view.querySelectorAll("[data-idea]").forEach((b) => b.onclick = () => addLine(b.dataset.idea));
    ta.oninput = () => { d.prompt = ta.value; validate(); };
    $("#file").onchange = (e) => { [...e.target.files].forEach(addFile); e.target.value = ""; };
    renderFiles();
    function validate() {
      const need = (durs.find((z) => z.seconds === d.duration) || durs[0]).tokens, bal = balance();
      $("#cost").innerHTML = `${need}&#8239;${MT}`;
      $("#balLine").textContent = initData ? `на балансе ${bal} 💎` : "";
      const left = 15 - d.prompt.trim().length;
      $("#phint").textContent = left > 0 ? `Опишите подробнее — ещё хотя бы ${left} ${plural(left, "символ", "символа", "символов")}` : "Отлично! Чем подробнее, тем точнее попадём.";
      $("#phint").classList.toggle("ok", left <= 0);
      const busy = d.files.some((f) => !f.id && !f.err);
      if (busy) return cta("Загружаю файл…", () => {}, true);
      if (left > 0) return cta(LABEL[kind] + " ↑", () => { ta.focus(); toast("Сначала опишите видео"); }, false, true);
      if (initData && bal < need) return cta(`Пополнить: не хватает ${need - bal} 💎`, () => { S.returnTo = `#/make/${kind}`; go(`#/wallet?need=${need - bal}`); }, false, true);
      cta(`Отправить · списать ${need} 💎`, submit);
    }
    function addFile(file) {
      if (file.size > 20 * 1048576) return toast("Файл больше 20 МБ — сожмите или дайте ссылку в описании");
      if (!initData) return toast("Откройте приложение через бота в Telegram");
      const f = { name: file.name, size: file.size, p: 0, thumb: file.type.startsWith("image") ? URL.createObjectURL(file) : null };
      d.files.push(f); renderFiles(); validate();
      upload(file, (p) => { f.p = p; renderFiles(); })
        .then((j) => { f.id = j.upload_id; f.p = 1; renderFiles(); validate(); haptic(); })
        .catch((e) => { f.err = e.message; renderFiles(); validate(); toast("Не загрузилось: " + e.message + ". Можно прислать файл боту в чат после заказа."); });
    }
    function renderFiles() {
      $("#files").innerHTML = d.files.map((f, i) => `<div class="file">${f.thumb ? `<img class="thumb" src="${f.thumb}" alt="">` : ""}<span>${f.err ? "⚠️" : f.id ? "✅" : "⏳"}</span>
        <div class="name">${esc(f.name)} <span class="muted">· ${(f.size / 1048576).toFixed(1)} МБ</span>${!f.id && !f.err ? `<div class="bar"><i style="width:${Math.round(f.p * 100)}%"></i></div>` : ""}</div>
        <button data-rm="${i}">×</button></div>`).join("");
      $("#files").querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => { d.files.splice(+b.dataset.rm, 1); renderFiles(); validate(); });
    }
    async function submit() {
      if (!initData) return toast("Откройте приложение через бота в Telegram");
      $("#ctaBtn").disabled = true; $("#ctaBtn").textContent = "Отправляю…";
      try {
        const r = await api("/api/order", { method: "POST", body: JSON.stringify({ kind, template: d.template, format: d.format, duration: d.duration, prompt: d.prompt, uploads: d.files.filter((f) => f.id).map((f) => f.id) }) });
        S.draft = null; setBalance(r.balance); notify();
        success(r);
      } catch (e) {
        if (e.status === 402) { setBalance(e.data.have); toast(e.message); }
        else toast(e.message);
        validate();
      }
    }
    validate();
  }

  // ---------------- отзывы ----------------
  async function reviewsView() {
    chrome("reviews");
    mount(`<div class="kicker" style="margin-top:22px">Что говорят клиенты</div><h2 class="display">Отзывы</h2><div class="skeleton" style="height:120px;margin-top:14px"></div>`);
    let r; try { r = await api("/api/reviews"); } catch (e) { return mount(`<div class="empty"><div class="display">Упс</div>${esc(e.message)}</div>`); }
    const st = r.stats || {};
    const stars = (n) => `<span class="stars">${"★".repeat(n)}<s>${"★".repeat(5 - n)}</s></span>`;
    mount(`<div class="kicker" style="margin-top:22px">Что говорят клиенты</div><h2 class="display">Отзывы</h2>
      ${st.count ? `<div class="rvsum"><b>${st.avg}</b>${stars(Math.round(st.avg))}<span class="muted">${st.count} ${plural(st.count, "отзыв", "отзыва", "отзывов")}</span></div>` : ""}
      ${r.items.length ? `<div class="rvlist">${r.items.map((x) => `<div class="rv">
          <div class="rvh"><b>${esc(x.name)}</b>${stars(x.rating)}</div>
          ${x.text ? `<p>${esc(x.text)}</p>` : ""}
          <small class="muted">${esc(x.kind)}${x.style ? " · " + esc(x.emoji + " " + x.style) : ""} · ${new Date(x.created * 1000).toLocaleDateString("ru-RU")}</small></div>`).join("")}</div>`
        : `<div class="empty" style="padding-top:30px">Отзывов пока нет — станьте первым! Оставить отзыв можно в «Заказах» после готового видео.</div>`}
      <div class="btn-row" style="grid-template-columns:1fr"><a class="btn primary" href="#/">🎬 Сделать видео</a></div>
      ${supportFoot()}`);
    bindSupport();
  }
  function rateSheet(oid, after) {
    let rating = 5;
    const close = sheet(`<h2 class="display" style="font-size:28px">Оцените видео</h2>
      <div class="rate">${[1, 2, 3, 4, 5].map((n) => `<button data-r="${n}" class="on">★</button>`).join("")}</div>
      <textarea id="rvt" placeholder="Пара слов: что понравилось, что улучшить (необязательно)"></textarea>
      <div class="btn-row"><button class="btn" id="rc">Позже</button><button class="btn primary" id="rs">Отправить отзыв</button></div>`);
    const paint = () => document.querySelectorAll("[data-r]").forEach((b) => b.classList.toggle("on", +b.dataset.r <= rating));
    document.querySelectorAll("[data-r]").forEach((b) => b.onclick = () => { rating = +b.dataset.r; paint(); haptic(); });
    $("#rc").onclick = close;
    $("#rs").onclick = async () => {
      try { const r = await api(`/api/order/${oid}/review`, { method: "POST", body: JSON.stringify({ rating, text: $("#rvt").value }) });
        close(); notify(); toast(r.status === "pub" ? "Спасибо! Отзыв опубликован ⭐" : "Спасибо за отзыв! 🙏"); after && after(); } catch (e) { toast(e.message); }
    };
  }

  function success(r) {
    chrome("orders", false);
    mount(`<section class="success">
      <div class="check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h2 class="display">Заявка #${r.id} принята</h2>
      <p class="muted">Списано ${r.order.tokens}&#8239;${MT} · на балансе ${r.balance}&#8239;${MT}. Готовое видео придёт в чат с ботом и появится в «Заказах».</p>
      <div class="btn-row"><a class="btn" href="#/orders">Мои заказы</a><a class="btn ghost" href="#/">На главную</a></div>
    </section>`);
  }

  // ---------------- токены ----------------
  async function wallet(q) {
    chrome("wallet");
    if (!initData) return mount(`<div class="empty"><div class="display">Токены</div>Откройте приложение через бота в Telegram.</div>`);
    if (!S.wallet) mount(`<div class="skeleton" style="height:160px;margin-top:24px"></div><div class="skeleton" style="height:300px;margin-top:14px"></div>`);
    try { S.wallet = await api("/api/wallet"); } catch (e) { return mount(`<div class="empty"><div class="display">Упс</div>${esc(e.message)}</div>`); }
    const w = S.wallet, need = +(new URLSearchParams(q || "").get("need") || 0);
    setBalance(w.balance);
    const r = w.ref, sec = E().seconds;
    const dots = Array.from({ length: r.need }, (_, i) => `<i class="${i < r.progress || r.done ? "on" : ""}"></i>`).join("");
    const hit = w.packs.find((p) => p.hit);
    mount(`
      <section class="wallet">
        <div class="kicker" style="margin-top:22px">MotionTokens</div>
        <div class="balcard">
          <div class="bc-top"><span>Баланс</span><span class="muted">1&#8239;${MT} = ${sec} сек видео</span></div>
          <div class="bc-num">${MT}<b data-bal>${w.balance}</b></div>
          <div class="muted">≈ ${w.balance ? durLabel(w.balance * sec) : "0 сек"} готового видео</div>
          ${S.returnTo ? `<a class="btn primary" href="${S.returnTo}" id="backOrder" style="margin-top:14px">➡️ Вернуться к заказу</a>` : ""}
        </div>
        ${need ? `<div class="note warn">Для заказа не хватает <b>${need}&#8239;${MT}</b>. Подходящие пакеты подсвечены.</div>` : ""}
        ${w.pending.length ? `<div class="note">⏳ Ждут оплаты: ${w.pending.map((p) => `№${p.id} · ${p.tokens + p.bonus}&#8239;${MT} · ${rub(p.amount)}`).join(", ")}.${w.payments === "off" ? " Администратор пришлёт способ оплаты в чат." : ""}</div>` : ""}
        <div class="section-title"><h2 class="display">Пакеты</h2><span class="muted">чем больше — тем дешевле</span></div>
        <div class="packs">${w.packs.map((p) => `
          <button class="pack ${p.hit ? "hit" : ""} ${need && p.total >= need ? "fit" : ""}" data-pack="${p.id}">
            ${p.badge ? `<span class="pbadge">${esc(p.badge)}</span>` : ""}
            <div class="ptitle">${esc(p.title)}</div>
            <div class="ptok"><b>${p.tokens}</b>${MT}</div>
            ${p.bonus ? `<div class="pbonus">🎁 +${p.bonus}&#8239;${MT} в подарок</div>` : ""}
            <div class="pdur">${durLabel(p.total * sec)} видео</div>
            <div class="pprice"><b>${rub(p.price)}</b>${p.save_rub ? `<s>${rub(p.full_price)}</s>` : ""}</div>
            <div class="pper">${rub(p.per_token)} за&#8239;${MT}${p.save_pct ? ` · <span class="save">−${p.save_pct}%</span>` : ""}</div>
          </button>`).join("")}</div>
        ${hit ? `<p class="hint" style="text-align:center">Самый популярный выбор — «${esc(hit.title)}»: ${hit.total}&#8239;${MT} по ${rub(hit.per_token)}.</p>` : ""}
        <div class="refcard">
          <div class="rc-head"><span class="gift">🎁</span><div><b>${r.reward}&#8239;${MT} бесплатно</b><small>${r.need} ${plural(r.need, "друг запустит", "друга запустят", "друзей запустят")} бота по твоей ссылке${r.repeat ? " — и так за каждых " + r.need : ""}</small></div></div>
          <div class="dots">${dots}<span>${r.done ? "✅ получено" : `${r.progress}/${r.need}`}</span></div>
          <div class="reflink"><code>${esc(r.link)}</code></div>
          <div class="btn-row"><button class="btn primary" id="share">📤 Поделиться</button><button class="btn" id="copy">Скопировать</button></div>
        </div>
        <div class="section-title"><h2 class="display">Сколько нужно</h2></div>
        <div class="durtable">${E().durations.map((x) => `<div><span>${esc(x.label)}</span><b>${x.tokens}&#8239;${MT}</b></div>`).join("")}</div>
        <p class="hint">Все стили — по одной цене. Токены не сгорают. Отменённый заказ — токены возвращаются. Правки — без списания.</p>
        ${termsBlock()}
        ${w.history.length ? `<div class="section-title"><h2 class="display">История</h2></div>
          <div class="ledger">${w.history.map((h) => `<div><span>${new Date(h.ts * 1000).toLocaleDateString("ru-RU")} · ${esc(h.reason)}</span><b class="${h.delta > 0 ? "plus" : "minus"}">${h.delta > 0 ? "+" : ""}${h.delta}&#8239;${MT}</b></div>`).join("")}</div>` : ""}
        ${docLinks()}
      </section>`);
    view.querySelectorAll("[data-pack]").forEach((b) => b.onclick = () => buy(w.packs.find((p) => p.id === b.dataset.pack)));
    const text = "Делаю моушен-клипы по трекам в Telegram — заходи 🎬";
    $("#share").onclick = () => { haptic(); const u = `https://t.me/share/url?url=${encodeURIComponent(r.link)}&text=${encodeURIComponent(text)}`; tg ? tg.openTelegramLink(u) : window.open(u); };
    $("#copy").onclick = async () => { try { await navigator.clipboard.writeText(r.link); toast("Ссылка скопирована"); } catch (e) { toast(r.link); } };
    const bo = $("#backOrder"); if (bo) bo.onclick = () => { S.returnTo = null; };
  }

  function termsBlock(open = false) {
    const items = (S.cat.purchase_terms || []).map((t) => `<li>${esc(t).replace(/(\d+)\u00a0💎/g, `<span class="nw">$1\u00a0${MT}</span>`).replace(/💎/g, MT)}</li>`).join("");
    return `<details class="terms"${open ? " open" : ""}><summary><span>⚠️ Условия покупки</span><small>деньги за токены не возвращаются</small></summary>
      <ol>${items}</ol>
      <div class="doclinks"><a href="#/doc/terms" data-doc>Пользовательское соглашение</a> · <a href="#/doc/privacy" data-doc>Конфиденциальность</a></div></details>`;
  }
  function buy(p) {
    haptic("medium");
    const w = S.wallet || {};
    const close = sheet(`
      <div class="kicker">Покупка</div>
      <h2 class="display buyhead">${p.total}${MT}<span>MotionTokens</span></h2>
      <p class="muted" style="margin:0 0 14px">Пакет «${esc(p.title)}»: ${p.tokens}&#8239;${MT}${p.bonus ? ` + ${p.bonus}&#8239;${MT} в подарок` : ""} · ${durLabel(p.total * E().seconds)} видео</p>
      <div class="total"><span class="muted">К оплате</span><b>${rub(p.price)}</b></div>
      ${p.save_rub ? `<p class="hint">Экономия ${rub(p.save_rub)} по сравнению с базовой ценой.</p>` : ""}
      ${w.test ? `<div class="note warn">🧪 Тестовый режим ЮKassa: деньги не спишутся. Карта — из бота ЮKassa (обычно 1111 1111 1111 1026, CVC 000).</div>` : ""}
      ${termsBlock()}
      <p class="agree">Нажимая «Оплатить», вы принимаете условия покупки.</p>
      <div class="btn-row pay"><button class="btn" id="bx">Отмена</button><button class="btn primary" id="bgo">Оплатить ${rub(p.price)}</button></div>`, null);
    $("#bx").onclick = close;
    document.querySelectorAll("[data-doc]").forEach((a) => a.onclick = () => close());
    $("#bgo").onclick = async () => {
      $("#bgo").disabled = true; $("#bgo").textContent = "…";
      try {
        const r = await api("/api/buy", { method: "POST", body: JSON.stringify({ pack: p.id, agree: true }) });
        close();
        if (r.mode === "invoice") {
          const canOpen = typeof tg?.openInvoice === "function" &&
            (typeof tg.isVersionAtLeast !== "function" || tg.isVersionAtLeast("6.1")) &&
            typeof r.link === "string" && r.link.length > 0;
          const fb = sheet(`<h2 class="display" style="font-size:26px">Оплата ${rub(r.amount)}</h2>
            <p class="muted" id="fbstatus" role="status">${canOpen ? "Открой окно Telegram, чтобы оплатить внутри приложения." : "Этот клиент не может открыть окно оплаты. Счёт можно получить в чате."}</p>
            <div class="btn-row"><button class="btn" id="fbx">Закрыть</button>${canOpen ? '<button class="btn primary" id="fbo">Открыть оплату</button>' : ""}<button class="btn" id="fbc">📩 Счёт в чат</button></div>`, null);
          const open = $("#fbo"), chat = $("#fbc"), statusText = $("#fbstatus");
          let closed = false, watching = false, opening = false, timer;
          const dismiss = () => { closed = true; clearTimeout(timer); fb(); };
          $("#fbx").onclick = dismiss;
          chat.onclick = async () => {
            if (chat.disabled) return;
            chat.disabled = true;
            try {
              await api("/api/buy/chat", { method: "POST", body: JSON.stringify({ purchase_id: r.purchase_id }) });
              if (!closed) {
                statusText.textContent = "Счёт отправлен в чат с ботом. Оплати его там.";
                chat.textContent = "Счёт отправлен";
                if (open) open.disabled = true;
              }
            } catch (e) {
              if (!closed) { statusText.textContent = e.message; chat.disabled = false; }
            }
          };
          if (open) open.onclick = () => {
            if (opening || closed || chat.disabled) return;
            opening = true; open.disabled = true; chat.disabled = true;
            statusText.textContent = "Открываю окно Telegram…";
            timer = setTimeout(() => {
              if (closed) return;
              chat.disabled = false;
              statusText.textContent = "Если окно не появилось, отправь счёт в чат.";
            }, 3500);
            try {
              tg.openInvoice(r.link, async (status) => {
                if (closed) return;
                clearTimeout(timer);
                opening = false;
                if (status === "paid" || status === "pending") {
                  chat.disabled = true;
                  statusText.textContent = "Проверяю оплату…";
                  if (!watching) { watching = true; await waitPaid(r.purchase_id); }
                } else {
                  // If a chat invoice was already sent, don't open or resend an invoice.
                  if (chat.textContent === "Счёт отправлен") return;
                  open.disabled = false; chat.disabled = false;
                  statusText.textContent = status === "failed" ? "Оплата не прошла. Можно попробовать снова." : "Окно закрыто. Можно открыть его снова или отправить счёт в чат.";
                }
              });
            } catch (e) {
              clearTimeout(timer); opening = false; chat.disabled = false; open.disabled = false;
              statusText.textContent = "Окно не открылось. Попробуй снова или отправь счёт в чат.";
            }
          };
        } else if (r.mode === "redirect") {
          tg ? tg.openLink(r.url) : window.open(r.url);
          toast("Ожидаю оплату…"); waitPaid(r.purchase_id, 180);
        } else {
          notify();
          sheet(`<div class="success" style="padding-top:10px"><div class="check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
            <h2 class="display" style="font-size:32px">Заявка №${r.purchase_id}</h2>
            <p class="muted">${r.tokens}&#8239;${MT} за ${rub(r.amount)}. Администратор пришлёт способ оплаты в чат с ботом, токены начислятся сразу после подтверждения.</p>
            <button class="btn primary" id="okk">Понятно</button></div>`, (m) => { $("#okk").onclick = () => { m.classList.add("hidden"); wallet(); }; });
        }
      } catch (e) { toast(e.message); $("#bgo").disabled = false; $("#bgo").textContent = `Оплатить ${rub(p.price)}`; }
    };
  }

  // ---------------- документы ----------------
  async function docView(name) {
    chrome("doc", true);
    mount(`<div class="skeleton" style="height:420px;margin-top:24px"></div>`);
    let d; try { d = await api(`/api/legal/${name}`); } catch (e) { return mount(`<div class="empty"><div class="display">Упс</div>${esc(e.message)}</div>`); }
    const other = name === "terms" ? ["privacy", "Политика конфиденциальности"] : ["terms", "Пользовательское соглашение"];
    mount(`<article class="doc">
      <div class="kicker" style="margin-top:22px">${esc(S.cat.brand || "MotionPro")} · редакция от ${esc(d.updated)}</div>
      <h1 class="display">${esc(d.title)}</h1>
      ${d.sections.map((x) => `<section><h2>${esc(x.h)}</h2>${x.p.map((t) => `<p>${esc(t)}</p>`).join("")}</section>`).join("")}
      <div class="doclinks"><a href="#/doc/${other[0]}">${other[1]}</a></div>
      ${name === "privacy" && initData ? `<button class="btn danger" id="forget">🗑 Удалить мои данные</button>` : ""}
    </article>`);
    const f = $("#forget");
    if (f) f.onclick = () => {
      const close = sheet(`<h2 class="display" style="font-size:26px">Удалить ваши данные?</h2>
        <p class="muted">Удалим файлы и тексты ваших заказов, готовые видео, имя, username и e-mail. Баланс токенов и история платежей останутся — учёт платежей обязателен по закону. Действие нельзя отменить.</p>
        <div class="btn-row"><button class="btn" id="fn">Отмена</button><button class="btn danger" id="fy">Удалить</button></div>`);
      $("#fn").onclick = close;
      $("#fy").onclick = async () => {
        try { const r = await api("/api/forget", { method: "POST", body: "{}" }); close(); notify(); toast(`Данные удалены (файлов: ${r.files})`); }
        catch (e) { close(); toast(e.message); }
      };
    };
  }
  const docLinks = () => `<div class="doclinks foot"><a href="#/doc/terms">Условия и возврат</a> · <a href="#/doc/privacy">Конфиденциальность</a></div>`;

  async function waitPaid(pid, sec = 30) {
    for (let i = 0; i < sec / 3; i++) {
      try { const s = await api(`/api/purchase/${pid}`); if (s.status === "paid") { setBalance(s.balance); notify(); if (location.hash.startsWith("#/wallet")) wallet(); return; } } catch (e) {}
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  // ---------------- заказы ----------------
  const STEP = { new: 1, awaiting_payment: 1, in_work: 2, spec_ready: 2, revision: 2, rendering: 3, review: 3, delivered: 4, done: 4, canceled: 0 };
  async function myOrders() {
    chrome("orders");
    if (!initData) return mount(`<div class="empty"><div class="display">Заказы</div>Откройте приложение через бота в Telegram, чтобы увидеть свои заказы.</div>`);
    mount(`<div class="kicker" style="margin-top:22px">Личный кабинет</div><h2 class="display">Мои заказы</h2><div class="skeleton" style="height:90px;margin-top:14px"></div>`);
    await refreshMe();
    if (!S.me) return mount(`<div class="empty"><div class="display">Упс</div>Нет связи с сервером</div>`);
    const os = S.me.orders;
    if (!os.length) return mount(`<div class="empty"><div class="display">Пока пусто</div>Первый ролик — в пару касаний.<div class="btn-row" style="grid-template-columns:1fr"><a class="btn primary" href="#/">🎬 Сделать видео</a></div></div>`);
    mount(`<div class="kicker" style="margin-top:22px">Личный кабинет</div><h2 class="display">Мои заказы</h2>
      <div class="olist">${os.map((o) => { const t = tpl(o.template) || {}; return `
        <a class="ocard" href="#/o/${o.id}">${t.poster ? `<img src="${media(t.poster)}" alt="">` : `<span class="otile">${t.emoji || "✍️"}</span>`}
          <div class="t"><b>#${o.id} · ${esc(o.kind_title || "")}</b><span class="muted" style="font-size:13px">${new Date(o.created * 1000).toLocaleDateString("ru-RU")} · ${o.format} · ${durLabel(o.duration)} · ${o.tokens}&#8239;${MT}</span><br>
          <span class="status s-${o.status}">${esc(o.status_text)}</span></div><span class="muted">›</span></a>`; }).join("")}</div>`);
  }

  async function orderView(id) {
    chrome("orders", true);
    let o;
    try { o = await api(`/api/order/${id}`); } catch (e) { return mount(`<div class="empty"><div class="display">Не найден</div>${esc(e.message)}</div>`); }
    const st = STEP[o.status] || 0;
    mount(`<section class="detail">
      <div class="kicker" style="margin-top:22px">Заказ #${o.id}</div>
      <h2 class="display">${esc(o.kind_title || "")}</h2><div class="muted" style="margin:-4px 0 8px">${esc((o.emoji || "") + " " + (o.title || ""))}</div>
      <span class="status s-${o.status}">${esc(o.status_text)}</span>
      ${o.status !== "canceled" ? `<div class="progress">${[1, 2, 3, 4].map((i) => `<div class="${i <= st ? "on" : ""}"></div>`).join("")}</div>
        <div class="plabels"><span>Принят</span><span>В работе</span><span>Сборка</span><span>Готово</span></div>` : ""}
      ${o.video ? `<div class="result"><video src="${abs(o.video)}" controls playsinline></video></div>` : o.status === "delivered" || o.status === "done" ? `<div class="note">🎬 Видео отправлено вам в чат с ботом.</div>` : ""}
      <dl class="kv"><dt>Формат</dt><dd>${o.format} · ${durLabel(o.duration)}</dd><dt>Токены</dt><dd>${o.tokens}&#8239;${MT}${o.refunded ? " · возвращены" : ""}</dd>
        <dt>Файлы</dt><dd>${o.files.length ? o.files.map(esc).join("<br>") : "—"}</dd><dt>Пожелания</dt><dd style="white-space:pre-wrap;font-weight:500">${esc(o.prompt || "—")}</dd></dl>
      ${o.can_review ? `<div class="btn-row"><button class="btn primary" id="ok">✅ Принять</button><button class="btn" id="rev">✏️ Правки</button></div>` : ""}
      ${o.can_rate && !o.can_review ? `<div class="btn-row" style="grid-template-columns:1fr"><button class="btn primary" id="rate">⭐ Оставить отзыв</button></div>` : ""}
      ${o.review ? `<div class="note">Ваш отзыв: ${"★".repeat(o.review.rating)}${o.review.text ? " · " + esc(o.review.text) : ""}${o.review.status === "pending" ? " (на проверке)" : ""}</div>` : ""}
      ${supportFoot()}
    </section>`);
    bindSupport();
    if ($("#rate")) $("#rate").onclick = () => rateSheet(id, () => orderView(id));
    if (o.can_review) {
      $("#ok").onclick = async () => { try { await api(`/api/order/${id}/accept`, { method: "POST", body: "{}" }); notify(); toast("Спасибо! Заказ завершён 🙌"); await orderView(id); rateSheet(id, () => orderView(id)); } catch (e) { toast(e.message); } };
      $("#rev").onclick = () => {
        const close = sheet(`<h2 class="display" style="font-size:28px">Что поменять?</h2>
          <textarea id="revt" placeholder="Например: сделать текст крупнее, заменить сцену на 0:08, другой цвет акцентов"></textarea>
          <div class="btn-row"><button class="btn" id="mc">Отмена</button><button class="btn primary" id="ms">Отправить</button></div>`);
        $("#mc").onclick = close;
        $("#ms").onclick = async () => {
          const text = $("#revt").value.trim(); if (text.length < 3) return toast("Опишите правки");
          try { await api(`/api/order/${id}/revision`, { method: "POST", body: JSON.stringify({ text }) }); close(); toast("Правки отправлены ✏️"); orderView(id); } catch (e) { toast(e.message); }
        };
      };
    }
  }

  window.MP = { abs, api, mount, chrome, cta, toast, esc, go, S, media, haptic, notify, tg, initData, upload, rub, sheet, durLabel, plural, MT };

  // ---------------- роутер ----------------
  function route() {
    const h = location.hash || "#/";
    $("#modal").classList.add("hidden");
    let m;
    if (h.startsWith("#/admin")) return window.MPAdmin ? window.MPAdmin.route(h) : go("#/");
    if ((m = h.match(/^#tpl=(\w+)/))) return go(`#/tpl/${m[1]}`);
    if ((m = h.match(/^#\/tpl\/(\w+)/))) { S.draft = { kind: "clip", template: m[1], format: "9:16", files: [], prompt: "", duration: 30 }; return go("#/make/clip"); }
    if ((m = h.match(/^#\/order\/(\w+)/))) { S.draft = { kind: "clip", template: m[1], format: "9:16", files: [], prompt: "", duration: 30 }; return go("#/make/clip"); }
    if ((m = h.match(/^#\/make\/(\w+)/))) return make(m[1]);
    if (h.startsWith("#/reviews")) return reviewsView();
    if (h.startsWith("#/wallet")) return wallet(h.split("?")[1]);
    if (h.startsWith("#/orders")) return myOrders();
    if ((m = h.match(/^#\/doc\/(terms|privacy)/))) return docView(m[1]);
    if ((m = h.match(/^#\/o\/(\d+)/))) return orderView(m[1]);
    home();
  }
  async function boot() {
    view.innerHTML = `<div class="skeleton" style="margin-top:24px"></div>`;
    try { API = await resolveApi(); } catch (e) {}
    try { S.cat = await api("/api/catalog"); } catch (e) { view.innerHTML = `<div class="empty"><div class="display">Нет связи</div>${esc(e.message)}</div>`; return; }
    window.addEventListener("hashchange", route);
    const start = tg?.initDataUnsafe?.start_param;
    if (start && start.startsWith("tpl_")) location.hash = `#/tpl/${start.slice(4)}`;
    if (start === "reviews") location.hash = "#/reviews";
    await refreshMe();
    route();
  }
  boot();
})();
