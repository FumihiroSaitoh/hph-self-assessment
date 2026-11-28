// 管理者画面：意見専用の公開リポジトリに届いた意見を読み込んで表示し、ダウンロードする。読み込みだけで、鍵は使わない。
(()=>{
const REPO='FumihiroSaitoh/hph-feedback';
const TREE=`https://api.github.com/repos/${REPO}/git/trees/HEAD?recursive=1`;
const RAW=`https://raw.githubusercontent.com/${REPO}/HEAD/`;
const FILE=/^feedback\/[a-z0-9]{16,40}\.txt$/;
const $=s=>document.querySelector(s);
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const say=t=>$('#fbInfo').textContent=t;
let items=[],busy=false;
const cache=new Map(); // ファイル名と内容の識別子が同じものは、取り直さない
function parse(path,raw){
  const text=raw.replace(/^﻿/,'').replace(/\r\n?/g,'\n'),cut=text.indexOf('\n\n');
  const head=cut<0?'':text.slice(0,cut),get=k=>head.split('\n').find(l=>l.startsWith(k+'：'))?.slice(k.length+1)||'';
  return{name:path.slice(9),raw:text,day:get('受付日'),kind:get('種類'),env:get('環境'),body:(cut<0?text:text.slice(cut+2)).trim()}
}
const shown=()=>{const k=$('#fbFilter').value;return items.filter(x=>!k||x.kind===k)};
function save(filename,data,type){const a=el('a',{href:URL.createObjectURL(new Blob([data],{type})),download:filename});document.body.append(a);a.click();a.remove()}
function draw(){
  const list=shown(),out=$('#fbList');out.textContent='';
  $('#fbCsv').disabled=$('#fbTxt').disabled=!list.length;
  $('#fbCount').textContent=`表示 ${list.length}件／読み込み ${items.length}件`;
  for(const x of list)out.append(el('div',{className:'card'},
    el('b',{textContent:`${x.day||'受付日不明'}　${x.kind||'種類不明'}`}),
    el('div',{textContent:x.body,style:'white-space:pre-wrap;overflow-wrap:anywhere'}),
    el('div',{className:'small',textContent:(x.env?`環境：${x.env}　`:'')+`ファイル：${x.name}`}),
    el('div',{className:'act'},el('button',{type:'button',textContent:'この意見を保存',onclick:()=>save(`HPH意見_${x.day||'日付不明'}_${x.name}`,x.raw,'text/plain')}))))
}
const q=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
$('#fbCsv').onclick=()=>save(`HPH意見一覧_${today()}.csv`,'﻿'+[['受付日','種類','内容','環境','ファイル名'],...shown().map(x=>[x.day,x.kind,x.body,x.env,x.name])].map(r=>r.map(q).join(',')).join('\r\n'),'text/csv');
$('#fbTxt').onclick=()=>save(`HPH意見一覧_${today()}.txt`,shown().map(x=>`${x.raw.trim()}\nファイル：${x.name}\n`).join('\n----------------------------------------\n\n'),'text/plain');
$('#fbFilter').onchange=draw;
async function load(){
  if(busy)return;busy=true;$('#fbReload').disabled=true;say('意見を読み込んでいます…');
  try{
    const res=await fetch(TREE,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
    if(res.status===404){items=[];draw();say('意見用のリポジトリが見つかりません。中継の設定（relay/SETUP.md）がまだの場合は、設定後に読み込めます。');return}
    if(res.status===403||res.status===429){say('GitHubの読み込み回数の上限に達した可能性があります。時間をおいて「最新の意見を読み込む」を押してください。');return}
    if(!res.ok)throw 0;
    const tree=await res.json();if(!Array.isArray(tree.tree))throw 0;
    const files=tree.tree.filter(f=>f.type==='blob'&&FILE.test(f.path)),got=[];let failed=0,next=0;
    const worker=async()=>{while(next<files.length){const f=files[next++],key=f.path+f.sha;
      try{if(!cache.has(key)){const r=await fetch(RAW+f.path,{cache:'no-store'});if(!r.ok)throw 0;cache.set(key,parse(f.path,await r.text()))}got.push(cache.get(key))}catch(e){failed++}}};
    await Promise.all(Array.from({length:6},worker));
    items=got.sort((a,b)=>b.day.localeCompare(a.day)||a.name.localeCompare(b.name));draw();
    say(`読み込みました（${new Date().toLocaleString('ja-JP')}）：${items.length}件`+(failed?`。${failed}件は読み込めませんでした。一覧とダウンロードに含まれていないため、時間をおいて読み直してください。`:'')+(tree.truncated?'。件数が多く、一部が一覧に含まれていません。':''))
  }catch(e){say('意見を読み込めません。通信を確認して、読み直してください。'+(items.length?'下の一覧は前回読み込んだものです。':''))}
  finally{busy=false;$('#fbReload').disabled=false}
}
$('#fbReload').onclick=load;
draw();load();
})();
