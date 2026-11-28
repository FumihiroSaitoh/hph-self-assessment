# 無記名の意見送信：最初の設定（管理者が一度だけ）

パソコンでの操作を勧めます。画面の項目名は変わることがあります。
**鍵（トークン）は、チャット、メール、リポジトリのファイルに書かないでください。**

## 画面1　GitHub：意見専用のリポジトリを作る
1. GitHubにログインし、右上の「＋」→「New repository」を選びます。
2. 「Repository name」に `hph-feedback` と入力します。
3. 「Public」を選びます。
4. 「Add README」（Add a README file）を有効にします。
5. 「Create repository」を押します。

## 画面2　GitHub：鍵を作る
1. 右上の自分の画像 →「Settings」→ 左下の「Developer settings」を開きます。
2. 「Personal access tokens」→「Fine-grained tokens」→「Generate new token」を押します。
3. 「Token name」に `hph-feedback-relay` と入力します。
4. 「Resource owner」は自分（FumihiroSaitoh）にします。
5. 「Expiration」で有効期限を選びます。**期限の日を予定表に入れてください。** 期限が切れると意見を保存できなくなります。
6. 「Repository access」で「Only select repositories」を選び、**`hph-feedback` だけ**を指定します。
7. 「Permissions」の左上で「**Repositories**」タブを選んでから「Add permissions」を押し、一覧から「**Contents**」を選びます。一覧の見出しが「Select account permissions」の場合は「Account」タブになっていて、Contents は出ません。この一覧には「Read and write」は出ません。
8. 一覧を閉じ、追加された「Contents」の行の「Access: Read-only」を押して「**Read and write**」に変えます。他は追加しません（Metadata は自動で付きます）。
9. 「Generate token」を押し、表示された鍵をコピーします。この画面を離れると再表示できません。

## 画面3　Google Apps Script：プログラムを貼り付ける
1. https://script.google.com を開き、「新しいプロジェクト」を押します。
2. プロジェクト名を `HPH意見の中継` にします。
3. 「コード.gs」の中身をすべて消し、このフォルダの `Code.gs` の内容を全部貼り付けて保存します。

## 画面4　Apps Script：鍵を保管する
1. 左の歯車「プロジェクトの設定」を開きます。
2. 「スクリプト プロパティ」→「スクリプト プロパティを追加」を押します。
3. 「プロパティ」に `GITHUB_TOKEN`、「値」に画面2の鍵を貼り付けて保存します。

このプロジェクトは他の人と共有しないでください。編集できる人は鍵を見られます。

## 画面5　Apps Script：設定を確認する
1. 左の「エディタ」に戻ります。
2. 上の関数の選択欄で `testSetup` を選び、「実行」を押します。
3. 許可を求められたら、内容を確認して自分のアカウントで許可します。自分で作ったスクリプトでも「確認されていないアプリ」という警告が出ることがあります。
4. 「実行ログ」に「OK：…」と出れば、鍵でリポジトリを読めています。

## 画面6　Apps Script：公開する
1. 右上の「デプロイ」→「新しいデプロイ」を押します。
2. 「種類の選択」の歯車 →「ウェブアプリ」を選びます。
3. 「次のユーザーとして実行」は「**自分**」にします。
4. 「アクセスできるユーザー」は「**全員**」にします。「Googleアカウントを持つ全員」ではありません。「全員」がない場合は、組織の制限の可能性があるため、そこで止めて相談してください。
5. 「デプロイ」を押し、「ウェブアプリ」のURL（`https://script.google.com/macros/s/…/exec`）をコピーします。

## 画面7　確認して、URLを伝える
1. ログインしていないブラウザ（シークレットウィンドウなど）でURLを開き、`{"ok":true,"service":"hph-feedback"}` と表示されることを確認します。
2. このURLを開発担当に伝えます。**URLは公開してよいものです。鍵は伝えません。**

## 運用
- 管理者画面（アプリ最下部の「管理者画面」）の「届いた意見」で、一覧の表示と、CSV・テキストのダウンロードができます。
- 届いた意見：https://github.com/FumihiroSaitoh/hph-feedback の `feedback` フォルダ
- 受け付けは、1時間に20件、1日に100件までです（`Code.gs` の `PER_HOUR`、`PER_DAY`）。回数の区切りは世界協定時です。
- 不要な意見はファイルを削除します。削除しても変更履歴には内容が残ります。
- 鍵の更新：画面2で新しい鍵を作り、画面4の値を差し替え、古い鍵を削除します。
- 停止：「デプロイを管理」でアーカイブします。鍵が漏れた疑いがあるときは、GitHubで鍵を削除します。
- `Code.gs` を変えた場合：「デプロイを管理」→ 編集 →「新バージョン」でデプロイします（URLは変わりません）。
