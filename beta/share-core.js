// 共有データの共通処理。アプリ（ブラウザ）と、投稿を処理するプログラム（tools/process.mjs）の両方で使う。
const ShareCore=(()=>{
  const IND=['std','hosp','care'];
  const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const VER='HPH2020-SAT-1.1-ja';
  const MEMBER=/^\d{4}-\d{4}$/,SID=/^\d{4}-\d{4}-\d{2}$/,LID=/^\d{4}-\d{4}-00-L-[A-HJ-NP-Z2-9]{10}$/,PID=/^P(-[A-HJ-NP-Z2-9]{5}){4}$/;
  const RID=/^[a-z0-9]{1,16}-[a-z0-9]{1,16}$/,ITEM=/^[1-5]\.\d{1,2}\.\d{1,2}$/,SUB=/^[1-5]\.\d{1,2}$/,VAL=/^([1-9]|10|NA)$/,DAY=/^\d{4}-\d{2}-\d{2}$/;
  const str=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069]/u.test(v);
  // 実在する日付だけを受け付ける（9999-99-99 や 2月30日などは不可）
  const day=v=>str(v,10)&&DAY.test(v)&&v>='2000-01-01'&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const stamp=v=>str(v,30)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(v)&&day(v.slice(0,10))&&!Number.isNaN(Date.parse(v));
  // 一度の投稿と、会員ごとの共有データの上限
  const LIMITS={payloadBytes:400000,units:50,records:30,ai:20,storeBytes:2000000};
  const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
  // 受け付ける時点より先の日付・時刻は反映しない（端末の時計のずれと時差の分は許す）
  const notFuture=(now,stamps,days=[])=>stamps.every(v=>Date.parse(v)<=now+864e5)&&days.every(v=>v<=new Date(now+864e5+324e5).toISOString().slice(0,10));
  const normName=v=>String(v).normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
  const map=(o,key,ok)=>isObj(o)&&Object.entries(o).every(([k,v])=>key.test(k)&&ok(v));
  const lidOk=(lid,sid)=>lid===''||(str(lid,40)&&LID.test(lid)&&lid.startsWith(sid+'-L-'));
  const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
  // それぞれ、決まった項目だけを残して返す。形式が違うときは null
  function unit(u){
    if(!isObj(u)||!str(u.id,40)||!str(u.parent,12)||!LID.test(u.id)||!u.parent.endsWith('-00')||!lidOk(u.id,u.parent)||!str(u.name,80)||!u.name.trim()||!['active','stopped'].includes(u.status)||!stamp(u.created))return null;
    if(u.updated!==undefined&&!stamp(u.updated))return null;
    return {...pick(u,['id','parent','name','status','created']),updated:u.updated||u.created}
  }
  function record(x){
    if(!isObj(x)||!str(x.id,40)||!RID.test(x.id)||!stamp(x.savedAt)||x.ver!==VER||!isObj(x.f))return null;
    const f={lid:'',lname:'',pid:'',who:'',...x.f};
    if(!['事業所','個人'].includes(f.unit)||!str(f.sid,12)||!SID.test(f.sid)||!str(f.org,200)||!day(f.date)||!str(f.who,200)||!lidOk(f.lid,f.sid)||!str(f.lname,80))return null;
    if(f.unit==='個人'?!(str(f.pid,30)&&PID.test(f.pid)):f.pid!=='')return null;
    if(!map(x.r,ITEM,v=>str(v,2)&&VAL.test(v))||!map(x.n,SUB,v=>str(v,10000))||!map(x.c,ITEM,v=>v===true)||!map(x.cn,SUB,v=>v===true))return null;
    // まとめて確定した値の印。回答があり、未確認ではない欄にだけ付く
    const bulk=x.bulk??{},bulkn=x.bulkn??{},marked=(m,key,val,un)=>map(m,key,v=>v===true)&&Object.keys(m).every(k=>val[k]&&!un[k]);
    if(!marked(bulk,ITEM,x.r,x.c)||!marked(bulkn,SUB,x.n,x.cn))return null;
    // 評価の版（評価の指標の文面）。標準のときは書かない
    if(x.ind!==undefined&&!IND.includes(x.ind))return null;
    return {...(x.ind&&x.ind!=='std'?{ind:x.ind}:{}),...(Object.keys(bulk).length?{bulk}:{}),...(Object.keys(bulkn).length?{bulkn}:{}),id:x.id,savedAt:x.savedAt,ver:VER,appVer:str(x.appVer,20)?x.appVer:'',rosterRevision:Number.isInteger(x.rosterRevision)?x.rosterRevision:0,
      f:pick(f,['unit','sid','pid','org','lid','lname','date','who']),r:x.r,n:x.n,c:x.c,cn:x.cn,base:str(x.base,40)?x.base:null}
  }
  function answer(a){
    if(!isObj(a)||!str(a.id,40)||!RID.test(a.id)||!str(a.recordId,40)||!RID.test(a.recordId)||!str(a.ai,40)||!stamp(a.savedAt)||!str(a.answer,100000)||!str(a.prompt,200000))return null;
    return {...pick(a,['id','recordId','ai','savedAt','answer','prompt']),...(str(a.appVer,20)?{appVer:a.appVer}:{})}
  }
  const empty=member=>({app:'hph-shared',format:1,member,units:[],aliases:{},records:[],ai:[],removed:[]});
  const validStore=d=>isObj(d)&&d.app==='hph-shared'&&d.format===1&&MEMBER.test(d.member)&&isObj(d.aliases)&&['units','records','ai','removed'].every(k=>Array.isArray(d[k]));
  const validPayload=p=>isObj(p)&&p.app==='hph-share'&&p.format===1&&typeof p.member==='string'&&MEMBER.test(p.member)&&['units','records','ai'].every(k=>Array.isArray(p[k]));
  const same=(a,b)=>JSON.stringify(sorted(a))===JSON.stringify(sorted(b));
  const sorted=v=>Array.isArray(v)?v.map(sorted):isObj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
  /* 投稿を共有データに反映する。記録とAIの回答は追加だけで、既にあるものは書き換えない。
     evaluable(sid) は公開名簿で評価できる対象かを返す。info は {by, issue} */
  function apply(store,payload,evaluable,info){
    const s=JSON.parse(JSON.stringify(store)),done={units:0,unitChanges:0,merged:0,records:0,ai:0,duplicates:0},errors=[];
    if(!validPayload(payload))return{store,done,errors:['投稿の形式が違います。']};
    if(payload.member!==s.member)return{store,done,errors:['会員番号が一致しません。']};
    const over=['units','records','ai'].find(k=>payload[k].length>LIMITS[k]);
    if(over)return{store,done,errors:[`一度に送れる件数を超えています（事業所${LIMITS.units}件、記録${LIMITS.records}件、AIの回答${LIMITS.ai}件まで）。分けて投稿してください。`]};
    const now=Number.isFinite(info.now)?info.now:Date.now();
    const mine=sid=>sid.startsWith(s.member+'-'),real=id=>s.aliases[id]||id,gone=new Set(s.removed);
    for(const raw of payload.units){
      const u=unit(raw);if(!u||!mine(u.parent)){errors.push('事業所の情報の形式が違います。');continue}
      if(!notFuture(now,[u.created,u.updated])){errors.push('事業所の情報に、未来の日時があります。端末の時計を確認してください。');continue}
      const id=real(u.id),old=s.units.find(x=>x.id===id);
      if(old){
        if(id!==u.id||u.updated<=old.updated)continue; // まとめられた事業所の変更と、古い変更は反映しない
        if(old.name===u.name&&old.status===u.status)continue;
        if(s.units.some(x=>x.parent===u.parent&&x.id!==id&&normName(x.name)===normName(u.name))){errors.push(`「${u.name}」は同じ名前の事業所があるため、名称を変更できません。`);continue}
        Object.assign(old,{name:u.name,status:u.status,updated:u.updated,by:info.by,issue:info.issue});done.unitChanges++;continue
      }
      const twin=s.units.find(x=>x.parent===u.parent&&normName(x.name)===normName(u.name));
      if(twin){s.aliases[u.id]=twin.id;done.merged++;continue} // 同じ組織の同じ名前は、先に登録された事業所にまとめる
      if(!evaluable(u.parent)){errors.push(`${u.parent} には事業所を登録できません。`);continue}
      s.units.push({...u,by:info.by,issue:info.issue});done.units++
    }
    for(const raw of payload.records){
      const x=record(raw);if(!x||!mine(x.f.sid)){errors.push('記録の形式が違います。');continue}
      if(!notFuture(now,[x.savedAt],[x.f.date])){errors.push(`記録 ${x.id}：評価日か保存日時が未来になっています。日付と端末の時計を確認してください。`);continue}
      if(x.f.lid){
        x.f.lid=real(x.f.lid);const u=s.units.find(v=>v.id===x.f.lid&&v.parent===x.f.sid);
        if(!u){errors.push(`記録 ${x.id}：事業所が登録されていません。`);continue}
        x.f.lname=u.name
      }else x.f.lname='';
      if(gone.has(x.id)){errors.push(`記録 ${x.id}：管理者が削除した記録です。`);continue}
      const old=s.records.find(v=>v.id===x.id);
      if(old){const strip=r=>({...r,f:{...r.f,lname:'',org:''},by:0,issue:0});if(same(strip(old),strip(x)))done.duplicates++;else errors.push(`記録 ${x.id}：同じIDで内容の違う記録があるため、反映しません。`);continue}
      if(!evaluable(x.f.sid)){errors.push(`${x.f.sid} は評価の対象外です。`);continue}
      s.records.push({...x,by:info.by,issue:info.issue});done.records++
    }
    for(const raw of payload.ai){
      const a=answer(raw);if(!a){errors.push('AIの回答の形式が違います。');continue}
      if(gone.has(a.id))continue;
      if(!notFuture(now,[a.savedAt])){errors.push(`AIの回答 ${a.id}：保存日時が未来になっています。`);continue}
      if(!s.records.some(r=>r.id===a.recordId)){errors.push(`AIの回答 ${a.id}：対応する記録がありません。`);continue}
      if(s.ai.some(v=>v.id===a.id)){done.duplicates++;continue}
      s.ai.push({...a,by:info.by,issue:info.issue});done.ai++
    }
    // 共有データが大きくなりすぎると、読み込む端末に保存できなくなる
    if(bytes(s)>LIMITS.storeBytes&&bytes(s)>bytes(store))return{store,done:Object.fromEntries(Object.keys(done).map(k=>[k,0])),errors:['この会員の共有データが上限（約2MB）に達するため、反映できません。管理者に連絡してください。']};
    return{store:s,done,errors}
  }
  // 投稿の本文に入れる文字列。圧縮できる環境では圧縮する（Z=圧縮、J=圧縮なし）
  const MARK=/HPH-SHARE-1:([ZJ]):([A-Za-z0-9+/=\s]+?):END/;
  return{apply,empty,validStore,validPayload,unit,record,answer,normName,MARK,MEMBER,LIMITS,bytes}
})();
if(typeof module!=='undefined')module.exports=ShareCore;
