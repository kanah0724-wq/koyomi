// こよみ — iPhoneのカレンダーとリマインダーをまとめて見る（Scriptable用）
const VERSION = "1.1.0";
const DAY = 86400000;
const WD = ["日", "月", "火", "水", "木", "金", "土"];

/* ───────── 日付 ───────── */
const startOf = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const same = (a, b) => startOf(a).getTime() === startOf(b).getTime();
const hm = (d) => d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
const md = (d) => (d.getMonth() + 1) + "/" + d.getDate();

// 祝日（2020年以降の今の決まりで計算。五輪の特例年は含めない）
const holidayCache = {};
function holidays(y) {
  if (holidayCache[y]) return holidayCache[y];
  const h = {}, set = (m, d, n) => { h[m + "/" + d] = n; };
  const monday = (m, n) => 1 + ((8 - new Date(y, m - 1, 1).getDay()) % 7) + (n - 1) * 7;
  const leap = Math.floor((y - 1980) / 4);
  set(1, 1, "元日"); set(1, monday(1, 2), "成人の日"); set(2, 11, "建国記念の日"); set(2, 23, "天皇誕生日");
  set(3, Math.floor(20.8431 + 0.242194 * (y - 1980) - leap), "春分の日");
  set(4, 29, "昭和の日"); set(5, 3, "憲法記念日"); set(5, 4, "みどりの日"); set(5, 5, "こどもの日");
  set(7, monday(7, 3), "海の日"); set(8, 11, "山の日"); set(9, monday(9, 3), "敬老の日");
  set(9, Math.floor(23.2488 + 0.242194 * (y - 1980) - leap), "秋分の日");
  set(10, monday(10, 2), "スポーツの日"); set(11, 3, "文化の日"); set(11, 23, "勤労感謝の日");
  const base = Object.keys(h);
  const key = (d) => (d.getMonth() + 1) + "/" + d.getDate();
  for (const k of base) {
    const [m, d] = k.split("/").map(Number);
    const day = new Date(y, m - 1, d);
    if (day.getDay() === 0) { let t = addDays(day, 1); while (h[key(t)]) t = addDays(t, 1); h[key(t)] = "振替休日"; }
    const mid = addDays(day, 1), next = addDays(day, 2);
    if (base.includes(key(next)) && !h[key(mid)] && mid.getDay() !== 0) h[key(mid)] = "国民の休日";
  }
  return (holidayCache[y] = h);
}
const holidayOf = (d) => holidays(d.getFullYear())[md(d)] || null;

/* ───────── iPhoneからの読み込み ───────── */
const gridStart = (y, m) => { const f = new Date(y, m, 1); return addDays(f, -f.getDay()); };
const onDay = (s, e, day) => { const a = startOf(day), b = addDays(a, 1); return (s < b && e > a) || (s >= a && s < b); };
const hex = (c) => { try { return "#" + c.color.hex.replace("#", "").slice(0, 6); } catch (e) { return "#7A8B74"; } };

async function readEvents(from, to) {
  const list = await CalendarEvent.between(from, to);
  return list.map((e) => ({
    kind: "event", id: e.identifier, title: e.title || "（無題）", s: e.startDate, e: e.endDate,
    all: e.isAllDay, place: e.location || "", color: hex(e.calendar), cal: e.calendar.title,
  }));
}
const toRem = (r) => ({
  kind: "rem", id: r.identifier, title: r.title || "（無題）", s: r.dueDate, all: !r.dueDateIncludesTime,
  done: r.isCompleted, color: hex(r.calendar), cal: r.calendar.title,
});
const isLate = (r, now) => !r.done && !!r.s && (r.all ? startOf(r.s) < startOf(now) : r.s < now);

/* ───────── ウィジェット ───────── */
const dyn = (l, d) => Color.dynamic(new Color(l), new Color(d));
const C = {
  bg: () => dyn("#F5F1E9", "#2A2926"), ink: () => dyn("#3B3A36", "#EFE9DD"), sub: () => dyn("#7C766B", "#ADA596"),
  sage: () => dyn("#5F7359", "#9DB195"), clay: () => dyn("#B05F43", "#DD9A80"), sky: () => dyn("#53758A", "#94B4C7"),
  onSage: () => dyn("#FFFFFF", "#23221F"), line: () => dyn("#DDD5C6", "#45423C"),
};
const dayColor = (d) => (d.getDay() === 0 || holidayOf(d) ? C.clay() : d.getDay() === 6 ? C.sky() : C.ink());

function put(box, text, font, color, lines, center) {
  const t = box.addText(text); t.font = font; if (color) t.textColor = color; t.lineLimit = lines || 1; if (color && t.centerAlignText && center) t.centerAlignText(); return t;
}

// これから先の並び。遅れているリマインダーは limitLate 件まで（予定が押し出されないように）
function agenda(events, rems, now, limitLate) {
  const today = startOf(now), out = [];
  for (const e of events) {
    if (e.all ? addDays(startOf(e.e), 1) <= today : e.e <= now && e.s < now) continue;
    out.push({ ...e, day: startOf(e.s) < today ? today : startOf(e.s) });
  }
  const late = rems.filter((r) => isLate(r, now)).sort((a, b) => b.s - a.s).slice(0, limitLate);
  for (const r of late) out.push({ ...r, day: today, late: true });
  for (const r of rems) if (r.s && !isLate(r, now)) out.push({ ...r, day: startOf(r.s) });
  // 同じ日の中では、時刻のあるもの → 遅れ → 終日 の順
  const rank = (x) => (x.late ? 1 : x.all ? 2 : 0);
  return out.sort((a, b) => a.day - b.day || rank(a) - rank(b) || a.s - b.s);
}
const timeLabel = (x, now) => (x.late ? "期限すぎ" : x.all ? (x.kind === "rem" ? "今日中" : "終日") : x.kind === "event" && x.s < now ? "いま" : hm(x.s));
function whenLabel(x, now) {
  if (same(x.day, now)) return timeLabel(x, now);
  const d = same(x.day, addDays(now, 1)) ? "明日" : md(x.day) + "(" + WD[x.day.getDay()] + ")";
  return x.all ? d : d + " " + hm(x.s);
}

function row(box, x, now, size) {
  const r = box.addStack(); r.centerAlignContent(); r.spacing = 6;
  if (x.kind === "rem") {
    const ring = r.addStack(); ring.size = new Size(10, 10); ring.cornerRadius = 5;
    ring.borderWidth = 1.5; ring.borderColor = x.late ? C.clay() : new Color(x.color);
  } else {
    const slot = r.addStack(); slot.size = new Size(10, size * 2.1); slot.centerAlignContent();
    const bar = slot.addStack(); bar.size = new Size(4, size * 2.1); bar.cornerRadius = 2; bar.backgroundColor = new Color(x.color);
  }
  const t = r.addStack(); t.layoutVertically();
  put(t, whenLabel(x, now), Font.mediumSystemFont(size - 2), x.late ? C.clay() : C.sub());
  put(t, x.title, Font.semiboldSystemFont(size), C.ink());
  r.addSpacer();
}

function month(box, now, marks, cw, ch, fs) {
  const head = box.addStack();
  for (let i = 0; i < 7; i++) {
    const c = head.addStack(); c.size = new Size(cw, fs + 5); c.centerAlignContent();
    put(c, WD[i], Font.mediumSystemFont(fs - 2), i === 0 ? C.clay() : i === 6 ? C.sky() : C.sub());
  }
  const g = gridStart(now.getFullYear(), now.getMonth());
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const weeks = Math.ceil((Math.round((last - g) / DAY) + 1) / 7);
  for (let w = 0; w < weeks; w++) {
    const line = box.addStack();
    for (let i = 0; i < 7; i++) {
      const d = addDays(g, w * 7 + i), inMonth = d.getMonth() === now.getMonth(), isToday = same(d, now);
      const c = line.addStack(); c.size = new Size(cw, ch); c.layoutVertically(); c.centerAlignContent();
      const a = c.addStack(); a.size = new Size(cw, fs + 6); a.centerAlignContent();
      const p = a.addStack(); p.size = new Size(fs + 8, fs + 6); p.centerAlignContent(); p.cornerRadius = (fs + 6) / 2;
      if (isToday) p.backgroundColor = C.sage();
      const t = put(p, String(d.getDate()), isToday ? Font.boldSystemFont(fs) : Font.mediumSystemFont(fs), isToday ? C.onSage() : dayColor(d), 1, true);
      t.minimumScaleFactor = 0.7; if (!inMonth) t.textOpacity = 0.3;
      const b = c.addStack(); b.size = new Size(cw, 4); b.centerAlignContent(); b.spacing = 2;
      if (inMonth) for (const col of (marks[startOf(d).getTime()] || []).slice(0, 3)) {
        const o = b.addStack(); o.size = new Size(3.5, 3.5); o.cornerRadius = 1.75; o.backgroundColor = new Color(col);
      }
    }
  }
}

function marksFor(events, rems, from, to) {
  const m = {};
  for (let d = startOf(from); d < to; d = addDays(d, 1)) {
    const cols = [];
    for (const e of events) if (onDay(e.s, e.e, d) && !cols.includes(e.color)) cols.push(e.color);
    for (const r of rems) if (r.s && same(r.s, d) && !cols.includes(r.color)) cols.push(r.color);
    if (cols.length) m[d.getTime()] = cols;
  }
  return m;
}

function buildWidget(family, events, rems, now, countOnly) {
  const w = new ListWidget();
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  const list = agenda(events, rems, now, family === "large" ? 2 : 1);
  const todayRems = rems.filter((r) => r.s && startOf(r.s) <= startOf(now)).length;
  const todayEvents = list.filter((x) => x.kind === "event" && same(x.day, now)).length;
  const date = md(now) + "(" + WD[now.getDay()] + ")";
  const counts = "予定" + todayEvents + "・リマインダー" + todayRems;

  // 次に表示が変わる時刻（予定の始まり・終わり、日付の変わり目）か15分後の早いほう
  const edges = [addDays(startOf(now), 1)];
  for (const e of events) edges.push(e.s, e.e);
  const next = Math.min(...edges.map((d) => d.getTime()).filter((t) => t > now.getTime()), now.getTime() + 15 * 60000);
  w.refreshAfterDate = new Date(next + 1000);

  if (family === "accessoryInline") {
    const x = list[0];
    w.addText(countOnly ? counts : x ? whenLabel(x, now) + " " + x.title : "予定なし");
    return w;
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const v = w.addStack(); v.layoutVertically(); v.spacing = -1;
    const line = (s, f) => { const h = v.addStack(); h.addSpacer(); const t = put(h, s, f); t.minimumScaleFactor = 0.7; h.addSpacer(); };
    line(WD[now.getDay()], Font.semiboldSystemFont(10));
    line(String(now.getDate()), Font.boldRoundedSystemFont(22));
    line("残り" + (todayEvents + todayRems), Font.semiboldSystemFont(10));
    return w;
  }
  if (family === "accessoryRectangular") {
    const h = w.addStack(); h.spacing = 4;
    put(h, date, Font.boldSystemFont(13)); 
    if (todayRems) put(h, "☐" + todayRems, Font.semiboldSystemFont(13));
    h.addSpacer();
    if (countOnly) {
      put(w, "予定 " + todayEvents + "件", Font.mediumSystemFont(13));
      put(w, "リマインダー " + todayRems + "件", Font.mediumSystemFont(13));
    } else if (!list.length) put(w, "予定はありません", Font.mediumSystemFont(13));
    else for (const x of list.slice(0, 2)) put(w, (x.kind === "rem" ? "☐ " : "") + whenLabel(x, now) + " " + x.title, Font.mediumSystemFont(13));
    return w;
  }

  w.backgroundColor = C.bg();
  const rows = (box, n, size, gap) => {
    box.spacing = gap;
    if (countOnly) { put(box, "予定 " + todayEvents + "件", Font.semiboldSystemFont(size + 1), C.ink()); put(box, "リマインダー " + todayRems + "件", Font.semiboldSystemFont(size + 1), C.ink()); }
    else if (!list.length) put(box, "予定はありません", Font.mediumSystemFont(size), C.sub(), 2);
    else list.slice(0, n).forEach((x) => row(box, x, now, size));
  };
  const from = gridStart(now.getFullYear(), now.getMonth());
  const marks = marksFor(events, rems, from, addDays(from, 42));

  if (family === "small") {
    w.setPadding(14, 14, 12, 12);
    const h = w.addStack(); h.bottomAlignContent(); h.spacing = 5;
    put(h, String(now.getDate()), Font.boldRoundedSystemFont(32), dayColor(now));
    put(h, holidayOf(now) || WD[now.getDay()] + "曜日", Font.semiboldSystemFont(12), C.sub()).minimumScaleFactor = 0.7;
    h.addSpacer();
    if (todayRems) put(h, "☐" + todayRems, Font.semiboldSystemFont(12), C.sage());
    w.addSpacer(6);
    const b = w.addStack(); b.layoutVertically(); rows(b, 2, 12, 6);
    w.addSpacer();
    return w;
  }
  if (family === "medium") {
    w.setPadding(12, 12, 10, 14);
    const h = w.addStack(); h.spacing = 14;
    const l = h.addStack(); l.layoutVertically();
    month(l, now, marks, 20, 19, 10);
    const r = h.addStack(); r.layoutVertically();
    const t = r.addStack(); put(t, date, Font.boldSystemFont(14), dayColor(now)); t.addSpacer();
    if (todayRems) put(t, "☐" + todayRems, Font.semiboldSystemFont(12), C.sage());
    r.addSpacer(5);
    const b = r.addStack(); b.layoutVertically(); rows(b, 3, 11, 4);
    r.addSpacer();
    return w;
  }
  // large / extraLarge
  w.setPadding(16, 16, 14, 16);
  const t = w.addStack(); t.bottomAlignContent();
  put(t, (now.getMonth() + 1) + "月", Font.boldRoundedSystemFont(22), C.ink()); t.addSpacer();
  put(t, date + (holidayOf(now) ? " " + holidayOf(now) : ""), Font.semiboldSystemFont(13), C.sub());
  w.addSpacer(4);
  const g = w.addStack(); g.layoutVertically(); month(g, now, marks, 43, 25, 13);
  w.addSpacer(8);
  const b = w.addStack(); b.layoutVertically(); rows(b, 3, 13, 6);
  w.addSpacer();
  return w;
}

async function runWidget() {
  let w;
  try {
    const now = new Date();
    const from = gridStart(now.getFullYear(), now.getMonth());
    const to = new Date(Math.max(addDays(from, 42), addDays(now, 14)));
    const events = await readEvents(from, to);
    const rems = (await Reminder.allIncomplete()).map(toRem);
    const p = String(args.widgetParameter || "").trim();
    w = buildWidget(config.widgetFamily || "medium", events, rems, now, p === "件数");
  } catch (e) {
    console.error(e);
    w = new ListWidget();
    const t = w.addText("Scriptableで「" + Script.name() + "」を開き、カレンダーとリマインダーを許可してください");
    t.font = Font.systemFont(11); t.minimumScaleFactor = 0.6;
  }
  Script.setWidget(w);
}

/* ───────── アプリ画面 ───────── */
async function runApp() {
  const wv = new WebView();
  await wv.loadHTML(HTML);
  let shown = new Date(), remMap = {}, evCals = [], rmCals = [];
  const pack = (x) => ({ ...x, s: x.s ? x.s.getTime() : null, e: x.e ? x.e.getTime() : null, late: x.kind === "rem" && isLate(x, new Date()) });
  const call = (fn, data) => wv.evaluateJavaScript("window." + fn + "(" + JSON.stringify(data).replace(/\u2028|\u2029/g, " ") + ");0");

  async function send() {
    const y = shown.getFullYear(), m = shown.getMonth(), from = gridStart(y, m), to = addDays(from, 42);
    const events = await readEvents(from, to);
    const open = await Reminder.allIncomplete(), done = await Reminder.completedDueBetween(from, to);
    remMap = {};
    for (const r of [...open, ...done]) remMap[r.identifier] = r;
    const hol = {};
    for (let i = 0; i < 42; i++) { const d = addDays(from, i), n = holidayOf(d); if (n) hol[d.getTime()] = n; }
    await call("kData", {
      y, m, hol, items: [...events, ...open.map(toRem), ...done.map(toRem)].map(pack),
      evCals: evCals.map((c) => ({ id: c.identifier, t: c.title })), rmCals: rmCals.map((c) => ({ id: c.identifier, t: c.title })),
    });
  }
  async function handle(a) {
    if (a.type === "month") { shown = new Date(a.y, a.m, 1); return send(); }
    if (a.type === "toggle") {
      const r = remMap[a.id]; if (!r) return send();
      r.isCompleted = !r.isCompleted; r.save(); return send();
    }
    if (a.type === "open") { Safari.open("calshow:" + Math.floor(a.t / 1000 - 978307200)); return; }
    if (a.type === "add") {
      if (a.kind === "event") {
        const e = new CalendarEvent();
        e.title = a.title; e.isAllDay = a.all; e.startDate = new Date(a.s); e.endDate = new Date(a.e);
        e.calendar = evCals.find((c) => c.identifier === a.cal) || (await Calendar.defaultForEvents());
        if (a.note) e.notes = a.note;
        e.save();
      } else {
        const r = new Reminder();
        r.title = a.title; r.calendar = rmCals.find((c) => c.identifier === a.cal) || (await Calendar.defaultForReminders());
        if (a.s) { r.dueDate = new Date(a.s); r.dueDateIncludesTime = !a.all; }
        if (a.note) r.notes = a.note;
        r.save();
      }
      await send();
      return call("kAdded", a.kind);
    }
  }

  const closed = wv.present(true).then(() => null);
  try {
    // 使える先の一覧。ふだん使いの追加先を先頭にする
    const list = async (all, def) => {
      const c = (await all()).filter((x) => x.allowsContentModifications);
      let d = null; try { d = (await def()).identifier; } catch (e) {}
      return c.sort((a, b) => (b.identifier === d) - (a.identifier === d));
    };
    evCals = await list(() => Calendar.forEvents(), () => Calendar.defaultForEvents());
    rmCals = await list(() => Calendar.forReminders(), () => Calendar.defaultForReminders());
    await send();
  } catch (e) { await call("kError", "読み込めませんでした。iPhoneの「設定」でScriptableにカレンダーとリマインダーを許可してください。（" + e + "）"); }
  while (true) {
    const msg = await Promise.race([closed, wv.evaluateJavaScript("window.kWait(completion)", true)]);
    if (!msg) break;
    try { await handle(JSON.parse(msg)); } catch (e) { await call("kError", "うまくいきませんでした（" + e + "）"); }
  }
}

const HTML = String.raw`<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<style>
:root{--top:env(safe-area-inset-top,0px);--bg:#F5F1E9;--card:#FFFDF8;--ink:#3B3A36;--sub:#7C766B;--sage:#5F7359;--on:#fff;--clay:#B05F43;--sky:#53758A;--line:#E2DACB}
@media(prefers-color-scheme:dark){:root{--bg:#2A2926;--card:#35332F;--ink:#EFE9DD;--sub:#ADA596;--sage:#9DB195;--on:#23221F;--clay:#DD9A80;--sky:#94B4C7;--line:#48443D}}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:var(--bg);color:var(--ink);font:16px -apple-system,"Hiragino Sans","Noto Sans CJK JP",sans-serif;-webkit-user-select:none;user-select:none}
button{font:inherit;color:inherit;background:none;border:0;padding:0}
main{padding:calc(10px + var(--top)) 8px calc(96px + env(safe-area-inset-bottom));max-width:620px;margin:auto}
header{padding-left:6px;display:flex;align-items:center;gap:4px;margin-bottom:6px}
h1{font-size:26px;margin:0;flex:1}h1 small{font-size:14px;color:var(--sub);font-weight:500;margin-left:7px}
.nav{width:44px;height:44px;font-size:24px;color:var(--sage)}.now{height:34px;padding:0 13px;border:1.5px solid var(--sage);color:var(--sage);border-radius:17px;font-size:14px;font-weight:600}
.g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}.w{text-align:center;font-size:12px;color:var(--sub);padding:4px 0}
.d{height:76px;display:flex;flex-direction:column;align-items:stretch;gap:1.5px;padding:2px 1px 0;font-weight:500;border-top:1px solid var(--line);overflow:hidden}
.d b{width:28px;height:22px;border-radius:11px;display:grid;place-items:center;align-self:center;font-weight:inherit;font-size:14px;flex:none}
.out{opacity:.3}.sun{color:var(--clay)}.sat{color:var(--sky)}.sel{background:var(--card)}.sel b{box-shadow:inset 0 0 0 1.5px var(--sage)}.today b{background:var(--sage);color:var(--on);font-weight:700}
.c{font-size:10px;line-height:15px;height:15px;flex:none;border-radius:3px;padding:0 2px;text-align:left;white-space:nowrap;overflow:hidden;color:var(--ink);font-weight:500;background:color-mix(in srgb,var(--c) 32%,var(--bg))}
.c.m{background:none;box-shadow:inset 0 0 0 1px var(--c)}.c.x{color:var(--sub);text-decoration:line-through;opacity:.7}.more{font-size:10px;line-height:15px;color:var(--sub);text-align:center}
h2{font-size:16px;margin:18px 4px 8px}h2 span{color:var(--clay);font-size:13px;margin-left:8px;font-weight:600}
.card{background:var(--card);border-radius:16px;overflow:hidden}
.r{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px;width:100%;text-align:left}.r+.r{border-top:1px solid var(--line)}
.bar{width:5px;height:36px;border-radius:3px;margin:0 15px 0 9.5px;flex:none}.ck{width:44px;height:44px;margin:-4px -5px -4px -10px;display:grid;place-items:center;flex:none}
.ck i{width:24px;height:24px;border-radius:50%;border:2px solid;display:grid;place-items:center;font-style:normal;font-size:14px}
.t{flex:1;min-width:0}.t div{font-weight:600;overflow-wrap:anywhere}.t small{color:var(--sub);font-size:13px}.late small{color:var(--clay);font-weight:600}
.done .t div{text-decoration:line-through;color:var(--sub);font-weight:400}.none{padding:18px;color:var(--sub);text-align:center}
.add{position:fixed;left:0;right:0;bottom:0;padding:10px 14px calc(10px + env(safe-area-inset-bottom));display:flex;gap:10px;background:var(--bg);border-top:1px solid var(--line)}
.big{flex:1;height:50px;border-radius:25px;background:var(--sage);color:var(--on);font-weight:700}.big.b{background:none;color:var(--sage);border:2px solid var(--sage)}
#dim{position:fixed;inset:0;background:#0007;display:none;align-items:flex-end}#dim.on{display:flex}
form{background:var(--bg);width:100%;max-width:620px;margin:auto auto 0;border-radius:22px 22px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));display:grid;gap:10px;max-height:calc(100vh - 20px - var(--top));overflow:auto}
form h3{margin:0 0 2px;font-size:18px}.two{display:flex;gap:10px}.two>*{flex:1;min-width:0}
.f{position:relative;display:flex;align-items:center;justify-content:space-between;height:50px;background:var(--card);border-radius:13px;padding:0 14px;overflow:hidden}
.f span{color:var(--sub);font-size:13px}.f input[type=date],.f input[type=time],.f select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px}
.txt{height:50px;width:100%;border:0;border-radius:13px;background:var(--card);color:inherit;font:inherit;padding:0 14px;-webkit-user-select:text;user-select:text;outline-color:var(--sage)}
.sw{width:26px;height:26px;accent-color:var(--sage)}.off{display:none!important}
#msg{position:fixed;left:14px;right:14px;top:calc(10px + var(--top));background:var(--ink);color:var(--bg);border-radius:14px;padding:13px 16px;font-size:14px;display:none;z-index:9}
</style></head><body><main>
<header><h1 id="ttl"></h1><button class="now" id="now">今日</button><button class="nav" id="prev" aria-label="前の月">‹</button><button class="nav" id="next" aria-label="次の月">›</button></header>
<div class="g" id="wd"></div><div class="g" id="grid"></div><div id="lists"><p class="none">読み込んでいます…</p></div></main>
<div class="add"><button class="big" id="addE">＋ 予定</button><button class="big b" id="addR">＋ リマインダー</button></div>
<div id="dim"><form id="form"><h3 id="ft"></h3>
<input class="txt" id="title" placeholder="タイトル" autocomplete="off">
<label class="f" id="rowDue"><b>期限をつける</b><input class="sw" type="checkbox" id="due" checked></label>
<label class="f" id="rowDate"><span>日付</span><b id="dateL"></b><input type="date" id="date"></label>
<label class="f" id="rowAll"><b id="allT">終日</b><input class="sw" type="checkbox" id="all"></label>
<div class="two" id="rowTime"><label class="f"><span id="fromT">開始</span><b id="fromL"></b><input type="time" id="from"></label><label class="f" id="rowTo"><span>終了</span><b id="toL"></b><input type="time" id="to"></label></div>
<label class="f"><span>追加先</span><b id="calL"></b><select id="cal"></select></label>
<input class="txt" id="note" placeholder="メモ" autocomplete="off">
<div class="two"><button type="button" class="big b" id="cancel">やめる</button><button type="submit" class="big">追加する</button></div></form></div>
<div id="msg"></div>
<script>
(function(){
var $=function(i){return document.getElementById(i)},W=['日','月','火','水','木','金','土'],q=[],wait=null,data=null,kind='event';
var day0=function(t){var d=new Date(t);d.setHours(0,0,0,0);return d},plus=function(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x};
var p2=function(n){return String(n).padStart(2,'0')},hm=function(t){var d=new Date(t);return d.getHours()+':'+p2(d.getMinutes())};
var sel=day0(Date.now()),view={y:sel.getFullYear(),m:sel.getMonth()};
function post(o){o=JSON.stringify(o);if(wait){var w=wait;wait=null;w(o)}else q.push(o)}
window.kWait=function(cb){if(q.length)cb(q.shift());else wait=cb};
window.kData=function(d){data=d;if(d.y===view.y&&d.m===view.m)draw()};
var mt;window.kError=function(s){toast(s,8000)};window.kAdded=function(k){toast(k==='event'?'予定を追加しました':'リマインダーを追加しました',2000)};
function toast(s,ms){$('msg').textContent=s;$('msg').style.display='block';clearTimeout(mt);mt=setTimeout(function(){$('msg').style.display='none'},ms)}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function hits(x,d){var a=+d,b=+plus(d,1);if(x.s==null)return false;return x.kind==='event'?((x.s<b&&x.e>a)||(x.s>=a&&x.s<b)):(x.s>=a&&x.s<b)}
W.forEach(function(w,i){$('wd').appendChild(el('div','w'+(i===0?' sun':i===6?' sat':''),w))});
function draw(){
  $('ttl').textContent=(view.m+1)+'月';$('ttl').appendChild(el('small','',view.y+'年'));
  var f=new Date(view.y,view.m,1),g=plus(f,-f.getDay()),grid=$('grid'),items=data?data.items:[],today=+day0(Date.now());grid.textContent='';
  for(var i=0;i<42;i++){(function(d){
    if(i>=35&&d.getMonth()!==view.m)return;
    var hol=data&&data.hol[+d],b=el('button','d'+(d.getMonth()!==view.m?' out':'')+(d.getDay()===0||hol?' sun':d.getDay()===6?' sat':'')+(+d===+sel?' sel':'')+(+d===today?' today':''));
    b.appendChild(el('b','',d.getDate()));
    // 3行まで。多い日は2件と「ほか○」。終わったリマインダーは最後
    var own=items.filter(function(x){return hits(x,d)}).sort(function(a,z){return (!!a.done-!!z.done)||(z.all-a.all)||(a.s-z.s)});
    own.slice(0,own.length>3?2:3).forEach(function(x){var k=el('span','c'+(x.kind==='rem'?' m':'')+(x.done?' x':''),x.title);k.style.setProperty('--c',x.color);b.appendChild(k)});
    if(own.length>3)b.appendChild(el('span','more','ほか'+(own.length-2)));
    b.onclick=function(){sel=d;if(d.getMonth()!==view.m)go(d.getFullYear(),d.getMonth());else draw()};grid.appendChild(b)
  })(plus(g,i))}
  if(!data)return;
  var L=$('lists');L.textContent='';
  var mine=items.filter(function(x){return hits(x,sel)}).sort(function(a,b){return (b.all-a.all)||(a.s-b.s)});
  sec(L,(sel.getMonth()+1)+'月'+sel.getDate()+'日（'+W[sel.getDay()]+'）',data.hol[+sel],mine,'予定はありません');
  var late=items.filter(function(x){return x.late&&!hits(x,sel)}).sort(function(a,b){return b.s-a.s});
  if(late.length)sec(L,'期限がすぎたリマインダー',null,late);
  var free=items.filter(function(x){return x.kind==='rem'&&x.s==null});if(free.length)sec(L,'期限のないリマインダー',null,free);
}
function sec(L,title,hol,list,empty){
  var h=el('h2','',title);if(hol)h.appendChild(el('span','',hol));L.appendChild(h);var c=el('div','card');L.appendChild(c);
  if(!list.length)c.appendChild(el('div','none',empty));
  list.forEach(function(x){
    var ev=x.kind==='event',r=el(ev?'button':'div','r'+(x.done?' done':'')+(x.late?' late':'')),t=el('div','t'),sub;
    if(ev){var b=el('i','bar');b.style.background=x.color;r.appendChild(b);r.onclick=function(){post({type:'open',t:Math.max(x.s,+sel)})};
      sub=x.all?'終日':hm(x.s)+'〜'+hm(x.e);if(x.place)sub+='　'+x.place}
    else{var k=el('button','ck');k.setAttribute('aria-label',x.done?'未完了に戻す':'完了にする');var i=el('i','',x.done?'✓':'');i.style.borderColor=x.color;if(x.done){i.style.background=x.color;i.style.color='#fff'}
      k.appendChild(i);k.onclick=function(){k.onclick=null;i.textContent=x.done?'':'✓';post({type:'toggle',id:x.id})};r.appendChild(k);
      var d=x.s==null?null:new Date(x.s);sub=d?(x.late?(d.getMonth()+1)+'/'+d.getDate()+(x.all?'':' '+hm(d))+' まで':(x.all?'この日まで':hm(d)+' まで')):'';sub+=(sub?'　':'')+x.cal}
    t.appendChild(el('div','',x.title));t.appendChild(el('small','',sub));r.appendChild(t);c.appendChild(r)})
}
function go(y,m){var d=new Date(y,m,1);view={y:d.getFullYear(),m:d.getMonth()};if(sel.getMonth()!==view.m||sel.getFullYear()!==view.y){var n=new Date();sel=n.getMonth()===view.m&&n.getFullYear()===view.y?day0(n):d}
  draw();post({type:'month',y:view.y,m:view.m})}
$('prev').onclick=function(){go(view.y,view.m-1)};$('next').onclick=function(){go(view.y,view.m+1)};
$('now').onclick=function(){sel=day0(Date.now());go(sel.getFullYear(),sel.getMonth())};
var x0,y0;$('grid').addEventListener('touchstart',function(e){x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
$('grid').addEventListener('touchend',function(e){var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;if(Math.abs(dx)>60&&Math.abs(dx)>2*Math.abs(dy))go(view.y,view.m+(dx<0?1:-1))},{passive:true});
function sync(){
  var d=$('date').value.split('-').map(Number),ev=kind==='event',due=ev||$('due').checked,all=$('all').checked,dt=new Date(d[0],d[1]-1,d[2]);
  $('dateL').textContent=d[1]+'月'+d[2]+'日（'+W[dt.getDay()]+'）';$('fromL').textContent=$('from').value;$('toL').textContent=$('to').value;
  var s=$('cal').selectedOptions[0];$('calL').textContent=s?s.textContent:'';
  $('rowDue').classList.toggle('off',ev);$('rowDate').classList.toggle('off',!due);$('rowAll').classList.toggle('off',!due);
  $('rowTime').classList.toggle('off',!due||(ev?all:!all));$('rowTo').classList.toggle('off',!ev)}
function openForm(k){
  if(!data)return;kind=k;var ev=k==='event',n=new Date(),h=Math.min(n.getHours()+1,22);$('ft').textContent=ev?'予定を追加':'リマインダーを追加';
  $('form').reset();$('title').value='';$('date').value=sel.getFullYear()+'-'+p2(sel.getMonth()+1)+'-'+p2(sel.getDate());$('from').value=p2(h)+':00';$('to').value=p2(h+1)+':00';
  $('allT').textContent=ev?'終日':'時刻も決める';$('fromT').textContent=ev?'開始':'時刻';
  $('cal').textContent='';(ev?data.evCals:data.rmCals).forEach(function(c){var o=el('option','',c.t);o.value=c.id;$('cal').appendChild(o)});
  sync();$('dim').classList.add('on')}
$('addE').onclick=function(){openForm('event')};$('addR').onclick=function(){openForm('rem')};
$('cancel').onclick=function(){$('dim').classList.remove('on')};$('dim').onclick=function(e){if(e.target===$('dim'))$('dim').classList.remove('on')};
['due','date','all','to','cal'].forEach(function(i){$(i).addEventListener('input',function(){if(i==='date'&&!$('date').value)$('date').valueAsDate=new Date();sync()})});
$('from').addEventListener('input',function(){if(kind==='event'&&$('to').value<=$('from').value){var a=$('from').value.split(':');$('to').value=+a[0]>=23?'23:59':p2(+a[0]+1)+':'+a[1]}sync()});
$('form').onsubmit=function(e){
  e.preventDefault();var t=$('title').value.trim();if(!t){toast('タイトルを入れてください',2000);$('title').focus();return}
  var ev=kind==='event',all=ev?$('all').checked:!$('all').checked,d=$('date').value.split('-').map(Number),at=function(v){var a=v.split(':');return +new Date(d[0],d[1]-1,d[2],+a[0],+a[1])};
  var o={type:'add',kind:kind,title:t,all:all,cal:$('cal').value,note:$('note').value.trim(),s:null,e:null};
  if(ev){if(!all&&$('to').value<=$('from').value){toast('終了を開始より後にしてください',2500);return}o.s=all?at('00:00'):at($('from').value);o.e=all?at('23:59'):at($('to').value)}
  else if($('due').checked)o.s=all?at('00:00'):at($('from').value);
  document.activeElement.blur();$('dim').classList.remove('on');if(o.s&&d[1]-1===view.m&&d[0]===view.y)sel=day0(o.s);post(o)};
// 画面いっぱいに出るiPhoneでは、上に × と共有ボタンが重なるので、その分（約104pt）を空ける
function fit(){var full=window.innerHeight>=Math.max(screen.height,screen.width)-2;document.documentElement.style.setProperty('--top',full?'max(env(safe-area-inset-top,0px),104px)':'env(safe-area-inset-top,0px)')}
fit();window.addEventListener('resize',function(){if(!$('dim').classList.contains('on'))fit()});
draw();
})();
</script></body></html>`;

module.exports.VERSION = VERSION;
module.exports.holidays = holidays;
module.exports.run = async () => {
  if (config.runsInWidget || config.runsInAccessoryWidget) await runWidget();
  else await runApp();
  Script.complete();
};
//koyomi-end
