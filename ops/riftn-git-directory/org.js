'use strict';
const $=s=>document.querySelector(s), app=$('#app'), fmt=n=>Number(n).toLocaleString('en-US');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={web:'Web',mobile:'Mobile',tv:'TV',xbox:'Xbox'}, keys=Object.keys(names);
const desc={web:'The Riftn web client, including feeds, live video and the creator studio.',mobile:'The React Native client for iOS and Android.',tv:'Riftn for Android TV, built for remote control navigation.',xbox:'Xbox integration documentation. No app source has been published.'};
const colors={TypeScript:'#3178c6',JavaScript:'#f1e05a',CSS:'#663399',Swift:'#F05138',Kotlin:'#A97BFF',HTML:'#e34c26',Markdown:'#9e9e9e',Java:'#b07219'};
const icons={repo:'M4 2h10v12H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM2 12a2 2 0 0 1 2-2h10M5 5v2',people:'M7 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM.7 14a4 4 0 0 1 8 0M10 2a3 3 0 1 1 0 6m1 2q4 0 4 4',overview:'M8 4Q6 1 1 2v11q5-1 7 1 2-2 7-1V2q-5-1-7 2v10',folder:'M1 3h5l2 2h7v9H1Z',file:'M3 1h6l4 4v10H3ZM9 1v5h4',code:'M5 4 1 8l4 4m6-8 4 4-4 4M9 2 7 14',history:'M2 7a6 6 0 1 1 1 5M1 3v5h4M8 4v4l3 2',branch:'M4 5v6M12 5q0 4-4 4t-4 2M2 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0M2 13a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0'};
const icon=k=>'<svg width="16" height="16" viewBox="0 0 16 16" fill="'+(k==='folder'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const link=(url,label,cl='')=>'<a class="'+cl+'" href="#/'+url+'">'+label+'</a>';
const day=86400000, iso=n=>new Date(n).toISOString().slice(0,10), now=Date.parse(iso(Date.now()));
const date=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
const metric=(label,n)=>'<div class="metric"><span>'+label+'</span><b>'+fmt(n)+'</b></div>';
const stats=pairs=>'<div class="box stats">'+pairs.map(([k,n])=>'<div><strong>'+fmt(n)+'</strong><small>'+k+'</small></div>').join('')+'</div>';
const dot=lang=>'<i class="dot" style="background:'+(colors[lang]||'#89929b')+'"></i>'+esc(lang);
const badge='<span class="badge">Public</span>';
const get=async url=>{const r=await fetch(url,{credentials:'omit'});if(!r.ok)throw Error('Unavailable');return r.json()};
let data, builders, authors, repos, serial=0;
const avatar=(p,size=38)=>'<span class="avatar" style="height:'+size+'px;width:'+size+'px;font-size:'+Math.round(size*.35)+'px;background:hsl('+(parseInt(p.id.slice(0,4),16)%360||208)+' 35% 28%)">'+esc(p.name.slice(0,2).toUpperCase())+(p.avatar?'<img loading="lazy" src="'+esc(p.avatar)+'" alt="">':'')+'</span>';
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement)e.target.hidden=true},true);
function spark(days){
 const counts=Array.from({length:24},(_,i)=>Array.from({length:7},(_,j)=>days[iso(now-((23-i)*7+j)*day)]||0).reduce((a,b)=>a+b,0));
 return '<span class="spark" title="Last 24 weeks">'+counts.map(n=>'<i style="height:'+(n?Math.max(4,Math.round(30*n/Math.max(...counts))):1)+'px"></i>').join('')+'</span>';
}
const personUrl=p=>p.id==='mal'?'author/maldoteth':(p.repos?'author/':'builder/')+p.id;
function person(p,rank){
 const info=p.repos?Object.keys(p.repos).map(k=>names[k]).join(' · '):fmt(p.shipped)+' shipped · '+fmt(p.points)+' pts';
 return link(personUrl(p),'<div class="line"><span class="rank">'+rank+'</span>'+avatar(p)+'<div><span class="name">'+esc(p.name)+'</span><div class="mini">'+info+'</div></div></div><div class="line">'+spark(p.days)+'<div class="right"><div class="number" style="color:var(--ink)">'+fmt(p.total)+'</div><small>'+(p.repos?'commits':'actions')+'</small></div></div>','person');
}
function repoCard(k,pinned=false){
 const r=repos[k],lang=Object.keys(r.languages)[0],title='<div class="line">'+icon('repo')+link('repo/'+k,'riftn-'+k)+badge+'</div>';
 return '<div class="'+(pinned?'box pad pin':'repo between')+'"><div>'+title+'<p>'+desc[k]+'</p><div class="meta"><span>'+dot(lang)+'</span><span>'+fmt(r.total)+' commits</span><span>'+fmt(r.files)+' files</span><span>'+date(r.latest)+'</span></div></div>'+(pinned?'':spark(r.days))+'</div>';
}
function listTools(rows,draw,kind){
 const el=$('#rows'),input=$('#filter'),order=$('#order');
 function refresh(){
  const term=input.value.toLowerCase().trim();
  const visible=rows.filter(p=>(typeof p==='string'?'riftn-'+p+' '+desc[p]:p.name).toLowerCase().includes(term));
  if(order.value==='name')visible.sort((a,b)=>(a.name||a).localeCompare(b.name||b));
  if(order.value==='points')visible.sort((a,b)=>b.points-a.points);
  if(order.value==='shipped')visible.sort((a,b)=>b.shipped-a.shipped);
  if(order.value==='latest')visible.sort((a,b)=>repos[b].latest.localeCompare(repos[a].latest));
  el.innerHTML=visible.map(p=>draw(p,rows.indexOf(p)+1)).join('')||'<p>No matching '+kind+'.</p>';
 }
 input.oninput=order.onchange=refresh;refresh();
}
const controls=(type,opts='')=>'<div class="tools"><input id="filter" type="search" aria-label="Find '+type+'" placeholder="Find '+type+'…"><select id="order" aria-label="Sort by"><option value="active">Most active</option>'+opts+'<option value="name">Name</option></select></div><div id="rows"></div>';
function overview(all){
 app.innerHTML='<div class="intro"><img class="mark" src="/directory/riftn.svg" alt=""><div><h1>Riftn</h1><p>Social, streaming and gaming on web, mobile, TV and Xbox.</p><div class="line">'+link('builders',icon('people')+' '+builders.length+' builders')+'<a href="https://riftn.com">riftn.com ↗</a></div></div></div><div class="columns"><div>'+
 (all?'':'<h2>Pinned</h2><div class="pins">'+keys.map(k=>repoCard(k,true)).join('')+'</div>')+
 '<h2>Repositories <span class="count">4</span></h2>'+controls('a repository','<option value="latest">Recently updated</option>')+'</div><aside><section><h2>'+link('builders','Builders')+' <span class="count">'+builders.length+'</span></h2><div class="avatars">'+builders.map(p=>link(personUrl(p),'<span title="'+esc(p.name)+'">'+avatar(p,32)+'</span>')).join('')+'</div>'+link('builders','View all builders →')+'</section><section><h2>All-time activity</h2>'+metric('Client commits',data.commits)+metric('Build actions',builders.reduce((a,b)=>a+b.total,0))+metric('Shipped requests',builders.reduce((a,b)=>a+b.shipped,0))+'</section><h2>'+link('contributors','Code contributors')+'</h2>'+authors.filter(p=>!p.bot).map((p,i)=>person(p,i+1)).join('')+'</aside></div>';
 listTools([...keys].sort((a,b)=>repos[b].total-repos[a].total),k=>repoCard(k),'repositories');
}
function directory(isCode){
 const people=isCode?authors.filter(a=>!a.bot):builders;
 app.innerHTML='<h1>'+(isCode?'Code contributors':'Builders')+' <span class="count">'+people.length+'</span></h1><p>'+(isCode?'Verified author totals, including recovered branch history. Repository counts use client default branches only.':'Ranked by public requests, comments and replies. Votes and shipments are shown separately.')+'</p>'+controls(isCode?'a contributor':'a builder',isCode?'':'<option value="points">Build points</option><option value="shipped">Most shipped</option>')+(isCode?'<h2 class="sub">Automation</h2>'+authors.filter(p=>p.bot).map((p,i)=>person(p,i+1)).join(''):'');
 listTools(people,person,'people');
}
const levels=['#161b22','#0e4429','#006d32','#26a641','#39d353'];
function calendar(days,noun,details,extra={}){
 const years=[...new Set(Object.keys(days).concat(Object.keys(extra)).map(s=>s.slice(0,4)))].sort().reverse();
 const zone=$('#graph');
 function render(year){
  const start=year?Date.UTC(+year,0,1):now-364*day,end=year?Math.min(now,Date.UTC(+year+1,0,1)-day):now;
  const first=start-new Date(start).getUTCDay()*day;
  let total=0, cells='',month=-1;
  for(let t=start;t<=end;t+=day){
   const d=iso(t),n=days[d]||0,w=Math.floor((t-first)/day/7)+2,dt=new Date(t);
   if(month!==dt.getUTCMonth()){
    month=dt.getUTCMonth();
    if(end-t>=12*day && (dt.getUTCDate()===1||dt.getUTCDate()<16))cells+='<time style="grid-row:1;grid-column:'+w+'">'+dt.toLocaleString('en',{month:'short',timeZone:'UTC'})+'</time>';
   }
   total+=n;
   const title=date(d)+' · '+fmt(n)+' '+noun+(extra[d]?' · '+extra[d]+' shipped':'');
   cells+='<button data-day="'+d+'" aria-label="'+title+'" title="'+title+'" class="cell" style="grid-row:'+(dt.getUTCDay()+2)+';grid-column:'+w+';--level:'+levels[n===0?0:n<=2?1:n<=5?2:n<=10?3:4]+'"></button>';
  }
  zone.innerHTML='<div class="between"><h2>'+fmt(total)+' '+noun+' '+(year?'in '+year:'in the last year')+'</h2><select id="year" aria-label="Activity year"><option value="">Last year</option>'+years.map(y=>'<option '+(year===y?'selected':'')+'>'+y+'</option>').join('')+'</select></div><div class="box sub"><div class="heat"><div class="cal" style="grid-template-columns:28px">'+['Mon','Wed','Fri'].map((s,i)=>'<label style="grid-column:1;grid-row:'+(3+i*2)+'">'+s+'</label>').join('')+cells+'</div></div><div class="legend">Less '+levels.map(c=>'<i class="cell" style="--level:'+c+'"></i>').join('')+' More</div></div><p id="dayInfo" aria-live="polite">Select a square to see that day’s activity. Dates are in UTC.</p>';
  $('#year').onchange=e=>render(e.target.value);
  $('.heat').scrollLeft=$('.heat').scrollWidth;
  zone.onclick=e=>{const b=e.target.closest('[data-day]');if(!b)return;zone.querySelector('.active')?.classList.remove('active');b.classList.add('active');$('#dayInfo').textContent=b.title;details(b.dataset.day)};
  details(null,year);
 }
 render('');
}
function breakdown(p){
 if(!p.branches)return '';
 const branches=sum(p.branches),outside=sum(p.outside),other=sum(p.otherDays);
 return '<h2 class="sub">GitHub history</h2><div class="box pad">'+
 metric('Client default branches',sum(p.repos))+metric('Other public default-branch work',other+outside)+
 metric('Additional commits on other branches',branches)+
 '<p class="mini">Counted once per commit ID. A squash creates a new commit, so the branch and its squash can both appear. Dates use the original author time in UTC.</p></div>'+
 '<details class="sub"><summary>Additional branch commits by client</summary>'+Object.entries(p.branches).map(([k,n])=>metric(names[k],n)).join('')+'</details>'+
 '<details class="sub"><summary>Other public projects</summary>'+Object.entries(p.outside).map(([k,n])=>metric(esc(k),n)).join('')+'</details>'+
 '<details class="sub"><summary>Public GitHub events</summary><p class="mini">Available archive activity, separate from commit totals.</p>'+Object.entries(p.eventTotals).map(([k,n])=>metric(esc(k),n)).join('')+'</details>';
}
function profile(p){
 const isCode=!!p.repos;
 const people=isCode?authors.filter(x=>x.bot===p.bot):builders;
 app.innerHTML='<div class="columns left"><aside><div class="profile">'+avatar(p,224)+'<h1>'+esc(p.name)+'</h1><span class="muted">'+(p.bot?'Automation':isCode?'Code contributor':'Builder')+' · #'+(people.indexOf(p)+1)+'</span>'+(p.profile?'<a class="button" href="'+esc(p.profile)+'">View Riftn profile ↗</a>':'')+'</div></aside><div><h2>All-time work</h2>'+
 (isCode?stats([['Commits',p.total],['Active days',Object.keys(p.days).length],['Repositories',Object.keys(p.repos).length+Object.keys(p.outside||{}).length],['Peak day',Math.max(...Object.values(p.days))]]):stats([['Actions',p.total],['Requests',p.requests],['Comments',p.comments],['Replies',p.replies]])+stats([['Shipped',p.shipped],['Votes received',p.votes],['Build points',p.points],['Active days',Object.keys(p.days).length]]))+
 '<div id="graph"></div>'+breakdown(p)+(isCode?'<h2 class="sub">Client default branches</h2>'+Object.entries(p.repos).sort((a,b)=>b[1]-a[1]).map(([k,n])=>link('repo/'+k,icon('repo')+' riftn-'+k+'<small>'+fmt(n)+' commits</small>','item')).join(''):'')+'<h2 class="sub">Contribution activity</h2><div id="activity" class="log"></div></div></div>';
 calendar(p.days,isCode?'commits':'actions',(d,y)=>{
  const dates=[...new Set([...Object.keys(p.days),...Object.keys(p.ships||{})])].sort().reverse().filter(s=>d?s===d:!y||s.startsWith(y));
  const events=d&&p.eventDays?.[d]?Object.entries(p.eventDays[d]).map(([k,n])=>metric(esc(k),n)).join(''):'';
  $('#activity').innerHTML=events+dates.map(s=>'<div class="item">'+icon('history')+date(s)+'<small>'+fmt(p.days[s]||0)+(isCode?' commits':' actions')+(p.ships?.[s]?' · '+p.ships[s]+' shipped':'')+'</small></div>').join('')||'<p>No activity on this date.</p>';
 },p.ships);
}const api='/api/v1/repos/RiftnApps/';
async function repository(k,path,history,id){
 const r=repos[k],base='repo/'+k,clone='https://git.riftn.com/RiftnApps/'+k+'.git';
 const share=Object.entries(r.languages),bytes=sum(r.languages);
 const hidden=r.counts.anonymous||0;
 const team=authors.filter(a=>a.repos[k]).sort((a,b)=>b.repos[k]-a.repos[k]);
 const segments=path.map(encodeURIComponent);
 const side='<aside><section><h2>About</h2><p>'+desc[k]+'</p>'+metric('Published files',r.files)+metric('Historical commits',r.total)+'<p class="mini">Client snapshot · '+date(r.latest)+'</p><a href="/RiftnApps/'+k+'">Git repository ↗</a></section><section><h2>Contributors <span class="count">'+(team.length+(hidden?1:0))+'</span></h2>'+team.map(a=>link(personUrl(a),avatar(a,28)+esc(a.name)+'<small>'+fmt(a.repos[k])+'</small>','item')).join('')+(hidden?'<div class="item">Anonymous contributor<small>'+fmt(hidden)+'</small></div>':'')+'</section><section><h2>Languages</h2><div class="mix">'+share.map(([l,b])=>'<span style="width:'+100*b/bytes+'%;background:'+(colors[l]||'#89929b')+'"></span>').join('')+'</div>'+share.map(([l,b])=>'<div class="metric"><span>'+dot(l)+'</span>'+((b/bytes*100).toFixed(1))+'%</div>').join('')+'</section></aside>';
 app.innerHTML='<div class="intro"><div class="title">'+icon('repo')+'<h1>'+link('','Riftn')+' / '+link(base,'riftn-'+k)+'</h1>'+badge+'</div></div><div class="columns"><div><div class="between"><div class="line">'+link(base,icon('branch')+' main','button')+link('history/'+k,icon('history')+' '+fmt(r.total)+' commits')+'</div><button id="clone" class="green">Code ▾</button></div><div id="url" hidden class="box pad"><h3>Clone via HTTPS</h3><div class="line"><input aria-label="Clone URL" readonly value="'+clone+'"><button id="copy">Copy</button></div><p class="mini">The public clone contains a filtered snapshot. Historical activity is attributed separately.</p><a href="/RiftnApps/'+k+'/archive/main.zip">Download ZIP</a></div><div class="path">'+link(base,'riftn-'+k)+segments.map((s,i)=>' / '+link(base+'/'+segments.slice(0,i+1).join('/'),esc(path[i]))).join('')+'</div><div id="source">Loading…</div></div>'+side+'</div>';
 $('#clone').onclick=()=>{$('#url').hidden=!$('#url').hidden};
 $('#copy').onclick=async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(clone);b.textContent='Copied'}catch{$('#url input').select()}};
 const source=$('#source');
 if(history){
  source.innerHTML='<h2>Commit history</h2><p>Topics are estimated from changed files. Dates are in UTC.</p><div id="graph"></div><input type="search" id="filter-history" aria-label="Search commit history" placeholder="Search topic, author or commit ID" style="width:100%;margin:12px 0;padding:12px"><div class="box log" id="events"></div>';
  const entries=await get('/directory/'+k+'-history.json?v=22');
  if(id!==serial)return;
  calendar(r.days,'commits',(d,y)=>{
   const search=$('#filter-history');
   const people=new Map(authors.map(a=>[a.id,a.name]));
   const subset=entries.filter(e=>d?e[0]===d:!y||e[0].startsWith(y));
   function display(){
   const term=search.value.trim().toLowerCase();
   const matches=subset.filter(([when,slug,hash,topic])=>
    [when,people.get(slug)||'Anonymous contributor',hash,topic].join(' ').toLowerCase().includes(term));
   let n=0;const el=$('#events');el.innerHTML='';
   function more(){
    el.querySelector('button')?.remove();
    el.insertAdjacentHTML('beforeend',matches.slice(n,n+75).map(([when,slug,hash,topic,count])=>{
     const by=people.has(slug)?link('author/'+encodeURIComponent(slug),esc(people.get(slug))):'Anonymous contributor';
     const files=Number.isInteger(count)?' &middot; '+fmt(count)+(count===1?' file':' files'):'';
     return '<div class="item" style="display:block;white-space:normal;overflow-wrap:anywhere">'+
      '<strong>'+esc(topic||'Project update')+'</strong>'+files+
      '<div class="mini" style="margin-top:4px">'+by+' &middot; '+date(when)+
      ' &middot; <code>ID '+esc(hash)+'</code></div></div>';
    }).join(''));
    n+=75;if(n<matches.length){const b=document.createElement('button');b.textContent='Show more';b.onclick=more;el.append(b)}
   }
   more();if(!matches.length)el.textContent=term?'No matching commits.':'No commits on this date.';
   }
   search.oninput=display;
   display();
  });
  return;
 }
 const suffix=segments.length?'/'+segments.join('/'):'';
 const rows=await get(api+k+'/contents'+suffix+'?ref=main');
 if(id!==serial)return;
 const up=path.length?link(base+'/'+segments.slice(0,-1).join('/'),icon('folder')+' ..','item folder'):'';
 if(Array.isArray(rows)){
  rows.sort((a,b)=>a.type.localeCompare(b.type)||a.name.localeCompare(b.name));
  source.innerHTML='<div class="box"><div class="panel between"><b>'+rows.length+' items</b><small>main · '+r.head.slice(0,7)+'</small></div>'+up+rows.map(f=>link(base+suffix+'/'+encodeURIComponent(f.name),icon(f.type==='dir'?'folder':'file')+esc(f.name)+'<small>'+(f.type==='dir'?'':fmt(Math.ceil(f.size/1024))+' KB')+'</small>','item '+(f.type==='dir'?'folder':''))).join('')+'</div>';
  if(!path.length)source.insertAdjacentHTML('beforeend','<div class="box sub"><div class="panel">'+icon('overview')+' README</div><div class="pad"><h2>Riftn '+names[k]+'</h2><p>'+desc[k]+'</p>'+link(base+'/README.md','Read project notes →')+'</div></div>');
 }else{
  source.innerHTML='<div class="box">'+up+'<div class="panel between">'+fmt(rows.size)+' bytes <a href="/RiftnApps/'+k+'/src/branch/main'+suffix+'">View file ↗</a></div><pre></pre></div>';
  const preview=source.querySelector('pre');
  if(rows.size>350000||!rows.content){preview.textContent='Preview unavailable. Open the file to view it.';return}
  const text=new TextDecoder().decode(Uint8Array.from(atob(rows.content),c=>c.charCodeAt(0)));
  preview.innerHTML=text.includes('\0')?'Binary file':text.split('\n').map((l,i)=>'<span>'+ (i+1)+'</span>'+esc(l)).join('\n');
 }
}
async function route(){
 const id=++serial;
 const [mode,rawKey,...rest]=location.hash.slice(2).split('/');
 const key=mode==='author'&&rawKey==='maldoteth'?'mal':rawKey;
 const repo=['repo','history'].includes(mode)&&keys.includes(key);
 $('#crumb').textContent=repo?'/ riftn-'+key:'';
 const tabs=[['','Overview','overview'],['repos','Repositories','repo',4],['builders','Builders','people',builders.length],['contributors','Contributors','code',authors.filter(a=>!a.bot).length]];
 if(repo)tabs.push(['repo/'+key,'Code','code'],['history/'+key,'Commits','history',repos[key].total]);
 const selected=repo?mode+'/'+key:mode==='author'?'contributors':mode==='builder'?'builders':mode;
 $('#tabs').innerHTML=tabs.map(([path,name,ic,n])=>link(path,icon(ic)+name+(n?' <span class="count">'+fmt(n)+'</span>':''),selected===path?'on':'')).join('');
 document.title='Riftn · '+(repo?'riftn-'+key:tabs.find(t=>t[0]===selected)?.[1]||'Overview');
 window.scrollTo(0,0);
 try{
  if(repo){
   const parts=rest.filter(Boolean).map(decodeURIComponent);
   if(parts.some(s=>['.','..'].includes(s)||/[\\/]/.test(s)))throw Error();
   await repository(key,parts,mode==='history',id);
  }else if(mode==='builders'||mode==='contributors')directory(mode==='contributors');
  else if(mode==='builder'||mode==='author')profile((mode==='builder'?builders:authors).find(p=>p.id===key));
  else overview(mode==='repos');
 }catch{if(id===serial)app.innerHTML='<h2>Unable to open this view</h2><p>Check the path and try again.</p>'+link('','Back to overview')}
}
async function start(){
 [data,builders]=await Promise.all([get('/directory/history.json?v=14'),get('/directory/builders.json')]);
 authors=data.authors;repos=data.repos;
 const dialog=$('#finder'),input=dialog.querySelector('input');
 function search(){
  const term=input.value.trim().toLowerCase();
  const options=[...keys.map(k=>['repo/'+k,'riftn-'+k,'Repository']),...[...builders,...authors].map(p=>[personUrl(p),p.name,p.repos?'Contributor':'Builder'])];
  $('#matches').innerHTML=options.filter(a=>a[1].toLowerCase().includes(term)).map(([to,name,tag])=>link(to,esc(name)+'<small>'+tag+'</small>','item')).join('')||'<p>No matches</p>';
 }
 $('#search').onclick=()=>{dialog.showModal();input.value='';input.focus();search()};
 input.oninput=search;dialog.onclick=e=>{if(e.target.closest('button,a'))dialog.close()};
 document.onkeydown=e=>{if(e.key==='/'&&!dialog.open&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,textarea')){e.preventDefault();$('#search').click()}};
 window.onhashchange=route;
 $('#asof').textContent='Activity through '+date(data.asOf);
 await route();
}
start().catch(()=>{app.textContent='Unable to load the public directory. Please reload.'});
