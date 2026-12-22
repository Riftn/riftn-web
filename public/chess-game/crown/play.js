(() => {
  const $ = id => document.getElementById(id);
  const dialog = document.querySelector('dialog');
  const online = location.hash === '#online';
  const native = window.ReactNativeWebView;
  const files = 'abcdefgh';
  const names = {p:'Pawn',k:'King',q:'Queen',r:'Rook',n:'Knight',b:'Bishop'};
  const squares = Array.from({length:64},(_,i)=>files[i%8]+(8-Math.floor(i/8)));
  let game, side, mode, selected, last, outcome, court, angled=false, timer, audio;
  let clocks, since, running, sound=false;
  function send(type, payload={}) {
    const message = {source:'chess-game', type, ...payload};
    if(native) native.postMessage(JSON.stringify(message));
    else if(parent!==window) parent.postMessage(message,'*');
    else location.href = type==='online' ? '/arcade/kings-gambit/online' : '/arcade';
  }
  function choose(label, choices) {
    dialog.querySelector('h2').textContent=label;
    const actions=dialog.querySelector('div');
    actions.replaceChildren();
    for(const [text,act] of Object.entries(choices)){
      const button=document.createElement('button');
      button.textContent=text;
      button.onclick=()=>{dialog.close();act?.()};
      actions.append(button);
    }
    dialog.showModal();
  }
  function chime(hz){
    if(!sound)return;
    const gain=audio.createGain();
    gain.gain.setValueAtTime(.075,audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.32);
    gain.connect(audio.destination);
    for(const ratio of [1,2.01,3.84]){
      const osc=audio.createOscillator();
      osc.frequency.value=hz*ratio;
      osc.connect(gain);
      osc.start();
      osc.stop(audio.currentTime+.35);
    }
  }
  $('sound').onclick=()=>{
    audio ??= new AudioContext();
    audio.resume();
    sound=!sound;
    $('sound').textContent=sound?'Sound on':'Sound off';
    chime(392);
  };
  function tick(){
    if(!clocks)return;
    for(const color of ['w','b']){
      const seconds=Math.ceil(Math.max(0,clocks[color]-(running===color?performance.now()-since:0))/1000);
      $(color===side?'lower':'upper').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    }
  }
  function sync(whiteMs,blackMs){
    clocks={w:whiteMs,b:blackMs};
    since=performance.now();
    running=outcome?null:game.turn();
    tick();
  }
  function freeze(){
    if(!running)return;
    clocks[running]-=performance.now()-since;
    running=null;
    tick();
  }
  function render(move){
    const order=side==='b'?[...squares].reverse():squares;
    const legal=selected?game.moves({square:selected,verbose:true}):[];
    const check=game.isCheck();
    const turn=game.turn();
    const cells=order.map((sq,i)=>{
      const piece=game.get(sq);
      const target=legal.some(m=>m.to===sq);
      const cell={piece,selected:selected===sq,last:last?.from===sq||last?.to===sq,
        danger:check&&piece?.type==='k'&&piece.color===turn};
      const button=$('grid').children[i];
      button.className=['cell',(i+Math.floor(i/8))%2?'':'light',piece?.color==='w'?'white':'',
        cell.selected||cell.last||cell.danger?'marked':'',target?'target':'',target&&piece?'capture':''].join(' ');
      button.setAttribute('aria-label',sq+(piece?' '+(piece.color==='w'?'White ':'Black ')+names[piece.type]:''));
      button.textContent=(!court&&piece)?'♟♞♝♜♛♚'['pnbrqk'.indexOf(piece.type)]:'';
      if(i>=56||i%8===7){
        const label=document.createElement('i');
        label.textContent=i===63?sq:i>=56?sq[0]:sq[1];
        button.append(label);
      }
      button.onclick=()=>tap(sq,legal);
      return cell;
    });
    if(court)court(cells,angled,move && {from:order.indexOf(move.from),to:order.indexOf(move.to)});
    for(const id of ['near','far']){
      $(id).className=(id==='near'?side==='w':side==='b')?'ivory':'';
      $(id).parentElement.classList.toggle('active',!outcome&&(id==='near')===(turn===side));
    }
    const action=mode==='local'?(turn==='w'?'White':'Black')+' to move':turn===side?'Your move':'Opponent to move';
    $('status').textContent=outcome||((last?last.san+' · ':'')+action+(check?' · Check':''));
    $('stop').disabled=online&&!!outcome;
  }
  function tap(sq,legal){
    if(outcome||(!game)||(mode!=='local'&&game.turn()!==side))return;
    const move=legal.find(m=>m.to===sq);
    if(move?.promotion){
      const options={};
      for(const p of 'qrbn')options[names[p]]=()=>commit({from:move.from,to:sq,promotion:p});
      choose('Promote pawn',{...options,Cancel:null});
    } else if(move)commit(move);
    else {
      selected=selected!==sq&&game.get(sq)?.color===game.turn()?sq:null;
      render();
    }
  }
  // Evaluate each candidate against the opponent's best immediate reply.
  function computer(){
    const value={p:100,n:310,b:325,r:500,q:900,k:0};
    const gain=m=>value[m.captured||'k']+(m.promotion?value[m.promotion]-100:0);
    let best=-Infinity, choice;
    for(const m of game.moves({verbose:true})){
      game.move(m);
      const replies=game.moves({verbose:true});
      const loss=Math.max(0,...replies.map(r=>r.san.endsWith('#')?50000:gain(r)));
      const center=7-Math.abs(m.to.charCodeAt(0)-100.5)-Math.abs(+m.to[1]-4.5);
      const score=game.isCheckmate()?100000:gain(m)-loss+center*3+(game.isCheck()?12:0)+Math.random()*10;
      game.undo();
      if(score>best){best=score;choice=m}
    }
    if(choice)commit(choice);
  }
  function commit(input,remote=false){
    const move=game.move(input);
    freeze();
    selected=null;
    last=move;
    if(online&&!remote)send('move',{from:move.from,to:move.to,promotion:move.promotion});
    if(!online&&game.isGameOver())outcome=game.isCheckmate()?(game.turn()==='w'?'Black':'White')+' wins · Checkmate':'Draw';
    render(move);
    chime(game.isCheck()?523:move.captured?147:247);
    if(!outcome&&mode==='solo'&&game.turn()==='b')timer=setTimeout(computer,490);
  }
  function start(kind,data={}){
    clearTimeout(timer);
    dialog.close();
    game=new window.CrownRules(data.fen);
    side=data.color||'w';
    mode=kind;
    selected=last=outcome=clocks=running=null;
    document.body.classList.add('playing');
    $('near').textContent=kind==='local'?'White':'You';
    $('far').textContent=kind==='local'?'Black':kind==='solo'?'Crownfall':data.opponent||'Opponent';
    $('stop').textContent=online?'Resign':'Menu';
    if(!court&&!$('grid').classList.contains('flat')){
      try{court=createCourt($('table'),$('grid'))}
      catch{$('grid').classList.add('flat');$('view').hidden=true}
    }
    render();
  }
  function home(){
    clearTimeout(timer);
    game=null;
    document.body.classList.remove('playing');
  }
  for(const sq of squares)$('grid').append(document.createElement('button'));
  if(native)document.body.classList.add('native');
  $('exit').hidden=!!native;
  $('exit').onclick=()=>send('exit');
  $('live').onclick=()=>send('online');
  $('solo').onclick=()=>start('solo');
  $('local').onclick=()=>start('local');
  $('view').onclick=()=>{angled=!angled;render()};
  $('stop').onclick=()=>online?choose('Resign match?',{Resign:()=>send('resign'),Cancel:null}):
    choose(outcome||'End this game?',{Restart:()=>start(mode),'Main menu':home,Cancel:null});
  if(!online)return;
  $('menu').hidden=true;
  function receive(event){
    const data=event.data;
    if((event.source!==parent&&!(native&&!event.source))||data?.source!=='dehub-host')return;
    if(data.type==='start')start('online',data);
    if(!game||outcome)return;
    if(data.type==='clock')sync(data.whiteMs,data.blackMs);
    if(data.type==='opponent-move'){
      if(game.turn()===side)return send('desync');
      try{commit(data,true)}catch{send('desync')}
    }
    if(data.type==='result'){
      freeze();
      selected=null;
      dialog.close();
      // The final match update may arrive before the last move event.
      if(data.fen && game.fen()!==data.fen){
        game=new window.CrownRules(data.fen);
        last=null;
      }
      outcome=(!data.winner||data.winner==='draw'?'Draw':data.winner===side?'Victory':'Defeat')+
        (data.reason?' · '+data.reason.replaceAll('_',' '):'');
      render();
      chime(data.winner===side?659:196);
    }
  }
  addEventListener('message',receive);
  setInterval(tick,250);
  send('bridge-ready');
})();
