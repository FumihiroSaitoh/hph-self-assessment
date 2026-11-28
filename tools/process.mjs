// GitHubの投稿（Issues）を受け取り、共有データ（dataブランチの shared/会員番号.json）に反映する。
// 使い方: node tools/process.mjs <イベントのJSON> <dataブランチのフォルダ> <結果の出力先>
// 投稿の本文はファイルから読む。シェルのコマンドには渡さない。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const load=(file,name)=>vm.runInThisContext(`(()=>{const module=undefined;${read(file)};return ${name}})()`);
const Core=load('share-core.js','ShareCore'),Roster=load('roster.js','Roster');

const [eventPath,dataDir,outPath]=process.argv.slice(2);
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
try{
  const buf=Buffer.from(m[2].replace(/\s+/g,''),'base64');
  const text=m[1]==='Z'?zlib.gunzipSync(buf,{maxOutputLength:5e6}):buf;
  payload=JSON.parse(text.toString('utf8'));
}catch(e){finish('error','投稿のデータを読み取れませんでした。アプリで作り直して、新しく投稿してください。')}
if(!Core.validPayload(payload))finish('error','投稿の形式が違います。');

const members=Object.entries(config.members||{}).find(([u])=>lower(u)===lower(author))?.[1]||[];
const allowed=event.action==='labeled'||isAdmin(author)||members.includes(payload.member);
// 承認する人が内容を読めるように、投稿の中身を書き出す（記号は書式や通知にならない形にする）
const plain=v=>String(v??'').replace(/[`@<>]/g,' ');
function review(){
  const L=[];
  for(const u of payload.units)L.push(`事業所：${plain(u?.name)}（${plain(u?.status)}）`);
  for(const x of payload.records){L.push(`記録：${plain(x?.f?.sid)} ${plain(x?.f?.unit)} ${plain(x?.f?.date)} ${plain(x?.f?.org)} ${plain(x?.f?.lname)} 評価者：${plain(x?.f?.who)} ${plain(x?.f?.pid)}`);
    for(const[k,v]of Object.entries(x?.n||{}))if(v)L.push(`  備考 ${plain(k)}：${plain(v)}`)}
  for(const a of payload.ai)L.push(`AIの回答（${plain(a?.ai)}）：${plain(a?.answer)}`,`  送った指示文：${plain(a?.prompt)}`);
  const t=L.join('\n');return t.length>50000?t.slice(0,50000)+'\n（長いため省略。残りはデータを展開して確認してください）':t
}
if(!allowed)finish('pending',`投稿を受け付けました。管理者の承認後に反映します（会員番号 ${payload.member}）。\n\n管理者の方へ：下の内容を確認して、ラベル「承認」を付けると反映します。\n\n\`\`\`text\n${review()}\n\`\`\``);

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
