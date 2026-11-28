const $=s=>document.querySelector(s);
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const copy=o=>JSON.parse(JSON.stringify(o));
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();
const tidy=s=>String(s??'').replace(/[\s　]+/g,' ').trim(); // 名称の表記は変えず、空白だけ整える
const normNo=s=>norm(s).replace(/[‐-―−ー]/g,'-').replace(/\s/g,'');
const NO=/^\d{4}-\d{4}$/;
let data=null,base=null,published=null,dirty=false,log=[];
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const say=t=>{$('#msg').textContent=t};
const note=(action,id,name)=>{log.push([new Date().toISOString(),action,id,name]);dirty=true};
const member=no=>data.members.find(m=>m.no===no);
// 公開済みの登録は削除できない（公開前の誤登録だけ削除できる）
const isPublished=(no,br)=>{if(!published)return !!base&&base.members.some(m=>m.no===no&&(br===undefined||m.sites.some(s=>s.br===br)));return published.members.some(m=>m.no===no&&(br===undefined||m.sites.some(s=>s.br===br)))};
const nextBr=(...ms)=>String(Math.max(0,...ms.filter(Boolean).flatMap(m=>m.sites.map(s=>+s.br)))+1).padStart(2,'0');
function addSite(m,name){
  const br=nextBr(m,published?.members.find(x=>x.no===m.no));if(+br>99)return null;
  m.sites.push({br,name,status:'active'});note('事業所を追加',`${m.no}-${br}`,name);return br
}
function addMember(no,corp,group,site){
  const m={no,corp,group,status:'active',whole:!!group||!site,sites:[]};data.members.push(m);note('会員を追加',no,group||corp);if(site)addSite(m,site);return m
}
function load(d,src){
  data=Roster.clean(d);base=copy(data);dirty=false;log=[];
  const old=published&&d.revision<published.revision;
  $('#info').textContent=`${src}：第${data.revision}版（${data.updated||'未作成'}）`+(old?`　⚠ 公開中の第${published.revision}版より古いファイルです。公開版を読み直してください。`:'');
  $('#confirm').textContent='';render()
}
async function init(){
  try{const r=await fetch('members.json',{cache:'no-store'});if(r.ok){const d=await r.json();if(Roster.valid(d)){published=Roster.clean(d);return load(d,'公開中の名簿を読み込みました')}}}catch(e){}
  $('#info').textContent='公開中の名簿を読み込めません。下の「手元の members.json から続ける」を使ってください。'
}
const mayDiscard=()=>!dirty||window.confirm('書き出していない変更があります。破棄して読み込みますか？');
$('#loadFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Roster.valid(d))throw 0;if(mayDiscard()){load(d,'ファイルを読み込みました');say('')}}catch(x){say('名簿ファイルとして読み込めませんでした。')}e.target.value=''};
$('#empty').onclick=()=>{if(!mayDiscard())return;data={app:'hph-members',revision:1,updated:'',members:[]};base=null;log=[];dirty=false;$('#info').textContent='空の名簿を作成中';render()};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};

$('#add').onclick=()=>{
  if(!data)return say('先に名簿を読み込んでください。');
  const no=normNo($('#aNo').value),corp=tidy($('#aCorp').value),site=tidy($('#aSite').value),group=tidy($('#aGroup').value);
  if(!NO.test(no))return say('会員番号は「1750-0001」の形で入力してください。');
  const m=member(no);
  if(m){
    if(corp&&norm(corp)!==norm(m.corp))return say(`この番号は「${m.corp}」で登録されています。名称の変更は一覧で行ってください。`);
    if(!site)return say('登録済みの番号です。追加する事業所名を入力してください。');
    if(m.sites.some(s=>norm(s.name)===norm(site)))return say('同じ事業所名が登録されています（利用停止中を含む）。');
    if(group)return say('グループ名の変更は一覧で行ってください。');
    if(!addSite(m,site))return say('枝番の上限（99）を超えます。');
  }else{if(!corp)return say('法人名を入力してください。');addMember(no,corp,group,site)}
  for(const i of ['aNo','aCorp','aSite','aGroup'])$('#'+i).value='';
  say(`${no} を登録しました（公開するには書き出して置き換えます）。`);render()
};

// ---- 一覧 ----
function render(){
  const out=$('#list');out.textContent='';if(!data)return;
  const q=norm($('#q').value).toLowerCase();
  const list=data.members.filter(m=>!q||norm([m.no,m.corp,m.group,...m.sites.map(s=>s.name)].join(' ')).toLowerCase().includes(q)).sort((a,b)=>a.no.localeCompare(b.no));
  $('#count').textContent=`会員 ${data.members.length}件${q?`（表示 ${list.length}件）`:''}`;
  for(const m of list)out.append(card(m))
}
function nameField(labelText,value,required,apply){
  const i=el('input',{value});
  i.onchange=()=>{const v=tidy(i.value);if(required&&!v){i.value=value;return say(`${labelText}は空欄にできません。`)}apply(v);render()};
  return el('label',{className:'f'},labelText,i)
}
function stopButton(obj,id,name){
  const stop=obj.status==='active';
  return el('button',{type:'button',textContent:stop?'利用停止':'利用を再開',onclick:()=>{if(!window.confirm(`${id} ${name} を${stop?'利用停止にします。番号は残り、過去の記録は閲覧できます。':'再開します。'}`))return;obj.status=stop?'stopped':'active';note(stop?'利用停止':'利用再開',id,name);render()}})
}
function card(m){
  const whole=el('input',{type:'checkbox',checked:m.whole});whole.onchange=()=>{m.whole=whole.checked;note(`「-00」の評価を${m.whole?'可':'不可'}に変更`,m.no+'-00',m.group||m.corp)};
  const d=el('div',{className:'card'+(m.status==='active'?'':' off')},el('b',{textContent:m.no+(m.status==='active'?'':'　【利用停止中】')}),
    nameField('法人名',m.corp,true,v=>{note('法人名を変更',m.no,`${m.corp} → ${v}`);m.corp=v}),
    nameField('グループ名',m.group,false,v=>{note('グループ名を変更',m.no,`${m.group} → ${v}`);m.group=v}),
    el('label',{className:'act small'},whole,'「-00」（会員・グループ全体）の評価を可にする'),
    el('div',{className:'act'},stopButton(m,m.no,m.corp)));
  if(!isPublished(m.no))d.lastChild.append(el('button',{type:'button',textContent:'公開前の誤登録として削除',onclick:()=>{if(!window.confirm(`${m.no} を削除します。`))return;data.members=data.members.filter(x=>x!==m);note('公開前の登録を削除',m.no,m.corp);render()}}));
  for(const s of m.sites){
    const id=`${m.no}-${s.br}`,a=el('div',{className:'act'},stopButton(s,id,s.name));
    if(!isPublished(m.no,s.br))a.append(el('button',{type:'button',textContent:'公開前の誤登録として削除',onclick:()=>{if(!window.confirm(`${id} を削除します。`))return;m.sites=m.sites.filter(x=>x!==s);note('公開前の登録を削除',id,s.name);render()}}));
    d.append(el('div',{className:'site'},nameField(`-${s.br}${s.status==='active'?'':'【利用停止中】'}　事業所名`,s.name,true,v=>{note('事業所名を変更',id,`${s.name} → ${v}`);s.name=v}),a))
  }
  const ns=el('input',{ariaLabel:`${m.no}に追加する事業所名`,placeholder:'追加する事業所名'});
  d.append(el('div',{className:'site'},ns,el('div',{className:'act'},el('button',{type:'button',textContent:'事業所を追加',onclick:()=>{const v=tidy(ns.value);if(!v)return;if(m.sites.some(s=>norm(s.name)===norm(v)))return say('同じ事業所名が登録されています。');addSite(m,v);render()}}))));
  return d
}
$('#q').oninput=render;

// ---- まとめて登録 ----
function parseLines(text){
  return text.split(/\r?\n/).map((raw,i)=>({raw,line:i+1})).filter(x=>x.raw.trim()).filter(x=>!/^\s*(会員番号|HPH会員番号|No\.?)\s*[\t,，|｜]/.test(x.raw)).map(x=>{
    let c=x.raw.split(/[\t|｜]/);if(c.length<2)c=x.raw.split(/[,，]/);
    c=c.map(tidy);while(c.length>1&&!c[c.length-1])c.pop();
    let [no='',corp='',site='',...rest]=c,bad='';
    if(c.length<2){const m=x.raw.normalize('NFKC').match(/^\s*(\d{4}\s*[-‐-―−ー]\s*\d{4})\s*(.*)$/);if(m){no=m[1];corp=tidy(m[2])}bad='区切りがありません。法人名と事業所名を確認してください'}
    if(rest.length)bad='列が多すぎます。確認してください';
    const group=/グループ$/.test(site)?site:'';
    return{line:x.line,no:normNo(no),corp,site:group?'':site,group,use:true,checked:false,bad,rename:''}
  })
}
let rows=[];
function judge(){
  const newCorp=new Map(),seen=new Set(),renamed=new Set();
  for(const r of rows){
    const m=NO.test(r.no)?member(r.no):null,set=(kind,detail='')=>{r.kind=kind;r.detail=detail};
    r.m=m;
    if(!NO.test(r.no)){set('エラー','会員番号の形が違います');continue}
    if(!r.corp){set('エラー','法人名がありません');continue}
    if(r.bad&&!r.checked){set('エラー',r.bad+'（直すか「この内容でよい」を選んでください）');continue}
    if(r.site&&r.group){set('エラー','事業所名とグループ名は同じ行に入れられません');continue}
    {const c=newCorp.get(r.no);if(c!==undefined&&c!==norm(r.corp)){set('エラー','同じ番号で法人名が違う行があります');continue}newCorp.set(r.no,norm(r.corp))}
    const key=JSON.stringify([r.no,norm(r.corp),norm(r.site),norm(r.group)]);
    if(seen.has(key)){set('重複','入力内に同じ行があります');continue}seen.add(key);
    if(!m){set('追加','新しい会員');continue}
    const changes=[];
    if(norm(m.corp)!==norm(r.corp))changes.push(`法人名「${m.corp}」→「${r.corp}」`);
    if(r.group&&norm(m.group)!==norm(r.group))changes.push(`グループ名「${m.group||'なし'}」→「${r.group}」`);
    const s=r.site&&m.sites.find(s=>norm(s.name)===norm(r.site));
    if(r.site&&!s){
      if(r.rename){const t=m.sites.find(x=>x.br===r.rename);if(!t){r.rename=''}else{if(renamed.has(r.no+r.rename)){set('エラー','同じ枝番の名称変更が2行あります');continue}renamed.add(r.no+r.rename);changes.push(`-${t.br}の事業所名「${t.name}」→「${r.site}」`)}}
      if(!r.rename){set('追加',['事業所を追加',...changes].join('、'));continue}
    }
    if(changes.length)set('名称変更',changes.join('、'));else set('重複',(s&&s.status!=='active')||m.status!=='active'?'登録済み（利用停止中。再開は一覧で行います）':'登録済み')
  }
}
function drawConfirm(){
  judge();const out=$('#confirm');out.textContent='';
  const n=k=>rows.filter(r=>r.kind===k).length,apply=rows.filter(r=>r.use&&['追加','名称変更'].includes(r.kind)).length;
  out.append(el('p',{className:'warn',textContent:`確認表：追加 ${n('追加')}、名称変更 ${n('名称変更')}、重複 ${n('重複')}、エラー ${n('エラー')}。反映されるのは、チェックの付いた追加と名称変更だけです。`}));
  rows.forEach(r=>{
    const field=(t,k)=>{const i=el('input',{value:r[k]});i.onchange=()=>{r[k]=k==='no'?normNo(i.value):tidy(i.value);drawConfirm()};return el('label',{className:'f'},t,i)};
    const c=el('div',{className:'card'},el('b',{textContent:`${r.line}行目【${r.kind}】${r.detail}`}),field('会員番号','no'),field('法人名','corp'),field('事業所名','site'),field('グループ名','group'));
    if(r.bad){const k=el('input',{type:'checkbox',checked:r.checked});k.onchange=()=>{r.checked=k.checked;drawConfirm()};c.append(el('label',{className:'act small'},k,'この内容でよい'))}
    if(r.m&&r.site&&r.m.sites.length&&!r.m.sites.some(s=>norm(s.name)===norm(r.site))){
      const sel=el('select',{},el('option',{value:'',textContent:'新しい事業所として追加'}),...r.m.sites.map(s=>el('option',{value:s.br,textContent:`名称変更：-${s.br} ${s.name}`})));sel.value=r.rename;sel.onchange=()=>{r.rename=sel.value;drawConfirm()};c.append(el('label',{className:'f'},'扱い',sel))}
    if(['追加','名称変更'].includes(r.kind)){const k=el('input',{type:'checkbox',checked:r.use});k.onchange=()=>{r.use=k.checked;drawConfirm()};c.append(el('label',{className:'act small'},k,'反映する'))}
    out.append(c)
  });
  out.append(el('div',{className:'act'},el('button',{type:'button',textContent:`チェックした${apply}件を反映する`,disabled:!apply,onclick:applyRows}),el('button',{type:'button',textContent:'やめる',onclick:()=>{rows=[];out.textContent=''}})))
}
function applyRows(){
  judge();let done=0;const created=new Set(),left=rows.filter(r=>r.kind==='エラー').length;
  for(const r of rows){
    if(!r.use||!['追加','名称変更'].includes(r.kind))continue;
    let m=member(r.no);
    if(!m){addMember(r.no,r.corp,r.group,r.site);created.add(r.no);done++;continue}
    if(!created.has(r.no)){
      if(norm(m.corp)!==norm(r.corp)){note('法人名を変更',m.no,`${m.corp} → ${r.corp}`);m.corp=r.corp}
    }
    if(r.group&&norm(m.group)!==norm(r.group)){note('グループ名を変更',m.no,`${m.group} → ${r.group}`);m.group=r.group;m.whole=true}
    if(r.site&&!m.sites.some(s=>norm(s.name)===norm(r.site))){
      const t=r.rename&&m.sites.find(s=>s.br===r.rename);
      if(t){note('事業所名を変更',`${m.no}-${t.br}`,`${t.name} → ${r.site}`);t.name=r.site}else addSite(m,r.site)
    }
    done++
  }
  rows=[];$('#confirm').textContent='';render();say(`${done}件を反映しました。${left?`エラーの${left}行は反映していません。`:''}公開するには書き出して置き換えます。`)
}
$('#preview').onclick=()=>{if(!data)return say('先に名簿を読み込んでください。');rows=parseLines($('#bulk').value);if(!rows.length)return say('登録する行がありません。');say('');drawConfirm()};

// ---- ファイルから文字を取り出す ----
async function unzipEntry(buf,name){
  const v=new DataView(buf),u=new Uint8Array(buf);let e=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-65558);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw 0;
  let p=v.getUint32(e+16,true);
  for(let k=v.getUint16(e+10,true);k>0;k--){
    const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),n=v.getUint16(p+28,true),x=v.getUint16(p+30,true),c=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
    if(new TextDecoder().decode(u.subarray(p+46,p+46+n))===name){
      const start=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true),bytes=u.subarray(start,start+size);
      if(method===0)return new TextDecoder().decode(bytes);
      return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
    }
    p+=46+n+x+c
  }
  throw 0
}
async function docxText(buf){
  const doc=new DOMParser().parseFromString(await unzipEntry(buf,'word/document.xml'),'application/xml');
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',lines=[];
  const para=p=>[...p.getElementsByTagNameNS(W,'*')].map(n=>n.localName==='t'?n.textContent:n.localName==='tab'&&n.parentNode.localName==='r'?'\t':n.localName==='br'?'\n':'').join('');
  const cell=c=>[...c.getElementsByTagNameNS(W,'p')].map(para).join(' ').replace(/[\t\n]+/g,' ').trim();
  const walk=node=>{for(const n of node.children){
    if(n.localName==='p')lines.push(para(n));
    else if(n.localName==='tbl')for(const tr of n.getElementsByTagNameNS(W,'tr'))lines.push([...tr.getElementsByTagNameNS(W,'tc')].map(cell).join('\t'));
    else walk(n)}};
  walk(doc.getElementsByTagNameNS(W,'body')[0]);return lines.filter(l=>l.trim()).join('\n')
}
async function pdfText(buf){
  const lib=await import('./vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc='./vendor/pdfjs/pdf.worker.min.mjs';
  const doc=await lib.getDocument({data:new Uint8Array(buf),cMapUrl:'./vendor/pdfjs/cmaps/',cMapPacked:true,isEvalSupported:false}).promise;
  const lines=[];
  for(let n=1;n<=doc.numPages;n++){
    const items=(await (await doc.getPage(n)).getTextContent()).items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width,h:Math.abs(i.transform[3])||i.height||10}));
    items.sort((a,b)=>b.y-a.y||a.x-b.x);
    const rowsY=[];for(const i of items){const r=rowsY[rowsY.length-1];if(r&&Math.abs(r.y-i.y)<=i.h*.5)r.a.push(i);else rowsY.push({y:i.y,a:[i]})}
    for(const r of rowsY){r.a.sort((a,b)=>a.x-b.x);let s='',end=null;for(const i of r.a){if(end!==null){const gap=i.x-end;s+=gap>i.h*.9?'\t':gap>i.h*.2?' ':''}s+=i.s;end=i.x+i.w}lines.push(s)}
  }
  return lines.join('\n')
}
// 取り出した文字が読めるものかを調べる（OCRはしない）
function readable(t){
  const all=t.replace(/\s/g,'');if(!all)return false;
  const bad=(all.match(/[\u0000-\u001f\u007f-\u009f-�]/g)||[]).length;
  if(bad/all.length>.02)return false;
  const memberLines=t.split('\n').filter(l=>/\d{4}[-‐-―−ー]\d{4}/.test(l.normalize('NFKC')));
  return memberLines.length>0&&memberLines.filter(l=>/[ぁ-んァ-ヶ一-龠]{2}/.test(l)).length/memberLines.length>=.8
}
$('#bulkFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;const name=f.name.toLowerCase();say('読み込んでいます…');$('#confirm').textContent='';rows=[];
  try{
    const buf=await f.arrayBuffer();let t;
    if(name.endsWith('.docx'))t=await docxText(buf);
    else if(name.endsWith('.pdf')){
      t=await pdfText(buf);
      if(!readable(t)){say('このPDFからは文字を正しく取り出せません（画像のPDF、または文字化け）。元の文書から文字をコピーして、下の欄に貼り付けてください。');e.target.value='';return}
    }else{try{t=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(x){t=new TextDecoder('shift_jis',{fatal:true}).decode(buf)}}
    $('#bulk').value=t;say('文字を取り出しました。会員番号の行だけになるように直し（見出しや余分な行は消す）、「確認表を作る」を押してください。')
  }catch(x){say('読み込めませんでした。文字をコピーして、下の欄に貼り付けてください。')}
  e.target.value=''
};

// ---- 書き出し ----
function save(filename,text,type){const a=el('a',{href:URL.createObjectURL(new Blob([text],{type})),download:filename});document.body.append(a);a.click();a.remove()}
$('#export').onclick=()=>{
  if(!data)return say('先に名簿を読み込んでください。');
  const body=d=>JSON.stringify(Roster.clean(d).members);
  if(base&&body(data)===body(base)&&!dirty)return say('変更がありません。');
  const rev=Math.max(base?.revision||0,published?.revision||0)+1;
  const out=Roster.clean({...data,revision:rev,updated:today()});
  if(!Roster.valid(out))return say('名簿の内容に誤りがあるため、書き出せません。');
  save('members.json',JSON.stringify(out,null,1),'application/json');
  // 書き出した内容は公開されうるので、以後は番号を削除・再利用しない
  published=copy(out);base=copy(out);data.revision=rev;data.updated=out.updated;dirty=false;render();say(`第${rev}版を書き出しました。続けて「変更記録」も保存してください。`)
};
$('#log').onclick=()=>{
  if(!log.length)return say('この画面での変更はありません。');
  const q=v=>{v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  save(`名簿の変更記録_${today()}.csv`,'﻿'+[['日時（UTC）','操作','ID','内容'],...log].map(r=>r.map(q).join(',')).join('\r\n'),'text/csv')
};
$('#appVer').textContent=`アプリの版：${APP_VERSION}`;
init();
