// 共有（GitHubの投稿機能を使う）。送信は利用者がGitHubの画面で投稿し、読み込みは公開データを取得する。
(()=>{
const REPO='FumihiroSaitoh/hph-self-assessment';
const BASE=`https://raw.githubusercontent.com/${REPO}/data/shared/`;
const SKEY='hph2020-v2-shared',URLMAX=6000,BODYMAX=60000;
const readMeta=()=>{try{const m=JSON.parse(localStorage.getItem(SKEY));if(m&&Array.isArray(m.records)&&Array.isArray(m.ai)&&isObj(m.units))return m}catch(e){}return{records:[],ai:[],units:{}}};
const writeMeta=m=>writeKey(SKEY,m);
const sig=u=>JSON.stringify([u.name,u.status]);
const stampOf=u=>u.updated||u.created;

// ---- 読み込んだ共有データを、端末のデータに合わせる ----
// 同じ組織の同じ名前の事業所は、先に共有された方にまとめる
function remap(aliases){
  const to=id=>aliases[id]||id,hit=id=>!!id&&!!aliases[id];
  const h=readHist(),ps=readPersons(),us=readUnits();if(!h||!ps||!us)return false;
  if(h.some(x=>hit(x.f.lid)))writeHist(h.map(x=>hit(x.f.lid)?{...x,f:{...x.f,lid:to(x.f.lid)}}:x));
  if(ps.some(p=>hit(p.lid)))writeKey(UKEY,ps.map(p=>hit(p.lid)?{...p,lid:to(p.lid)}:p));
  if(us.some(u=>hit(u.id)))writeKey(LKEY,us.filter(u=>!hit(u.id)));
  let used=false;for(const f of[st.f,st.owner,st.back?.f])if(f&&hit(f.lid)){f.lid=to(f.lid);used=true}
  if(used)save();
  return true
}
function mergeUnits(remote){
  const meta=readMeta(),list=readUnits();if(!list)throw new Error('local');
  let next=list.slice();const aliases={};
  for(const raw of remote){
    const u=ShareCore.unit(raw);if(!u)continue;
    const mine=next.find(x=>x.id===u.id);
    if(mine){
      const edited=meta.units[u.id]!==undefined&&meta.units[u.id]!==sig(mine)&&stampOf(mine)>u.updated;
      if(!edited)Object.assign(mine,u)
    }else{
      const twin=next.find(x=>x.parent===u.parent&&meta.units[x.id]===undefined&&ShareCore.normName(x.name)===ShareCore.normName(u.name));
      if(twin)aliases[twin.id]=u.id;
      next.push({...u})
    }
    meta.units[u.id]=sig(u)
  }
  if(!writeKey(LKEY,next))throw new Error('quota');
  writeMeta(meta);if(Object.keys(aliases).length)remap(aliases)
}
// 保存の途中で失敗したら、読み込む前の状態に戻す
function allOrNothing(fn){
  const keys=[HKEY,AKEY,UKEY,LKEY,SKEY,KEY],before=keys.map(k=>localStorage.getItem(k)),draft=JSON.stringify(st);
  // 別のタブが先に下書きを書き換えていた場合は、比較元を更新しない（上書きを防ぐ）
  const mine=localStorage.getItem(KEY)===draftSeen,see=()=>{if(mine)seeDraft()};
  try{const out=fn();see();return out}catch(e){
    const changed=keys.map((k,i)=>[k,before[i]]).filter(([k,v])=>localStorage.getItem(k)!==v);
    changed.forEach(([k])=>localStorage.removeItem(k)); // 先に空けてから、元の内容を書き戻す
    changed.forEach(([k,v])=>{if(v!==null)try{localStorage.setItem(k,v)}catch(err){}});
    st=JSON.parse(draft);see();throw e
  }
}
const canon=v=>JSON.stringify(v,(k,o)=>isObj(o)?Object.fromEntries(Object.keys(o).sort().map(n=>[n,o[n]])):o);
// 名称は共有先で補うため、比較しない
const hasBulk=x=>Object.keys(x.bulk||{}).length+Object.keys(x.bulkn||{}).length>0,indOf=x=>x.ind||'std';
const sameRecord=(a,b)=>{const strip=x=>{const f={...x.f,lname:'',org:'',lid:x.f.lid||'',pid:x.f.pid||'',who:x.f.who||''};return canon([x.savedAt,f,x.r,x.n,x.c,x.cn])};
  // 端末の記録に「まとめて確定」の印がない場合は、古い版で読み込んだものとして扱う
  return strip(a)===strip(b)&&(!hasBulk(a)||canon([a.bulk||{},a.bulkn||{}])===canon([b.bulk||{},b.bulkn||{}]))&&(indOf(a)==='std'||indOf(a)===indOf(b))};
function mergeStore(d){
  const member=d.member,own=x=>memberOf(x.f.sid)===member;
  if(d.aliases&&Object.keys(d.aliases).length)remap(d.aliases);
  mergeUnits(d.units);
  let h=readHist(),a=readAi(),ps=readPersons();if(!h||!a||!ps)throw new Error('local');
  const gone=new Set(d.removed),meta=readMeta(),ids=new Set(h.map(x=>x.id)),aids=new Set(a.map(x=>x.id));
  let added=0;
  // 削除の指示は、この会員の記録と、その記録のAI回答にだけ適用する
  const mineIds=new Set(h.filter(own).map(x=>x.id)),theirs=new Set(h.filter(x=>!own(x)).map(x=>x.id));
  h=h.filter(x=>!(gone.has(x.id)&&own(x)));
  a=a.filter(x=>!(mineIds.has(x.recordId)&&(gone.has(x.id)||gone.has(x.recordId))));
  const clash=new Set(meta.conflicts||[]);
  const inRec=new Set(meta.records),inAi=new Set(meta.ai);
  for(const raw of d.records){
    const x=ShareCore.record(raw);if(!x||gone.has(x.id)||!own(x))continue;
    // 同じ番号で内容が違う記録は、端末の記録を残し、共有済みにしない
    const local=h.find(y=>y.id===x.id);
    if(local&&(theirs.has(x.id)||!sameRecord(local,x))){clash.add(x.id);inRec.delete(x.id);continue}
    clash.delete(x.id);inRec.add(x.id);
    if(local&&!hasBulk(local)&&hasBulk(x)){if(x.bulk)local.bulk=x.bulk;if(x.bulkn)local.bulkn=x.bulkn}
    if(local&&!local.ind&&x.ind)local.ind=x.ind;
    if(!ids.has(x.id)){h.push(x);ids.add(x.id);added++}
    if(x.f.unit==='個人'){const p={id:x.f.pid,sid:x.f.sid,lid:x.f.lid||'',created:x.savedAt};if(!ps.some(q=>q.id===p.id&&samePlace(q,p)))ps.push(p)}
  }
  // AIの回答は、この会員の記録で、内容の食い違いがないものにだけ付ける
  const target=new Set(h.filter(x=>own(x)&&!clash.has(x.id)).map(x=>x.id));
  for(const raw of d.ai){const v=ShareCore.answer(raw);if(!v||gone.has(v.id)||!target.has(v.recordId))continue;inAi.add(v.id);if(!aids.has(v.id)){a.push(v);aids.add(v.id)}}
  if(!writeHist(h)||!writeKey(AKEY,a)||!writeKey(UKEY,ps))throw new Error('quota');
  meta.records=[...inRec];meta.ai=[...inAi];meta.conflicts=[...clash].filter(id=>h.some(x=>x.id===id));writeMeta(meta);
  return added
}
async function getJson(name){
  const res=await fetch(`${BASE}${name}?t=${Math.floor(Date.now()/60000)}`,{cache:'no-store'});
  if(res.status===404)return null;
  if(!res.ok)throw new Error('net');
  const text=await res.text();
  if(text.length>ShareCore.LIMITS.storeBytes*2)throw new Error('toobig');
  return JSON.parse(text)
}
const members=new Set();
const memberOf=sid=>(sid||'').slice(0,9);
const info=t=>$('#syncInfo').textContent=t;
let queue=Promise.resolve();
function pull(extra){
  const job=async()=>{
    if(!roster)return false;
    try{
      const index=await getJson('index.json');
      if(index){
        if(index.app!=='hph-shared-index'||!Array.isArray(index.units))throw new Error('format');
        if(index.aliases)remap(index.aliases);
        mergeUnits(index.units)
      }
      const want=new Set([...(readHist()||[]).map(x=>memberOf(x.f.sid)),memberOf(st.f.sid),...extra||[]].filter(m=>ShareCore.MEMBER.test(m)));
      let added=0;
      for(const m of want){
        if(!index?.members.includes(m))continue;
        const d=await getJson(m+'.json');if(!d)continue;
        if(!ShareCore.validStore(d)||d.member!==m)throw new Error('format');
        added+=allOrNothing(()=>mergeStore(d));members.add(m)
      }
      const kept=new Set((readHist()||[]).map(x=>x.id)),clashes=(readMeta().conflicts||[]).filter(id=>kept.has(id)).length;
      info(`共有データを確認しました（${new Date().toLocaleTimeString('ja-JP')}）`+(added?`。記録${added}件を追加`:'')+(clashes?`。同じ番号で内容が違う記録が${clashes}件あります（端末の記録は変えていません。履歴で確認してください）`:''));
      afterPull();return true
    }catch(e){
      info(e.message==='toobig'?'共有データが大きすぎるため、読み込みません。管理者に連絡してください。':e.message==='quota'?'端末の保存容量が足りないため、共有データを読み込めません。':'共有データを読み込めませんでした。端末内のデータを使っています。');
      return false
    }
  };
  return queue=queue.then(job,job)
}
// 自分で入力した内容がなければ、新しく届いた前回値を入れる
function afterPull(){
  const f=st.f,x=complete(f)&&canEval(f)?latest(skey(f),readHist()||[]):null;
  if(x&&(!hasInput()&&!st.base||st.pristine&&st.base!==x.id&&x.f.date>=(getRec(st.base)?.f.date||''))){
    const keep={...f},touched=st.touched;st=fresh();st.f=keep;if(touched)st.touched=touched;fillFrom(x);if(!touched?.who)st.f.who=x.f.who;save();
    if(!$('#main').hidden)render()
  }else if(!$('#main').hidden){syncForm();status()}
  if(!$('#hist').hidden)drawHist();
  count()
}

// ---- 未共有のデータ ----
function pending(){
  const meta=readMeta(),done=new Set(meta.records),doneA=new Set(meta.ai),h=readHist()||[];
  const clash=new Set(meta.conflicts||[]);
  return{records:h.filter(x=>!done.has(x.id)&&!clash.has(x.id)).sort(order),units:(readUnits()||[]).filter(u=>meta.units[u.id]!==sig(u)),ai:(readAi()||[]).filter(a=>!doneA.has(a.id)&&!clash.has(a.recordId)&&h.some(x=>x.id===a.recordId))}
}
function count(){
  const p=pending(),n=p.records.length+p.units.length+p.ai.length;
  $('#openShare').textContent=n?`共有する（未共有${n}件）`:'共有する'
}
window.Share={
  isRecordShared:id=>readMeta().records.includes(id),
  isRecordClash:id=>(readMeta().conflicts||[]).includes(id),
  isUnitShared:id=>readMeta().units[id]!==undefined,
  count,pull,open
};

// ---- 送信の画面 ----
let picks=new Set(),shareMember='',shareBack='form',seq=0,payloadText='';
const key=(t,id)=>t+':'+id;
const memberFor={records:x=>memberOf(x.f.sid),units:u=>memberOf(u.parent),ai:a=>memberOf((getRec(a.recordId)||{f:{}}).f.sid)};
function open(focus,back){
  shareBack=back||'form';
  const p=pending(),fx=focus&&getRec(focus);
  const all=[...p.records.map(x=>memberFor.records(x)),...p.units.map(memberFor.units),...p.ai.map(memberFor.ai)];
  shareMember=fx?memberOf(fx.f.sid):all.includes(memberOf(st.f.sid))?memberOf(st.f.sid):all[0]||'';
  // 初めから選ぶのは、指定された記録だけ。以前からの記録は利用者が選ぶ
  picks=new Set(fx&&p.records.some(x=>x.id===focus)?[key('records',focus)]:[]);
  showScreen('share');$('#shareMsg').textContent='';drawShare();window.scrollTo(0,0)
}
function drawShare(){
  const p=pending(),sel=$('#shareMember');
  const ms=[...new Set(['records','units','ai'].flatMap(t=>p[t].map(memberFor[t])))];
  if(!ms.includes(shareMember))shareMember=ms[0]||'';
  sel.textContent='';for(const m of ms)sel.append(el('option',{value:m,textContent:`${roster?.members.find(x=>x.no===m)?.corp||''}（${m}）`}));
  sel.value=shareMember;sel.onchange=()=>{shareMember=sel.value;picks=new Set();drawShare()};
  const box=$('#shareList');box.textContent='';
  const text={records:x=>`記録：${sname(x.f)}　${recName(x)}`,units:u=>`事業所の登録・変更：${u.name}${u.status==='active'?'':'（利用停止）'}`,ai:a=>`AIの回答：${a.ai}（${new Date(a.savedAt).toLocaleString('ja-JP')}、記録 ${getRec(a.recordId)?.f.date}）`};
  for(const t of ['units','records','ai'])for(const v of p[t].filter(v=>memberFor[t](v)===shareMember)){
    const c=el('input',{type:'checkbox',checked:picks.has(key(t,v.id))});
    c.onchange=()=>{c.checked?picks.add(key(t,v.id)):picks.delete(key(t,v.id));build()};
    box.append(el('label',{className:'chk'},c,el('span',{textContent:text[t](v)})))
  }
  if(!ms.length)box.append(el('p',{textContent:'未共有のデータはありません。'}));
  build()
}
// 選んだものに、必要な事業所と記録を加える
function selection(){
  const p=pending(),mine=t=>p[t].filter(v=>memberFor[t](v)===shareMember&&picks.has(key(t,v.id)));
  const ai=mine('ai'),records=mine('records'),units=mine('units');
  for(const a of ai){const x=p.records.find(r=>r.id===a.recordId);if(x&&!records.includes(x))records.push(x)}
  const meta=readMeta();
  for(const x of records)if(x.f.lid&&meta.units[x.f.lid]===undefined&&!units.some(u=>u.id===x.f.lid)){const u=unitOf(x.f.lid);if(u)units.push(u)}
  return{units,records,ai}
}
function describe(s){
  const L=[];
  for(const u of s.units)L.push(`■事業所　${u.name}（${u.status==='active'?'利用中':'利用停止'}）`,`ID：${u.id}`,'');
  for(const x of s.records){
    L.push(`■記録　${sname(x.f)}`,`評価日：${x.f.date}`,x.f.unit==='個人'?`個人ID：${x.f.pid}`:`評価者：${x.f.who||'（未記入）'}`,`法人・事業所名：${x.f.org}`);
    if(x.ind&&x.ind!=='std')L.push(`評価の版：${x.ind==='saitama-hosp'?'医療生協さいたま版（病院）':'医療生協さいたま◆介護◆版'}`);
    L.push('評価：'+Object.entries(x.r).map(([k,v])=>`${k}=${label(v)}${x.c[k]?'（未確認）':x.bulk?.[k]?'（まとめて確定）':''}`).join('、'));
    for(const[k,v]of Object.entries(x.n))if(v)L.push(`備考と考察 ${k}${x.bulkn?.[k]?'（まとめて確定）':''}：${v}`);
    L.push('')
  }
  for(const a of s.ai)L.push(`■AIの回答（${a.ai}）`,a.answer,'◇送った指示文',a.prompt,'');
  return L.join('\n')
}
async function encode(obj){
  const bytes=new TextEncoder().encode(JSON.stringify(obj));let out=bytes,mode='J';
  if(window.CompressionStream){out=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());mode='Z'}
  let bin='';for(let i=0;i<out.length;i+=0x8000)bin+=String.fromCharCode(...out.subarray(i,i+0x8000));
  return `HPH-SHARE-1:${mode}:${btoa(bin)}:END`
}
let link={href:'',long:false};
async function build(){
  const mine=++seq,s=selection(),n=s.units.length+s.records.length+s.ai.length;
  $('#shareOk').checked=false;payloadText='';link={href:'',long:false};gate();
  $('#sharePreview').value=n?describe(s):'';
  if(!n){$('#shareSize').textContent='共有するものを選んでください。';return}
  // 名称は共有先で補われるため、記録の中の空の項目だけをそろえる
  const records=s.records.map(x=>ShareCore.record({...x,f:{...x.f,lname:unitName(x.f)}}));
  const units=s.units.map(ShareCore.unit);
  if(records.includes(null)||units.includes(null)){$('#shareSize').textContent='共有できない形式のデータが含まれています（記述が長すぎる可能性があります）。';return}
  const ai=s.ai.map(ShareCore.answer);
  if(ai.includes(null)){$('#shareSize').textContent='共有できない形式のAIの回答が含まれています（長すぎる可能性があります）。';return}
  const L=ShareCore.LIMITS,payload={app:'hph-share',format:1,member:shareMember,units,records,ai};
  if(units.length>L.units||records.length>L.records||ai.length>L.ai||ShareCore.bytes(payload)>L.payloadBytes){$('#shareSize').textContent=`一度に送るには多すぎます（事業所${L.units}件、記録${L.records}件、AIの回答${L.ai}件まで）。選ぶ数を減らしてください。`;return}
  const data=await encode(payload);
  if(mine!==seq)return;
  const title=`[共有] ${shareMember} 事業所${units.length}・記録${records.length}・AI回答${s.ai.length}`;
  const head='HPH自己評価の共有データです。下の内容は変えずに投稿してください。\n\n';
  const body=head+'```\n'+data+'\n```\n';
  if(body.length>BODYMAX){$('#shareSize').textContent='一度に送るには大きすぎます。選ぶ数を減らしてください。';return}
  const url=b=>`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(b)}`;
  payloadText=body;
  link=url(body).length<=URLMAX?{href:url(body),long:false}:{href:url('（この行を消して、コピーした共有データを貼り付けてください）'),long:true};
  $('#shareSize').textContent=link.long?'データが大きいため、①コピー → ②投稿画面を開いて本文に貼り付け、の順で送ります。':'投稿画面を開くと、本文は入力済みです。';
  gate()
}
function gate(){
  const ready=$('#shareOk').checked&&!!link.href,a=$('#shareLink');
  $('#shareCopy').hidden=!link.long;$('#shareCopy').disabled=!ready;
  if(ready){a.href=link.href;a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}
}
$('#shareOk').onchange=gate;
$('#shareCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText(payloadText);$('#shareMsg').textContent='コピーしました。投稿画面の本文に貼り付けてください。'}
  catch(e){const t=$('#shareRaw');t.hidden=false;t.value=payloadText;t.select();$('#shareMsg').textContent='自動でコピーできません。下の欄の文字をすべてコピーしてください。'}
};
$('#shareLink').addEventListener('click',()=>{if($('#shareLink').href)$('#shareMsg').textContent='GitHubで「Create」（投稿）を押してください。数分後に「反映を確認する」を押します。反映されるまで未共有のままです。同じものを続けて投稿する必要はありません。'});
$('#shareCheck').onclick=async()=>{$('#shareMsg').textContent='確認しています…';const ok=await pull([shareMember]);drawShare();$('#shareMsg').textContent=ok?'確認しました。反映されたものは一覧から消えます。残っている場合は、数分待つか、投稿へのコメントを確認してください。':'共有データを読み込めませんでした。'};
$('#closeShare').onclick=()=>{if(shareBack==='hist'){showScreen('hist');drawHist()}else{showScreen('form');render()}window.scrollTo(0,0)};
$('#openShare').onclick=()=>open(null,'form');
$('#goShare').onclick=()=>open(st.savedId,'form');
$('#syncBtn').onclick=()=>{info('確認しています…');pull()};
count();
if(roster)pull();
})();
