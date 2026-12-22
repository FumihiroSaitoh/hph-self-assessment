#!/usr/bin/env bash
# 投稿を反映して dataブランチに送り、結果を投稿に書き込む。同時に複数の投稿があっても、取り直して再実行する。
set -euo pipefail
data="$RUNNER_TEMP/data"; result="$RUNNER_TEMP/result.json"
# 試験版から送った投稿（題名が「[試験]」で始まる）は、本番の data ではなく data-test に保存する
branch=data
case "$(jq -r '.issue.title // ""' "$GITHUB_EVENT_PATH")" in "[試験]"*) branch=data-test ;; esac
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
# この処理が書いた確認コメントの1行目だけを集める（他の人のコメントは使わない）
marks="$RUNNER_TEMP/marks.txt"
gh api --paginate "repos/$GITHUB_REPOSITORY/issues/$ISSUE/comments" \
  --jq '.[] | select(.user.login == "github-actions[bot]") | .body | split("\n")[0]' > "$marks"
ok=0
for try in 1 2 3 4 5 6 7 8; do
  git worktree remove --force "$data" 2>/dev/null || true
  found=0; git ls-remote --exit-code --heads origin "$branch" >/dev/null || found=$?
  if [ "$found" -eq 0 ]; then
    git fetch -q --depth=1 origin "$branch"
    git worktree add -q --detach "$data" FETCH_HEAD
  elif [ "$found" -eq 2 ]; then
    git worktree add -q --detach "$data" HEAD
    git -C "$data" checkout -q --orphan "data-new-$try"
    git -C "$data" rm -rqf .
  else
    echo "${branch}ブランチを確認できません" >&2; exit 1
  fi
  node tools/process.mjs "$GITHUB_EVENT_PATH" "$data" "$result" "$marks"
  if [ -z "$(git -C "$data" status --porcelain)" ]; then ok=1; break; fi
  git -C "$data" add shared
  git -C "$data" commit -qm "共有データを更新 (#$ISSUE)"
  if git -C "$data" push -q origin "HEAD:refs/heads/$branch"; then ok=1; break; fi
  sleep $((try * 3 + RANDOM % 5))
done
[ "$ok" -eq 1 ] || { gh issue comment "$ISSUE" --body "保存に失敗しました。管理者が、この投稿のラベル「承認」を付け直すと再実行できます。"; exit 1; }

status=$(jq -r .status "$result")
[ "$status" = ignore ] && exit 0
jq -r .comment "$result" > "$RUNNER_TEMP/comment.md"
gh issue comment "$ISSUE" --body-file "$RUNNER_TEMP/comment.md"
label() { gh label create "$1" --color "$2" --force >/dev/null; gh issue edit "$ISSUE" --add-label "$1"; }
case "$status" in
  pending) label 承認待ち FBCA04; gh issue edit "$ISSUE" --remove-label 承認 2>/dev/null || true ;;
  done) label 反映済み 0E8A16; gh issue edit "$ISSUE" --remove-label 承認待ち 2>/dev/null || true; gh issue close "$ISSUE" ;;
  partial|error) label 要確認 D93F0B ;;
esac
