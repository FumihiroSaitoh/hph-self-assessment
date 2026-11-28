# hph-self-assessment
HPH基準のみんなの評価


## 使い方
https://fumihirosaitoh.github.io/hph-self-assessment/

- 各項目を1〜10または「該当なし」で評価します。評価単位は「事業所」か「個人」です。
- 対象は会員名簿（`members.json`）から選びます。IDは「会員番号-枝番」で、`-00`は法人・グループ全体です。枝番はこのツール内の番号で、HPHの公式番号ではありません。
- 個人IDはツールが自動で作ります。仮名として扱い、氏名との対応表は別に管理してください。
- 保存するたびに記録が積み重なります。次の評価では前回値が「未確認」の状態で入ります。
- 基準ごと、または全体で、リセット（確認あり）と前回値の入れ直しができます。保存した記録は消えません。
- 履歴画面で差分、グラフ、中央値・平均を表示します。中央値・平均は**このツール独自の参考値（HPH公式の点数ではありません）**です。集計は確認済みの1〜10だけを使います。
- AI分析は、指示文をコピーしてAI（初期設定はChatGPT）に貼り付け、回答を貼り戻して保存します。このツールからAIへ自動送信はしません。送る前に、個人情報がないこと、AIのデータ利用設定、組織の規定を確認してください。
- 記録はこのブラウザだけに保存されます。保存のたびにバックアップしてください。端末の移行はバックアップの読み込みで行います。
- 旧版で入力したデータは試験データの扱いで、この版では使いません（端末からは削除しません）。
- 患者を特定できる情報は入力しないでください。このツールにログインや閲覧制限はありません。

## 会員名簿の管理（事務局）
- `admin.html` で編集し、`members.json` を書き出して、GitHubの書き込み権限を持つ人が置き換えます。
- 名簿は公開されます。載せるのは会員番号・枝番・法人名・事業所名（グループ名）・利用状態・`-00`の評価可否、版番号と更新日だけです。
- 番号は変更・再利用しません。登録をやめるときは「利用停止」にします。削除は公開前の誤登録だけです。
- 編集は一度に一人で行い、最新の公開版から始めます。停止日などは「変更記録」を書き出して事務局で保管します。

## 版の管理
- アプリの版番号は `roster.js` の `APP_VERSION` で管理し、画面の下に表示します。記録、CSV、バックアップ、保存したAIの回答にも残します。
- 番号は「大きな変更.機能の追加.修正」の順です。試験版には `-beta.番号` を付けます。
- 公開する内容を変えるときは版番号を上げ、`CHANGELOG.md` に記録します。
- 評価票の版（`HPH2020-SAT-1.1-ja`）と名簿の版は、アプリの版とは別に管理します。

## 構成
`index.html`（評価画面）、`admin.html`・`admin.js`（名簿管理）、`roster.js`（共通処理）、`members.json`（名簿）、`vendor/pdfjs/`（PDFの文字取り出し。[PDF.js](https://github.com/mozilla/pdf.js)、Apache-2.0）

## 出典・権利
International Network of Health Promoting Hospitals and Health Services. Self-Assessment Tool for implementing the 2020 Standards for Health Promoting Hospitals and Health Services, Version 1.1. Hamburg, Germany; November 2021.（日本語版）
© The International Network of Health Promoting Hospitals and Health Services 2021

評価項目の権利は上記の権利者に帰属します。翻訳・複製には国際HPH事務局の許可が必要です。
