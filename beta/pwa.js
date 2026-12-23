// アプリ版（インストール、オフライン、更新の通知）
(()=>{
  const $=s=>document.querySelector(s);
  if(window.claude&&window.claude.use){$('#appBox').hidden=true;return}
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const sync=()=>{$('#installHelp').hidden=standalone();$('#appMode').textContent=standalone()?'アプリとして起動しています。':''};
  let prompt=null;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;$('#install').hidden=false});
  $('#install').onclick=async()=>{if(!prompt)return;const p=prompt;prompt=null;$('#install').hidden=true;await p.prompt()};
  addEventListener('appinstalled',()=>{$('#install').hidden=true;$('#appMode').textContent='インストールしました。'});
  sync();
  if(!('serviceWorker' in navigator)){$('#offlineState').textContent='このブラウザは、オフラインでの起動に対応していません。';return}
  let asked=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(asked){asked=false;location.reload()}});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
    // この画面を受け持っているのが、このアプリ自身の版のときだけ「新しい版があります」を出す
    // （同じサイトの別の場所のアプリ（本番と試験版など）が受け持っているときは出さない）
    const mine=()=>{const c=navigator.serviceWorker.controller;return!!c&&c.scriptURL===new URL('sw.js',location.href).href};
    const offer=w=>{$('#update').hidden=false;$('#updateBtn').onclick=()=>{
      if(save()===false){$('#msg').textContent='入力中の内容を保存できないため、更新を止めました。画面の案内を確認してください。';return}
      asked=true;
      if(w.state==='activated'||w.state==='redundant'){location.reload();return} // すでに切り替わっている
      w.postMessage('update');
      setTimeout(()=>{if(asked)location.reload()},4000) // 切り替えの知らせが来ない端末でも、開き直す
    }};
    if(reg.waiting&&mine())offer(reg.waiting);
    reg.addEventListener('updatefound',()=>{const w=reg.installing;w.addEventListener('statechange',()=>{if(w.state==='installed'&&mine())offer(w)})});
    navigator.serviceWorker.ready.then(()=>$('#offlineState').textContent='この端末は、オフラインでも画面を開ける状態です。');
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})});
  }).catch(()=>$('#offlineState').textContent='オフラインの準備ができませんでした。ネットにつないで開き直してください。');
  // iPhone・iPadのアプリでは、共有画面から「ファイルに保存」できるようにする
  if(ios&&standalone()&&navigator.canShare){
    const normal=window.download;
    window.download=async(filename,data,type,msg)=>{
      const file=new File([data],filename,{type});
      if(!navigator.canShare({files:[file]}))return normal(filename,data,type,msg);
      try{await navigator.share({files:[file]})}catch(e){$(msg).textContent='保存できませんでした（キャンセルされた可能性があります）。'}
    }
  }
})();
