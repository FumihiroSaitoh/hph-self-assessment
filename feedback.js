// ご意見・ご要望。利用者がGitHubの画面で投稿する（このアプリから自動では送らない）。
(()=>{
const REPO='FumihiroSaitoh/hph-self-assessment',DKEY='hph2020-v2-feedback',URLMAX=6000;
const say=t=>$('#fbMsg').textContent=t;
let from='form',url='',body='',long=false;
const device=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'iPhone・iPad':/Android/.test(navigator.userAgent)?'Android':'パソコンなど';
function build(){
  const kind=$('#fbKind').value,text=$('#fbText').value.trim();
  body=text?`【種類】${kind}\n\n${text}`+($('#fbEnv').checked?`\n\n（アプリの版 ${APP_VERSION}／${device()}）`:''):'';
  $('#fbPreview').value=body;
  const make=b=>`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(`[ご意見] ${kind}`)}&body=${encodeURIComponent(b)}`;
  long=!!body&&make(body).length>URLMAX;
  url=body?make(long?'（この行を消して、コピーした内容を貼り付けてください）':body):'';
  $('#fbHow').textContent=long?'内容が長いため、①「内容をコピー」→ ②投稿画面を開いて本文に貼り付け、の順で送ります。':'';
  gate()
}
function gate(){
  const ready=$('#fbOk').checked&&!!url,a=$('#fbLink');
  $('#fbCopy').disabled=!ready;
  if(ready){a.href=url;a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}
}
function changed(){$('#fbOk').checked=false;say('');try{localStorage.setItem(DKEY,JSON.stringify({kind:$('#fbKind').value,text:$('#fbText').value}))}catch(e){say('この端末には書きかけを保存できません。')}build()}
try{const d=JSON.parse(localStorage.getItem(DKEY));if(d&&typeof d.text==='string'){$('#fbText').value=d.text;if([...$('#fbKind').options].some(o=>o.value===d.kind))$('#fbKind').value=d.kind}}catch(e){}
function open(){from=!$('#hist').hidden?'hist':'form';showScreen('fb');$('#fbOk').checked=false;say('');build();window.scrollTo(0,0)}
$('#openFb').onclick=$('#openFb2').onclick=open;
$('#closeFb').onclick=()=>{showScreen(from);if(from==='form')render();else drawHist();window.scrollTo(0,0)};
$('#fbText').oninput=$('#fbKind').onchange=$('#fbEnv').onchange=changed;
$('#fbOk').onchange=gate;
$('#fbCopy').onclick=async()=>{try{await navigator.clipboard.writeText(body);say('コピーしました。')}catch(e){$('#fbPreview').select();say('自動でコピーできません。選択された文字を手動でコピーしてください。')}};
$('#fbLink').addEventListener('click',()=>{if($('#fbLink').href)say('GitHubで「Create」（投稿）を押すと送られます。送れたことを確認してから、書いた内容を消してください。')});
$('#fbClear').onclick=async()=>{if(!$('#fbText').value||!await ask('書いた内容を消します。','消す'))return;$('#fbText').value='';changed()};
$('#fbList').href=`https://github.com/${REPO}/issues?q=${encodeURIComponent('is:issue in:title ご意見')}`;
})();
