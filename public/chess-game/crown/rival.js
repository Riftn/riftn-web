// The computer player, also used for hints. It searches in short slices so the
// board keeps drawing, and stops at its time limit with the best move so far.
(() => {
  const VALUE = {p:100,n:310,b:325,r:500,q:900,k:0};
  const MATE = 100000;
  const LEVELS = {
    easy:{depth:1,ms:200,slip:90},
    medium:{depth:2,ms:600,slip:14},
    hard:{depth:4,ms:1500,slip:0},
  };
  function placed(piece,square) {
    const file=square&7, rank=square>>4;
    const middle=3.5-Math.max(Math.abs(file-3.5),Math.abs(rank-3.5));
    const forward=piece.color==='w'?6-rank:rank-1;
    if(piece.type==='p')return forward*forward*2+(file>2&&file<5?forward*7:0);
    if(piece.type==='n')return middle*12;
    if(piece.type==='b')return middle*7;
    if(piece.type==='q')return middle*2;
    if(piece.type==='k')return -middle*10;
    return forward===5?18:0;
  }
  function score(game) {
    let total=0;
    for(let i=0;i<120;i++){
      if(i&0x88){i+=7;continue}
      const piece=game._board[i];
      if(!piece)continue;
      const worth=VALUE[piece.type]+placed(piece,i);
      total+=piece.color===game._turn?worth:-worth;
    }
    return total;
  }
  const weight=m=>(m.captured?VALUE[m.captured]*10-VALUE[m.piece]+10000:0)+(m.promotion?VALUE[m.promotion]:0);
  const sorted=moves=>moves.sort((a,b)=>weight(b)-weight(a));
  function search(game,depth,alpha,beta,ply,clock) {
    if((++clock.nodes&127)===0&&performance.now()>clock.end)throw clock;
    // Past the depth limit, only captures are followed, so a trade is never
    // judged halfway through.
    const quiet=depth<=0&&!game.isCheck();
    if(quiet){
      const now=score(game);
      if(now>=beta||ply>9)return now;
      alpha=Math.max(alpha,now);
    }
    const all=game._moves();
    if(!all.length)return game.isCheck()?ply-MATE:0;
    if(ply>12)return score(game);
    let best=quiet?alpha:-Infinity;
    for(const m of sorted(quiet?all.filter(m=>m.captured):all)){
      game._makeMove(m);
      let value;
      try{value=-search(game,depth-1,-beta,-alpha,ply+1,clock)}
      finally{game._undoMove()}
      best=Math.max(best,value);
      alpha=Math.max(alpha,value);
      if(alpha>=beta)break;
    }
    return best;
  }
  const name=square=>'abcdefgh'[square&7]+(8-(square>>4));
  /** Resolves to {from,to,promotion}, or null when there is no legal move. */
  window.crownRival=async (fen,level,limit)=>{
    const game=new window.CrownRules(fen);
    const {depth,ms,slip}=LEVELS[level]||LEVELS.medium;
    const clock={nodes:0,end:performance.now()+(limit||ms)};
    let ranked=sorted(game._moves()).map(m=>({m,value:0}));
    if(!ranked.length)return null;
    for(let d=1;d<=depth;d++){
      const round=[];
      let top=-Infinity;
      try{
        for(const {m} of ranked){
          game._makeMove(m);
          let value;
          // A slipping level needs a true score for each move, so it searches
          // with a window wide enough to rank the near misses.
          try{value=-search(game,d-1,-Infinity,-(top-slip*2),1,clock)}
          finally{game._undoMove()}
          round.push({m,value});
          top=Math.max(top,value);
          await new Promise(next=>setTimeout(next));
        }
      }catch(stop){
        if(stop!==clock)throw stop;
        // The first move searched is last round's best, so a part round that
        // found something better is still worth keeping.
        if(round.length)ranked=[...round.sort((a,b)=>b.value-a.value),...ranked.filter(r=>!round.some(x=>x.m===r.m))];
        break;
      }
      ranked=round.sort((a,b)=>b.value-a.value);
      if(ranked[0].value>MATE-100)break;
    }
    const near=ranked.filter(r=>r.value>=ranked[0].value-slip);
    const {m}=slip?near[Math.floor(Math.random()*near.length)]:ranked[0];
    return {from:name(m.from),to:name(m.to),promotion:m.promotion};
  };
})();
