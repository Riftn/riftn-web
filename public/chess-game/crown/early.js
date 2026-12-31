// Remembers a menu tap made while the game is still loading, so play.js can answer it.
(()=>{
  const menu=document.getElementById('menu');
  let tapped=null;
  const remember=event=>{tapped=event.target.closest('button')||tapped};
  menu.addEventListener('click',remember);
  window.CrownReady=()=>{
    menu.removeEventListener('click',remember);
    tapped?.click();
  };
})();
