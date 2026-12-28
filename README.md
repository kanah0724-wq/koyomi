# こよみ

iPhoneの**カレンダー**と**リマインダー**を、ロック画面・ホーム画面のウィジェットでまとめて見るアプリです。
無料アプリ [Scriptable](https://apps.apple.com/jp/app/scriptable/id1405459188) の中で動きます。

予定とリマインダーはiPhoneの中で読むだけで、GitHubなど外には送りません。

## 入れ方

1. App Storeで **Scriptable** を入れる
2. Scriptableを開き、右上の **＋** を押す
3. 下の「入口コード」を右上のボタンでコピーして貼り付ける
4. 上の名前を押して **こよみ** に変え、右下の **▶** を押す
5. カレンダーとリマインダーの許可を聞かれたら「フルアクセスを許可」

### 入口コード

```js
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
```

![見本](preview/widgets.png)

## ウィジェットの置き方

- **ロック画面**：ロック画面を長押し → カスタマイズ → ロック画面 → 時計の下の枠 → Scriptable
- **ホーム画面**：何もないところを長押し → 編集 → ウィジェットを追加 → Scriptable（小・中・大）

置いたウィジェットを押して（ホーム画面は長押し →「ウィジェットを編集」）、**Script** で「こよみ」を選びます。
**Parameter** に `件数` と入れると、予定の名前を出さずに件数だけになります（丸い形はいつも件数だけ）。

## 更新

`koyomi.js` を直すと、次にアプリを開いたとき（ウィジェットだけなら12時間以内）に新しくなります。最後の行 `//koyomi-end` は消さないでください。
