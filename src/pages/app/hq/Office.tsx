import { OutArrow } from '@/components/ui/out-arrow';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HoldToTalkButton } from '@/components/app/features/HoldToTalkButton';
import { formatCount } from '@/lib/format-count';
import { useActivity } from '../useActivity';
import { away } from './away';
import { desks } from './floor';
import { enter } from './scene';
import type { Screen } from './screens';
import { code as codeFor } from './code';
import { briefing, type Evidence } from './briefing';
import { ago, apps, beats, covering, isOpen, landed, newest, step, tint, useCode, useLiveWork, type App, type Work } from './live';
import { useDeskSpeech } from './useDeskSpeech';
import { lasted, parts, useOutage, type Part } from './outage';
import { lines as said } from './lines';
import { isFeatureStatusEditor } from '@/hooks/use-feature-requests';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { Arrival } from './Arrival';
import { HqChat } from './HqChat';
import { useTogether, type Cue, type Turn } from './useTogether';
import { occasion } from './luck';
import { useSound } from './sound';
import { facts, useTeam } from './useTeam';
import { askTeam } from './reply';
import Volume from '@/components/ui/cut-icons/volume';
import VolumeX from '@/components/ui/cut-icons/mute';
import Messages from '@/components/ui/cut-icons/messages';
import './office.css';

type Row = { id: string; title: string; description: string; is_private?: boolean | null };
type Props = {
  lists: (Row[] | undefined)[];
  errors: boolean[];
  close: () => void;
  draft: (message: string) => boolean;
  open: (id: string) => void;
  embedded: boolean;
};
/** The song, and a breath after it. The server keeps the same gap for the whole room. */
const PARTY_MS = 21000;
/** What you were writing when the server went away. */
const UNSENT = 'riftn.hqUnsent';
const unsent = () => { try { return localStorage.getItem(UNSENT) ?? ''; } catch { return ''; } };
const emergency = said.flatMap((moments, who) => (['down', 'snap', 'back'] as const).flatMap(moment =>
  moments[moment].map((_, i) => '/sounds/hq/voices/' + desks[who].name.toLowerCase() + '/' + moment + '-' + i + '.mp3')));

export default function Office({lists,errors,close,draft,open,embedded}: Props) {
  const { t, i18n } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const game = useRef<ReturnType<typeof enter> | null>(null);
  const [near,setNear] = useState(0);
  const [section,setSection] = useState(-1);
  const [picked,setPicked] = useState('');
  const [news,setNews] = useState('');
  const [fresh,setFresh] = useState<string[]>([]);
  const [desk,select] = useState(-1);
  const speech = useDeskSpeech(desk, i18n.resolvedLanguage || i18n.language || 'en');
  const [answer, setAnswer] = useState<{ lines: Evidence[]; text: string; audio?: ArrayBuffer | null; coming?: boolean } | null>(null);
  const asked = useRef(0);
  const [failed,fail] = useState(false);
  const [ready,setReady] = useState(false), [arriving,setArriving] = useState(true);
  const [prompt,write] = useState(unsent);
  const [full,setFull] = useState(false);
  const [feed,show] = useState(0);
  const [only,setOnly] = useState<App | null>(null);
  const activity = useActivity();
  const live = useLiveWork();
  const client = useQueryClient();
  const language = i18n.resolvedLanguage || i18n.language || 'en';
  function inspect(i:number) {
    if(i<0)return;
    asked.current++;setAnswer(null);
    setOnly(null);select(i);show(i===0?0:3);
  }
  useEffect(()=>{
    const root=modal.current!;
    root.showModal();
    // Keys walk and chat from the start, so the way out must not hold them.
    root.focus();
    const surface=host.current!;
    const unavailable=()=>fail(true);
    surface.addEventListener('webglcontextlost',unavailable,true);
    try { game.current=enter(surface,{proximity:setNear,inspect,turn:i=>turnTo.current(i),wall:setSection,pick:setPicked,cheer:()=>party.current(),key:i=>keyed.current(i),ready:()=>setReady(true)}); } catch { fail(true); }
    return ()=>{
      surface.removeEventListener('webglcontextlost',unavailable,true);
      game.current?.dispose();game.current=null;root.close();
    };
  },[]);
  useEffect(()=>{
    // Requests move too: pick up new, queued and shipped ones while HQ is open.
    const timer=setInterval(()=>{
      if(away())return;
      for(const list of ['feature-requests','feature-requests-in-progress','feature-requests-shipped'])
        void client.invalidateQueries({queryKey:[list],refetchType:'active'});
    },30000);
    return ()=>clearInterval(timer);
  },[client]);
  useEffect(()=>game.current?.pause(desk>=0||failed,desk),[desk,failed]);
  const {walletAddress,isAuthenticated,openLoginModal}=useAuth(), kids=useKidsModeLock();
  const alone=failed||kids;
  // The board's owners can see what an outage looks like: /build?hq=1&drill=1
  const [rehearse]=useState(()=>new URLSearchParams(location.search).get('drill')==='1');
  const outage=useOutage(rehearse && !arriving && isFeatureStatusEditor(walletAddress)), alarm=outage.down.length>0, noServer=outage.down.includes('server');
  const heard=useRef({onTalk:(_:Turn[]):void=>undefined,onParty:(_:string):void=>undefined,onCue:(_:Cue):void=>undefined});
  const together=useTogether({game,on:!alone,embedded,account:isAuthenticated?walletAddress??'':'',
    onTalk:turns=>heard.current.onTalk(turns),onParty:who=>heard.current.onParty(who),onCue:cue=>heard.current.onCue(cue)});
  const sound=useSound(), busyDesks=useRef<boolean[]>([]);
  const keyed=useRef(sound.tap);keyed.current=sound.tap;
  const {around}=sound, [facing,setFacing]=useState(-1);
  useEffect(()=>{
    if(arriving)return;
    const timer=setInterval(()=>{const room=game.current;if(room){around(room.heard());setFacing(room.close());}},120);
    return ()=>clearInterval(timer);
  },[around,arriving]);
  const [partying,setPartying]=useState(false), partyEnds=useRef(0);
  const team=useTeam({game,sound,near:section<0 && !arriving?near:-1,desk,close:partying?-1:facing,busy:busyDesks.current,
    known:facts(live.data?.items??[],lists.map(list=>(list??[]).filter(row=>!row.is_private && row.title).slice(0,8).map(({id,title})=>({id,title})))),
    alarm,crowd:together.people.length>0,lead:together.cue});
  const cheering=(channels:string[],what:string)=>{
    partyEnds.current=Date.now()+PARTY_MS;setPartying(true);
    void sound.play('/sounds/hq/high-voltage.mp3');
    // An answer you are listening to at a desk is not shouted over.
    if(desk<0)void team.cheer(channels,what);
  };
  // One celebration at a time, and it is everyone's: the same dances, song and shouts on every screen.
  const celebrate=(who=together.me)=>{
    if(alarm || Date.now()<partyEnds.current)return false;
    const what=occasion(who);
    game.current?.cheer(what);cheering([],what);
    return true;
  };
  heard.current={onTalk:team.hear,onParty:celebrate,onCue:team.follow};
  useEffect(()=>{
    if(!partying)return;
    const timer=setTimeout(setPartying,PARTY_MS,false);
    return ()=>clearTimeout(timer);
  },[partying]);
  /** From the desk you are at to someone else's, or back to where you stood. */
  const turn=(i:number)=>{
    speech.stop();
    if(i<0){select(-1);return;}
    game.current?.visit(i);
    inspect(i);
    if(embedded)draft(desks[i].name);
  };
  const turnTo=useRef(turn);turnTo.current=turn;
  const start=()=>{if(celebrate())together.emote('dance');};
  const party=useRef(start);party.current=start;
  const launch=useRef(cheering);launch.current=cheering;
  const {keep,wail,quiet}=sound;
  // Everything an emergency needs is fetched while all is well, a little after you walk in.
  useEffect(()=>{
    if(!sound.on || (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData)return;
    const timer=setTimeout(()=>void keep(emergency),12000);
    return ()=>clearTimeout(timer);
  },[keep,sound.on]);
  useEffect(()=>{game.current?.alarm(alarm);},[alarm]);
  useEffect(()=>{
    if(!alarm || !sound.on)return;
    // The browser may still be waiting for a tap before it allows sound.
    const start=()=>{if(!away())wail();}, timer=setInterval(start,1000);
    start();
    return ()=>{clearInterval(timer);quiet();};
  },[alarm,sound.on,wail,quiet]);
  const [moment,setMoment]=useState(0);
  useEffect(()=>{
    if(!alarm)return;
    setMoment(Date.now());
    const timer=setInterval(()=>setMoment(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[alarm]);
  const partNames:Record<Part,string>={site:t('hq.website','Website'),server:t('hq.server','Server')};
  const clock=lasted(moment-outage.since);
  const status=alarm?parts.map(part=>{
    const good=!outage.down.includes(part);
    return {title:partNames[part],good,note:good?t('hq.working','Working'):t('hq.downFor',{defaultValue:'Down {{time}}',time:clock})};
  }):[];
  const posted=JSON.stringify(status);
  useEffect(()=>{if(posted!=='[]')game.current?.status(JSON.parse(posted));},[posted]);
  // Chatting to them now gets you an answer, just not a nice one.
  const mine=[...together.lines].reverse().find(line=>line.from===together.me && line.text)?.id ?? 0, answered=useRef(0);
  useEffect(()=>{
    if(mine<=answered.current)return;
    answered.current=mine;
    if(alarm)void team.tell(near>=0?near:Math.floor(Math.random()*desks.length),'snap');
  },[mine,alarm,near,team]);
  // Words that could not be sent are still here next time, until they are.
  useEffect(()=>{
    try{ if(!prompt.trim())localStorage.removeItem(UNSENT);else if(noServer && !outage.drill)localStorage.setItem(UNSENT,prompt.slice(0,1500)); }catch{ /* This visit only. */ }
  },[prompt,noServer,outage.drill]);
  const later=t('hq.later','We are down right now. Your words stay here, so you can send them when we are back.');
  const names=[t('hq.requests','Requests'),t('hq.queue','Queued'),t('hq.done','Shipped'),t('hq.live','Live now'),t('hq.summary','Overview')];
  const waiting=t('hq.loading','Loading…'), unavailable=t('hq.unavailable','Unavailable');
  const items=lists.map(list=>list?.filter(row=>!row.is_private).slice(0,16));
  const rows=items.map((list,i)=>errors[i]?[unavailable]:!list?[waiting]:list.length?list.map(r=>r.title||r.description):[t('hq.empty','No matching requests')]);
  const appNames:Record<App,string>={web:t('hq.web','Web'),mobile:t('hq.mobile','Mobile'),tv:t('hq.tv','TV'),xbox:t('hq.xbox','Xbox')};
  const steps={building:t('hq.building','Building'),review:t('hq.inReview','In review'),testing:t('hq.testing','Testing'),
    passed:t('hq.passed','Tests passed'),fixing:t('hq.fixing','Fixing'),merged:t('hq.merged','Merged'),live:t('hq.isLive','Live')};
  const now=live.data?.asOf ?? '';
  const work=live.data?.items ?? [];
  const label=(item:Work)=>item.title ?? t('hq.unnamed','An update we will share when it is ready');
  const age=(item:Work)=>ago(item.at,now,language);
  const idle=live.data?t('hq.quiet','Nothing in progress right now'):live.isError?unavailable:waiting;
  const totals=apps.map(app=>({app,open:live.data?.apps[app]?.open ?? 0,done:live.data?.apps[app]?.done ?? 0}));
  const openTotal=totals.reduce((sum,entry)=>sum+entry.open,0);
  // Work that has just gone live leads the wall and the ticker for a moment before it leaves.
  const stages=useRef(new Map<string,Work['stage']>());
  useEffect(()=>{
    if(!live.data)return;
    const gone=live.data.items.filter(({id,stage})=>stage==='released' && (stages.current.get(id) ?? stage)!=='released').map(({id})=>id);
    stages.current=new Map(live.data.items.map(({id,stage})=>[id,stage]));
    if(gone.length)setFresh(gone);
  },[live.data]);
  useEffect(()=>{
    if(!fresh.length)return;
    const timer=setTimeout(()=>setFresh([]),90000);
    return ()=>clearTimeout(timer);
  },[fresh]);
  const launched=work.filter(item=>fresh.includes(item.id));
  const latest=newest(launched) ?? newest(work);
  // The team dances when a new site version or phone update goes live, and only then.
  const seen=useRef<Set<string> | null>(null);
  useEffect(()=>{
    if(!live.data)return;
    const first=!seen.current, channels=landed(live.data,seen.current ??= new Set(),first), news=channels.map(channel=>
      channel==='site'?t('hq.siteLive','New site version live'):t('hq.phonesLive','New app update live on all phones'));
    const what=channels.map(channel=>live.data.releases?.[channel]?.id).join();
    for(const line of news)game.current?.announce(line,what);
    if(news.length){setNews(news.join('. '));launch.current(channels,what);}
  },[live.data,t]);
  const progress=t('hq.inProgress','In progress'), today=t('hq.today','Done in 24 hours');
  const code=work.length?work.map(item=>appNames[item.app]+' · '+steps[step(item)]+' · '+label(item)):[idle];
  const overview=[...(live.data?totals.map(({app,open,done})=>appNames[app]+' · '+progress+' '+formatCount(open)+' · '+today+' '+formatCount(done)):[idle]),
    ...items.map((list,i)=>names[i]+' · '+(errors[i]?unavailable:list?.length??waiting)),
    activity.history?'Riftn Git · '+formatCount(activity.history.commits)+' '+t('hq.commits','commits')+' · '+activity.history.asOf:activity.error?unavailable:waiting];
  const broken=outage.down.map(part=>partNames[part]).join(' + ')+' '+t('hq.down','down');
  const screens:Screen[]=desks.map((_,i)=>{
    if(alarm)return {title:broken,job:t('hq.fixingIt','Getting it back up'),busy:true,alert:true};
    if(i===0)return {title:names[0],job:rows[0][0],busy:!!openTotal};
    const mine=covering(work,beats[i]), open=mine.filter(isOpen), item=newest(open) ?? newest(mine);
    return {
      title:i===4?names[3]:beats[i].map(app=>appNames[app]).join(' + '),
      count:live.data?formatCount(open.length):undefined,
      busy:!!open.length,
      job:item?label(item):idle,
      note:item && (beats[i].length>1?appNames[item.app]+' · ':'')+steps[step(item)]+' · '+age(item),
    };
  });
  busyDesks.current=screens.map(({busy})=>busy);
  const signature=JSON.stringify(screens);
  useEffect(()=>{game.current?.update(JSON.parse(signature));},[signature]);
  const typed=JSON.stringify(useCode().data ?? null);
  useEffect(()=>{game.current?.write(codeFor(JSON.parse(typed) ?? undefined));},[typed]);
  // The back wall: everything still on its way out, up to fifty per app.
  const lots=apps.map(app=>{
    const mine=work.filter(item=>item.app===app && item.stage!=='released'), open=mine.filter(isOpen), out=launched.filter(item=>item.app===app);
    return {name:appNames[app],count:progress+' '+formatCount(live.data?.apps[app]?.open ?? open.length),idle,
      lines:[...out,...open,...mine.filter(item=>!isOpen(item))].slice(0,50).map(item=>({id:item.id,text:label(item),note:steps[step(item)]+(fresh.includes(item.id)?'':' · '+age(item)),color:tint[step(item)]}))};
  });
  const stocked=JSON.stringify(lots);
  useEffect(()=>{game.current?.stock(JSON.parse(stocked));},[stocked]);
  const chosen=section>=0?lots.flatMap(lot=>lot.lines).find(line=>line.id===picked):undefined;
  const person=desks[desk];
  const feeds=[...rows,code,overview];
  const answerRef = useRef<HTMLDivElement>(null);
  const ask = (question: string, requestId?: string, robot = isAuthenticated && !embedded) => {
    if (!person) return;
    const evidence: Evidence[] = lists.flatMap((list,index) =>
      errors[index] ? [] : (list ?? []).filter(r => !r.is_private).map(r => ({
        id:r.id, title:(r.title || r.description).slice(0,180), details:r.description, feed:index,
      })));
    for (const item of work) evidence.push({feed:3,title:appNames[item.app]+' · '+steps[step(item)]+' · '+label(item),details:item.app});
    const lines = briefing(desk,question,evidence);
    const empty = errors.some(Boolean) || live.isError ? unavailable :
      lists.includes(undefined) || live.isLoading ? waiting : t('filters.noMatches');
    const text = lines.length ? lines.map(line => names[line.feed] + ' · ' + line.title.slice(0,90)).join('. ') : empty;
    const found = {lines:lines.map(({title,id,feed})=>({title,id,feed})),text};
    const tellApp = (text: string, spoken: boolean) => {
      const bridge = (window as Window & { ReactNativeWebView?: {postMessage:(s:string)=>void} }).ReactNativeWebView;
      bridge?.postMessage(JSON.stringify({type:'hq:reply',requestId,desk:person.name,text:text.slice(0,420),spoken}));
    };
    const mine = ++asked.current;
    speech.stop();
    if (alarm && question.trim()) {
      // They snap at you first. With the server up, a real answer still follows.
      const line = team.tell(desk,'snap');
      if (noServer || !robot || kids) {
        setAnswer({lines:[],text:later});
        if (requestId) tellApp(later,true);
        return;
      }
      void line;
    }
    if (robot && question.trim() && !kids) {
      // The robot answers for itself, and the board is there when it can't.
      setAnswer({lines:[],text:waiting,coming:true});
      const coming = askTeam(desk,question.trim(),sound.on,embedded);
      void team.answer(desk,coming);
      void coming.then(reply => {
        if (requestId) tellApp(reply.text ?? text,true);
        if (mine === asked.current) setAnswer(reply.text ? {lines:[],text:reply.text,audio:reply.audio} : found);
      });
    } else {
      setAnswer(found);
      if (requestId) tellApp(text,false);
      else void team.tell(desk,'report').then(finished=>{ if(finished && sound.on)speech.speak(text); });
    }
    requestAnimationFrame(()=>answerRef.current?.scrollIntoView({block:'nearest'}));
  };
  useEffect(()=>{
    if(!embedded || !person) return;
    const receive = (event:Event) => {
      const message = event as MessageEvent;
      if (message.origin && message.origin !== location.origin && message.origin !== 'null') return;
      const raw = message.data;
      if (typeof raw !== 'string' || raw.length > 5000) return;
      try {
        const data = JSON.parse(raw);
        if (data?.type === 'hq:ask' && data.desk === person.name &&
            typeof data.requestId === 'string' && /^\d{1,18}$/.test(data.requestId) &&
            typeof data.question === 'string') ask(data.question.slice(0,1500),data.requestId,data.live === true);
      } catch { return; }
    };
    document.addEventListener('message',receive);
    window.addEventListener('message',receive);
    return () => {
      document.removeEventListener('message',receive);
      window.removeEventListener('message',receive);
    };
  });
  useEffect(()=>{
    if (!embedded || desk >= 0) return;
    (window as Window & {ReactNativeWebView?: {postMessage:(s:string)=>void}}).ReactNativeWebView?.postMessage('hq:walk');
  },[desk,embedded]);
  function visit(i:number){
    if(failed){inspect(i);return;}
    select(-1);setNear(i);game.current?.visit(i);
  }
  const board=(chosen:readonly App[])=>{
    const shown=covering(work,only?[only]:chosen);
    const groups=[{name:progress,list:shown.filter(isOpen)},{name:today,list:shown.filter(item=>!isOpen(item))}];
    return <>
      {chosen.length>1 && <nav aria-label={names[3]}>{[null,...chosen].map(app=>
        <button key={app ?? 'all'} aria-pressed={only===app} onClick={()=>setOnly(app)}>{app?appNames[app]:t('hq.all','All')}</button>)}</nav>}
      <div className="hq-list hq-board">
        {!shown.length && <p>{idle}</p>}
        {groups.map(({name,list},i)=>(list.length>0 || (i===0 && shown.length>0)) && <div key={name}>
          <h3>{name}{list.length>0 && <span>{formatCount(list.length)}</span>}</h3>
          {!list.length && <p>{idle}</p>}
          <ul>{list.map(item=>{
            const at=step(item);
            return <li key={item.id+at+item.at} data-fresh={Date.parse(now)-Date.parse(item.at)<120000 || undefined}>
              <i style={{background:tint[at]}} aria-hidden="true"/>
              <div><b>{label(item)}</b><small>{chosen.length>1 && !only && <>{appNames[item.app]} · </>}
                <span style={{color:tint[at]}}>{steps[at]}</span> · {age(item)}</small></div>
            </li>;
          })}</ul>
        </div>)}
      </div>
    </>;
  };
  return createPortal(<dialog ref={modal} className="night-hq" tabIndex={-1} aria-label="Riftn HQ"
    onCancel={e=>{e.preventDefault();if(desk>=0)select(-1);else close();}}>
    <div className="hq-world" ref={host}/>
    {arriving && <Arrival loaded={ready || failed?1:.85} leave={close} done={()=>setArriving(false)}/>}
    <p className="sr-only" role="status">{news}</p>
    <header><img className="hq-logo" src="/hq/logo.svg" alt="Riftn HQ" width="169" height="32"/><div><button className="hq-sound" data-off={!sound.on || undefined} aria-label={sound.on?t('hq.soundOff','Turn sound off'):t('hq.soundOn','Turn sound on')} onClick={sound.toggle}>
      {sound.on?<Volume aria-hidden="true"/>:<VolumeX aria-hidden="true"/>}</button>
      <button className="hq-sound hq-chatter" data-off={!team.chatty || undefined} aria-label={team.chatty?t('hq.chatterOff','Stop the team chatting'):t('hq.chatterOn','Let the team chat')} onClick={team.toggle}><Messages aria-hidden="true"/></button>
      <button onClick={close}>{t('hq.leave','Exit HQ')} ×</button></div></header>
    {desk<0 && <>
      <nav aria-label={t('hq.travel','Visit a desk')}>{desks.map((d,i)=>
        <button key={d.name} aria-pressed={section<0 && near===i} onClick={()=>visit(i)}><span aria-hidden="true">0{i+1}</span>{d.name}</button>)}
        {!failed && <button aria-pressed={section>=0} onClick={()=>game.current?.wall()}><span aria-hidden="true">06</span>{t('hq.wall','Wall')}</button>}</nav>
      {section>=0 && <nav className="hq-apps" aria-label={t('hq.wall','Wall')}>{apps.map((app,i)=>
        <button key={app} aria-pressed={section===i} onClick={()=>game.current?.wall(i)}>{appNames[app]} <b>{formatCount(lots[i].lines.length)}</b></button>)}</nav>}
      {alarm && section<0 && <p className="hq-ticker hq-alert" role="alert"><i aria-hidden="true"/><b>{broken}</b><span aria-hidden="true">{clock}</span>
        {outage.drill && <small>{t('hq.drill','Preview, only you see this')}</small>}</p>}
      {latest && !alarm && section<0 && <button className="hq-ticker" key={latest.id+latest.at} data-stale={live.isError || undefined}
        aria-label={names[3]+' · '+progress+' '+formatCount(openTotal)} onClick={()=>inspect(4)}>
        <i aria-hidden="true"/><b>{live.isError?t('hq.reconnecting','Reconnecting'):names[3]} {openTotal>0 && formatCount(openTotal)}</b>
        <span>{appNames[latest.app]} · {steps[step(latest)]} · {label(latest)}</span>{!launched.length && <small>{age(latest)}</small>}</button>}
      {failed ? <p className="hq-help">{t('hq.no3d','3D unavailable. Choose a name to open their desk.')}</p> :
        section<0 && <button className="hq-stick" aria-label={t('hq.move','Drag to look · Move with arrows or WASD')}
          onPointerDown={e=>{
            const el=e.currentTarget,r=el.getBoundingClientRect();
            el.setPointerCapture(e.pointerId);
            const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
            const scale=Math.max(32,Math.hypot(x,y));
            game.current?.analog.set(x/scale,y/scale);
            el.style.setProperty('--dx',32*x/scale+'px');
            el.style.setProperty('--dy',32*y/scale+'px');
          }}
          onPointerMove={e=>{
            const el=e.currentTarget;
            if(!el.hasPointerCapture(e.pointerId))return;
            const r=el.getBoundingClientRect();
            const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
            const scale=Math.max(32,Math.hypot(x,y));
            game.current?.analog.set(x/scale,y/scale);
            el.style.setProperty('--dx',32*x/scale+'px');
            el.style.setProperty('--dy',32*y/scale+'px');
          }}
          onLostPointerCapture={e=>{
            game.current?.analog.set(0,0);
            e.currentTarget.style.removeProperty('--dx');
            e.currentTarget.style.removeProperty('--dy');
          }}><svg aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M45 13l5-5 5 5M45 87l5 5 5-5M13 45l-5 5 5 5M87 45l5 5-5 5"/>
          </svg><span/></button>}
      {chosen && <p className="hq-pick" aria-live="polite"><b>{chosen.text}</b><small style={{color:chosen.color}}>{chosen.note}</small></p>}
      {!failed && section>=0 && <footer className="hq-slide">
        <small>{t('hq.slide','Swipe or scroll sideways')}</small>
        <div><button className="hq-cheer" aria-label={t('common.previous','Previous')} onClick={()=>game.current?.slide(-1)}>‹</button>
          <button className="hq-cheer" onClick={()=>game.current?.leaveWall()}>{t('hq.back','Back')}</button>
          <button className="hq-cheer" aria-label={t('common.next','Next')} onClick={()=>game.current?.slide(1)}>›</button></div>
      </footer>}
      {!failed && section<0 && <footer>
        <div>{near>=0 && <button onClick={()=>inspect(near)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>
          </svg>{t('hq.talk','Talk to')} {desks[near].name} <kbd>E</kbd></button>}
          <button className="hq-cheer" disabled={partying || alarm} onClick={start}>{t('hq.celebrate','Celebrate')} <kbd>C</kbd></button></div>
      </footer>}
    </>}
    {!alone && <HqChat together={together} hidden={desk>=0 || section>=0} voice={!embedded} signIn={()=>{
      if(embedded){(window as Window & {ReactNativeWebView?:{postMessage:(message:string)=>void}}).ReactNativeWebView?.postMessage('hq:signin');return;}
      close();openLoginModal({path:'/build?hq=1'});
    }}/>}
    {person && <section>
      <div className="hq-line"><strong>{person.name} · {person.role}</strong><button onClick={()=>select(-1)}>{t('hq.back','Back')}</button></div>
      <nav>{desks.map((d,i)=><button key={d.name} aria-pressed={desk===i} onClick={()=>{
        if(i!==desk)turn(i);
      }}>{d.name}</button>)}</nav>
      <nav>{names.map((name,i)=><button key={i} aria-pressed={feed===i} onClick={()=>{speech.stop();asked.current++;setAnswer(null);show(i);}}>{name}</button>)}</nav>
      {answer ? <div className="hq-list hq-answer" ref={answerRef} aria-live="polite">
        <small>{person.name} · {t('messages.reply')}</small>
        {!answer.lines.length && <p>{answer.text}</p>}
        {answer.lines.map((line,i) => {
          const id = line.id;
          const label = names[line.feed] + ' · ' + line.title;
          return id && !embedded ? <button key={id} onClick={()=>open(id)}>{label} <OutArrow /></button> :
            <p key={i}>{label}</p>;
        })}
        {speech.unavailable && !embedded && <small>{t('debates.listen')} · {unavailable}</small>}
        {!embedded && !answer.coming && <button onClick={()=>speech.speaking?speech.stop():answer.audio && sound.on?void team.speak(desk,answer.audio,answer.text):speech.speak(answer.text)}>
          {speech.speaking?t('prompt.stop'):t('debates.listen')}
        </button>}
      </div> : <>
      <small>{feed===3?(live.isError && live.data?t('hq.reconnecting','Reconnecting'):t('hq.liveNote','Updates by itself · Web, mobile, TV and Xbox')):t('hq.loaded','Public results loaded from Build · Up to 16 per list')}</small>
      {feed===3 ? board(beats[desk]) : <div className="hq-list">{feeds[feed].map((line,i)=>{
        const row=items[feed]?.[i];
        return row&&!embedded&&!errors[feed]?<button key={row.id} onClick={()=>open(row.id)}>{line} <OutArrow /></button>:<p key={i}>{line}</p>;
      })}</div>}
      </>}
      {embedded ? <button onClick={()=>draft(person.name)}>{t('hq.native','Start a voice or text draft')}</button> :
        <>
          <textarea value={prompt} onChange={e=>write(e.target.value)} maxLength={1500} placeholder={t('hq.askOrDescribe','Ask {{name}} anything, or describe a change…',{name:person.name})}/>
          {full && <small role="alert">{t('hq.full','Build is busy or the combined draft is too long. Shorten your message or try again.')}</small>}
          <div className="hq-line"><HoldToTalkButton beforeStart={()=>{speech.stop();sound.hush();return false;}} disabled={prompt.length>=1500}
            onText={text=>{const said=(prompt+' '+text).trim().slice(0,1500);write(said);ask(said);}}/>
            <button className="hq-ask" onClick={()=>ask(prompt)}>{t('notifications.catchUp.ask')}</button>
            <button disabled={!prompt.trim()} onClick={()=>{if(noServer)ask(prompt);else setFull(!draft(person.name+' · '+prompt.trim()));}}>{t('hq.review','Review in Build')} →</button></div>
        </>}
    </section>}
  </dialog>,document.body);
}
