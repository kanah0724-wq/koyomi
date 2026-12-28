// こよみ — iPhoneのカレンダーとリマインダーをまとめて見る（Scriptable用）
const VERSION = "2.0.1";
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

// 六曜：新月と二十四節気を日本時間で計算して旧暦を出す
const sind = (x) => Math.sin((x * Math.PI) / 180);
function newMoonDay(k, tz) {
  const T = k / 1236.85, E = 1 - 0.002516 * T;
  const M = 2.5534 + 29.1053567 * k, N = 201.5643 + 385.81693528 * k + 0.0107582 * T * T;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T, O = 124.7746 - 1.56375588 * k;
  const jd = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T
    - 0.4072 * sind(N) + 0.17241 * E * sind(M) + 0.01608 * sind(2 * N) + 0.01039 * sind(2 * F)
    + 0.00739 * E * sind(N - M) - 0.00514 * E * sind(N + M) + 0.00208 * E * E * sind(2 * M)
    - 0.00111 * sind(N - 2 * F) - 0.00057 * sind(N + 2 * F) + 0.00056 * E * sind(2 * N + M) - 0.00042 * sind(3 * N)
    + 0.00042 * E * sind(M + 2 * F) + 0.00038 * E * sind(M - 2 * F) - 0.00024 * E * sind(2 * N - M) - 0.00017 * sind(O)
    + 0.000325 * sind(299.77 + 0.107408 * k) + 0.000165 * sind(251.88 + 0.016321 * k) - 0.0008;
  return Math.floor(jd + 0.5 + tz / 24);
}
function sunSign(day, tz) { // その日の0時の太陽の位置（30度きざみ）
  const T = (day - 0.5 - tz / 24 + 0.0008 - 2451545) / 36525, M = 357.52911 + 35999.05029 * T;
  const L = 280.46646 + 36000.76983 * T + 0.0003032 * T * T + (1.914602 - 0.004817 * T) * sind(M) + 0.019993 * sind(2 * M)
    + 0.000289 * sind(3 * M) - 0.00569 - 0.00478 * sind(125.04 - 1934.136 * T);
  return Math.floor((((L % 360) + 360) % 360) / 30);
}
const moonCache = {};
function lunar(y, m, d, tz = 9) {
  const day = Date.UTC(y, m, d) / DAY + 2440588;
  let k = Math.floor((day - 2451550) / 29.530588861) + 1;
  while (newMoonDay(k, tz) > day) k--;
  const id = k + "/" + tz;
  if (!moonCache[id]) {
    const sign = (i) => sunSign(newMoonDay(i, tz), tz);
    const winter = (i) => [7, 8].includes(sign(i)) && [9, 10].includes(sign(i + 1)); // 冬至をふくむ月＝11月
    let a = k; while (!winter(a)) a--;
    let b = k + 1; while (!winter(b)) b++;
    let month = 11, leap = false, used = b - a !== 13;
    for (let i = a + 1; i <= k; i++) {
      leap = !used && sign(i) === sign(i + 1);
      if (leap) used = true; else month = (month % 12) + 1;
    }
    moonCache[id] = { month, leap };
  }
  return { ...moonCache[id], day: day - newMoonDay(k, tz) + 1 };
}
const rokuyo = (d) => { const l = lunar(d.getFullYear(), d.getMonth(), d.getDate()); return ["大安", "赤口", "先勝", "友引", "先負", "仏滅"][(l.month + l.day) % 6]; };

/* ───────── 設定・色・天気 ───────── */
const THEMES = { // [明るいとき, 暗いとき]
  kinari: { n: "きなり", bg: ["#F7F4EC", "#262421"], card: ["#FFFDF7", "#302E2A"], ink: ["#3F3C38", "#E9E3D7"], sub: ["#7D776D", "#A39C90"], sage: ["#4A4640", "#D9D0C0"], on: ["#F7F4EC", "#262421"], clay: ["#8E2F2B", "#DB9187"], sky: ["#56707F", "#96B0BF"], line: ["#DCD5C6", "#423E38"] },
  nordic: { n: "北欧", bg: ["#F5F1E9", "#2A2926"], card: ["#FFFDF8", "#35332F"], ink: ["#3B3A36", "#EFE9DD"], sub: ["#7C766B", "#ADA596"], sage: ["#5F7359", "#9DB195"], on: ["#FFFFFF", "#23221F"], clay: ["#B05F43", "#DD9A80"], sky: ["#53758A", "#94B4C7"], line: ["#E2DACB", "#48443D"] },
  sakura: { n: "さくら", bg: ["#FBF1F0", "#2C2527"], card: ["#FFFCFB", "#393033"], ink: ["#43363A", "#F3E6E8"], sub: ["#80696F", "#B9A3A8"], sage: ["#A8506A", "#E3A0B2"], on: ["#FFFFFF", "#2C2527"], clay: ["#B8483F", "#EB9A8C"], sky: ["#53708F", "#9BB6D0"], line: ["#EDDAD9", "#4B3F43"] },
  umi: { n: "海", bg: ["#EEF4F5", "#1F282C"], card: ["#FBFEFE", "#2A353A"], ink: ["#2F3C42", "#E3EEF1"], sub: ["#63757D", "#98ABB2"], sage: ["#2F6F82", "#7FBFD1"], on: ["#FFFFFF", "#1F282C"], clay: ["#B05F43", "#DD9A80"], sky: ["#4A6FA5", "#94B4E0"], line: ["#D3E0E3", "#3A484E"] },
  mono: { n: "モノトーン", bg: ["#F4F4F2", "#1C1C1C"], card: ["#FFFFFF", "#292929"], ink: ["#2B2B2B", "#F0F0EE"], sub: ["#6E6E6C", "#A3A3A0"], sage: ["#3A3A3A", "#E4E4E0"], on: ["#FFFFFF", "#1C1C1C"], clay: ["#B0483A", "#E29384"], sky: ["#4A6A8C", "#97B5D3"], line: ["#DEDEDA", "#3D3D3B"] },
};
const fileOf = (name) => { const fm = FileManager.local(); return fm.joinPath(fm.documentsDirectory(), name); };
function load(name, def) { try { const fm = FileManager.local(), f = fileOf(name); return fm.fileExists(f) ? { ...def, ...JSON.parse(fm.readString(f)) } : { ...def }; } catch (e) { return { ...def }; } }
const store = (name, v) => FileManager.local().writeString(fileOf(name), JSON.stringify(v));
let S = { look: 1, theme: "kinari", rokuyo: false, week: false, weather: false, set: "", sets: [], tpl: [] };
const theme = () => THEMES[S.theme] || THEMES.kinari;
const css = () => { const t = theme(), v = (i) => Object.keys(t).filter((k) => k !== "n").map((k) => "--" + k + ":" + t[k][i]).join(";"); return ":root{" + v(0) + "}@media(prefers-color-scheme:dark){:root{" + v(1) + "}}"; };
// 選んだセットのカレンダーだけにする（calId で見分ける）
const inSet = (list, name) => { const g = S.sets.find((x) => x.name === name); return g ? list.filter((x) => g.cals.includes(x.calId)) : list; };

const SKY = (c) => (c === 0 ? ["☀️", "快晴"] : c === 1 ? ["🌤", "晴れ"] : c === 2 ? ["⛅", "晴れ時々くもり"] : c === 3 ? ["☁️", "くもり"] : c <= 48 ? ["🌫", "霧"] : c <= 57 ? ["🌧", "霧雨"] : c <= 67 ? ["🌧", "雨"] : c <= 77 ? ["❄️", "雪"] : c <= 82 ? ["🌦", "にわか雨"] : c <= 86 ? ["❄️", "雪"] : ["⛈", "雷雨"]);
// 天気（Open-Meteo）。場所は約10kmに丸めて送る。ウィジェットでは場所を調べず、アプリで覚えた場所を使う
async function weather(inApp) {
  if (!S.weather) return {};
  const w = load("koyomi-weather.json", { at: 0, days: {} });
  try {
    if (Date.now() - w.at > 2 * 3600000) {
      if (inApp) { Location.setAccuracyToThreeKilometers(); const p = await Location.current(); w.lat = p.latitude.toFixed(1); w.lon = p.longitude.toFixed(1); }
      if (w.lat == null) return w.days;
      const q = new Request("https://api.open-meteo.com/v1/forecast?latitude=" + w.lat + "&longitude=" + w.lon + "&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=10");
      q.timeoutInterval = 8;
      const j = (await q.loadJSON()).daily, days = {};
      j.time.forEach((t, i) => { const [y, m, d] = t.split("-").map(Number); days[new Date(y, m - 1, d).getTime()] = { c: j.weather_code[i], hi: Math.round(j.temperature_2m_max[i]), lo: Math.round(j.temperature_2m_min[i]) }; });
      w.days = days; w.at = Date.now(); store("koyomi-weather.json", w);
    }
  } catch (e) { console.log("天気を読めませんでした: " + e); if (inApp && !Object.keys(w.days).length) throw new Error("天気を読めませんでした。位置情報の許可と電波を確かめてください"); }
  return w.days;
}

/* ───────── iPhoneからの読み込み ───────── */
const gridStart = (y, m) => { const f = new Date(y, m, 1); return addDays(f, -f.getDay()); };
const onDay = (s, e, day) => { const a = startOf(day), b = addDays(a, 1); return (s < b && e > a) || (s >= a && s < b); };
const hex = (c) => { try { return "#" + c.color.hex.replace("#", "").slice(0, 6); } catch (e) { return "#7A8B74"; } };

// 祝日カレンダーがいくつも入っていると同じ祝日が並ぶので、1つにまとめる。
// カレンダーごとに終わりの時刻や名前の書き方が少し違うので、そろえてから比べる
function uniq(list) {
  const seen = new Set();
  return list.filter((e) => {
    const s = e.startDate, end = new Date(Math.max(e.endDate.getTime() - 1000, s.getTime()));
    const whole = e.isAllDay || (s.getTime() === startOf(s).getTime() && e.endDate - s >= DAY - 60000);
    if (!whole) return true;
    const name = (e.title || "").normalize("NFKC").replace(/\s|[()「」【】・:]|祝日|休日/g, ""), hol = holidayOf(s);
    const h = hol && hol.replace("休日", "");
    const isHol = h && same(s, end) && (name === h || (h === "振替" && name.includes("振替")) || (hol === "国民の休日" && name === "国民の"));
    const key = startOf(s).getTime() + (isHol ? "/祝日" : "/" + startOf(end).getTime() + "/" + (name || e.title));
    return !seen.has(key) && seen.add(key);
  });
}
async function readEvents(from, to) {
  const list = await CalendarEvent.between(from, to);
  return uniq(list).map((e) => ({
    kind: "event", id: e.identifier, title: e.title || "（無題）", s: e.startDate, e: e.endDate,
    all: e.isAllDay, place: e.location || "", color: hex(e.calendar), cal: e.calendar.title, calId: e.calendar.identifier,
  }));
}
const toRem = (r) => ({
  kind: "rem", id: r.identifier, title: r.title || "（無題）", s: r.dueDate, all: !r.dueDateIncludesTime,
  done: r.isCompleted, color: hex(r.calendar), cal: r.calendar.title, calId: r.calendar.identifier,
});
const isLate = (r, now) => !r.done && !!r.s && (r.all ? startOf(r.s) < startOf(now) : r.s < now);

/* ───────── ウィジェット ───────── */
const dyn = (l, d) => Color.dynamic(new Color(l), new Color(d));
const C = {};
for (const [k, v] of Object.entries({ bg: "bg", ink: "ink", sub: "sub", sage: "sage", clay: "clay", sky: "sky", onSage: "on" })) C[k] = () => dyn(...theme()[v]);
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
    const ring = r.addStack(); ring.size = new Size(10, 10); ring.cornerRadius = 2;
    ring.borderWidth = 1.5; ring.borderColor = x.late ? C.clay() : new Color(x.color);
  } else {
    const slot = r.addStack(); slot.size = new Size(10, size * 2.1); slot.centerAlignContent();
    const bar = slot.addStack(); bar.size = new Size(3, size * 2); bar.cornerRadius = 1; bar.backgroundColor = new Color(x.color);
  }
  const t = r.addStack(); t.layoutVertically();
  put(t, whenLabel(x, now), Font.mediumSystemFont(size - 2), x.late ? C.clay() : C.sub());
  put(t, x.title, Font.mediumSystemFont(size), C.ink());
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
      if (isToday) { p.borderColor = C.clay(); p.borderWidth = 1.5; }
      const t = put(p, String(d.getDate()), isToday ? Font.boldSystemFont(fs) : Font.mediumSystemFont(fs), isToday ? C.clay() : dayColor(d), 1, true);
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

function buildWidget(family, events, rems, now, countOnly, sky) {
  const w = new ListWidget();
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  const list = agenda(events, rems, now, family === "large" ? 2 : 1);
  const todayRems = rems.filter((r) => r.s && startOf(r.s) <= startOf(now)).length;
  const todayEvents = list.filter((x) => x.kind === "event" && same(x.day, now)).length;
  const date = md(now) + "(" + WD[now.getDay()] + ")";
  const counts = "予定" + todayEvents + "・リマインダー" + todayRems;

  const wx = sky ? SKY(sky.c)[0] + " " + sky.hi + "°/" + sky.lo + "°" : "";
  const extra = [holidayOf(now), S.rokuyo ? rokuyo(now) : ""].filter(Boolean).join(" ");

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
    if (sky) put(h, SKY(sky.c)[1].slice(0, 3) + " " + sky.hi + "°", Font.mediumSystemFont(12));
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
    put(h, String(now.getDate()), Font.lightSystemFont(34), dayColor(now));
    put(h, holidayOf(now) || WD[now.getDay()] + "曜日", Font.semiboldSystemFont(12), C.sub()).minimumScaleFactor = 0.7;
    h.addSpacer();
    if (todayRems) put(h, "☐" + todayRems, Font.semiboldSystemFont(12), C.sage());
    w.addSpacer(6);
    const b = w.addStack(); b.layoutVertically(); rows(b, 2, 12, 6);
    w.addSpacer();
    if (wx || S.rokuyo) put(w, [S.rokuyo ? rokuyo(now) : "", wx].filter(Boolean).join("  "), Font.mediumSystemFont(10), C.sub());
    return w;
  }
  if (family === "medium") {
    w.setPadding(12, 12, 10, 14);
    const h = w.addStack(); h.spacing = 14;
    const l = h.addStack(); l.layoutVertically();
    month(l, now, marks, 20, 19, 10);
    const r = h.addStack(); r.layoutVertically();
    const t = r.addStack(); put(t, date, Font.boldSystemFont(14), dayColor(now)); if (S.rokuyo) { t.addSpacer(5); put(t, rokuyo(now), Font.mediumSystemFont(10), C.sub()); }
    t.addSpacer();
    if (wx) { put(t, SKY(sky.c)[0] + sky.hi + "°", Font.mediumSystemFont(11), C.sub()); t.addSpacer(5); }
    if (todayRems) put(t, "☐" + todayRems, Font.semiboldSystemFont(12), C.sage());
    r.addSpacer(5);
    const b = r.addStack(); b.layoutVertically(); rows(b, 3, 11, 4);
    r.addSpacer();
    return w;
  }
  // large / extraLarge
  w.setPadding(16, 16, 14, 16);
  const t = w.addStack(); t.bottomAlignContent();
  put(t, (now.getMonth() + 1) + "月", Font.lightSystemFont(26), C.ink()); t.addSpacer();
  put(t, [date, extra, wx].filter(Boolean).join("  "), Font.semiboldSystemFont(13), C.sub());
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
    // Parameter には「件数」とセットの名前を書ける（例: 件数 しごと）
    const p = String(args.widgetParameter || "").split(/[\s、,]+/), set = (S.sets.find((x) => p.includes(x.name)) || {}).name;
    const events = inSet(await readEvents(from, to), set);
    const rems = inSet((await Reminder.allIncomplete()).map(toRem), set);
    const days = await weather(false);
    w = buildWidget(config.widgetFamily || "medium", events, rems, now, p.includes("件数"), days[startOf(now).getTime()]);
  } catch (e) {
    console.error(e);
    w = new ListWidget();
    const t = w.addText("Scriptableで「" + Script.name() + "」を開き、カレンダーとリマインダーを許可してください");
    t.font = Font.systemFont(11); t.minimumScaleFactor = 0.6;
  }
  Script.setWidget(w);
}

/* ───────── アプリ画面 ───────── */
const REPEAT = { d: () => RecurrenceRule.daily(1), w: () => RecurrenceRule.weekly(1), w2: () => RecurrenceRule.weekly(2), m: () => RecurrenceRule.monthly(1), y: () => RecurrenceRule.yearly(1) };

// 空いている時間を文章にする。終日の予定は「空き」のままにする
function freeText(events, o, now) {
  const out = [];
  for (let i = 0; i < o.days; i++) {
    const d = addDays(startOf(new Date(o.from)), i);
    if (o.weekday && (d.getDay() % 6 === 0 || holidayOf(d))) continue;
    const at = (h) => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x.getTime(); };
    const end = at(o.h2); let t = at(o.h1);
    if (now > t) t = Math.ceil(now.getTime() / 1800000) * 1800000;
    const busy = events.filter((e) => !e.all && e.e > t && e.s < end).sort((a, b) => a.s - b.s), slots = [];
    for (const e of [...busy, { s: new Date(end), e: new Date(end) }]) {
      if (e.s - t >= o.min * 60000) slots.push(hm(new Date(t)) + "〜" + hm(e.s));
      t = Math.max(t, e.e.getTime());
    }
    if (slots.length) out.push(md(d) + "(" + WD[d.getDay()] + ") " + slots.join("、"));
  }
  return out.join("\n") || "空いている時間はありませんでした";
}

async function runApp() {
  const wv = new WebView();
  await wv.loadHTML(HTML.replace("/*THEME*/", css()).replace("/*BAR*/0px", parseInt(Device.systemVersion()) >= 26 ? "112px" : "0px"));
  let shown = new Date(), remMap = {}, evCals = [], rmCals = [], allCals = [], sky = {};
  const pack = (x) => ({ ...x, s: x.s ? x.s.getTime() : null, e: x.e ? x.e.getTime() : null, late: x.kind === "rem" && isLate(x, new Date()) });
  const call = (fn, data) => wv.evaluateJavaScript("window." + fn + "(" + JSON.stringify(data).replace(/\u2028|\u2029/g, " ") + ");0");

  async function send() {
    const y = shown.getFullYear(), m = shown.getMonth(), from = gridStart(y, m - 1), to = addDays(gridStart(y, m + 1), 42);
    const events = await readEvents(from, to);
    const open = await Reminder.allIncomplete(), done = await Reminder.completedDueBetween(from, to);
    remMap = {};
    for (const r of [...open, ...done]) remMap[r.identifier] = r;
    const hol = {}, rok = {};
    for (let d = from; d < to; d = addDays(d, 1)) { const n = holidayOf(d); if (n) hol[d.getTime()] = n; if (S.rokuyo) rok[d.getTime()] = rokuyo(d); }
    const wx = {};
    for (const k of Object.keys(sky)) { const [i, t] = SKY(sky[k].c); wx[k] = { i, t, hi: sky[k].hi, lo: sky[k].lo }; }
    await call("kData", {
      y, m, hol, rok, wx, S, ver: VERSION, css: css(), themes: Object.keys(THEMES).map((k) => ({ id: k, n: THEMES[k].n, c: THEMES[k].sage[0], b: THEMES[k].bg[0] })), allCals,
      items: inSet([...events, ...open.map(toRem), ...done.map(toRem)], S.set).map(pack),
      evCals: evCals.map((c) => ({ id: c.identifier, t: c.title })), rmCals: rmCals.map((c) => ({ id: c.identifier, t: c.title })),
    });
  }
  async function handle(a) {
    if (a.type === "month") { shown = new Date(a.y, a.m, 1); return send(); }
    if (a.type === "toggle") {
      const r = remMap[a.id]; if (!r) return send();
      r.isCompleted = !r.isCompleted; r.save(); return send();
    }
    if (a.type === "settings") {
      const on = a.S.weather && !S.weather; S = { ...S, ...a.S }; store("koyomi-settings.json", S);
      if (!S.weather) sky = {};
      await send();
      if (on) { try { sky = await weather(true); } catch (e) { S.weather = false; store("koyomi-settings.json", S); await send(); throw e; } await send(); }
      return;
    }
    if (a.type === "copy") { Pasteboard.copy(a.text); return; }
    if (a.type === "icon") { Pasteboard.copy("scriptable:///run/" + encodeURIComponent(Script.name())); Safari.open("shortcuts://create-shortcut"); return; }
    if (a.type === "search") {
      const now = new Date(), q = a.q.toLowerCase();
      const ev = uniq(await CalendarEvent.between(addDays(now, -365), addDays(now, 365))).filter((e) => [e.title, e.location, e.notes].join("\n").toLowerCase().includes(q));
      const rm = (await Reminder.allIncomplete()).filter((x) => [x.title, x.notes].join("\n").toLowerCase().includes(q)).map(toRem);
      const list = [...ev.map((e) => ({ kind: "event", title: e.title || "（無題）", s: e.startDate, all: e.isAllDay, place: e.location || "", color: hex(e.calendar), cal: e.calendar.title })), ...rm];
      const far = (x) => (x.s ? Math.abs(x.s - now) + (x.s < startOf(now) ? 400 * DAY : 0) : 0); // これから先を近い順に、そのあと過去
      return call("kFound", list.sort((x, y) => far(x) - far(y)).slice(0, 50).map(pack));
    }
    if (a.type === "free") return call("kFree", freeText(await readEvents(new Date(a.from), addDays(new Date(a.from), a.days)), a, new Date()));
    if (a.type === "open") { Safari.open("calshow:" + Math.floor(a.t / 1000 - 978307200)); return; }
    if (a.type === "add") {
      if (a.kind === "event") {
        const e = new CalendarEvent();
        e.title = a.title; e.isAllDay = a.all; e.startDate = new Date(a.s); e.endDate = new Date(a.e);
        e.calendar = evCals.find((c) => c.identifier === a.cal) || (await Calendar.defaultForEvents());
        if (a.note) e.notes = a.note;
        if (a.place) e.location = a.place;
        if (REPEAT[a.rep]) e.addRecurrenceRule(REPEAT[a.rep]());
        e.save();
      } else {
        const r = new Reminder();
        r.title = a.title; r.calendar = rmCals.find((c) => c.identifier === a.cal) || (await Calendar.defaultForReminders());
        if (a.s) { r.dueDate = new Date(a.s); r.dueDateIncludesTime = !a.all; }
        if (a.note) r.notes = a.note;
        if (a.s && REPEAT[a.rep]) r.addRecurrenceRule(REPEAT[a.rep]());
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
    const cals = async (all, rem) => (await all()).map((c) => ({ id: c.identifier, t: c.title, color: hex({ color: c.color }), rem }));
    allCals = [...(await cals(() => Calendar.forEvents(), false)), ...(await cals(() => Calendar.forReminders(), true))];
    await send();
    if (S.weather) weather(true).then((d) => { sky = d; return send(); }).catch((e) => call("kError", String(e.message || e)));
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
:root{--top:max(env(safe-area-inset-top,0px),/*BAR*/0px)}
</style><style id="theme">/*THEME*/</style><style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;color:var(--ink);font:16px "Klee One",Klee,"Hiragino Sans",sans-serif;font-weight:600;-webkit-user-select:none;user-select:none;background:var(--bg) linear-gradient(color-mix(in srgb,var(--line) 42%,transparent) 1px,transparent 1px) 0 0/15px 15px;background-image:linear-gradient(color-mix(in srgb,var(--line) 42%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--line) 42%,transparent) 1px,transparent 1px)}
button{font:inherit;color:inherit;background:none;border:0;padding:0}
main{padding:calc(10px + var(--top)) 10px calc(110px + env(safe-area-inset-bottom));max-width:620px;margin:auto}
header{padding-left:4px;display:flex;align-items:center;gap:2px;margin-bottom:12px}
h1{font-size:40px;line-height:1;margin:0;flex:1;font-weight:400;display:flex;align-items:baseline;gap:10px}h1 small{white-space:nowrap;font-size:13px;color:var(--sub);font-weight:400;letter-spacing:.5px}
.nav{width:36px;height:44px;display:grid;place-items:center;color:var(--ink)}.nav svg,.fab svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.now{height:44px;padding:0 6px;font-size:14px;white-space:nowrap}.men{height:32px;margin-left:4px;padding:0 9px;border:1px solid var(--sub);border-radius:6px}
.g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}.w{text-align:center;font-size:12px;color:var(--sub);padding:5px 0;font-weight:400}#wd{border-top:1.2px solid var(--ink)}#cal2{position:relative;padding-right:16px}#tabs{position:absolute;right:-10px;top:30px;display:grid;gap:5px}.tab{width:19px;height:46px;border-radius:5px 0 0 5px;background:color-mix(in srgb,var(--line) 75%,var(--sub));color:var(--bg);font-size:11px;justify-self:end;transition:width .2s ease}.tab.on{background:var(--clay);width:24px}
.d{height:76px;display:flex;flex-direction:column;align-items:stretch;gap:1.5px;padding:2px 1px 0;font-weight:500;border-top:1px solid var(--line);overflow:hidden}
.d b{width:28px;height:22px;border-radius:11px;display:grid;place-items:center;align-self:center;font-weight:400;font-size:16px;flex:none}
.out{opacity:.3}.sun{color:var(--clay)}.sat{color:var(--sky)}.sel{background:color-mix(in srgb,var(--ink) 6%,transparent)}.today b{position:relative}.ring{position:absolute;left:50%;top:-2px;width:34px;height:29px;margin-left:-16px;fill:none;stroke:var(--clay);stroke-width:1.7;stroke-linecap:round;pointer-events:none}
.c{font-size:10px;line-height:15px;height:15px;flex:none;padding:0 1px 0 2px;text-align:left;white-space:nowrap;overflow:hidden;color:var(--ink);font-weight:600;background:linear-gradient(transparent 42%,color-mix(in srgb,color-mix(in srgb,var(--c) 58%,var(--line)) 48%,transparent) 42% 94%,transparent 94%);-webkit-mask:linear-gradient(90deg,#000 calc(100% - 9px),transparent)}
.c.m{background:none}.c.m::before{content:"";display:inline-block;width:6px;height:6px;border:1.2px solid var(--ink);border-radius:1px;margin-right:2px;vertical-align:.5px}.c.m.fin::before{background:var(--sub)}.c.fin{color:var(--sub);text-decoration:line-through;opacity:.7}.more{font-size:10px;line-height:15px;color:var(--sub);text-align:center}
h2{font-size:19px;margin:26px 4px 8px;font-weight:600}h2 span{color:var(--clay);font-size:13px;margin-left:10px;font-weight:400}
.card{border-top:1px solid var(--ink)}
.r{display:flex;align-items:center;gap:10px;min-height:54px;padding:7px 4px;width:100%;text-align:left;border-bottom:1px solid var(--line)}.tm{width:50px;flex:none;font-size:15px;font-weight:400;color:var(--sub);line-height:1.25}.tm small{display:block;font-size:11px}.late .tm{color:var(--clay)}
.bar{width:3px;height:30px;margin:0 12px 0 9px;flex:none}.ck{width:44px;height:44px;margin:-4px -10px;display:grid;place-items:center;flex:none}
.ck i{width:20px;height:20px;border-radius:3px;border:1.5px solid;display:grid;place-items:center;font-style:normal;font-size:14px;line-height:1}
.t{flex:1;min-width:0}.t div{font-weight:600;overflow-wrap:anywhere}.t small{color:var(--sub);font-size:12.5px;font-weight:400}.late small{color:var(--clay)}
.done .t div{text-decoration:line-through;color:var(--sub);font-weight:400}.none{padding:18px 4px;color:var(--sub);font-weight:400}
.fab{position:fixed;right:22px;bottom:calc(20px + env(safe-area-inset-bottom));width:58px;height:58px;border-radius:50%;background:var(--sage);color:var(--on);display:grid;place-items:center;box-shadow:0 3px 10px #0002;z-index:3}.fab svg{width:24px;height:24px}.fab:active{transform:scale(.93)}
.big{flex:1;height:50px;border-radius:8px;background:var(--sage);color:var(--on);font-weight:600}.big.b{background:none;color:var(--ink);border:1px solid var(--sub)}.seg{display:flex;border-bottom:1px solid var(--line)}.seg button{flex:1;height:42px;color:var(--sub);font-weight:400;border-bottom:2px solid transparent;margin-bottom:-1px}.seg .on{color:var(--ink);font-weight:600;border-color:var(--clay)}
.dim{position:fixed;inset:0;background:#0007;display:flex;align-items:flex-end;z-index:5;visibility:hidden;opacity:0;transition:opacity .22s ease,visibility 0s .3s}.dim.on{visibility:visible;opacity:1;transition:opacity .22s ease}
.dim>*{transform:translateY(100%);transition:transform .32s cubic-bezier(.22,.9,.3,1);-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.dim.on>*{transform:none}
#view{overflow:hidden;touch-action:pan-y;transition:height .25s ease}#track{display:flex;align-items:flex-start;width:300%;transform:translate3d(-33.3333%,0,0);will-change:transform}#track>.g{width:33.3333%;flex:none}
@keyframes in{from{opacity:0;transform:translateY(8px)}}@keyframes pop{50%{transform:scale(1.35)}}
.in{animation:in .24s ease both}.pop{animation:pop .28s ease}
button{transition:transform .12s ease,opacity .12s ease}button:active{opacity:.6}.big:active,.chip:active,.now:active,.nav:active{transform:scale(.95)}
.d b{transition:background .18s ease,box-shadow .18s ease}
.shut{float:right;width:44px;height:44px;margin:-10px -8px -8px 0;font-size:22px;color:var(--sub);font-weight:400}
.plus{float:right;color:var(--sage);font-size:14px;font-weight:700;height:32px;margin:-6px 0;padding:0 8px}
.steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.step{background:var(--card);border:1px solid var(--line);border-radius:8px;font-weight:400;padding:12px 10px;font-size:13px;line-height:1.5}.step svg{display:block;width:100%;height:150px;margin-bottom:8px}.step b{color:var(--sage)}
svg text{font:600 8px "Klee One",-apple-system,"Hiragino Sans","Noto Sans CJK JP",sans-serif;fill:var(--ink)}svg .wt{fill:var(--on)}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition-duration:.01s!important}}

form,.sheet{background:var(--bg);width:100%;max-width:620px;margin:auto auto 0;border-radius:14px 14px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom));display:grid;gap:10px;max-height:calc(100vh - 20px - var(--top));overflow:auto}
form h3,.sheet h3{margin:0 0 2px;font-size:18px}.two{display:flex;gap:10px}.two>*{flex:1;min-width:0}
.gw{grid-template-columns:18px repeat(7,minmax(0,1fr))}.wk{font-size:9px;color:var(--sub);text-align:center;padding-top:7px;border-top:1px solid var(--line)}
.dh{display:flex;align-items:center;justify-content:center;height:22px;flex:none}.dh small{font-size:9px;line-height:10px;font-weight:500;color:var(--sub);margin-left:1px}.dh small i{display:block;font-style:normal;font-size:10px;line-height:12px}
.wide .d b{width:23px;font-size:14px}
h2 em{font-style:normal;color:var(--sub);font-size:13px;margin-left:8px;font-weight:500}
.chips{display:flex;gap:8px;overflow-x:auto;padding:1px;flex:none}.chip{flex:none;height:36px;padding:0 13px;border-radius:6px;background:var(--card);font-size:14px;border:1px solid var(--line)}.chip.on{background:var(--sage);color:var(--on);border-color:var(--sage)}
.quick{border:0!important;border-bottom:1.5px solid var(--ink)!important;border-radius:0!important;background:none!important;padding:0 4px!important}.link{color:var(--sage);font-weight:600;font-size:14px;height:36px}
.sheet h4{margin:10px 2px 0;font-size:13px;color:var(--sub)}.sheet p{margin:0 2px;font-size:12px;color:var(--sub);line-height:1.6}.sheet .r{min-height:48px}
.foot{position:sticky;bottom:calc(-18px - env(safe-area-inset-bottom));background:var(--bg);padding:8px 0 calc(18px + env(safe-area-inset-bottom));margin-bottom:calc(-18px - env(safe-area-inset-bottom))}
.sw2{width:14px;height:14px;border-radius:50%;flex:none}textarea.txt{height:150px;padding:12px 14px;line-height:1.7;resize:none;font-size:15px}
.f{position:relative;display:flex;align-items:center;justify-content:space-between;height:50px;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:0 13px;overflow:hidden}
.f span{color:var(--sub);font-size:13px}.f input[type=date],.f input[type=time],.f select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px}
.txt{height:50px;width:100%;border:1px solid var(--line);border-radius:6px;background:var(--card);color:inherit;font:inherit;padding:0 14px;-webkit-user-select:text;user-select:text;outline-color:var(--sage)}
.sw{width:22px;height:22px;accent-color:var(--sage);margin-right:4px}.off{display:none!important}
#msg{position:fixed;left:14px;right:14px;top:calc(10px + var(--top));background:var(--ink);color:var(--bg);border-radius:8px;padding:13px 16px;font-size:14px;display:none;z-index:9;animation:in .22s ease}
</style></head><body><main>
<header><h1 id="ttl"></h1><button class="now" id="now">今日</button><button class="nav" id="prev" aria-label="前の月"><svg viewBox="0 0 24 24"><path d="M14.500 5l-7 7 7 7"/></svg></button><button class="nav" id="next" aria-label="次の月"><svg viewBox="0 0 24 24"><path d="M9.500 5l7 7-7 7"/></svg></button><button class="now men" id="menu">メニュー</button></header>
<div class="chips off" id="sets" style="margin:0 6px 8px"></div>
<div id="cal2"><div class="g" id="wd"></div><div id="view"><div id="track"></div></div><div id="tabs"></div></div><div id="lists"><p class="none">読み込んでいます…</p></div></main>
<button class="fab" id="addE" aria-label="追加"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
<div class="dim" id="dim"><form id="form"><h3 id="ft" class="off"></h3><div class="seg"><button type="button" id="segE">予定</button><button type="button" id="segR">リマインダー</button></div>
<input class="txt quick" id="quick" autocomplete="off">
<div class="chips off" id="tpls"></div>
<input class="txt" id="title" placeholder="タイトル" autocomplete="off">
<label class="f" id="rowDue"><b>期限をつける</b><input class="sw" type="checkbox" id="due" checked></label>
<label class="f" id="rowDate"><span>日付</span><b id="dateL"></b><input type="date" id="date"></label>
<label class="f" id="rowAll"><b id="allT">終日</b><input class="sw" type="checkbox" id="all"></label>
<div class="two" id="rowTime"><label class="f"><span id="fromT">開始</span><b id="fromL"></b><input type="time" id="from"></label><label class="f" id="rowTo"><span>終了</span><b id="toL"></b><input type="time" id="to"></label></div>
<div class="two"><label class="f" id="rowRep"><span>くり返し</span><b id="repL"></b><select id="rep"><option value="">なし</option><option value="d">毎日</option><option value="w">毎週</option><option value="w2">2週ごと</option><option value="m">毎月</option><option value="y">毎年</option></select></label><label class="f"><span>追加先</span><b id="calL"></b><select id="cal"></select></label></div>
<input class="txt" id="place" placeholder="場所" autocomplete="off">
<input class="txt" id="note" placeholder="メモ" autocomplete="off">
<button type="button" class="link" id="keep">☆ よく使う内容として保存</button>
<div class="two foot"><button type="button" class="big b" id="cancel">やめる</button><button type="submit" class="big">追加する</button></div></form></div>
<div class="dim" id="dim2"><div class="sheet" id="sheet"></div></div>
<div id="msg"></div>
<script>
(function(){
var $=function(i){return document.getElementById(i)},W=['日','月','火','水','木','金','土'],q=[],wait=null,data=null,kind='event';
var day0=function(t){var d=new Date(t);d.setHours(0,0,0,0);return d},plus=function(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x};
var p2=function(n){return String(n).padStart(2,'0')},hm=function(t){var d=new Date(t);return d.getHours()+':'+p2(d.getMinutes())};
var sel=day0(Date.now()),view={y:sel.getFullYear(),m:sel.getMonth()};
function post(o){o=JSON.stringify(o);if(wait){var w=wait;wait=null;w(o)}else q.push(o)}
window.kWait=function(cb){if(q.length)cb(q.shift());else wait=cb};
var busy=false,held=null;
window.kData=function(d){if(busy){held=d;return}data=d;byDay={};$('theme').textContent=d.css;setBar();draw();if(dayOpen&&$('dim2').classList.contains('on'))daySheet(true)};
function free1(){busy=false;if(held){var h=held;held=null;window.kData(h)}}
var mt;window.kError=function(s){toast(s,8000)};window.kAdded=function(k){toast(k==='event'?'予定を追加しました':'リマインダーを追加しました',2000)};
function toast(s,ms){$('msg').textContent=s;$('msg').style.display='block';clearTimeout(mt);mt=setTimeout(function(){$('msg').style.display='none'},ms)}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function hits(x,d){var a=+d,b=+plus(d,1);if(x.s==null)return false;return x.kind==='event'?((x.s<b&&x.e>a)||(x.s>=a&&x.s<b)):(x.s>=a&&x.s<b)}
W.forEach(function(w,i){$('wd').appendChild(el('div','w'+(i===0?' sun':i===6?' sat':''),w))});
function weekNo(t){var y=new Date(t.getFullYear(),0,1);return Math.floor(Math.round((t-y)/864e5)/7)+1}
var MON=['睦月','如月','弥生','卯月','皐月','水無月','文月','葉月','長月','神無月','霜月','師走'],byDay={};
function on(d){var k=+d;return byDay[k]||(byDay[k]=(data?data.items:[]).filter(function(x){return hits(x,d)}).sort(function(a,z){return (!!a.done-!!z.done)||(z.all-a.all)||(a.s-z.s)}))}
function pane(y,m){
  var f=new Date(y,m,1),g=plus(f,-f.getDay()),wk=data&&data.S.week,wide=data&&(data.S.rokuyo||data.S.weather),today=+day0(Date.now()),mo=f.getMonth();
  var grid=el('div','g'+(wk?' gw':'')+(wide?' wide':''));
  for(var i=0;i<42;i++){(function(d,i){
    if(i>=35&&plus(g,35).getMonth()!==mo)return;if(wk&&i%7===0)grid.appendChild(el('div','wk',weekNo(plus(d,4))));
    var out=d.getMonth()!==mo,hol=data&&data.hol[+d],b=el('button','d'+(out?' out':'')+(d.getDay()===0||hol?' sun':d.getDay()===6?' sat':'')+(+d===+sel&&!out?' sel':'')+(+d===today?' today':''));
    b.setAttribute('data-d',+d);var dh=el('div','dh');dh.appendChild(el('b','',d.getDate()));b.appendChild(dh);
    if(+d===today)dh.firstChild.insertAdjacentHTML('beforeend','<svg class="ring" viewBox="0 0 40 34"><path d="M30 5C20 0 6 4 4 15s10 16 20 14 14-12 10-19S20 1 13 5"/></svg>');
    var rk=data&&data.rok[+d],wx=data&&data.wx[+d];if(wide){var sm=el('small','',rk||'');if(wx)sm.appendChild(el('i','',wx.i));dh.appendChild(sm)}
    // 3行まで。多い日は2件と「ほか○」
    var own=on(d);
    own.slice(0,own.length>3?2:3).forEach(function(x){var k=el('span','c'+(x.kind==='rem'?' m':'')+(x.done?' fin':''),x.title);k.style.setProperty('--c',x.color);b.appendChild(k)});
    if(own.length>3)b.appendChild(el('span','more','ほか'+(own.length-2)));
    grid.appendChild(b)
  })(plus(g,i),i)}
  return grid}
function draw(){
  $('ttl').textContent=(view.m+1);$('ttl').appendChild(el('small','',MON[view.m]+'　'+view.y));
  var tb=$('tabs');tb.textContent='';[-1,0,1,2,3,4,5].forEach(function(n){var d=new Date(view.y,view.m+n,1),b=el('button','tab'+(n?'':' on'),d.getMonth()+1);b.setAttribute('aria-label',(d.getMonth()+1)+'月');b.onclick=function(){if(fin)fin();if(Math.abs(n)===1)slide(n);else if(n)go(d.getFullYear(),d.getMonth())};tb.appendChild(b)});
  var wk=data&&data.S.week,t=$('track');$('wd').classList.toggle('gw',!!wk);
  if(!!wk!==!!$('wd').querySelector('.w0')){if(wk)$('wd').insertBefore(el('div','w0'),$('wd').firstChild);else $('wd').querySelector('.w0').remove()}
  t.style.transition='none';t.style.transform='';t.textContent='';
  [-1,0,1].forEach(function(n){t.appendChild(pane(view.y,view.m+n))});
  $('view').style.height=t.children[1].offsetHeight+'px';lists()}
function info(d){var w=data.wx[+d];return [data.rok[+d],w&&w.i+' '+w.t+' '+w.hi+'°/'+w.lo+'°'].filter(Boolean).join('　')}
function name(d){return (d.getMonth()+1)+'月'+d.getDate()+'日（'+W[d.getDay()]+'）'}
function order(d){return on(d).slice().sort(function(a,b){return (b.all-a.all)||(a.s-b.s)})}
function lists(move){
  if(!data)return;var L=$('lists'),items=data.items;L.textContent='';
  sec(L,name(sel),data.hol[+sel],order(sel),'予定はありません',info(sel));
  var late=items.filter(function(x){return x.late&&!hits(x,sel)}).sort(function(a,b){return b.s-a.s});
  if(late.length)sec(L,'期限がすぎたリマインダー',null,late);
  var free=items.filter(function(x){return x.kind==='rem'&&x.s==null});if(free.length)sec(L,'期限のないリマインダー',null,free);
  L.className=move?'in':'';
}
function pick(d){sel=d;[].forEach.call($('track').querySelectorAll('.d'),function(b){b.classList.toggle('sel',+b.getAttribute('data-d')===+d&&!b.classList.contains('out'))});lists(true)}
var dayOpen=false;
// 日付を押したとき：その日の予定と、追加のボタン
function daySheet(keep){
  var y=$('sheet').scrollTop,s=sheet(name(sel)),t=[data.hol[+sel],info(sel)].filter(Boolean).join('　');dayOpen=true;
  if(t)s.appendChild(el('p','',t));var c=el('div','card');s.appendChild(c);rows(c,order(sel),'予定はありません');
  var d=el('div','two foot'),a=el('button','big','＋ この日に追加');a.onclick=function(){openForm('event')};d.appendChild(a);s.appendChild(d);
  if(keep){s.classList.remove('in');s.scrollTop=y}}
function sec(L,title,hol,list,empty,info){
  var h=el('h2','',title);if(hol)h.appendChild(el('span','',hol));if(info)h.appendChild(el('em','',info));if(empty){var pl=el('button','plus','＋ 追加');pl.onclick=function(){openForm('event')};h.insertBefore(pl,h.firstChild)}L.appendChild(h);var c=el('div','card');L.appendChild(c);rows(c,list,empty)}
function rows(c,list,empty){
  if(!list.length)c.appendChild(el('div','none',empty));
  list.forEach(function(x){
    var ev=x.kind==='event',r=el(ev?'button':'div','r'+(x.done?' done':'')+(x.late?' late':'')),t=el('div','t'),sub;
    // 左に時刻、つぎに色の線か四角、右に名前
    var dt=x.s==null?null:new Date(x.s),far=dt&&x.late&&!hits(x,sel),tm=el('div','tm',!dt?'':far?(dt.getMonth()+1)+'/'+dt.getDate():x.all?(ev?'終日':''):hm(dt));
    if(ev&&!x.all)tm.appendChild(el('small','',hm(x.e)));else if(far&&!x.all)tm.appendChild(el('small','',hm(dt)));r.appendChild(tm);
    if(ev){var b=el('i','bar');b.style.background='color-mix(in srgb,'+x.color+' 70%,var(--line))';r.appendChild(b);r.onclick=function(){evSheet(x)};sub=x.place}
    else{var k=el('button','ck');k.setAttribute('aria-label',x.done?'未完了に戻す':'完了にする');var i=el('i','',x.done?'✓':'');if(x.done){i.style.background='var(--sub)';i.style.borderColor='var(--sub)';i.style.color='var(--bg)'}
      k.appendChild(i);k.onclick=function(){k.onclick=null;i.textContent=x.done?'':'✓';i.classList.add('pop');post({type:'toggle',id:x.id})};r.appendChild(k);sub=(x.late?'期限すぎ　':'')+x.cal}
    t.appendChild(el('div','',x.title));if(sub)t.appendChild(el('small','',sub));r.appendChild(t);c.appendChild(r)})
}
function go(y,m,keep){var d=new Date(y,m,1);view={y:d.getFullYear(),m:d.getMonth()};if(!keep&&(sel.getMonth()!==view.m||sel.getFullYear()!==view.y)){var n=new Date();sel=n.getMonth()===view.m&&n.getFullYear()===view.y?day0(n):d}
  draw();$('lists').className='in';ask()}
var at;function ask(){clearTimeout(at);at=setTimeout(function(){post({type:'month',y:view.y,m:view.m})},120)}
// 月をめくる。指の動きの続きから、すべって止まる
var fin=null;
function slide(n,ms){
  if(fin)fin();busy='anim';var t=$('track');ms=ms||300;
  $('view').style.height=t.children[1+n].offsetHeight+'px';
  t.style.transition='transform '+ms+'ms cubic-bezier(.22,.8,.3,1)';t.style.transform='translate3d('+(-33.3333*(1+n))+'%,0,0)';
  var tm=setTimeout(function(){fin()},ms+10);
  fin=function(){fin=null;clearTimeout(tm);if(n)go(view.y,view.m+n);else t.style.transition='none';free1()}}
$('prev').onclick=function(){slide(-1)};$('next').onclick=function(){slide(1)};
$('now').onclick=function(){if(fin)fin();var n=day0(Date.now()),k=(n.getFullYear()-view.y)*12+n.getMonth()-view.m;sel=n;if(k===0)pick(n);else if(Math.abs(k)===1)slide(k);else go(n.getFullYear(),n.getMonth())};
(function(){
  var v=$('view'),x0,y0,t0,dx=0,mode=0,moved=false;
  v.addEventListener('touchstart',function(e){if(e.touches.length>1)return;if(fin)fin();moved=false;mode=0;busy='drag';x0=e.touches[0].clientX;y0=e.touches[0].clientY;dx=0},{passive:true});
  v.addEventListener('touchmove',function(e){
    if(mode===2)return;var x=e.touches[0].clientX-x0,y=e.touches[0].clientY-y0;
    if(!mode){if(Math.abs(x)<7&&Math.abs(y)<7)return;if(Math.abs(y)>Math.abs(x)*1.2){mode=2;return}mode=1;moved=true;x0+=x;t0=e.timeStamp;x=0;$('track').style.transition='none'}
    e.preventDefault();dx=x;$('track').style.transform='translate3d(calc(-33.3333% + '+dx+'px),0,0)'},{passive:false});
  function end(e){if(mode!==1){mode=2;if(busy==='drag')free1();return}mode=2;var w=v.offsetWidth,sp=Math.abs(dx)/Math.max(e.timeStamp-t0,1),n=Math.abs(dx)>w*.28||(sp>.25&&Math.abs(dx)>18)?(dx<0?1:-1):0;slide(n,n?Math.max(170,Math.min(300,(w-Math.abs(dx))/Math.max(sp,1))):200)}
  v.addEventListener('touchend',end);v.addEventListener('touchcancel',end);
  v.addEventListener('click',function(e){var b=e.target.closest('.d');if(!b||moved||busy||!data)return;var d=new Date(+b.getAttribute('data-d'));if(b.classList.contains('out')){sel=d;go(d.getFullYear(),d.getMonth(),true)}else pick(d);daySheet()})
})();
function sync(){
  var d=$('date').value.split('-').map(Number),ev=kind==='event',due=ev||$('due').checked,all=$('all').checked,dt=new Date(d[0],d[1]-1,d[2]);
  $('dateL').textContent=d[1]+'月'+d[2]+'日（'+W[dt.getDay()]+'）';$('fromL').textContent=$('from').value;$('toL').textContent=$('to').value;
  $('repL').textContent=$('rep').selectedOptions[0].textContent;$('rowRep').classList.toggle('off',!due);var s=$('cal').selectedOptions[0];$('calL').textContent=s?s.textContent:'';
  $('rowDue').classList.toggle('off',ev);$('rowDate').classList.toggle('off',!due);$('rowAll').classList.toggle('off',!due);
  $('rowTime').classList.toggle('off',!due||(ev?all:!all));$('rowTo').classList.toggle('off',!ev)}
function openForm(k,v){
  if(!data)return;$('dim2').classList.remove('on');kind=k;$('segE').className=k==='event'?'on':'';$('segR').className=k==='event'?'':'on';var ev=k==='event',n=new Date(),h=Math.min(n.getHours()+1,22);$('ft').textContent=ev?'予定を追加':'リマインダーを追加';
  $('form').reset();$('title').value='';$('date').value=sel.getFullYear()+'-'+p2(sel.getMonth()+1)+'-'+p2(sel.getDate());$('from').value=p2(h)+':00';$('to').value=p2(h+1)+':00';
  $('allT').textContent=ev?'終日':'時刻も決める';$('fromT').textContent=ev?'開始':'時刻';
  $('cal').textContent='';(ev?data.evCals:data.rmCals).forEach(function(c){var o=el('option','',c.t);o.value=c.id;$('cal').appendChild(o)});
  $('quick').value='';$('quick').placeholder=ev?'かんたん入力：明日14時 歯医者':'かんたん入力：金曜まで 書類を出す';
  $('place').classList.toggle('off',!ev);
  if(v)fill(v);tpls();sync();$('dim').classList.add('on');$('form').scrollTop=0}
function fill(v){
  if(v.title!=null)$('title').value=v.title;if(v.place!=null)$('place').value=v.place;if(v.note!=null)$('note').value=v.note;
  if(v.date)$('date').value=v.date;if(v.from)$('from').value=v.from;if(v.to)$('to').value=v.to;if(v.rep!=null)$('rep').value=v.rep;
  if(v.all!=null)$('all').checked=kind==='event'?v.all:!v.all;if(v.due!=null)$('due').checked=v.due;
  if(v.cal&&[].some.call($('cal').options,function(o){return o.value===v.cal}))$('cal').value=v.cal}
function tpls(){
  var l=data.S.tpl.filter(function(t){return t.kind===kind}),c=$('tpls');c.textContent='';c.classList.toggle('off',!l.length);
  l.forEach(function(t){var b=el('button','chip','☆ '+t.title);b.type='button';b.onclick=function(){fill(t);sync()};c.appendChild(b)})}
// 「明日14時〜15時 歯医者 @駅前」のような文から、日付・時刻・くり返し・場所を読む
function parse(t,now){
  var v={},D=null,m,base=day0(now),wd='日月火水木金土';
  t=' '+t.replace(/[０-９]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248)}).replace(/：/g,':').replace(/[／]/g,'/').replace(/＠/g,'@').replace(/[~～]/g,'〜').replace(/　/g,' ')+' ';
  function eat(re,f){m=t.match(re);if(!m)return false;if(f(m)===false)return false;t=t.replace(m[0],' ');return true}
  function day(n){return plus(base,n)}
  function near(mo,d){var x=new Date(base.getFullYear(),mo,d);if(x.getDate()!==d)return false;if(x<base)x=new Date(base.getFullYear()+1,mo,d);D=x}
  eat(/\s@(\S+)/,function(m){v.place=m[1]});
  eat(/毎日/,function(){v.rep='d'})||eat(/(毎週|隔週)(?:の?([日月火水木金土])曜?日?)?/,function(m){v.rep=m[1]==='毎週'?'w':'w2';if(m[2])D=day((wd.indexOf(m[2])-base.getDay()+7)%7)})
  ||eat(/毎月(?:の?(\d{1,2})日)?/,function(m){v.rep='m';if(m[1]){var x=new Date(base.getFullYear(),base.getMonth(),+m[1]);if(x<base)x=new Date(base.getFullYear(),base.getMonth()+1,+m[1]);D=x}})||eat(/毎年/,function(){v.rep='y'});
  if(!D)eat(/(\d{1,2})月(\d{1,2})日(?:[（(][日月火水木金土][)）])?/,function(m){return near(m[1]-1,+m[2])})||eat(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?:[（(][日月火水木金土][)）])?/,function(m){return near(m[1]-1,+m[2])})
  ||eat(/(\d{1,3})日後/,function(m){D=day(+m[1])})||eat(/(\d{1,2})週間後/,function(m){D=day(7*m[1])})
  ||eat(/しあさって/,function(){D=day(3)})||eat(/明後日|あさって/,function(){D=day(2)})||eat(/明日|あした/,function(){D=day(1)})||eat(/今日|きょう/,function(){D=day(0)})
  ||eat(/(今週|来週|再来週)の?([日月火水木金土])(?:曜日?|(?=[\s\d]))/,function(m){var mon=day(-((base.getDay()+6)%7));D=plus(mon,{'今週':0,'来週':7,'再来週':14}[m[1]]+(wd.indexOf(m[2])+6)%7)})
  ||eat(/([日月火水木金土])曜日?/,function(m){D=day((wd.indexOf(m[1])-base.getDay()+7)%7)})
  ||eat(/(?:^|\s)(\d{1,2})日(?!間)/,function(m){var x=new Date(base.getFullYear(),base.getMonth(),+m[1]);if(x<base)x=new Date(base.getFullYear(),base.getMonth()+1,+m[1]);if(x.getDate()!==+m[1])return false;D=x});
  var T='(午前|午後|朝|夜|夕方)?の?(\\d{1,2})(?::(\\d{2})|時(?:(\\d{1,2})分|(半))?)';
  // 時刻は分で数える。「3時」のように1〜6時で午前と書いていなければ午後とみなす
  function mins(a,h,c,mi,half,pm){h=+h;var x=+(c||mi||(half?30:0));if(h>24||x>59)return null;if((a==='午後'||a==='夜'||a==='夕方'||(!a&&pm))&&h<12)h+=12;else if(!a&&c==null&&h>=1&&h<=6)h+=12;return Math.min(h*60+x,1439)}
  var a=null,b=null;
  if(!eat(new RegExp(T+'\\s*(?:〜|-|から)\\s*'+T+'(?:まで)?'),function(m){a=mins(m[1],m[2],m[3],m[4],m[5]);b=mins(m[6],m[7],m[8],m[9],m[10],/後|夜|夕/.test(m[1]||''));if(a==null||b==null){a=b=null;return false}if(b<=a&&b+720<1440)b+=720}))
    eat(new RegExp(T+'(?:から|に|まで)?'),function(m){a=mins(m[1],m[2],m[3],m[4],m[5]);if(a==null)return false});
  if(a!=null&&b==null)eat(/(\d{1,2})時間(半)?|(\d{1,3})分間?/,function(m){b=Math.min(a+(m[3]?+m[3]:m[1]*60+(m[2]?30:0)),1439)});
  var f=function(n){return p2(Math.floor(n/60))+':'+p2(n%60)};
  if(D)v.date=D.getFullYear()+'-'+p2(D.getMonth()+1)+'-'+p2(D.getDate());
  if(a!=null){v.all=false;v.from=f(a);v.to=f(b==null||b<=a?Math.min(a+60,1439):b);if(!D)v.date=base.getFullYear()+'-'+p2(base.getMonth()+1)+'-'+p2(base.getDate())}
  else if(D||/終日/.test(t))v.all=true;
  v.title=t.replace(/終日/,' ').replace(/^\s*(の|に|は|まで(に)?|、)\s*/,'').replace(/\s+/g,' ').trim();return v}
window.kParse=parse;
$('quick').addEventListener('input',function(){if(!$('quick').value.trim())return;fill(Object.assign({rep:'',place:'',due:true},parse($('quick').value,Date.now())));sync()});
$('quick').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('quick').blur()}});
$('keep').onclick=function(){
  var t=$('title').value.trim();if(!t){toast('タイトルを入れてください',2000);return}
  var n={kind:kind,title:t,all:kind==='event'?$('all').checked:!$('all').checked,from:$('from').value,to:$('to').value,cal:$('cal').value,place:$('place').value.trim(),note:$('note').value.trim(),rep:$('rep').value};
  if(kind==='rem')n.due=$('due').checked;
  save({tpl:data.S.tpl.filter(function(x){return x.kind!==kind||x.title!==t}).concat(n)});tpls();toast('「'+t+'」を保存しました。次からは☆を押すだけです',3000)};
function save(o){Object.assign(data.S,o);post({type:'settings',S:o})}

/* メニュー */
function sheet(title){var s=$('sheet');s.textContent='';dayOpen=false;var h=el('h3','',title),x=el('button','shut','✕');x.setAttribute('aria-label','とじる');x.onclick=function(){$('dim2').classList.remove('on')};h.insertBefore(x,h.firstChild);s.appendChild(h);$('dim2').classList.add('on');s.scrollTop=0;return s}
function closeBtn(s,label,fn){var d=el('div','two foot'),b=el('button','big b',label||'とじる');b.onclick=fn||function(){$('dim2').classList.remove('on')};d.appendChild(b);s.appendChild(d);return d}
function item(c,text,fn,sub){var r=el('button','r'),t=el('div','t');t.appendChild(el('div','',text));if(sub)t.appendChild(el('small','',sub));r.appendChild(t);r.onclick=fn;c.appendChild(r);return r}
function sw(c,text,on,fn,sub){var l=el('label','r'),t=el('div','t'),i=el('input','sw');i.type='checkbox';i.checked=on;t.appendChild(el('div','',text));if(sub)t.appendChild(el('small','',sub));l.appendChild(t);l.appendChild(i);i.onchange=function(){fn(i.checked)};c.appendChild(l);return l}
function menu(){
  if(!data)return;var s=sheet('メニュー'),c=el('div','card');s.appendChild(c);
  item(c,'🔍 予定をさがす',find);item(c,'🕘 空いている時間をコピー',free,'日程の候補を送るときに');item(c,'🗂 カレンダーのセット',setsPage,'しごとだけ・個人だけに切りかえ');item(c,'📱 ホーム画面・ロック画面に置く',guide,'絵を見ながら置けます');
  s.appendChild(el('h4','','月表示に出すもの'));c=el('div','card');s.appendChild(c);
  sw(c,'天気',data.S.weather,function(v){save({weather:v})},'10日先まで。いまいる場所で調べます');sw(c,'六曜（大安など）',data.S.rokuyo,function(v){save({rokuyo:v})});sw(c,'週番号',data.S.week,function(v){save({week:v})});
  s.appendChild(el('h4','','着せかえ（ウィジェットも変わります）'));c=el('div','chips');s.appendChild(c);
  data.themes.forEach(function(t){var b=el('button','chip'+(data.S.theme===t.id?' on':''),t.n);b.onclick=function(){[].forEach.call(c.children,function(x){x.classList.toggle('on',x===b)});save({theme:t.id})};c.appendChild(b)});
  if(data.S.tpl.length){s.appendChild(el('h4','','よく使う内容'));c=el('div','card');s.appendChild(c);
    data.S.tpl.forEach(function(t){var r=el('div','r');r.appendChild(el('div','t','☆ '+t.title));var b=el('button','link','消す');b.onclick=function(){save({tpl:data.S.tpl.filter(function(x){return x.kind!==t.kind||x.title!==t.title})});menu()};r.appendChild(b);c.appendChild(r)})}
  s.appendChild(el('p','','こよみ '+data.ver+(data.S.weather?'　／　天気：Open-Meteo.com':'')));
  closeBtn(s)}
// 置き方の絵。P＝iPhoneのわく、T＝指の印
function P(x){return '<svg viewBox="0 0 100 150"><rect x="14" y="2" width="72" height="146" rx="11" fill="var(--bg)" stroke="var(--sub)" stroke-width="1.5"/>'+x+'</svg>'}
function T(x,y){return '<circle cx="'+x+'" cy="'+y+'" r="8" fill="var(--clay)" opacity=".28"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="var(--clay)"/>'}
function R(x,y,w,h,f,q){return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+(q||4)+'" fill="var(--'+(f||'line')+')"/>'}
function X(x,y,t,c,k){return '<text x="'+x+'" y="'+y+'" text-anchor="middle"'+(c?' class="'+c+'"':'')+(k?' style="font-size:'+k+'px"':'')+'>'+t+'</text>'}
function icons(n){for(var o='',i=0;i<n;i++)o+=R(21+(i%4)*15.5,14+Math.floor(i/4)*16,11,11);return o}
var form=R(18,62,64,60,'card',7)+X(50,74,'Script')+R(24,79,52,13,'sage',5)+X(50,88.5,'こよみ','wt')+X(50,103,'Parameter','',6)+X(50,113,'（空のまま）','',6);
var G={
 home:['ホーム画面にウィジェットを置く','置いたウィジェットを押すと「こよみ」が開きます。アイコンのかわりにもなります。',[
  [P(icons(12)+T(50,92)),'アイコンのない所を<b>長く押す</b>（アイコンがふるえるまで）'],
  [P(R(18,9,24,12,'sage',6)+X(30,17.5,'編集','wt')+R(18,25,60,34,'card',6)+X(48,37,'ウィジェットを','',7)+X(48,47,'追加','',7)+T(66,44)),'左上の<b>編集</b> →<br><b>ウィジェットを追加</b>'],
  [P(R(20,12,60,13,'card',6)+X(50,21,'Scriptable')+R(20,34,60,20,'card',6)+R(24,38,12,12,'ink',3)+X(58,47,'Scriptable','',7)+T(72,50)),'上の検索に<b>Scriptable</b>と入れて、出てきたら押す'],
  [P(R(24,24,52,52,'sage',9)+X(50,53,'大きさ','wt')+X(50,90,'●　○　○','',7)+R(20,118,60,16,'sage',8)+X(50,128.5,'ウィジェットを追加','wt',6.3)+T(50,136)),'横にずらして<b>大きさ</b>を選び、<b>ウィジェットを追加</b>'],
  [P(R(20,14,60,30,'card',7)+X(50,27,'Select script','',6.5)+X(50,36,'in widget…','',6.5)+T(68,38)+icons(0)+R(20,56,26,11)+R(54,56,26,11)),'英語の文が出ても<b>大丈夫</b>。ふるえている間に、それを<b>押す</b>'],
  [P(form+T(66,90)),'<b>Script</b>を押して<b>こよみ</b>を選ぶ。外側を押したら完成']]],
 lock:['ロック画面に置く','時計の下に、次の予定とリマインダーが出ます。',[
  [P(X(50,40,'9:41','',20)+T(50,88)),'ロックをはずしてから、ロック画面を<b>長く押す</b>'],
  [P(R(24,14,52,92,'line',7)+X(50,40,'9:41','',14)+R(24,118,52,15,'sage',7)+X(50,128,'カスタマイズ','wt',7)+T(68,132)),'下の<b>カスタマイズ</b> →<br>左の<b>ロック画面</b>'],
  [P(X(50,36,'9:41','',20)+'<rect x="20" y="46" width="60" height="22" rx="5" fill="none" stroke="var(--sage)" stroke-width="1.5"/>'+X(50,59.5,'＋ ウィジェット','',6.5)+T(70,62)),'<b>時計の下のわく</b>を押す'],
  [P(X(50,30,'9:41','',16)+R(18,72,64,70,'card',8)+X(50,85,'Scriptable')+R(24,94,30,20,'sage',4)+'<circle cx="68" cy="104" r="10" fill="var(--sage)"/>'+X(39,106.5,'四角','wt',7)+X(68,106.5,'丸','wt',7)+T(44,114)),'一覧から<b>Scriptable</b>を選び、<b>四角</b>か<b>丸</b>を押す'],
  [P(X(50,32,'9:41','',16)+R(20,42,38,18,'sage',4)+X(39,53.5,'Select…','wt',6.5)+T(50,56)),'一覧を×でとじて、<b>置いたものをもう一度押す</b>'],
  [P(X(50,30,'9:41','',16)+form+T(66,90)+R(60,8,20,11,'sage',5)+X(70,16,'完了','wt',6.5)),'<b>Script</b>で<b>こよみ</b>を選び、右上の<b>完了</b>']]],
 icon:['ホーム画面にアイコンを置く','「ショートカット」アプリ（iPhoneに最初から入っています）を使います。',[
  [P(R(20,50,60,20,'sage',9)+X(50,62.5,'コピーして開く','wt',7)+T(68,68)),'いちばん下の<b>コピーして開く</b>を押す'],
  [P(R(20,14,60,14,'card',6)+X(50,23.5,'URLを開く','',7)+R(20,36,60,18,'card',5)+X(50,47.5,'URLを開く')+T(70,50)),'<b>アクションを検索</b>で「<b>URLを開く</b>」を探して押す'],
  [P(R(18,40,64,26,'card',6)+X(50,51,'URL を開く','',7)+X(50,60,'scriptable:///…','',6)+T(36,58)),'青い<b>URL</b>の字を押して、長押しで<b>ペースト</b>'],
  [P(R(20,8,60,13,'line',6)+X(50,17,'名前 ▾')+R(24,26,52,42,'card',6)+X(50,38,'名称変更','',6.5)+X(50,54,'ホーム画面に追加','',6.2)+T(66,58)),'上の<b>名前</b>を押し、「こよみ」に変えてから<b>ホーム画面に追加</b>']]]};
function guide(){var s=sheet('どこに置きますか？'),c=el('div','card');s.appendChild(c);item(c,'📱 ホーム画面のウィジェット',function(){show('home')},'カレンダーと予定がいつも見える（おすすめ）');item(c,'🔒 ロック画面',function(){show('lock')},'時計の下に、次の予定を出す');item(c,'🔘 ホーム画面のアイコン',function(){show('icon')},'押すと「こよみ」が開く');closeBtn(s,'もどる',menu)}
function show(k){
  var g=G[k],s=sheet(g[0]);s.appendChild(el('p','',g[1]));var w=el('div','steps');s.appendChild(w);
  g[2].forEach(function(t,i){var d=el('div','step');d.innerHTML=t[0]+'<b>'+(i+1)+'.</b> '+t[1];w.appendChild(d)});
  var d=closeBtn(s,'もどる',guide);if(k==='icon'){var b=el('button','big','コピーして開く');b.onclick=function(){post({type:'icon'})};d.appendChild(b)}}
var found=null;
function find(){
  var s=sheet('予定をさがす'),i=el('input','txt'),c=el('div','card');i.placeholder='ことばを入れて「さがす」';i.setAttribute('enterkeyhint','search');s.appendChild(i);s.appendChild(c);
  var d=closeBtn(s,'もどる',menu),b=el('button','big','さがす');d.appendChild(b);
  var go2=function(){if(!i.value.trim())return;i.blur();c.textContent='';c.appendChild(el('div','none','さがしています…'));post({type:'search',q:i.value.trim()})};
  b.onclick=go2;i.onkeydown=function(e){if(e.key==='Enter')go2()};
  found=function(l){c.textContent='';if(!l.length)c.appendChild(el('div','none','見つかりませんでした（前後1年）'));
    l.forEach(function(x){var t=x.s==null?null:new Date(x.s);item(c,x.title,function(){if(!t)return;$('dim2').classList.remove('on');sel=day0(x.s);go(sel.getFullYear(),sel.getMonth(),true)},(t?t.getFullYear()+'/'+(t.getMonth()+1)+'/'+t.getDate()+'（'+W[t.getDay()]+'）'+(x.all?'':' '+hm(x.s)):'期限なし')+'　'+(x.place||x.cal))})}}
window.kFound=function(l){if(found)found(l)};
var freed=null,fo={days:7,h1:9,h2:18,min:60,weekday:true};
function free(){
  var s=sheet('空いている時間をコピー'),opt=function(lbl,key,list){s.appendChild(el('h4','',lbl));var c=el('div','chips');s.appendChild(c);list.forEach(function(o){var b=el('button','chip'+(fo[key]===o[0]?' on':''),o[1]);b.onclick=function(){fo[key]=o[0];if(fo.h2<=fo.h1)fo.h2=fo.h1+1;free()};c.appendChild(b)})};
  opt('いつまで','days',[[7,'1週間'],[14,'2週間'],[31,'1か月']]);opt('何時から','h1',[[8,'8時'],[9,'9時'],[10,'10時'],[13,'13時']]);opt('何時まで','h2',[[12,'12時'],[17,'17時'],[18,'18時'],[21,'21時']]);opt('必要な長さ','min',[[30,'30分'],[60,'1時間'],[90,'1時間半'],[120,'2時間']]);
  var c=el('div','card');s.appendChild(c);sw(c,'土日と祝日をのぞく',fo.weekday,function(v){fo.weekday=v;free()});
  var t=el('textarea','txt');s.appendChild(t);s.appendChild(el('p','','文は直してからコピーできます。終日の予定がある日も、空いている日として出ます。'));
  var d=closeBtn(s,'もどる',menu),b=el('button','big','コピー');d.appendChild(b);b.onclick=function(){post({type:'copy',text:t.value});toast('コピーしました',2000)};
  freed=function(x){t.value=x};post({type:'free',from:+day0(Date.now()),days:fo.days,h1:fo.h1,h2:fo.h2,min:fo.min,weekday:fo.weekday})}
window.kFree=function(x){if(freed)freed(x)};
function setsPage(){
  var s=sheet('カレンダーのセット'),c=el('div','card');s.appendChild(el('p','','よく見る組み合わせに名前をつけると、月表示の上のボタンで切りかえられます。'));s.appendChild(c);
  if(!data.S.sets.length)c.appendChild(el('div','none','まだありません'));
  data.S.sets.forEach(function(g){item(c,g.name,function(){setEdit(g)},data.allCals.filter(function(k){return g.cals.indexOf(k.id)>=0}).map(function(k){return k.t}).join('・'))});
  var d=closeBtn(s,'もどる',menu),b=el('button','big','＋ 新しく作る');b.onclick=function(){setEdit(null)};d.appendChild(b)}
function setEdit(g){
  var s=sheet(g?'セットを直す':'新しいセット'),i=el('input','txt'),on=g?g.cals.slice():[];i.placeholder='名前（例：しごと）';i.value=g?g.name:'';s.appendChild(i);
  [[false,'カレンダー'],[true,'リマインダー']].forEach(function(k){s.appendChild(el('h4','',k[1]));var c=el('div','card');s.appendChild(c);
    data.allCals.filter(function(x){return x.rem===k[0]}).forEach(function(x){var l=sw(c,x.t,on.indexOf(x.id)>=0,function(v){on=on.filter(function(y){return y!==x.id});if(v)on.push(x.id)}),o=el('i','sw2');o.style.background=x.color;l.insertBefore(o,l.firstChild)})});
  if(g){var del=el('button','link','このセットを消す');del.onclick=function(){save({sets:data.S.sets.filter(function(x){return x.name!==g.name}),set:data.S.set===g.name?'':data.S.set});setsPage()};s.appendChild(del)}
  var d=closeBtn(s,'もどる',setsPage),b=el('button','big','保存');d.appendChild(b);b.onclick=function(){
    var n=i.value.replace(/[\s、,]+/g,'');if(!n||n==='件数'||n==='すべて'){toast(n?'その名前は使えません':'名前を入れてください',2000);return}if(!on.length){toast('1つ以上えらんでください',2000);return}
    if(data.S.sets.some(function(x){return (!g||x.name!==g.name)&&x.name===n})){toast('同じ名前のセットがあります',2000);return}
    var ng={name:n,cals:on},l=g?data.S.sets.map(function(x){return x.name===g.name?ng:x}):data.S.sets.concat(ng);save({sets:l,set:n});$('dim2').classList.remove('on')}}
function setBar(){var c=$('sets'),l=data.S.sets;c.classList.toggle('off',!l.length);c.textContent='';[''].concat(l.map(function(g){return g.name})).forEach(function(n){var b=el('button','chip'+(data.S.set===n?' on':''),n||'すべて');b.onclick=function(){save({set:n});setBar()};c.appendChild(b)})}
function evSheet(x){
  var s=sheet(x.title),a=new Date(x.s),c=el('div','card'),v={title:x.title,place:x.place,all:x.all,date:a.getFullYear()+'-'+p2(a.getMonth()+1)+'-'+p2(a.getDate()),from:x.all?null:p2(a.getHours())+':'+p2(a.getMinutes()),to:x.all||+day0(x.e)!==+day0(x.s)?null:p2(new Date(x.e).getHours())+':'+p2(new Date(x.e).getMinutes()),cal:x.calId};
  s.appendChild(el('p','',(a.getMonth()+1)+'月'+a.getDate()+'日（'+W[a.getDay()]+'）'+(x.all?'終日':hm(x.s)+'〜'+hm(x.e))+(x.place?'　'+x.place:'')+'　'+x.cal));s.appendChild(c);
  item(c,'📅 iPhoneのカレンダーで開く',function(){$('dim2').classList.remove('on');post({type:'open',t:Math.max(x.s,+sel)})},'直す・消すときはこちら');
  item(c,'📄 同じ内容で、別の日に追加',function(){openForm('event',v);toast('日付を選んで「追加する」を押してください',2500)});
  item(c,'☆ よく使う内容として保存',function(){var t={kind:'event',title:x.title,place:x.place,all:x.all,from:v.from,to:v.to,cal:x.calId,note:'',rep:''};save({tpl:data.S.tpl.filter(function(k){return k.kind!=='event'||k.title!==x.title}).concat(t)});$('dim2').classList.remove('on');toast('保存しました。「＋ 予定」の☆から使えます',3000)});
  closeBtn(s)}
$('menu').onclick=menu;$('dim2').onclick=function(e){if(e.target===$('dim2'))$('dim2').classList.remove('on')};
$('addE').onclick=function(){openForm('event')};
// 予定とリマインダーを切りかえても、書いた内容は残す
function turn(k){if(k===kind)return;var v={title:$('title').value,note:$('note').value,date:$('date').value,from:$('from').value,to:$('to').value,rep:$('rep').value},q=$('quick').value;openForm(k,v);$('quick').value=q}
$('segE').onclick=function(){turn('event')};$('segR').onclick=function(){turn('rem')};
$('cancel').onclick=function(){$('dim').classList.remove('on')};$('dim').onclick=function(e){if(e.target===$('dim'))$('dim').classList.remove('on')};
['due','date','all','to','cal','rep'].forEach(function(i){$(i).addEventListener('input',function(){if(i==='date'&&!$('date').value)$('date').valueAsDate=new Date();sync()})});
$('from').addEventListener('input',function(){if(kind==='event'&&$('to').value<=$('from').value){var a=$('from').value.split(':');$('to').value=+a[0]>=23?'23:59':p2(+a[0]+1)+':'+a[1]}sync()});
$('form').onsubmit=function(e){
  e.preventDefault();var t=$('title').value.trim();if(!t){toast('タイトルを入れてください',2000);$('title').focus();return}
  var ev=kind==='event',all=ev?$('all').checked:!$('all').checked,d=$('date').value.split('-').map(Number),at=function(v){var a=v.split(':');return +new Date(d[0],d[1]-1,d[2],+a[0],+a[1])};
  var o={type:'add',kind:kind,title:t,all:all,cal:$('cal').value,note:$('note').value.trim(),place:ev?$('place').value.trim():'',rep:$('rep').value,s:null,e:null};
  if(ev){if(!all&&$('to').value<=$('from').value){toast('終了を開始より後にしてください',2500);return}o.s=all?at('00:00'):at($('from').value);o.e=all?at('23:59'):at($('to').value)}
  else if($('due').checked)o.s=all?at('00:00'):at($('from').value);
  document.activeElement.blur();$('dim').classList.remove('on');if(o.s&&d[1]-1===view.m&&d[0]===view.y)sel=day0(o.s);post(o)};
draw();
// 手書き風の字（Klee One）。電波がないときはiPhoneの字のまま
var lk=document.createElement('link');lk.rel='stylesheet';lk.href='https://fonts.googleapis.com/css2?family=Klee+One:wght@400;600&display=swap';document.head.appendChild(lk);
})();
</script></body></html>`;

module.exports.VERSION = VERSION;
module.exports.holidays = holidays;
module.exports.lunar = lunar;
module.exports.uniq = uniq;
module.exports.rokuyo = rokuyo;
module.exports.run = async () => {
  S = load("koyomi-settings.json", S);
  if (S.look !== 2) { S.look = 2; S.theme = "kinari"; } // 手帳のデザインにした版から、最初は「きなり」
  if (config.runsInWidget || config.runsInAccessoryWidget) await runWidget();
  else await runApp();
  Script.complete();
};
//koyomi-end
