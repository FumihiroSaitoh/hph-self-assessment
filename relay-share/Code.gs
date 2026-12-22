// HPH2020年基準 自己評価ツール：「共有する」で送られたデータを受け取り、GitHubの投稿（Issues）にする中継。
// 投稿のあとは、リポジトリの自動処理（.github/workflows/share.yml）が形式と名簿を確かめて、共有データに反映する。
// Google Apps Script に貼り付けて使う。鍵（トークン）はこのファイルに書かず、
// 「プロジェクトの設定」→「スクリプト プロパティ」の GITHUB_TOKEN に入れる。
// 意見の中継（relay/Code.gs）とは別のプロジェクトにする（鍵の範囲を分けるため）。
var REPO = 'FumihiroSaitoh/hph-self-assessment';
var MAX_BYTES = 200000;   // 受け取る大きさの上限（アプリ側は約180KBまでにしている）
var PER_HOUR = 60;
var PER_DAY = 300;

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function github(path, options) {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('no token');
  options = options || {};
  options.headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
  options.muteHttpExceptions = true;
  return UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + path, options);
}

// 受け付けた回数を数える。送り主は記録しない。
function overLimit(now) {
  var props = PropertiesService.getScriptProperties();
  var hour = now.toISOString().slice(0, 13), day = now.toISOString().slice(0, 10);
  var c = JSON.parse(props.getProperty('COUNT') || '{}');
  if (c.hour !== hour) { c.hour = hour; c.h = 0; }
  if (c.day !== day) { c.day = day; c.d = 0; }
  if (c.h >= PER_HOUR || c.d >= PER_DAY) return true;
  c.h++; c.d++;
  props.setProperty('COUNT', JSON.stringify(c));
  return false;
}

function doPost(e) {
  var raw, data;
  try {
    raw = e.postData.contents;
    if (Utilities.newBlob(raw).getBytes().length > MAX_BYTES) return reply({ ok: false, error: 'toolong' });
    data = JSON.parse(raw);
  } catch (err) {
    return reply({ ok: false, error: 'format' });
  }
  // 細かな形式の確認は、投稿のあとの自動処理で行う。ここでは決まった形かだけを見る
  if (!data || data.app !== 'hph-share' || data.format !== 1 || typeof data.member !== 'string' || !/^\d{4}-\d{4}$/.test(data.member) ||
      !Array.isArray(data.units) || !Array.isArray(data.records) || !Array.isArray(data.ai) ||
      data.units.length + data.records.length + data.ai.length < 1 || data.units.length > 50 || data.records.length > 30 || data.ai.length > 20 ||
      (data.channel !== 'main' && data.channel !== 'test')) {
    return reply({ ok: false, error: 'format' });
  }
  var test = data.channel === 'test';
  // 投稿に入れるのは、決まった項目だけ（送り先の区別は題名で表す）
  var payload = JSON.stringify({ app: 'hph-share', format: 1, member: data.member, units: data.units, records: data.records, ai: data.ai });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: 'busy' });
  try {
    if (overLimit(new Date())) return reply({ ok: false, error: 'limit' });
    var packed = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(payload, 'application/json')).getBytes());
    var body = (test ? '【試験版】' : '') + 'HPH自己評価の共有データです（アプリの「共有する」から送信）。\n\n```\nHPH-SHARE-1:Z:' + packed + ':END\n```\n';
    if (body.length > 60000) return reply({ ok: false, error: 'toolong' });
    var title = (test ? '[試験] ' : '[共有] ') + data.member + ' 事業所' + data.units.length + '・記録' + data.records.length + '・AI回答' + data.ai.length;
    var res = github('/issues', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ title: title, body: body }) });
    if (res.getResponseCode() !== 201) return reply({ ok: false, error: 'github' });
    return reply({ ok: true, issue: JSON.parse(res.getContentText()).number });
  } catch (err) {
    return reply({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

// ブラウザでウェブアプリのURLを開くと、中継が公開されているかを確認できる
function doGet() {
  return reply({ ok: true, service: 'hph-share-relay' });
}

// 設定の確認用。エディタでこの関数を選んで「実行」する（最初の実行で、利用の許可を求められる）
function testSetup() {
  var res = github('');
  Logger.log(res.getResponseCode() === 200 ? 'OK：リポジトリを読めました（書き込みは、試験版から共有を送って確認します）' : '確認できません。応答コード：' + res.getResponseCode());
}
