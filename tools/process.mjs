// GitHubの投稿（Issues）を受け取り、共有データ（dataブランチの shared/会員番号.json）に反映する。
// 使い方: node tools/process.mjs <イベントのJSON> <dataブランチのフォルダ> <結果の出力先> <確認コメントの1行目の一覧>
// 投稿の本文はファイルから読む。シェルのコマンドには渡さない。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const load=(file,name)=>vm.runInThisContext(`(()=>{const module=undefined;${read(file)};return ${name}})()`);
const Core=load('share-core.js','ShareCore'),Roster=load('roster.js','Roster');

const [eventPath,dataDir,outPath,marksPath]=process.argv.slice(2);
const event=JSON.parse(fs.readFileSync(eventPath,'utf8'));
const out=o=>fs.writeFileSync(outPath,JSON.stringify(o));
const finish=(status,comment)=>{out({status,comment});process.exit(0)};

const body=event.issue?.body||'';
const m=body.match(Core.MARK);
if(!m)finish('ignore',''); // 共有の投稿ではないものには何もしない

const config=JSON.parse(read('share-config.json'));
const lower=v=>String(v).toLowerCase();
const isAdmin=u=>config.admins.some(a=>lower(a)===lower(u));
const author=event.issue.user.login;
if(event.action==='labeled'){
  if(event.label?.name!=='承認')finish('ignore','');
  if(!isAdmin(event.sender.login))finish('ignore','');
}else if(event.action!=='opened')finish('ignore','');

let payload;
const data=m[2].replace(/\s+/g,'');
const TOOBIG='投稿のデータが大きすぎます。選ぶ数を減らし、分けて投稿してください。';
try{
  const buf=Buffer.from(data,'base64');
  const text=m[1]==='Z'?zlib.gunzipSync(buf,{maxOutputLength:Core.LIMITS.payloadBytes}):buf;
  if(text.length>Core.LIMITS.payloadBytes)finish('error',TOOBIG);
  payload=JSON.parse(text.toString('utf8'));
}catch(e){finish('error',e.code==='ERR_BUFFER_TOO_LARGE'?TOOBIG:'投稿のデータを読み取れませんでした。アプリで作り直して、新しく投稿してください。')}
if(!Core.validPayload(payload))finish('error','投稿の形式が違います。');
for(const k of ['units','records','ai'])if(payload[k].length>Core.LIMITS[k])finish('error',`一度に送れる件数を超えています（事業所${Core.LIMITS.units}件、記録${Core.LIMITS.records}件、AIの回答${Core.LIMITS.ai}件まで）。分けて投稿してください。`);
// 表示するのも反映するのも、決まった項目だけに整えた同じ内容。形式が違うものがあれば、全体を受け付けない
payload={app:payload.app,format:payload.format,member:payload.member,units:payload.units.map(Core.unit),records:payload.records.map(Core.record),ai:payload.ai.map(Core.answer)};
if([...payload.units,...payload.records,...payload.ai].includes(null))finish('error','形式の違うデータ（実在しない日付など）が含まれているため、受け付けられません。アプリで内容を直して、新しく投稿してください。');

const members=Object.entries(config.members||{}).find(([u])=>lower(u)===lower(author))?.[1]||[];
const allowed=event.action==='labeled'||isAdmin(author)||members.includes(payload.member);
// 承認する人が内容をすべて読めるように書き出す（記号は書式や通知にならない形にする）
const plain=v=>String(v??'').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,' ').replace(/[\p{Cf}\p{Co}]/gu,c=>'⟦U+'+c.codePointAt(0).toString(16).toUpperCase()+'⟧').replace(/[`@<>]/g,' ').replace(/\n/g,'\n    ｜');
const marks=values=>Object.entries(values);
function review(){
  const L=[`件数：事業所 ${payload.units.length}、記録 ${payload.records.length}、AIの回答 ${payload.ai.length}`];
  for(const u of payload.units)L.push(`■事業所：${plain(u.name)}（${plain(u.status)}）`,`  ID ${u.id}／親 ${u.parent}／登録 ${u.created}／更新 ${u.updated}`);
  for(const x of payload.records){
    const f=x.f;
    L.push(`■記録：${f.sid}（${f.unit}）評価日 ${f.date}`,`  法人・事業所名：${plain(f.org)}`,`  事業所内の名称：${plain(f.lname)}　${f.lid}`,`  評価者：${plain(f.who)}　個人ID：${plain(f.pid)}`,
      `  記録ID ${x.id}／保存 ${x.savedAt}／引き継ぎ元 ${plain(x.base)}／版 ${plain(x.appVer)}／名簿 ${x.rosterRevision}`);
    if(x.ind)L.push(`  評価の版 ${plain(x.ind)}`);
    L.push(`  点数（${marks(x.r).length}項目。*は未確認、+は前回と同じとしてまとめて確定）：`+marks(x.r).map(([k,v])=>`${k}=${v}${x.c[k]?'*':x.bulk?.[k]?'+':''}`).join(' '));
    const extra=Object.keys(x.c).filter(k=>!x.r[k]);if(extra.length)L.push('  点数のない未確認の印：'+extra.join(' '));
    for(const[k,v]of marks(x.n))if(v)L.push(`  備考 ${k}${x.cn[k]?'（未確認）':x.bulkn?.[k]?'（まとめて確定）':''}：${plain(v)}`);
    const extraN=Object.keys(x.cn).filter(k=>!x.n[k]);if(extraN.length)L.push('  記述のない未確認の印：'+extraN.join(' '))
  }
  for(const a of payload.ai)L.push(`■AIの回答（${plain(a.ai)}）ID ${a.id}／記録 ${a.recordId}／保存 ${a.savedAt}／版 ${plain(a.appVer)}`,`  回答：${plain(a.answer)}`,`  送った指示文：${plain(a.prompt)}`);
  return L.join('\n')
}
// 承認は、確認コメントに書いた内容にだけ有効。コメントの1行目に、そのときのデータの値（SHA-256）を残す
const digest=crypto.createHash('sha256').update(m[1]+':'+data).digest('hex');
const mark=`<!-- hph-review sha256:${digest} -->`;
const past=(marksPath&&fs.existsSync(marksPath)?fs.readFileSync(marksPath,'utf8'):'').split('\n').map(v=>v.trim()).filter(v=>/^<!-- hph-review sha256:[0-9a-f]{64} -->$/.test(v));
const reviewed=past.length>0&&past[past.length-1]===mark;
function askReview(lead){
  const comment=`${mark}\n${lead}\n\n管理者の方へ：投稿の本文ではなく、**このコメントの内容**を最後まで確認してから、ラベル「承認」を付けてください。確認した後に本文が変わった場合は反映されません。\n\n\`\`\`text\n${review()}\n\`\`\``;
  if(comment.length>60000)finish('error','内容が大きく、確認用のコメントにすべて表示できないため、受け付けられません。選ぶ数を減らし、分けて投稿してください。');
  finish('pending',comment)
}
if(event.action==='labeled'&&!reviewed)askReview(past.length?'**投稿の内容が、前に確認用に表示した内容から変わっています。** まだ反映していません。下の新しい内容を確認し直してください。':'まだ反映していません。下の内容を確認してから、もう一度ラベル「承認」を付けてください。');
if(!allowed)askReview(`投稿を受け付けました。管理者の承認後に反映します（会員番号 ${payload.member}）。`);

const roster=JSON.parse(read('members.json'));
if(!Roster.valid(roster)||!roster.members.some(x=>x.no===payload.member))finish('error',`会員番号 ${payload.member} は名簿にありません。`);
const file=path.join(dataDir,'shared',payload.member+'.json');
let store=Core.empty(payload.member);
if(fs.existsSync(file)){
  store=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Core.validStore(store))throw new Error('共有データの形式が壊れています: '+file); // 上書きしない
}
const r=Core.apply(store,payload,sid=>Roster.evaluable(roster,sid),{by:author,issue:event.issue.number});
const d=r.done,changed=JSON.stringify(r.store)!==JSON.stringify(store);
if(changed){
  fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(r.store,null,1)+'\n');
  // 事業所はどの端末でも最初から選べるように、全組織分を index.json にまとめる
  const dir=path.dirname(file),index={app:'hph-shared-index',format:1,members:[],units:[],aliases:{}};
  for(const f of fs.readdirSync(dir).sort()){
    if(!/^\d{4}-\d{4}\.json$/.test(f))continue;
    const d=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));if(!Core.validStore(d))throw new Error('共有データの形式が壊れています: '+f);
    index.members.push(d.member);index.units.push(...d.units);Object.assign(index.aliases,d.aliases)
  }
  fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify(index,null,1)+'\n')
}
const summary=`事業所の登録 ${d.units}件、変更 ${d.unitChanges}件、同名の登録のまとめ ${d.merged}件、記録 ${d.records}件、AIの回答 ${d.ai}件を反映しました（反映済みの重複 ${d.duplicates}件）。アプリへの表示まで数分かかることがあります。`;
const problems=r.errors.length?`\n\n反映できなかったもの：\n${r.errors.slice(0,20).map(e=>'- '+e.replace(/[@<>`]/g,'')).join('\n')}`:'';
out({status:r.errors.length?'partial':'done',changed,comment:summary+problems});
