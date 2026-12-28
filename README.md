# こよみ

iPhoneの**カレンダー**と**リマインダー**を、ロック画面・ホーム画面のウィジェットでまとめて見るアプリです。
無料アプリ [Scriptable](https://apps.apple.com/jp/app/scriptable/id1405459188) の中で動きます。

予定とリマインダーはiPhoneの中で読むだけで、GitHubなど外には送りません。
天気をオンにしたときだけ、約10kmに丸めた現在地を [Open-Meteo](https://open-meteo.com/) に送ります。
手書き風の字（Klee One）は、アプリの画面を開くときに Google Fonts から読みこみます。予定の内容は送りません。

## できること

- **指ですべらせて月をめくる**、日付を押してその日の予定を見る・追加する
- **月表示**：予定の名前が見える。六曜・週番号・10日先までの天気も出せる（メニュー メニュー）
- **かんたん入力**：「明日14時〜15時 歯医者 @駅前」「毎週木曜 19時 ヨガ」と書くと、日付や時刻が入る
- **よく使う内容**：☆で保存して、次からは1回押すだけ
- **カレンダーのセット**：「しごと」だけ、「個人」だけに切りかえ
- **空いている時間をコピー**：日程の候補を文章で作る
- **さがす**：前後1年の予定から探す
- **着せかえ**：きなり・北欧・さくら・海・モノトーン（ウィジェットも変わる）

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

「こよみ」の「メニュー」→「ホーム画面・ロック画面に置く」に、絵つきの案内があります。

- **ロック画面**：ロック画面を長押し → カスタマイズ → ロック画面 → 時計の下の枠 → Scriptable
- **ホーム画面**：何もないところを長押し → 編集 → ウィジェットを追加 → Scriptable（小・中・大）

置いたウィジェットを押して（ホーム画面は長押し →「ウィジェットを編集」）、**Script** で「こよみ」を選びます。
**Parameter** に `件数` と入れると、予定の名前を出さずに件数だけになります（丸い形はいつも件数だけ）。
セットの名前（例：`しごと`）を入れると、そのセットだけが出ます。`件数 しごと` のように両方も書けます。

## 更新

`koyomi.js` を直すと、次にアプリを開いたとき（ウィジェットだけなら12時間以内）に新しくなります。最後の行 `//koyomi-end` は消さないでください。
