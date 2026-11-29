// 管理者画面の簡易ログイン。公開ページの中で照合するため、技術的には回避できる（画面を開きにくくする目的）。
// admin-users.json には ID と、PW から計算した値だけを置く。PW そのものは保存しない。
(()=>{
const ITER=600000,MIN=12,KEY='hph2020-admin-session';
const $=s=>document.querySelector(s);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const normId=s=>s.trim().toLowerCase(),ID=/^[a-z0-9._-]{3,32}$/;
async function derive(pw,salt){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw.normalize('NFC')),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:ITER},k,256))
}
function check(d){
  const ok=d&&d.format===1&&d.iterations===ITER&&Array.isArray(d.users)
    &&d.users.every(u=>u&&typeof u.id==='string'&&ID.test(u.id)&&/^[0-9a-f]{32}$/.test(u.salt)&&/^[0-9a-f]{64}$/.test(u.hash))
    &&new Set(d.users.map(u=>u.id)).size===d.users.length;
  if(!ok)throw new Error('format');return d.users
}
const session={
  get(){try{return JSON.parse(sessionStorage.getItem(KEY))}catch{return null}},
  set(u){try{sessionStorage.setItem(KEY,JSON.stringify({id:u.id,hash:u.hash}))}catch{}},
  clear(){try{sessionStorage.removeItem(KEY)}catch{}}
};
let users=[],work=[],opened=false,fails=0;

function open(who){
  if(opened)return;opened=true;
  $('#login').hidden=true;$('#adminBody').hidden=false;
  $('#who').textContent=who?`ログイン中：${who}`:'';$('#logout').hidden=!who;
  $('#noLogin').hidden=!!who;
  work=users.slice();drawUsers();
  for(const src of ['admin.js','admin-feedback.js'])document.body.append(Object.assign(document.createElement('script'),{src,async:false}));
}

$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const id=normId($('#lgId').value),pw=$('#lgPw').value,msg=$('#lgMsg'),b=$('#lgBtn');
  if(!id||!pw){msg.textContent='IDとパスワードを入力してください。';return}
  b.disabled=true;msg.textContent='確認しています…';
  try{
    const u=users.find(x=>x.id===id);
    const h=await derive(pw,u?u.salt:'00000000000000000000000000000000');
    if(u&&h===u.hash){session.set(u);$('#lgPw').value='';msg.textContent='';open(u.id);return}
    fails++;await new Promise(r=>setTimeout(r,Math.min(fails,10)*1000));
    msg.textContent='IDまたはパスワードが違います。';$('#lgPw').value=''
  }catch{msg.textContent='このブラウザでは確認できません。https のページを、新しいブラウザで開いてください。'}
  finally{b.disabled=false}
});
$('#logout').onclick=()=>{session.clear();location.reload()};

function output(){
  $('#usOut').value=JSON.stringify({format:1,iterations:ITER,users:work},null,2)+'\n';
  const same=JSON.stringify(work)===JSON.stringify(users);
  $('#usState').textContent=same?`公開中の設定と同じです（${work.length}件）。`
    :`変更あり（${work.length}件）。下の内容で admin-users.json を置き換えて保存するまで、反映されません。`+(work.length?'':'　0件にすると、ログインがかからなくなります。')
}
function drawUsers(){
  const out=$('#usList');out.textContent='';
  if(!work.length)out.textContent='登録されたIDはありません。';
  for(const u of work){
    const row=Object.assign(document.createElement('div'),{className:'act'});
    row.append(Object.assign(document.createElement('b'),{textContent:u.id}),
      Object.assign(document.createElement('button'),{type:'button',textContent:'このIDを削除',onclick:()=>{if(confirm(`ID「${u.id}」を削除しますか？`)){work=work.filter(x=>x!==u);drawUsers()}}}));
    out.append(row)
  }
  output()
}
$('#usForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const id=normId($('#usId').value),pw=$('#usPw').value,msg=$('#usMsg'),b=$('#usAdd');
  if(!ID.test(id)){msg.textContent='IDは、半角の英数字と . _ - で3〜32文字にしてください（大文字と小文字は区別しません）。';return}
  if([...pw].length<MIN){msg.textContent=`パスワードは${MIN}文字以上にしてください。`;return}
  if(pw!==$('#usPw2').value){msg.textContent='確認用のパスワードが一致しません。';return}
  if(pw.toLowerCase().includes(id)){msg.textContent='パスワードにIDを含めないでください。';return}
  b.disabled=true;msg.textContent='作成しています…';
  try{
    const salt=hex(crypto.getRandomValues(new Uint8Array(16))),u={id,salt,hash:await derive(pw,salt)};
    const i=work.findIndex(x=>x.id===id);if(i<0)work.push(u);else work[i]=u;
    e.target.reset();msg.textContent=i<0?`ID「${id}」を一覧に追加しました。`:`ID「${id}」のパスワードを差し替えました。`;drawUsers()
  }catch{msg.textContent='このブラウザでは作成できません。'}
  finally{b.disabled=false}
});
$('#usCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('#usOut').value);$('#usMsg').textContent='設定をコピーしました。'}
  catch{$('#usOut').select();$('#usMsg').textContent='自動でコピーできません。欄の内容を選んでコピーしてください。'}
};

async function start(){
  $('#lgRetry').hidden=true;$('#lgMsg').textContent='ログインの設定を読み込んでいます…';$('#lgBtn').disabled=true;
  try{
    const r=await fetch('admin-users.json?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw new Error(r.status);
    users=check(await r.json())
  }catch(e){
    $('#lgMsg').textContent=e.message==='format'||e instanceof SyntaxError
      ?'ログインの設定（admin-users.json）に誤りがあるため、開けません。GitHubでファイルを直してください。'
      :'ログインの設定を読み込めません。通信を確認して、読み直してください。';
    $('#lgRetry').hidden=false;return
  }
  $('#lgMsg').textContent='';$('#lgBtn').disabled=false;
  if(!users.length){open('');return}
  const s=session.get(),u=s&&users.find(x=>x.id===s.id&&x.hash===s.hash);
  if(u)open(u.id)
}
$('#lgRetry').onclick=start;
start();
})();
