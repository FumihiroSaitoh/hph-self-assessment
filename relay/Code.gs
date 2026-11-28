// HPH自己評価ツール：無記名の意見を受け取り、意見専用のGitHubリポジトリにテキストファイルで保存する中継。
// Google Apps Script に貼り付けて使う。鍵（トークン）はこのファイルに書かず、
// 「プロジェクトの設定」→「スクリプト プロパティ」の GITHUB_TOKEN に入れる。
var REPO = 'FumihiroSaitoh/hph-feedback';
var KINDS = ['使い勝手', '希望・要望', '不具合', 'その他'];
var MAX_TEXT = 5000;
var PER_HOUR = 20;
var PER_DAY = 100;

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
  var data;
  try {
    var raw = e.postData.contents;
    if (raw.length > 40000) return reply({ ok: false, error: 'toolong' });
    data = JSON.parse(raw);
  } catch (err) {
    return reply({ ok: false, error: 'format' });
  }
  if (!data || data.app !== 'hph-feedback' || typeof data.id !== 'string' || !/^[a-z0-9]{16,40}$/.test(data.id) ||
      KINDS.indexOf(data.kind) < 0 || typeof data.text !== 'string' || typeof data.env !== 'string') {
    return reply({ ok: false, error: 'format' });
  }
  var clean = function (s) { return s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim(); };
  var text = clean(data.text), env = clean(data.env).replace(/\n/g, ' ').slice(0, 80);
  if (!text) return reply({ ok: false, error: 'empty' });
  if (text.length > MAX_TEXT) return reply({ ok: false, error: 'toolong' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: 'busy' });
  try {
    // 同じ意見の再送は、同じファイル名になるので二重に保存しない
    var path = '/contents/feedback/' + data.id + '.txt';
    var found = github(path).getResponseCode();
    if (found === 200) return reply({ ok: true, duplicate: true });
    if (found !== 404) return reply({ ok: false, error: 'github' });
    var now = new Date();
    if (overLimit(now)) return reply({ ok: false, error: 'limit' });
    var day = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd');
    var body = '無記名の意見\n受付日：' + day + '\n種類：' + data.kind + '\n' + (env ? '環境：' + env + '\n' : '') + '\n' + text + '\n';
    var res = github(path, {
      method: 'put',
      contentType: 'application/json',
      payload: JSON.stringify({ message: '意見を受け付け（' + day + '）', content: Utilities.base64Encode(body, Utilities.Charset.UTF_8) })
    });
    return reply(res.getResponseCode() === 201 ? { ok: true } : { ok: false, error: 'github' });
  } catch (err) {
    return reply({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

// ブラウザでウェブアプリのURLを開くと、中継が公開されているかを確認できる
function doGet() {
  return reply({ ok: true, service: 'hph-feedback' });
}

// 設定の確認用。エディタでこの関数を選んで「実行」する（最初の実行で、利用の許可を求められる）
function testSetup() {
  var res = github('/contents/README.md');
  Logger.log(res.getResponseCode() === 200 ? 'OK：意見用リポジトリを読めました（書き込みは、アプリから試験送信して確認します）' : '確認できません。応答コード：' + res.getResponseCode());
}
