(() => {
  const $ = id => document.getElementById(id);
  const dialog = document.querySelector('dialog');
  const online = location.hash === '#online';
  const native = window.ReactNativeWebView;
  const files = 'abcdefgh';
  const names = {p:'Pawn',k:'King',q:'Queen',r:'Rook',n:'Knight',b:'Bishop'};
  const glyphs = {p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
  const worth = {p:1,n:3,b:3,r:5,q:9};
  const squares = Array.from({length:64},(_,i)=>files[i%8]+(8-Math.floor(i/8)));
  let game, side, mode, level='medium', selected, last, outcome, court, angled=false, audio;
  let clocks, since, running, sound=false, hint, turnId=0, thinking=false;
  function send(type, payload={}) {
    const message = {source:'chess-game', type, ...payload};
    if(native) native.postMessage(JSON.stringify(message));
    else if(parent!==window) parent.postMessage(message,'*');
    else location.href = type==='online' ? '/arcade/kings-gambit/online' : '/arcade';
  }
  function choose(label, choices, note='') {
    dialog.querySelector('h2').textContent=label;
    dialog.querySelector('p').textContent=note;
    const actions=dialog.querySelector('div');
    dialog.querySelector('section')?.remove();
    actions.replaceChildren();
    for(const [text,act] of Object.entries(choices)){
      const button=document.createElement('button');
      button.textContent=text;
      if(!actions.children.length&&act)button.className='main';
      button.onclick=()=>{dialog.close();act?.()};
      actions.append(button);
    }
    if(!dialog.open)dialog.showModal();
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
    $('sound').setAttribute('aria-pressed',sound);
    chime(392);
  };
  function tick(){
    if(!clocks)return;
    for(const color of ['w','b']){
      const seconds=Math.ceil(Math.max(0,clocks[color]-(running===color?performance.now()-since:0))/1000);
      const clock=$(color===side?'lower':'upper');
      clock.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      clock.classList.toggle('low',seconds<=20);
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
  // What each side has taken, read off the board so it is right after a rejoin.
  function taken(){
    const left={w:{p:8,n:2,b:2,r:2,q:1},b:{p:8,n:2,b:2,r:2,q:1}};
    const lead={w:0,b:0};
    for(const row of game.board())for(const piece of row)if(piece&&piece.type!=='k'){
      left[piece.color][piece.type]--;
      lead[piece.color]+=worth[piece.type];
    }
    for(const [id,color] of [['nearTaken',side],['farTaken',side==='w'?'b':'w']]){
      const other=color==='w'?'b':'w', ahead=lead[color]-lead[other];
      const pieces=['q','r','b','n','p'].map(p=>glyphs[p].repeat(Math.max(0,left[other][p]))).join('');
      $(id).textContent=pieces+(ahead>0?' +'+ahead:'');
      $(id).classList.toggle('pale',other==='w');
    }
  }
  function record(){
    const sans=game.history(), from=Number(game.fen().split(' ')[5])*2-(game.turn()==='w'?2:1)-sans.length;
    $('moves').replaceChildren(...sans.map((san,i)=>{
      const item=document.createElement('li'), ply=from+i;
      if(ply%2===0||i===0)item.dataset.n=Math.floor(ply/2)+1+(ply%2?'…':'.');
      item.textContent=san;
      return item;
    }));
    $('moves').scrollTo({left:1e6,top:1e6});
  }
  function render(move){
    const order=side==='b'?[...squares].reverse():squares;
    const legal=selected?game.moves({square:selected,verbose:true}):[];
    const check=game.isCheck();
    const turn=game.turn();
    const mine=!outcome&&(mode==='local'||turn===side);
    const cells=order.map((sq,i)=>{
      const piece=game.get(sq);
      const target=legal.some(m=>m.to===sq);
      const cell={piece,selected:selected===sq,last:last?.from===sq||last?.to===sq,
        danger:check&&piece?.type==='k'&&piece.color===turn};
      const button=$('grid').children[i];
      button.className=['cell',(i+Math.floor(i/8))%2?'':'light',piece?.color==='w'?'white':'',
        cell.selected||cell.last||cell.danger?'marked':'',mine&&piece?.color===turn?'mine':'',
        hint&&(hint.from===sq||hint.to===sq)?'hinted':'',
        target?'target':'',target&&piece?'capture':''].join(' ');
      button.setAttribute('aria-label',sq+(piece?' '+(piece.color==='w'?'White ':'Black ')+names[piece.type]:'')+(target?', can move here':''));
      button.textContent=(!court&&piece)?glyphs[piece.type]:'';
      if(i>=56){const label=document.createElement('i');label.textContent=sq[0];button.append(label)}
      if(i%8===0){const label=document.createElement('i');label.className='rank';label.textContent=sq[1];button.append(label)}
      button.onclick=()=>tap(sq,legal);
      return cell;
    });
    if(court)court(cells,angled,move && {from:order.indexOf(move.from),to:order.indexOf(move.to)});
    for(const id of ['near','far']){
      $(id).className='name '+((id==='near'?side==='w':side==='b')?'ivory':'');
      $(id).parentElement.classList.toggle('active',!outcome&&(id==='near')===(turn===side));
    }
    const action=mode==='local'?(turn==='w'?'White':'Black')+' to move':mine?'Your move':
      mode==='solo'?'The computer is thinking':'Waiting for their move';
    $('status').textContent=outcome||(check?'Check. ':'')+action;
    $('status').classList.toggle('alert',check&&!outcome);
    $('undo').disabled=thinking||!game.history().length;
    $('hint').disabled=!mine||thinking;
    document.body.classList.toggle('over',online&&!!outcome);
    taken();
  }
  function tap(sq,legal){
    if(outcome||!game||(mode!=='local'&&game.turn()!==side))return;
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
  // An answer that arrives after an undo, a restart or a trip to the menu
  // belongs to a board that no longer exists, so it is dropped.
  async function ask(strength,ms){
    const id=++turnId;
    thinking=true;
    render(last&&strength===level?last:undefined);
    const [choice]=await Promise.all([window.crownRival(game.fen(),strength),new Promise(r=>setTimeout(r,ms))]);
    if(id!==turnId||!game)return null;
    thinking=false;
    return choice;
  }
  async function computer(){
    const choice=await ask(level,520);
    if(choice)commit(choice);
  }
  function halt(){turnId++;thinking=false;hint=null;selected=null}
  $('hint').onclick=async()=>{
    selected=hint=null;
    const choice=await ask('hard',0);
    if(!choice)return;
    hint=choice;
    selected=choice.from;
    render();
  };
  $('undo').onclick=()=>{
    halt();
    outcome=null;
    game.undo();
    if(mode==='solo'&&game.turn()!==side)game.undo();
    last=game.history({verbose:true}).at(-1)||null;
    record();
    // Undoing past the computer's opening move hands the turn back to it.
    if(mode==='solo'&&game.turn()!==side)computer();
    else render();
  };
  function commit(input,remote=false){
    const move=game.move(input);
    freeze();
    selected=hint=null;
    last=move;
    if(online&&!remote)send('move',{from:move.from,to:move.to,promotion:move.promotion});
    if(!online&&game.isGameOver())outcome=ending();
    record();
    chime(game.isCheck()?523:move.captured?147:247);
    if(!outcome&&mode==='solo'&&game.turn()!==side)return computer();
    render(move);
    if(outcome&&!online)setTimeout(()=>{if(outcome)finish()},900);
  }
  function ending(){
    if(!game.isCheckmate())return game.isStalemate()?'Draw by stalemate':game.isThreefoldRepetition()?'Draw by repetition':
      game.isInsufficientMaterial()?'Draw. Not enough pieces left to win':'Draw by the fifty-move rule';
    if(mode==='local')return (game.turn()==='w'?'Black':'White')+' wins by checkmate';
    return game.turn()===side?'Checkmate. The computer wins':'Checkmate. You win';
  }
  function finish(){
    choose(outcome,{'Play again':()=>start(mode,{color:side}),'Look at the board':null,'Main menu':home});
    if(mode!=='solo')return;
    const slot=document.createElement('section');
    dialog.querySelector('div').before(slot);
    window.arcadeBoard?.over('chess-game',[],slot);
  }
  function start(kind,data={}){
    halt();
    if(dialog.open)dialog.close();
    game=new window.CrownRules(data.fen);
    side=data.color||'w';
    mode=kind;
    last=outcome=clocks=running=null;
    document.body.classList.add('playing');
    document.body.classList.toggle('online',online);
    $('near').textContent=kind==='local'?'White':'You';
    $('far').textContent=kind==='local'?'Black':kind==='solo'?'Computer, '+level:data.opponent||'Opponent';
    $('upper').textContent=$('lower').textContent='';
    $('stop').querySelector('span').textContent=online?'Resign':'Menu';
    if(!court&&!$('grid').classList.contains('flat')){
      try{court=createCourt($('table'),$('grid'))}
      catch{$('grid').classList.add('flat');$('view').hidden=true}
    }
    record();
    if(kind==='solo'&&side==='b')computer();
    else render();
  }
  function home(){
    halt();
    game=null;
    document.body.classList.remove('playing');
  }
  function sides(){
    const begin=color=>()=>start('solo',{color});
    choose('Choose your side',{'White, moves first':begin('w'),'Black':begin('b'),'Surprise me':()=>begin(Math.random()<.5?'w':'b')()});
  }
  for(const sq of squares)$('grid').append(document.createElement('button'));
  if(native)document.body.classList.add('native');
  $('exit').hidden=!!native;
  $('exit').onclick=()=>send('exit');
  $('live').onclick=()=>send('online');
  $('solo').onclick=()=>{
    const pick=strength=>()=>{level=strength;sides()};
    choose('How strong?',{Easy:pick('easy'),Medium:pick('medium'),Hard:pick('hard'),Cancel:null});
  };
  $('local').onclick=()=>start('local');
  $('credits').onclick=()=>choose('Credits',{Close:null},
    "Crownfall is based on King's Gambit, made by Alex Nguyen and contributors (github.com/alexngdev99/rork-medieval-3d-chess), used under the MIT licence. "+
    'Chess rules by chess.js. 3D by three.js.');
  $('view').onclick=()=>{angled=!angled;render()};
  $('stop').onclick=()=>online?choose('Resign this match?',{Resign:()=>send('resign'),'Keep playing':null}):
    choose(outcome||'Paused',{'Keep playing':null,Restart:()=>start(mode,{color:side}),'Main menu':home});
  window.CrownReady?.();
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
      if(dialog.open)dialog.close();
      // The final match update may arrive before the last move event.
      if(data.fen && game.fen()!==data.fen){
        game=new window.CrownRules(data.fen);
        last=null;
        record();
      }
      outcome=(!data.winner||data.winner==='draw'?'Draw':data.winner===side?'You win':'You lose')+
        (data.reason?' by '+data.reason.replaceAll('_',' '):'');
      render();
      chime(data.winner===side?659:196);
    }
  }
  addEventListener('message',receive);
  setInterval(tick,250);
  send('bridge-ready');
})();
