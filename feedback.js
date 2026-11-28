// ご意見・ご要望（無記名）。中継（relay/）を通して、意見専用のリポジトリに保存する。アカウントは要らない。
(()=>{
// 中継のウェブアプリのURL。空の間は送信できず、テキストの書き出しとコピーだけになる。
const RELAY=window.HPH_FEEDBACK_RELAY||'';
const LIST='https://github.com/FumihiroSaitoh/hph-feedback/tree/main/feedback';
const DKEY='hph2020-v2-feedback';
const say=t=>$('#fbMsg').textContent=t;
let from='form',id='',sending=false;
const newId=()=>{const a=new Uint8Array(12);crypto.getRandomValues(a);return [...a].map(n=>n.toString(16).padStart(2,'0')).join('')};
const device=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'iPhone・iPad':/Android/.test(navigator.userAgent)?'Android':'パソコンなど';
const env=()=>$('#fbEnv').checked?`アプリの版 ${APP_VERSION}／${device()}`:'';
const text=()=>$('#fbText').value.trim();
const asFile=()=>`無記名の意見\n種類：${$('#fbKind').value}\n${env()?`環境：${env()}\n`:''}\n${text()}\n`;
function build(){$('#fbPreview').value=text()?asFile():'';gate()}
function gate(){
  const ready=$('#fbOk').checked&&!!text()&&!sending;
  $('#fbCopy').disabled=$('#fbSave').disabled=!ready;
  $('#fbSend').disabled=!ready||!RELAY;
}
function store(){try{localStorage.setItem(DKEY,JSON.stringify({id,kind:$('#fbKind').value,env:$('#fbEnv').checked,text:$('#fbText').value}))}catch(e){say('この端末には書きかけを保存できません。')}}
// 内容を変えたら別の意見として扱う。同じ内容の再送は同じ番号になる
function changed(){id=newId();$('#fbOk').checked=false;say('');store();build()}
try{const d=JSON.parse(localStorage.getItem(DKEY));if(d&&typeof d.text==='string'){$('#fbText').value=d.text;$('#fbEnv').checked=!!d.env;if(typeof d.id==='string')id=d.id;if([...$('#fbKind').options].some(o=>o.value===d.kind))$('#fbKind').value=d.kind}}catch(e){}
if(!id)id=newId();
$('#fbNotReady').hidden=!!RELAY;$('#fbSend').hidden=!RELAY;$('#fbList').href=LIST;$('#fbListBox').hidden=!RELAY;
function open(){from=!$('#hist').hidden?'hist':'form';showScreen('fb');$('#fbOk').checked=false;say('');build();window.scrollTo(0,0)}
$('#openFb').onclick=$('#openFb2').onclick=open;
$('#closeFb').onclick=()=>{showScreen(from);if(from==='form')render();else drawHist();window.scrollTo(0,0)};
$('#fbText').oninput=$('#fbKind').onchange=$('#fbEnv').onchange=changed;
$('#fbOk').onchange=gate;
const ERR={limit:'受け付けの回数の上限に達しました。時間をおいて送ってください。',toolong:'内容が長すぎます。短くしてください。',busy:'混み合っています。少し待って送り直してください。'};
$('#fbSend').onclick=async()=>{
  if(sending||!RELAY||!text()||!$('#fbOk').checked)return;
  sending=true;gate();say('送信しています…');
  const sent=id,ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);
  for(const e of ['#fbText','#fbKind','#fbEnv'])$(e).disabled=true;
  let r=null;
  try{
    // 中継が受け取れる形（事前確認の要らない text/plain）で送る。Cookieは送らない
    const res=await fetch(RELAY,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({app:'hph-feedback',id:sent,kind:$('#fbKind').value,text:text(),env:env()}),credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});
    r=await res.json();
  }catch(e){}
  clearTimeout(timer);sending=false;
  for(const e of ['#fbText','#fbKind','#fbEnv'])$(e).disabled=false;
  if(r?.ok){$('#fbText').value='';changed();say('送信しました。ありがとうございました。')}
  else{gate();say(r?ERR[r.error]||'保存できませんでした。書いた内容は残っています。時間をおいて送り直してください。':'送信できたか確認できません。書いた内容は残っています。内容を変えずに送り直せば、二重には保存されません。')}
};
$('#fbSave').onclick=()=>download(`HPH意見_${today()}.txt`,asFile(),'text/plain','#fbMsg');
$('#fbCopy').onclick=async()=>{try{await navigator.clipboard.writeText(asFile());say('コピーしました。')}catch(e){$('#fbPreview').select();say('自動でコピーできません。選択された文字を手動でコピーしてください。')}};
$('#fbClear').onclick=async()=>{if(sending||!$('#fbText').value||!await ask('書いた内容を消します。','消す'))return;$('#fbText').value='';changed()};
})();
