// こよみ（入口）: 本体は GitHub から自動で読み込みます
const BASE = "https://raw.githubusercontent.com/kanah0724-wq/koyomi/main/";

const fm = FileManager.local();
const path = fm.joinPath(fm.documentsDirectory(), "koyomi-main.js");
const has = fm.fileExists(path);
const old = !has || Date.now() - fm.modificationDate(path).getTime() > 12 * 3600 * 1000;
if (config.runsInApp || old) {
  try {
    const req = new Request(BASE + "koyomi.js");
    req.timeoutInterval = 6;
    const code = await req.loadString();
    // 途中で切れたものやエラー画面は保存しない
    if (req.response.statusCode === 200 && code.trim().endsWith("//koyomi-end")) fm.writeString(path, code);
  } catch (e) { console.log("更新できませんでした（前の版で動かします）: " + e); }
}
if (!fm.fileExists(path)) throw new Error("本体を読み込めませんでした。電波のあるところで、もう一度開いてください。");
await importModule(path).run();
