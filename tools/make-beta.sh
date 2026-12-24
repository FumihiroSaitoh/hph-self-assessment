#!/usr/bin/env bash
# 試験版（beta/）を、いまの作業中のファイルから作る。本番のファイルは変えない。
# 試験版は、端末の保存場所（localStorageの名前とキャッシュの名前）と共有データ（data-test）を本番と分ける。
# 使い方: bash tools/make-beta.sh [中継のURL]
set -euo pipefail
cd "$(dirname "$0")/.."
relay="${1:-}"
if [ -n "$relay" ] && ! printf '%s' "$relay" | grep -Eq '^https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec$'; then
  echo "中継のURLの形が違います" >&2; exit 1
fi
out=beta
rm -rf -- "./$out"; mkdir -p "./$out/icons"
for f in index.html roster.js indicators.js share-core.js share.js feedback-config.js feedback.js pwa.js sw.js manifest.webmanifest; do cp "$f" "$out/$f"; done
cp icons/*.png "$out/icons/"
# 端末の保存場所を本番と分ける
for f in index.html share.js feedback.js; do sed -i "s/'hph2020-v2-/'hph2020-beta-v2-/g" "$out/$f"; done
sed -i "s/const PREFIX='hph-app-'/const PREFIX='hph-beta-app-'/" "$out/sw.js"
# 名簿は本番と同じものを使う
sed -i "s/fetch('members.json'/fetch('..\/members.json'/" "$out/index.html"
# 表示を試験版にする
sed -i 's/<title>HPH2020年基準 自己評価<\/title>/<title>【試験版】HPH2020年基準 自己評価<\/title>/' "$out/index.html"
sed -i 's/<meta name="apple-mobile-web-app-title" content="HPH自己評価">/<meta name="apple-mobile-web-app-title" content="HPH試験版">/' "$out/index.html"
sed -i 's/^<header>$/<header>\n<p class="note"><b>これは試験版です。<\/b>ここで入力・保存・共有した内容は、本番とは別に保存され、本番の共有データには入りません。本番の記録もここには出ません。<\/p>/' "$out/index.html"
# 管理者画面は本番のもの（名簿と意見は本番と同じ）を開く
sed -i 's|<a class="btn" href="admin.html">|<a class="btn" href="../admin.html">|' "$out/index.html"
grep -q 'href="../admin.html"' "$out/index.html"
sed -i 's/"name": "HPH2020年基準 自己評価"/"name": "【試験版】HPH2020年基準 自己評価"/; s/"short_name": "HPH自己評価"/"short_name": "HPH試験版"/' "$out/manifest.webmanifest"
cat > "$out/relay-config.js" <<CFG
// 試験版の設定（tools/make-beta.sh が作る）。共有は試験用のデータ（data-test）に送る。
window.HPH_SHARE_RELAY='${relay}';
window.HPH_SHARE_CHANNEL='test';
CFG
# 置き換えが漏れていないか確かめる
! grep -n "'hph2020-v2-" "$out"/*.js "$out/index.html"
grep -q "hph-beta-app-" "$out/sw.js"
grep -q "fetch('../members.json'" "$out/index.html"
grep -q "これは試験版です" "$out/index.html"
echo "試験版を $out/ に作りました"
