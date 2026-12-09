/* MotionPro — админ-панель в Mini App. Видна только пользователям из ADMIN_IDS (сервер проверяет подпись initData).
   Маршруты: #/admin  #/admin/orders  #/admin/o/<id>  #/admin/purchases  #/admin/users  #/admin/u/<id>
             #/admin/economy  #/admin/templates  #/admin/server  #/admin/logs  #/admin/console
             #/admin/broadcast  #/admin/update  #/admin/links  #/admin/payments */
(() => {
  const MP = window.MP;
  const { api, mount, chrome, cta, toast, esc, go, haptic, notify, rub, sheet, durLabel } = MP;
  const $ = (s, el = document) => el.querySelector(s);
  const A = (p, o) => api("/api/admin" + p, o);
  const POST = (p, body) => A(p, { method: "POST", body: JSON.stringify(body || {}) });
  const ago = (ts) => { const s = Date.now() / 1000 - ts; return s < 60 ? "только что" : s < 3600 ? `${Math.floor(s / 60)} мин назад` : s < 86400 ? `${Math.floor(s / 3600)} ч назад` : new Date(ts * 1000).toLocaleDateString("ru-RU"); };
  const dt = (ts) => new Date(ts * 1000).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const STATUS = { new: "🆕 Новая", awaiting_payment: "💳 Ждёт оплаты", in_work: "🛠 В работе", spec_ready: "🧩 Сценарий готов", rendering: "🎞 Рендер",
    review: "👀 На проверке", delivered: "📬 Отправлено", revision: "✏️ Правки", done: "✅ Завершён", canceled: "✖️ Отменён" };
  const head = (kicker, title, extra = "") => `<div class="ahead"><div><div class="kicker">${kicker}</div><h2 class="display">${title}</h2></div>${extra}</div>`;
  const fail = (e) => mount(`<div class="empty"><div class="display">Нет доступа</div>${esc(e.message)}</div>`);
  async function confirmSheet(text, okText = "Да") {
    return new Promise((res) => {
      const close = sheet(`<p style="font-size:16px;margin:4px 0 16px">${text}</p><div class="btn-row"><button class="btn" id="cn">Отмена</button><button class="btn primary" id="cy">${okText}</button></div>`);
      $("#cn").onclick = () => { close(); res(false); };
      $("#cy").onclick = () => { close(); res(true); };
    });
  }
  async function promptSheet(title, placeholder = "", value = "", okText = "Отправить") {
    return new Promise((res) => {
      const close = sheet(`<h2 class="display" style="font-size:26px">${title}</h2><textarea id="pt" placeholder="${esc(placeholder)}">${esc(value)}</textarea>
        <div class="btn-row"><button class="btn" id="pn">Отмена</button><button class="btn primary" id="py">${okText}</button></div>`);
      $("#pn").onclick = () => { close(); res(null); };
      $("#py").onclick = () => { const v = $("#pt").value.trim(); close(); res(v || null); };
    });
  }

  // ---------------- сводка ----------------
  async function dash() {
    chrome("admin");
    mount(`<div class="skeleton" style="height:420px;margin-top:24px"></div>`);
    let s; try { s = await A("/summary"); } catch (e) { return fail(e); }
    const sv = s.server || {};
    const tile = (n, label, href, cls = "") => `<a class="tile ${cls}" href="${href}"><b>${n}</b><span>${label}</span></a>`;
    mount(`
      ${head("Админ-панель", "MotionPro", `<a class="balchip" href="#/admin/server">${sv.load != null ? "CPU " + Math.round(sv.load / (sv.cpus || 1) * 100) + "%" : "сервер"}</a>`)}
      <div class="revcard">
        <div class="kicker">Выручка</div>
        <div class="rev"><b>${rub(s.revenue)}</b><span>${s.paid_orders} покупок</span></div>
        <div class="revrow"><span>30 дней <b>${rub(s.revenue_30d)}</b></span><span>24 часа <b>${rub(s.revenue_24h)}</b></span></div>
        <div class="revrow"><span>Продано <b>${s.tokens_sold} MT</b></span><span>На балансах <b>${s.tokens_on_balances} MT</b></span></div>
      </div>
      <div class="tiles">
        ${tile(s.new, "новые и правки", "#/admin/orders?status=active", s.new ? "hot" : "")}
        ${tile(s.pending_purchases, "покупки ждут оплаты", "#/admin/purchases", s.pending_purchases ? "hot" : "")}
        ${tile(s.review, "на проверке", "#/admin/orders?status=review", s.review ? "hot" : "")}
        ${tile(s.in_work, "в работе", "#/admin/orders?status=active")}
        ${tile(s.users, `пользователей · ${s.users_7d} за 7 дн`, "#/admin/users")}
        ${tile(s.referrals, "пришли по рефссылкам", "#/admin/users")}
      </div>
      <div class="srv">
        <span>🧠 ${sv.mem_used != null ? `${sv.mem_used}/${sv.mem_total} МБ` : "—"}</span>
        <span>🔋 ${sv.battery != null ? sv.battery + "%" : "—"}${sv.temp != null ? " · " + sv.temp + "°" : ""}</span>
        <span>⏱ ${esc(sv.uptime || "")}</span>
        <span>🖥 воркер: ${s.worker ? (s.worker.ago < 120 ? "онлайн" : ago(Date.now() / 1000 - s.worker.ago)) : "нет"}</span>
        <span>☁️ VibeCloud: ${s.vibecloud ? (s.vibecloud.running ? "работает" : "остановлен") : "—"}</span>
        <span>💳 оплата: ${esc(s.payments)}</span>
      </div>
      <div class="amenu">
        ${[["📋", "Заказы", "#/admin/orders"], ["💳", "Покупки", "#/admin/purchases"], ["👥", "Пользователи", "#/admin/users"],
           ["💳", "Оплата и документы", "#/admin/payments"], ["💎", "Пакеты и цены", "#/admin/economy"], ["🎨", "Шаблоны", "#/admin/templates"], ["📊", "Сервер", "#/admin/server"],
           ["📜", "Логи", "#/admin/logs"], ["⌨️", "Консоль", "#/admin/console"], ["📢", "Рассылка", "#/admin/broadcast"],
           ["⬆️", "Обновление", "#/admin/update"], ["🌐", "Ссылки и MCP", "#/admin/links"]].map(([i, t, h]) => `<a href="${h}"><i>${i}</i>${t}</a>`).join("")}
      </div>`);
  }

  // ---------------- заказы ----------------
  const FILTERS = [["active", "Активные"], ["new", "Новые"], ["in_work", "В работе"], ["review", "На проверке"], ["revision", "Правки"], ["delivered", "Отправлены"], ["done", "Готовые"], ["canceled", "Отменённые"], ["all", "Все"]];
  async function orders(q) {
    chrome("admin", true);
    const st = new URLSearchParams(q || "").get("status") || "active";
    mount(`${head("Админ", "Заказы")}<div class="chips scroll">${FILTERS.map(([k, t]) => `<a class="chip ${k === st ? "on" : ""}" href="#/admin/orders?status=${k}">${t}</a>`).join("")}</div><div class="skeleton" style="height:200px;margin-top:12px"></div>`);
    let rows; try { rows = await A(`/orders?status=${st}`); } catch (e) { return fail(e); }
    view(`${head("Админ", "Заказы")}<div class="chips scroll">${FILTERS.map(([k, t]) => `<a class="chip ${k === st ? "on" : ""}" href="#/admin/orders?status=${k}">${t}</a>`).join("")}</div>
      <div class="alist">${rows.length ? rows.map((o) => `<a class="arow" href="#/admin/o/${o.id}">
        <div class="l"><b>#${o.id} · ${esc(o.title)}</b><span>${esc(o.client || "—")} · ${durLabel(o.duration)} · ${o.tokens} MT · ${ago(o.created)}</span><span class="pr">${esc(o.prompt)}</span></div>
        <span class="status s-${o.status}">${STATUS[o.status] || o.status}</span></a>`).join("") : `<div class="empty">Пусто 🎉</div>`}</div>`);
  }
  const view = (html) => mount(html);

  async function orderCard(id) {
    chrome("admin", true);
    let o; try { o = await A(`/order/${id}`); } catch (e) { return fail(e); }
    const files = o.files.map((f) => f.url ? (f.mime.startsWith("image") ? `<a href="${MP.abs(f.url)}" target="_blank"><img class="athumb" src="${MP.abs(f.url)}" alt=""></a>`
      : f.mime.startsWith("audio") || /\.(mp3|m4a|ogg|oga|wav)$/i.test(f.name) ? `<div class="afile">🎵 ${esc(f.name)}<audio controls preload="none" src="${MP.abs(f.url)}"></audio></div>`
      : f.mime.startsWith("video") ? `<div class="afile">🎬 ${esc(f.name)}<video controls preload="none" src="${MP.abs(f.url)}"></video></div>`
      : `<a class="afile" href="${MP.abs(f.url)}" target="_blank">📎 ${esc(f.name)}</a>`) : `<div class="afile muted">⏳ ${esc(f.name)} (ещё не скачан)</div>`).join("");
    const acts = [];
    if (["new", "awaiting_payment", "revision"].includes(o.status)) acts.push(["work", "🛠 Взять в работу"], ["ai", "🤖 Отдать Claude"]);
    if (o.has_result && !["done", "canceled"].includes(o.status)) acts.push(["send", "📬 Отправить клиенту"]);
    if (["review", "delivered"].includes(o.status)) acts.push(["redo", "🔁 Вернуть в работу"]);
    acts.push(["msg", "💬 Написать клиенту"], ["note", "🗒 Заметка"], ["status", "🔀 Сменить статус"]);
    if (!["done", "canceled"].includes(o.status)) acts.push(["cancel", "✖️ Отменить (+возврат MT)"]);
    view(`${head(`Заказ #${o.id}`, esc(o.title), `<span class="status s-${o.status}">${STATUS[o.status] || o.status}</span>`)}
      <dl class="kv">
        <dt>Клиент</dt><dd><a href="#/admin/u/${o.user_id}">${esc(o.first_name || "")} ${o.username ? "@" + esc(o.username) : ""}</a> · <code>${o.user_id}</code></dd>
        <dt>Параметры</dt><dd>${o.format} · ${durLabel(o.duration)} · ${o.tokens} MT${o.refunded ? " · возвращены" : ""}</dd>
        <dt>Источник</dt><dd>${o.source === "app" ? "Mini App" : "бот"} · ${dt(o.created)}</dd>
        <dt>Готовность</dt><dd>${o.has_timeline ? "🎙 текст распознан" : "🎙 нет текста"} · ${o.has_spec ? "🧩 сценарий" : "нет сценария"} · ${o.has_result ? "🎬 видео есть" : "нет видео"}${o.executor ? " · исполнитель: " + esc(o.executor) : ""}</dd>
        <dt>Пожелания</dt><dd style="white-space:pre-wrap;font-weight:500">${esc(o.prompt || "—")}</dd>
        ${o.note ? `<dt>Заметка</dt><dd>${esc(o.note)}</dd>` : ""}
      </dl>
      ${files ? `<div class="kicker">Файлы клиента</div><div class="afiles">${files}</div>` : ""}
      ${o.video ? `<div class="kicker" style="margin-top:14px">Результат</div><div class="result"><video src="${MP.abs(o.video)}" controls playsinline></video></div>` : ""}
      <div class="kicker" style="margin-top:16px">Действия</div>
      <div class="agrid">${acts.map(([a, t]) => `<button class="btn" data-a="${a}">${t}</button>`).join("")}
        <label class="btn upl">📤 Загрузить видео клиенту<input type="file" id="resv" accept="video/*"></label></div>
      <div class="kicker" style="margin-top:18px">История</div>
      <div class="ledger">${o.events.slice().reverse().map((e) => `<div><span>${dt(e.ts)} · ${esc(e.actor)}</span><span style="text-align:right">${esc(e.text)}</span></div>`).join("")}</div>`);
    view_act(o);
  }
  function view_act(o) {
    document.querySelectorAll("[data-a]").forEach((b) => b.onclick = async () => {
      const a = b.dataset.a; let body = {};
      if (a === "msg") { const t = await promptSheet("Сообщение клиенту", "Текст уйдёт клиенту в чат с ботом"); if (!t) return; body.text = t; }
      if (a === "note") { const t = await promptSheet("Заметка к заказу", "Видна только админам", o.note || "", "Сохранить"); if (t == null) return; body.text = t; }
      if (a === "cancel") { if (!(await confirmSheet(`Отменить заказ #${o.id}? Клиенту вернутся ${o.tokens} MT.`, "Отменить"))) return; body.text = await promptSheet("Причина (клиент увидит)", "Можно оставить пустым", "", "Готово") || ""; }
      if (a === "send" && !(await confirmSheet("Отправить видео клиенту?", "Отправить"))) return;
      if (a === "status") {
        const s = await new Promise((res) => {
          const close = sheet(`<h2 class="display" style="font-size:26px">Статус</h2><div class="agrid">${Object.entries(STATUS).map(([k, t]) => `<button class="btn" data-s="${k}">${t}</button>`).join("")}</div>`,
            (m) => m.querySelectorAll("[data-s]").forEach((x) => x.onclick = () => { close(); res(x.dataset.s); }));
        });
        if (!s) return; body.status = s;
      }
      try { await POST(`/order/${o.id}/${a}`, body); notify(); toast("Готово"); orderCard(o.id); } catch (e) { toast(e.message); }
    });
    $("#resv").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (!(await confirmSheet(`Отправить «${esc(f.name)}» (${(f.size / 1048576).toFixed(1)} МБ) клиенту заказа #${o.id}?`, "Отправить"))) return;
      toast("Загружаю…");
      try { await MP.upload(f, (p) => toast(`Загружаю… ${Math.round(p * 100)}%`), `/api/admin/order/${o.id}/result`); notify(); toast("Видео отправлено клиенту"); setTimeout(() => orderCard(o.id), 800); }
      catch (err) { toast(err.message); }
    };
  }

  // ---------------- покупки ----------------
  async function purchases(q) {
    chrome("admin", true);
    const st = new URLSearchParams(q || "").get("status") || "pending";
    let rows; try { rows = await A(`/purchases?status=${st}`); } catch (e) { return fail(e); }
    const F = [["pending", "Ждут оплаты"], ["paid", "Оплачены"], ["canceled", "Отменены"], ["all", "Все"]];
    view(`${head("Админ", "Покупки токенов")}<div class="chips scroll">${F.map(([k, t]) => `<a class="chip ${k === st ? "on" : ""}" href="#/admin/purchases?status=${k}">${t}</a>`).join("")}</div>
      <div class="alist">${rows.length ? rows.map((p) => `<div class="arow col">
        <div class="l"><b>№${p.id} · «${esc(p.pack_title)}» ${p.tokens}${p.bonus ? "+" + p.bonus : ""} MT · ${rub(p.amount)}</b>
          <span><a href="#/admin/u/${p.user_id}">${esc(p.client || p.user_id)}</a> · ${esc(p.provider)} · ${ago(p.created)}${p.paid_at ? " · оплачено " + dt(p.paid_at) : ""}</span></div>
        ${p.status === "pending" ? `<div class="btn-row"><button class="btn primary" data-ok="${p.id}">✅ Оплата получена</button><button class="btn" data-no="${p.id}">✖️ Отменить</button></div>`
          : `<span class="status ${p.status === "paid" ? "s-done" : "s-canceled"}">${p.status === "paid" ? "✅ оплачена" : "✖️ отменена"}</span>`}</div>`).join("") : `<div class="empty">Нет покупок</div>`}</div>`);
    document.querySelectorAll("[data-ok]").forEach((b) => b.onclick = async () => {
      if (!(await confirmSheet(`Подтвердить оплату покупки №${b.dataset.ok}? Токены сразу начислятся клиенту.`, "Начислить"))) return;
      try { await POST(`/purchase/${b.dataset.ok}/confirm`); notify(); toast("Токены начислены"); purchases(q); } catch (e) { toast(e.message); }
    });
    document.querySelectorAll("[data-no]").forEach((b) => b.onclick = async () => {
      if (!(await confirmSheet(`Отменить покупку №${b.dataset.no}?`, "Отменить"))) return;
      try { await POST(`/purchase/${b.dataset.no}/cancel`); toast("Отменено"); purchases(q); } catch (e) { toast(e.message); }
    });
  }

  // ---------------- пользователи ----------------
  async function users(q) {
    chrome("admin", true);
    const s = new URLSearchParams(q || "").get("q") || "";
    let rows; try { rows = await A(`/users?q=${encodeURIComponent(s)}`); } catch (e) { return fail(e); }
    view(`${head("Админ", "Пользователи")}
      <form id="uf" class="search"><input id="uq" placeholder="ID, @ник или имя" value="${esc(s)}"><button class="btn">Найти</button></form>
      <div class="alist">${rows.map((u) => `<a class="arow" href="#/admin/u/${u.id}">
        <div class="l"><b>${esc(u.first_name || "—")} ${u.username ? "@" + esc(u.username) : ""}</b>
          <span><code>${u.id}</code> · заказов ${u.orders} · куплено на ${rub(u.spent)} · друзей ${u.ref_count || 0} · ${ago(u.last_seen)}</span></div>
        <span class="balchip">${MP.MT}${u.balance || 0}</span></a>`).join("")}</div>`);
    $("#uf").onsubmit = (e) => { e.preventDefault(); go(`#/admin/users?q=${encodeURIComponent($("#uq").value.trim())}`); };
  }
  async function user(id) {
    chrome("admin", true);
    let u; try { u = await A(`/user/${id}`); } catch (e) { return fail(e); }
    view(`${head("Пользователь", esc(u.first_name || String(u.id)))}
      <div class="balcard"><div class="bc-top"><span>${u.username ? "@" + esc(u.username) + " · " : ""}<code>${u.id}</code></span><span class="muted">с ${new Date(u.created * 1000).toLocaleDateString("ru-RU")}</span></div>
        <div class="bc-num">${MP.MT}<b>${u.balance}</b><small>MT</small></div>
        <div class="muted">Друзей по ссылке: ${u.ref.count}${u.ref_by ? ` · пришёл от <a href="#/admin/u/${u.ref_by}">${u.ref_by}</a>` : ""}</div></div>
      <div class="kicker" style="margin-top:16px">Баланс</div>
      <div class="adjust"><button class="btn" data-d="-1">−1</button><input id="dlt" type="number" value="1"><button class="btn" data-d="1">+1</button></div>
      <input id="rsn" class="inp" placeholder="Причина (клиент увидит при начислении)" value="подарок от команды">
      <div class="btn-row"><button class="btn primary" id="give">💎 Начислить</button><button class="btn" id="take">Списать</button></div>
      <button class="btn" id="umsg" style="margin-top:10px">💬 Написать в чат</button>
      ${u.orders.length ? `<div class="kicker" style="margin-top:18px">Заказы</div><div class="alist">${u.orders.map((o) => `<a class="arow" href="#/admin/o/${o.id}"><div class="l"><b>#${o.id} · ${esc(o.title)}</b><span>${o.tokens} MT · ${ago(o.created)}</span></div><span class="status s-${o.status}">${STATUS[o.status] || o.status}</span></a>`).join("")}</div>` : ""}
      ${u.purchases.length ? `<div class="kicker" style="margin-top:18px">Покупки</div><div class="ledger">${u.purchases.map((p) => `<div><span>№${p.id} · ${p.tokens + p.bonus} MT · ${rub(p.amount)}</span><b>${p.status}</b></div>`).join("")}</div>` : ""}
      <div class="kicker" style="margin-top:18px">История баланса</div>
      <div class="ledger">${u.history.map((h) => `<div><span>${dt(h.ts)} · ${esc(h.reason)}</span><b class="${h.delta > 0 ? "plus" : "minus"}">${h.delta > 0 ? "+" : ""}${h.delta} → ${h.balance}</b></div>`).join("") || "<div><span>—</span></div>"}</div>`);
    document.querySelectorAll("[data-d]").forEach((b) => b.onclick = () => { const i = $("#dlt"); i.value = Math.max(1, (+i.value || 0) + +b.dataset.d); });
    const doIt = async (sign) => {
      const n = Math.abs(+$("#dlt").value || 0); if (!n) return toast("Укажите количество");
      if (!(await confirmSheet(`${sign > 0 ? "Начислить" : "Списать"} ${n} MT?`, "Да"))) return;
      try { const r = await POST(`/user/${id}/tokens`, { delta: sign * n, reason: $("#rsn").value }); notify(); toast(`Баланс: ${r.balance} MT`); user(id); } catch (e) { toast(e.message); }
    };
    $("#give").onclick = () => doIt(1); $("#take").onclick = () => doIt(-1);
    $("#umsg").onclick = async () => { const t = await promptSheet("Сообщение пользователю"); if (!t) return; try { await POST(`/user/${id}/msg`, { text: t }); toast("Отправлено"); } catch (e) { toast(e.message); } };
  }

  // ---------------- пакеты и экономика ----------------
  async function economy() {
    chrome("admin", true);
    let e; try { e = await A("/economy"); } catch (x) { return fail(x); }
    const st = e.settings; let packs = e.packs.map((p) => ({ ...p }));
    const row = (p, i) => `<div class="prow" data-i="${i}">
      <div class="pr1"><input data-k="title" value="${esc(p.title)}" placeholder="Название"><label class="tog"><input type="checkbox" data-k="hit" ${p.hit ? "checked" : ""}>🔥 хит</label><label class="tog"><input type="checkbox" data-k="enabled" ${p.enabled !== false ? "checked" : ""}>вкл</label><button class="x" data-del="${i}">×</button></div>
      <div class="pr2"><label>Токены<input type="number" data-k="tokens" value="${p.tokens}"></label><label>Бонус<input type="number" data-k="bonus" value="${p.bonus || 0}"></label><label>Цена, ₽<input type="number" data-k="price" value="${p.price}"></label></div>
      <input data-k="badge" value="${esc(p.badge || "")}" placeholder="Бейдж (необязательно): 🔥 Хит продаж">
      <div class="pcalc" id="pc${i}"></div></div>`;
    view(`${head("Админ", "Пакеты и цены")}
      <a class="note" href="#/admin/payments" style="display:block">Режим оплаты: <b>${esc(e.payments)}</b>${e.receipt ? " · чеки 54-ФЗ включены" : ""}. Настроить ЮKassa → <u>Оплата и документы</u></a>
      <div class="kicker">Курс</div>
      <div class="pr2"><label>Секунд за 1 MT<input type="number" id="sSec" value="${st.seconds}"></label><label>Базовая цена MT, ₽<input type="number" id="sBase" value="${st.base_price}"></label></div>
      <label class="lbl">Длительности в заказе, сек (через запятую)<input class="inp" id="sDur" value="${st.durations.join(", ")}"></label>
      <div class="kicker" style="margin-top:16px">Рефералка</div>
      <div class="pr2"><label>Друзей нужно<input type="number" id="sNeed" value="${st.ref_need}"></label><label>Награда, MT<input type="number" id="sRew" value="${st.ref_reward}"></label></div>
      <label class="tog big"><input type="checkbox" id="sRep" ${st.ref_repeat ? "checked" : ""}> Награждать за каждых N друзей (а не один раз)</label>
      <div class="kicker" style="margin-top:16px">Пакеты</div>
      <div id="plist">${packs.map(row).join("")}</div>
      <button class="btn" id="padd">＋ Добавить пакет</button>`);
    const base = () => +$("#sBase").value || 1;
    function calc() {
      document.querySelectorAll(".prow").forEach((r) => {
        const p = packs[+r.dataset.i], total = (+p.tokens || 0) + (+p.bonus || 0);
        const per = total ? p.price / total : 0, save = total ? Math.round(100 * (1 - p.price / (total * base()))) : 0;
        $(`#pc${r.dataset.i}`).innerHTML = total ? `${total} MT · ${rub(per)}/MT · ${save > 0 ? `<span class="save">−${save}%</span> к базе` : save < 0 ? `<span style="color:#ff8a8a">дороже базы на ${-save}%</span>` : "по базовой цене"}` : "";
      });
    }
    function bind() {
      document.querySelectorAll(".prow").forEach((r) => r.querySelectorAll("[data-k]").forEach((inp) => inp.oninput = inp.onchange = () => {
        const p = packs[+r.dataset.i], k = inp.dataset.k;
        p[k] = inp.type === "checkbox" ? inp.checked : inp.type === "number" ? +inp.value : inp.value;
        if (k === "hit" && inp.checked) packs.forEach((x, j) => { if (j !== +r.dataset.i) x.hit = false; });
        calc();
      }));
      document.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => { packs.splice(+b.dataset.del, 1); redraw(); });
    }
    function redraw() { $("#plist").innerHTML = packs.map(row).join(""); bind(); calc(); }
    $("#padd").onclick = () => { packs.push({ id: "p" + Date.now().toString(36), title: "Новый", tokens: 3, bonus: 0, price: 750, badge: "", enabled: true }); redraw(); };
    $("#sBase").oninput = calc;
    bind(); calc();
    cta("💾 Сохранить", async () => {
      const settings = { seconds: +$("#sSec").value, base_price: +$("#sBase").value, ref_need: +$("#sNeed").value, ref_reward: +$("#sRew").value,
        ref_repeat: $("#sRep").checked, durations: $("#sDur").value.split(/[,\s]+/).filter(Boolean).map(Number) };
      try { await POST("/economy", { settings, packs }); notify(); toast("Сохранено — прайс обновился везде"); MP.S.cat = await api("/api/catalog"); }
      catch (x) { toast(x.message); }
    });
  }

  // ---------------- оплата и документы ----------------
  async function paymentsView() {
    chrome("admin", true);
    mount(`<div class="skeleton" style="height:420px;margin-top:24px"></div>`);
    let s; try { s = await A("/payments"); } catch (e) { return fail(e); }
    const L = s.legal || {}, ok = (b) => b ? "✅" : "⬜️";
    const state = s.mode === "telegram" ? (s.test ? "🧪 Тестовый режим — деньги не списываются, клиенты пока оформляют заявки" : "🟢 Боевой режим — клиенты платят картой, ЮMoney, SberPay")
      : s.mode === "yookassa" ? "🟢 Оплата по ссылке через API ЮKassa" : "⚪️ Выключена — покупки идут заявками, подтверждаешь вручную";
    view(`${head("Админ", "Оплата и документы")}
      <div class="note ${s.mode === "off" ? "warn" : ""}"><b>${state}</b>${s.token ? `<br><span class="muted">Токен: <code>${esc(s.token)}</code></span>` : ""}</div>
      <div class="kicker">Чек-лист</div>
      <div class="ledger">
        <div><span>Реквизиты в документах</span><b>${ok(s.legal_ok)}</b></div>
        <div><span>Тестовый токен ЮKassa</span><b>${ok(s.test || s.test_ok)}</b></div>
        <div><span>Тестовый платёж прошёл</span><b>${ok(s.test_ok)}</b></div>
        <div><span>Боевой токен ЮKassa</span><b>${ok(s.mode === "telegram" && !s.test)}</b></div>
      </div>
      <div class="kicker" style="margin-top:18px">Подключение ЮKassa через Telegram</div>
      <ol class="howto">
        <li>В личном кабинете ЮKassa магазин создан, договор подписан, протокол магазина — <b>API</b> (если другой — попроси поддержку ЮKassa перевести).</li>
        <li>@BotFather → /mybots → @${esc(s.bot || "бот")} → <b>Payments</b> → ЮKassa → <b>Connect ЮKassa: тест</b>.</li>
        <li>В боте ЮKassa: «Запустить» → «Войти и выдать доступ», выбери магазин.</li>
        <li>Скопируй токен из BotFather (<code>123456:TEST:…</code>) и вставь ниже.</li>
        <li>«🧪 Тестовый платёж» — оплати тестовой картой из бота ЮKassa.</li>
        <li>Повтори с <b>Connect ЮKassa: платежи</b> — токен <code>…:LIVE:…</code>. Готово, клиенты платят сами.</li>
      </ol>
      <label class="lbl">Платёжный токен из BotFather<input class="inp" id="ptok" placeholder="123456789:TEST:… или …:LIVE:…" autocomplete="off"></label>
      <button class="btn primary" id="psave" style="margin-top:10px">Подключить токен</button>
      ${s.mode === "telegram" && s.test || s.token ? `<div class="btn-row ${s.mode === "telegram" && s.test && s.token ? "" : "one"}">
        ${s.mode === "telegram" && s.test ? `<button class="btn" id="ptest">🧪 Тест-платёж</button>` : ""}
        ${s.token ? `<button class="btn" id="ptoggle">${s.mode === "telegram" ? "⏸ Выключить" : "▶️ Включить"}</button>` : ""}</div>` : ""}
      <div class="kicker" style="margin-top:20px">Чеки 54-ФЗ</div>
      <label class="tog big"><input type="checkbox" id="prc" ${s.receipt ? "checked" : ""}> Передавать данные чека в ЮKassa (Telegram спросит e-mail покупателя)</label>
      <div class="pr2"><label>Код НДС<input type="number" id="pvat" value="${s.vat}" min="1" max="12"></label>
        <label>Предмет расчёта<select id="psub">${[["service", "услуга"], ["commodity", "товар"], ["payment", "платёж"], ["another", "другое"]].map(([x, t]) => `<option value="${x}" ${x === s.subject ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <div class="pr2" style="margin-top:8px"><label>Способ расчёта<select id="pmd">${[["full_prepayment", "предоплата 100%"], ["full_payment", "полный расчёт"], ["advance", "аванс"], ["prepayment", "частичная предоплата"]].map(([x, t]) => `<option value="${x}" ${x === s.pmode ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <p class="hint">Включай, если в ЮKassa подключены чеки (онлайн-касса или «Мой налог» для самозанятых) — иначе ЮKassa может отклонять платежи. Код НДС 1 — «без НДС».</p>
      <button class="btn" id="prsave">Сохранить настройки чеков</button>
      <div class="kicker" style="margin-top:22px">Реквизиты в документах</div>
      <p class="hint" style="margin-top:4px">Подставляются в пользовательское соглашение и политику конфиденциальности.</p>
      <label class="lbl">Исполнитель (ФИО или название)<input class="inp" id="lname" value="${esc(L.name || "")}" placeholder="Самозанятый Иванов Иван Иванович"></label>
      <div class="pr2"><label>ИНН<input id="linn" value="${esc(L.inn || "")}" inputmode="numeric" placeholder="12 цифр"></label><label>E-mail для обращений<input id="lmail" value="${esc(L.email || "")}" placeholder="hello@…"></label></div>
      <button class="btn" id="lsave" style="margin-top:10px">Сохранить реквизиты</button>
      <div class="doclinks"><a href="#/doc/terms">Пользовательское соглашение</a> · <a href="#/doc/privacy">Политика конфиденциальности</a></div>`);
    const save = async (body, msg) => { try { await POST("/payments", body); notify(); toast(msg); paymentsView(); } catch (e) { toast(e.message); } };
    $("#psave").onclick = () => { const t = $("#ptok").value.trim(); if (!t) return toast("Вставь токен из BotFather"); $("#psave").textContent = "Проверяю…"; save({ token: t }, "Токен принят"); };
    const pt = $("#ptest"); if (pt) pt.onclick = async () => { try { await POST("/payments/test"); notify(); toast("Счёт отправлен в чат с ботом"); MP.tg?.close?.(); } catch (e) { toast(e.message); } };
    const tg_ = $("#ptoggle"); if (tg_) tg_.onclick = () => save({ mode: s.mode === "telegram" ? "off" : "telegram" }, "Готово");
    $("#prsave").onclick = () => save({ receipt: $("#prc").checked, vat: +$("#pvat").value, subject: $("#psub").value, pmode: $("#pmd").value }, "Сохранено");
    $("#lsave").onclick = async () => { try { await POST("/legal", { name: $("#lname").value, inn: $("#linn").value, email: $("#lmail").value }); notify(); toast("Реквизиты сохранены"); paymentsView(); } catch (e) { toast(e.message); } };
  }

  // ---------------- шаблоны ----------------
  async function templates() {
    chrome("admin", true);
    let rows; try { rows = await A("/prices"); } catch (e) { return fail(e); }
    view(`${head("Админ", "Шаблоны")}<p class="muted">Скрытый шаблон не виден клиентам в боте и приложении. Цена у всех стилей одна — в токенах.</p>
      <div class="alist">${rows.filter((t) => t.id !== "custom").map((t) => `<div class="arow"><div class="l"><b>${t.emoji} ${esc(t.title)}</b><span>${t.id}</span></div>
        <label class="tog"><input type="checkbox" data-t="${t.id}" ${t.hidden ? "" : "checked"}> виден</label></div>`).join("")}</div>`);
    document.querySelectorAll("[data-t]").forEach((c) => c.onchange = async () => {
      try { await POST("/prices", { hidden: { [c.dataset.t]: !c.checked } }); toast(c.checked ? "Шаблон виден" : "Шаблон скрыт"); MP.S.cat = await api("/api/catalog"); } catch (e) { toast(e.message); }
    });
  }

  // ---------------- сервер, логи, консоль ----------------
  async function server() {
    chrome("admin", true);
    let s; try { s = await A("/server"); } catch (e) { return fail(e); }
    view(`${head("Админ", "Сервер", `<button class="balchip" id="rf">🔄</button>`)}
      <pre class="pre">${esc(s.report)}</pre>
      <div class="agrid"><button class="btn" id="rst">♻️ Перезапустить бота</button><button class="btn" id="brand">🎨 Применить оформление</button></div>
      ${s.vibecloud.exists ? `<div class="kicker" style="margin-top:16px">VibeCloud ${s.vibecloud.pid ? "● работает" : "○ остановлен"}</div>
        <div class="agrid"><button class="btn" data-vc="restart">♻️ Перезапуск</button><button class="btn" data-vc="start">▶️ Запуск</button><button class="btn" data-vc="stop">⏹ Стоп</button><a class="btn" href="#/admin/logs?src=vibecloud">📜 Логи</a></div>` : ""}
      <div class="kicker" style="margin-top:16px">Процессы</div><pre class="pre small">${esc(s.ps)}</pre>`);
    $("#rf").onclick = server;
    $("#rst").onclick = async () => { if (!(await confirmSheet("Перезапустить бота? ~10 секунд без связи.", "Перезапустить"))) return; try { await POST("/restart"); toast("Перезапускаюсь… обновите через 15 с"); } catch (e) { toast(e.message); } };
    $("#brand").onclick = async () => { try { await POST("/branding"); toast("Оформление применяется — отчёт придёт в чат"); } catch (e) { toast(e.message); } };
    document.querySelectorAll("[data-vc]").forEach((b) => b.onclick = async () => {
      if (!(await confirmSheet(`VibeCloud: ${b.textContent}?`, "Да"))) return;
      try { await POST("/vc", { action: b.dataset.vc }); toast("Команда отправлена"); setTimeout(server, 3000); } catch (e) { toast(e.message); }
    });
  }
  async function logs(q) {
    chrome("admin", true);
    const src = new URLSearchParams(q || "").get("src") || "motionpro";
    let l; try { l = await A(`/logs?src=${src}&n=150`); } catch (e) { return fail(e); }
    const S = [["motionpro", "Бот"], ["supervisor", "Запуски"], ["stdout", "Ошибки"], ["tunnel", "Туннель"], ["vibecloud", "VibeCloud"]];
    view(`${head("Админ", "Логи", `<button class="balchip" id="rf">🔄</button>`)}<div class="chips scroll">${S.map(([k, t]) => `<a class="chip ${k === src ? "on" : ""}" href="#/admin/logs?src=${k}">${t}</a>`).join("")}</div>
      <pre class="pre log" id="lg">${esc(l.text)}</pre>`);
    const lg = $("#lg"); lg.scrollTop = lg.scrollHeight;
    $("#rf").onclick = () => logs(q);
  }
  const HIST = [];
  function consoleView() {
    chrome("admin", true);
    view(`${head("Админ", "Консоль")}<p class="muted" style="margin-top:0">Команда выполняется на телефоне в папке бота (таймаут 90 с). Как <code>/sh</code> в боте.</p>
      <form id="cf" class="search"><input id="cmd" placeholder="например: df -h" autocomplete="off" autocapitalize="off"><button class="btn primary">▶</button></form>
      <div class="chips">${["df -h", "free -m", "uptime", "ls -la data", "tail -20 data/logs/supervisor.log", "ps -A | grep -E 'python|cloudflared'"].map((c) => `<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <div id="out">${HIST.map((h) => h).join("")}</div>`);
    const run = async (cmd) => {
      if (!cmd) return;
      const out = $("#out");
      out.insertAdjacentHTML("afterbegin", `<pre class="pre"><b>$ ${esc(cmd)}</b>\n⏳…</pre>`);
      try {
        const r = await POST("/sh", { cmd });
        const html = `<pre class="pre"><b>$ ${esc(cmd)}</b>  <span class="muted">код ${r.code ?? "—"} · ${r.sec} с</span>\n${esc(r.out || "(пусто)")}</pre>`;
        out.firstElementChild.outerHTML = html; HIST.unshift(html); HIST.splice(20);
      } catch (e) { out.firstElementChild.textContent = e.message; }
    };
    $("#cf").onsubmit = (e) => { e.preventDefault(); const c = $("#cmd").value.trim(); $("#cmd").value = ""; run(c); };
    document.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => run(b.dataset.c));
  }

  // ---------------- рассылка, обновление, ссылки ----------------
  function broadcast() {
    chrome("admin", true);
    view(`${head("Админ", "Рассылка")}<p class="muted">Сообщение получат все, кто не заблокировал бота. Можно использовать HTML: &lt;b&gt;, &lt;i&gt;, ссылки.</p>
      <textarea id="bt" placeholder="Например: 🔥 Новый стиль «Комикс» уже в боте! Пакет «Хит» — 10+1 MT…"></textarea>`);
    cta("📢 Разослать", async () => {
      const t = $("#bt").value.trim(); if (t.length < 2) return toast("Пустой текст");
      if (!(await confirmSheet("Разослать сообщение всем пользователям?", "Разослать"))) return;
      try { const r = await POST("/broadcast", { text: t }); notify(); toast(`Отправляю ${r.recipients} пользователям — отчёт придёт в чат`); $("#bt").value = ""; } catch (e) { toast(e.message); }
    });
  }
  async function update() {
    chrome("admin", true);
    let b; try { b = await A("/backups"); } catch (e) { return fail(e); }
    view(`${head("Админ", "Обновление")}<dl class="kv"><dt>Версия</dt><dd>${esc(b.version)}</dd><dt>Копии</dt><dd>${b.backups.length ? b.backups.map(esc).join("<br>") : "нет"}</dd></dl>
      <p class="muted">Архив из <code>pc\\phone.ps1 pack</code>. Бот проверит синтаксис, сохранит текущую версию и перезапустится. Упадёт при запуске — откатится сам.</p>
      <label class="btn primary upl">⬆️ Выбрать .zip и установить<input type="file" id="zf" accept=".zip,application/zip"></label>
      ${b.backups.length ? `<button class="btn" id="rb" style="margin-top:10px">⏪ Откатить к ${esc(b.backups[0])}</button>` : ""}`);
    $("#zf").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (!(await confirmSheet(`Установить ${esc(f.name)} (${(f.size / 1048576).toFixed(1)} МБ) и перезапустить бота?`, "Установить"))) return;
      try { await MP.upload(f, (p) => toast(`Загружаю… ${Math.round(p * 100)}%`), "/api/admin/update"); notify(); toast("Установлено, перезапуск — откройте приложение через 15 с"); }
      catch (err) { toast("Не установлено: " + err.message); }
    };
    const rb = $("#rb"); if (rb) rb.onclick = async () => { if (!(await confirmSheet("Откатить код к предыдущей версии и перезапустить?", "Откатить"))) return; try { await POST("/rollback"); toast("Откат, перезапуск…"); } catch (e) { toast(e.message); } };
  }
  async function links() {
    chrome("admin", true);
    let l; try { l = await A("/links"); } catch (e) { return fail(e); }
    const item = (t, v, secret) => v ? `<div class="linkrow"><div><b>${t}</b><code class="${secret ? "secret" : ""}">${esc(v)}</code></div><button class="btn" data-copy="${esc(v)}">Копировать</button></div>` : "";
    view(`${head("Админ", "Ссылки")}
      ${l.temporary ? `<div class="note warn">Адрес временный (trycloudflare): меняется при перезапуске туннеля. Mini App обновляется сам, ссылку MCP в Claude нужно будет заменить.</div>` : ""}
      ${item("Mini App", l.app)}${item("Бот", l.bot ? "https://t.me/" + l.bot : "")}${item("Здоровье", l.health)}
      ${item("🤖 MCP для Claude (секрет!)", l.mcp, true)}${item("🖥 Токен воркера (секрет!)", l.worker_token, true)}
      <p class="muted">Инструменты сервера через MCP: ${l.mcp_admin_tools ? "включены" : "выключены"}.</p>`);
    document.querySelectorAll("code.secret").forEach((c) => c.onclick = () => c.classList.toggle("show"));
    document.querySelectorAll("[data-copy]").forEach((b) => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast("Скопировано"); } catch (e) { toast("Не удалось скопировать"); } });
  }

  window.MPAdmin = {
    route(h) {
      const [path, q] = h.slice(1).split("?");
      let m;
      if (!document.body.classList.contains("is-admin") && MP.S.me && !MP.S.me.is_admin) return go("#/");
      if (path === "/admin" || path === "/admin/") return dash();
      if (path === "/admin/orders") return orders(q);
      if ((m = path.match(/^\/admin\/o\/(\d+)/))) return orderCard(m[1]);
      if (path === "/admin/purchases") return purchases(q);
      if (path === "/admin/users") return users(q);
      if ((m = path.match(/^\/admin\/u\/(\d+)/))) return user(m[1]);
      if (path === "/admin/economy") return economy();
      if (path === "/admin/payments") return paymentsView();
      if (path === "/admin/templates") return templates();
      if (path === "/admin/server") return server();
      if (path === "/admin/logs") return logs(q);
      if (path === "/admin/console") return consoleView();
      if (path === "/admin/broadcast") return broadcast();
      if (path === "/admin/update") return update();
      if (path === "/admin/links") return links();
      return dash();
    },
  };
})();
