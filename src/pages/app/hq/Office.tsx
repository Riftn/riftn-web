import { GrowingTextarea } from '@/components/ui/growing-field';
import { OutArrow } from '@/components/ui/out-arrow';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HoldToTalkButton } from '@/components/app/features/HoldToTalkButton';
import { formatCount } from '@/lib/format-count';
import { useActivity } from '../useActivity';
import { away } from './away';
import { desks, LEGAL } from './floor';
import { enter } from './scene';
import type { Screen } from './screens';
import { levelOf } from './gauge';
import { code as codeFor } from './code';
import { briefing, type Evidence } from './briefing';
import { ago, apps, beats, covering, isOpen, landed, newest, step, tint, useCode, useLiveWork, type App, type Work } from './live';
import { useDeskSpeech } from './useDeskSpeech';
import { lasted, parts, useOutage, type Part } from './outage';
import { dayPlan, minutesNow } from './day';
import { lines as spoken } from './lines';
import { useTv } from './useTv';
import { isFeatureStatusEditor } from '@/hooks/use-feature-requests';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { Arrival } from './Arrival';
import { HqChat } from './HqChat';
import { VoiceMic } from '@/components/app/arcade/VoiceMic';
import { useTogether, type Cue, type Turn } from './useTogether';
import { occasion } from './luck';
import { useSound } from './sound';
import { partySong } from './lightshow';
import { LATE_MS, newYear, PARTY_SECONDS, recordings, welcome, welcomed } from './new-year';
import { facts, useTeam } from './useTeam';
import { askTeam, type Reply } from './reply';
import { moodOf, reactions, wantsAnswer, wishes } from './reactions';
import { putOnList, takeBack, useTheList, type Listed } from './the-list';
import Volume from '@/components/ui/cut-icons/volume';
import VolumeX from '@/components/ui/cut-icons/mute';
import Messages from '@/components/ui/cut-icons/messages';
import Previous from '@/components/ui/cut-icons/previous';
import Next from '@/components/ui/cut-icons/next';
import Close from '@/components/ui/cut-icons/close';
import './office.css';

type Row = { id: string; title: string; description?: string; is_private?: boolean | null };
type Props = {
  lists: (Row[] | undefined)[];
  errors: boolean[];
  close: () => void;
  draft: (message: string) => boolean;
  /** A request with everything you can do with it, shown without leaving the room. */
  request: (id: string) => ReactNode;
  embedded: boolean;
};
/** The song, and a breath after it. The server keeps the same gap for the whole room. */
const PARTY_MS = 21000;
/** At midnight the song comes round again as soon as it is over. */
const ROUND_MS = 15500;
/** What you were writing when the server went away. */
const UNSENT = 'riftn.hqUnsent';
const unsent = () => { try { return localStorage.getItem(UNSENT) ?? ''; } catch { return ''; } };
/** Marks a request among the work on the wall. */
const ASKED = 'ask:';
const emergency = spoken.flatMap((moments, who) => (['down', 'sorting', 'snap', 'back'] as const).flatMap(moment =>
  moments[moment].map((_, i) => '/sounds/hq/voices/' + desks[who].name.toLowerCase() + '/' + moment + '-' + i + '.mp3')));

export default function Office({lists,errors,close,draft,request,embedded}: Props) {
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
  const [answer, setAnswer] = useState<{ lines: Evidence[]; text: string; more?: string; audio?: ArrayBuffer | null; coming?: boolean } | null>(null);
  const asked = useRef(0);
  const [failed,fail] = useState(false);
  const [ready,setReady] = useState(false), [arriving,setArriving] = useState(true);
  const [prompt,write] = useState(unsent);
  const [opened,open] = useState(''), [listed,setListed] = useState<(Listed & { state?: 'undoing'|'undone'|'kept' }) | null>(null);
  const [feed,show] = useState(0);
  const [only,setOnly] = useState<App | null>(null);
  const activity = useActivity();
  const live = useLiveWork();
  const wished = useTheList().data;
  const client = useQueryClient();
  const language = i18n.resolvedLanguage || i18n.language || 'en';
  const inspecting=useRef((_:number):void=>undefined), tvTapped=useRef(():void=>undefined);
  function inspect(i:number) {
    if(i<0)return;
    // Nobody at that desk: whoever it is calls over from the lunch table.
    if(plan[i].lunch && !alarm){select(-1);void team.off(i,'lunch');return;}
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
    try { game.current=enter(surface,{proximity:setNear,inspect:i=>inspecting.current(i),tv:()=>tvTapped.current(),turn:i=>turnTo.current(i),wall:setSection,pick:setPicked,cheer:()=>party.current(),key:i=>keyed.current(i),ready:()=>setReady(true)}); } catch { fail(true); }
    return ()=>{
      surface.removeEventListener('webglcontextlost',unavailable,true);
      game.current?.dispose();game.current=null;root.close();
    };
  },[]);
  // Menus, tips and confirmations of a request open over the page, so the room lets them while one is up.
  useEffect(()=>{
    const root=modal.current!;
    if(!opened || !root.open)return;
    root.close();root.show();
    return ()=>{if(!root.isConnected)return;root.close();root.showModal();root.focus();};
  },[opened]);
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
  const heard=useRef({onTalk:(_:Turn[]):void=>undefined,onParty:(_:string):void=>undefined,onCue:(_:Cue):void=>undefined,onSaid:(_:string,__:string,___:boolean):void=>undefined});
  const together=useTogether({game,on:!alone,embedded,account:isAuthenticated?walletAddress??'':'',
    onTalk:turns=>heard.current.onTalk(turns),onParty:who=>heard.current.onParty(who),onCue:cue=>heard.current.onCue(cue),onSaid:(text,key,own)=>heard.current.onSaid(text,key,own)});
  const sound=useSound(), busyDesks=useRef<boolean[]>([]);
  const keyed=useRef(sound.tap);keyed.current=sound.tap;
  const {around,open:letIn}=sound, [facing,setFacing]=useState(-1), front=useRef((): number=>-1);
  useEffect(()=>{
    if(arriving)return;
    const timer=setInterval(()=>{const room=game.current;if(room){around(room.heard(),room.voices(),front.current(),room.screen(),room.radio());setFacing(room.close());}},120);
    return ()=>clearInterval(timer);
  },[around,arriving]);
  const [partying,setPartying]=useState(0), partyEnds=useRef(0);
  const [plan,setPlan]=useState(()=>dayPlan(minutesNow()));
  useEffect(()=>{
    const timer=setInterval(()=>setPlan(old=>{const next=dayPlan(minutesNow());return JSON.stringify(old)===JSON.stringify(next)?old:next;}),5000);
    return ()=>clearInterval(timer);
  },[]);
  const tv=useTv({game,sound,words:{off:kids?'':t('hq.tvOff','Tap to turn it on'),waiting:t('hq.tvWaiting','Tuning in'),gone:t('hq.tvGone','Back in a moment')}});
  inspecting.current=inspect;
  tvTapped.current=()=>{if(!kids)tv.toggle();};
  useEffect(()=>{if(!arriving)game.current?.welcome();},[arriving]);
  const used=live.data?.space?.used, full=used===undefined?'fine':levelOf(used), spaceName=t('hq.space','Server space');
  useEffect(()=>game.current?.space(used,spaceName),[used,spaceName]);
  const team=useTeam({game,sound,plan,tv:kids||arriving?null:tv,near:section<0 && !arriving?near:-1,desk,close:partying?-1:facing,busy:busyDesks.current,
    known:facts(live.data?.items??[],[wished ?? lists[0], ...lists.slice(1)].map(list=>((list??[]) as Row[]).filter(row=>!row.is_private && row.title).slice(0,8).map(({id,title})=>({id,title})))),
    alarm,space:used,crowd:together.people.length>0,people:together.people.length,embedded,elsewhere:together.state==='moved',lead:together.cue});
  // Whoever you are with is the one you hear best.
  front.current=()=>desk>=0?desk:team.company.current.until>Date.now()?team.company.current.who:-1;
  const cheering=(channels:string[],what:string)=>{
    partyEnds.current=Date.now()+PARTY_MS;setPartying(partyEnds.current);
    void sound.play(partySong());
    // An answer you are listening to at a desk is not shouted over.
    if(desk<0)void team.cheer(channels,what);
  };
  const [turning,setTurning]=useState(newYear);
  const toasting=(what:string)=>{
    partyEnds.current=Date.now()+PARTY_MS;setPartying(partyEnds.current);
    void sound.play(partySong());
    if(desk<0)void team.toast(what);
  };
  // One celebration at a time, and it is everyone's: the same dances, song and shouts on every screen.
  const celebrate=(who=together.me)=>{
    if(alarm || Date.now()<partyEnds.current)return false;
    const what=occasion(who), eve=newYear();
    game.current?.cheer(what,!!eve);
    if(eve){game.current?.gold(t('hq.happyNewYear',{defaultValue:'Happy New Year {{year}}',year:eve.year}),8);toasting(what);}else cheering([],what);
    return true;
  };
  heard.current={onTalk:team.hear,onParty:celebrate,onCue:team.follow,onSaid:(text,key,own)=>said(text,key,own)};
  useEffect(()=>{
    if(!partying)return;
    const timer=setTimeout(setPartying,PARTY_MS,0);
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
  // Midnight where you are. Your own clock starts it, so it is only on your screen.
  const midnight=useRef((_:number):void=>undefined);
  midnight.current=round=>{
    const eve=newYear();
    if(!eve || alarm)return;
    const what='new year '+eve.year+' '+round;
    if(!round)game.current?.gold(t('hq.happyNewYear',{defaultValue:'Happy New Year {{year}}',year:eve.year}),8);
    game.current?.midnight(what,PARTY_SECONDS-round*ROUND_MS/1000);toasting(what);
  };
  const counted=useRef(0), tally=useRef(team.count);tally.current=team.count;
  useEffect(()=>{
    if(arriving || alarm)return;
    const rounds:ReturnType<typeof setTimeout>[]=[];let began=false;
    const tick=()=>{
      const eve=newYear();
      setTurning(old=>old?.year===eve?.year?old:eve);
      const since=eve?.since ?? NaN, left=Math.ceil(-since/1000);
      game.current?.sky(!eve?'empty':since>=0 && since<PARTY_SECONDS*1000 || began && rounds.length>0?'full':'calm');
      if(!eve)return;
      if(left>0 && left<=10 && left!==counted.current){counted.current=left;game.current?.gold(String(left),1.3);tally.current(left);}
      if(since>=0 && since<LATE_MS && !began && !welcomed(eve.year)){
        began=true;welcome(eve.year);midnight.current(0);
        for(let round=1;round*ROUND_MS<PARTY_SECONDS*1000-15000;round++)rounds.push(setTimeout(()=>midnight.current(round),round*ROUND_MS));
        rounds.push(setTimeout(()=>{rounds.length=0;},PARTY_SECONDS*1000));
      }
    };
    tick();
    const timer=setInterval(tick,100);
    return ()=>{clearInterval(timer);rounds.forEach(clearTimeout);};
  },[arriving,alarm]);
  // Everything an emergency needs is fetched while all is well, a little after you walk in.
  useEffect(()=>{
    if(!sound.on || (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData)return;
    const timer=setTimeout(()=>void keep(turning?[partySong(),...recordings,...emergency]:emergency),turning?3000:12000);
    return ()=>clearTimeout(timer);
  },[keep,sound.on,turning]);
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
  const mine=[...together.lines].reverse().find(line=>together.own(line) && line.text)?.id ?? 0, answered=useRef(0);
  useEffect(()=>{
    if(mine<=answered.current)return;
    answered.current=mine;
    if(alarm)void team.snap(near>=0?near:Math.floor(Math.random()*LEGAL));
  },[mine,alarm,near,team]);
  // Words that could not be sent are still here next time, until they are.
  useEffect(()=>{
    try{ if(!prompt.trim())localStorage.removeItem(UNSENT);else if(noServer && !outage.drill)localStorage.setItem(UNSENT,prompt.slice(0,1500)); }catch{ /* This visit only. */ }
  },[prompt,noServer,outage.drill]);
  const later=t('hq.later','We are down right now. Your words stay here, so you can send them when we are back.');
  const names=[t('hq.requests','Requests'),t('hq.queue','Queued'),t('hq.done','Shipped'),t('hq.live','Live now'),t('hq.summary','Overview')];
  const waiting=t('hq.loading','Loading…'), unavailable=t('hq.unavailable','Unavailable');
  const items=[wished ?? lists[0],...lists.slice(1)].map(list=>(list as Row[] | undefined)?.filter(row=>!row.is_private).slice(0,16));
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
    // Behind the way in nobody would see it, and in an emergency nobody dances: it waits for both.
    if(!live.data || arriving || alarm)return;
    const first=!seen.current, channels=landed(live.data,seen.current ??= new Set(),first), news=channels.map(channel=>
      channel==='site'?t('hq.siteLive','New site version live'):t('hq.phonesLive','New app update live on all phones'));
    const what=channels.map(channel=>live.data.releases?.[channel]?.id).join();
    if(news.length){game.current?.announce(news,what);setNews(news.join('. '));launch.current(channels,what);}
  },[live.data,arriving,alarm,t]);
  const progress=t('hq.inProgress','In progress'), today=t('hq.today','Done in 24 hours');
  const fullness=full==='high'?t('hq.nearlyFull','Nearly full'):full==='warn'?t('hq.fillingUp','Filling up'):t('hq.roomLeft','Plenty of room');
  const code=work.length?work.map(item=>appNames[item.app]+' · '+steps[step(item)]+' · '+label(item)):[idle];
  const overview=[...(live.data?totals.map(({app,open,done})=>appNames[app]+' · '+progress+' '+formatCount(open)+' · '+today+' '+formatCount(done)):[idle]),
    ...items.map((list,i)=>names[i]+' · '+(errors[i]?unavailable:list?.length??waiting)),
    activity.history?'Riftn Git · '+formatCount(activity.history.commits)+' '+t('hq.commits','commits')+' · '+activity.history.asOf:activity.error?unavailable:waiting];
  const broken=outage.down.map(part=>partNames[part]).join(' + ')+' '+t('hq.down','down');
  const screens:Screen[]=desks.map((_,i)=>{
    if(alarm)return {title:broken,job:t('hq.fixingIt','Getting it back up'),busy:true,alert:true};
    if(i===0)return {title:names[0],job:rows[0][0],busy:!!openTotal};
    const mine=covering(work,beats[i]), open=mine.filter(i===LEGAL?({stage})=>stage==='review':isOpen), item=newest(open) ?? newest(mine);
    return {
      title:i===LEGAL?steps.review:i===4?names[3]:beats[i].map(app=>appNames[app]).join(' + '),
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
  const onWall:{name:string;apps:readonly App[]}[]=[{name:appNames.web,apps:['web']},{name:appNames.mobile,apps:['mobile']},{name:appNames.tv+' + '+appNames.xbox,apps:['tv','xbox']}];
  const statuses:Record<string,string>={open:t('hq.waiting','Waiting'),in_progress:names[1]};
  const pile={name:names[0],count:t('hq.onTheList','On the list')+' '+formatCount(wished?.length ?? 0),idle:wished?t('hq.empty','No matching requests'):waiting,
    lines:(wished ?? []).map(({id,title,status,votes,at})=>({id:ASKED+id,text:title,
      note:[statuses[status],ago(at,now || new Date().toISOString(),language),votes>0 && t('hq.votes','Votes')+' '+formatCount(votes)].filter(Boolean).join(' · '),color:status==='open'?'#ffd27a':'#9fb4ff'}))};
  const lots=[pile,...onWall.map(({name,apps:own})=>{
    const mine=work.filter(item=>own.includes(item.app) && item.stage!=='released'), open=mine.filter(isOpen), out=launched.filter(item=>own.includes(item.app));
    return {name,count:progress+' '+formatCount(live.data?own.reduce((sum,app)=>sum+(live.data.apps[app]?.open ?? 0),0):open.length),idle,
      lines:[...out,...open,...mine.filter(item=>!isOpen(item))].slice(0,50).map(item=>({id:item.id,text:label(item),note:steps[step(item)]+(fresh.includes(item.id)?'':' · '+age(item)),color:tint[step(item)]}))};
  })];
  const stocked=JSON.stringify(lots);
  useEffect(()=>{game.current?.stock(JSON.parse(stocked));},[stocked]);
  const chosen=section>=0?lots.flatMap(lot=>lot.lines).find(line=>line.id===picked):undefined;
  const person=desks[desk];
  const feeds=[...rows,code,overview];
  const answerRef = useRef<HTMLDivElement>(null);
  const outcome=({mood,title}:Listed)=>({
    added:t('hq.added',{defaultValue:'Added to the list: {{title}}',title}), same:title?t('hq.already',{defaultValue:'Already on the list: {{title}}',title}):t('hq.alreadyOn','That is already on the list'),
    vague:t('hq.sayMore','Say what should change, and where'), dodge:t('hq.refused','That message can’t be sent here'),
  } as Partial<Record<string,string>>)[mood] ?? t('hq.notAdded','That did not reach the list. Try again in a moment.');
  /** Puts it on the list for real, and only then says so. */
  const list = async (wish:string):Promise<Reply> => {
    const came=await putOnList(wish,embedded);
    if(came.id){setListed(came);void client.invalidateQueries({queryKey:['feature-requests']});}
    return {mood:came.mood,text:outcome(came)};
  };
  /** The answer from one of the team. Something to be built goes on the list, whoever asks. */
  const reach = async (who:number,question:string):Promise<Reply> => {
    const reply=await askTeam(who,question,sound.on,embedded);
    if(reply.wish)return list(reply.wish);
    if(reply.mood){
      const pick=await team.way(who,reply.mood);
      return {mood:reply.mood,pick,text:reactions[who][reply.mood][Math.max(0,pick)]};
    }
    // No answer to be had: what is plainly a wish still gets where it was going.
    if(!reply.text && wishes(question))return list(question);
    return reply;
  };
  const undo=async()=>{
    if(!listed?.id)return;
    setListed({...listed,state:'undoing'});
    const gone=await takeBack(listed.id,embedded);
    setListed({...listed,state:gone?'undone':'kept'});
    void client.invalidateQueries({queryKey:['feature-requests']});
  };
  useEffect(()=>{
    if(!listed || listed.state==='undoing')return;
    const timer=setTimeout(setListed,listed.state?5000:45000,null);
    return ()=>clearTimeout(timer);
  },[listed]);
  /** Words typed in the room. A question or a wish gets a real answer, to whoever typed it; everything else gets a reaction everyone sees. */
  const said = (text:string,key:string,own:boolean) => {
    if(alarm)return;
    const named=desks.findIndex(({name})=>new RegExp('\\b'+name+'\\b','i').test(text)), who=named>=0?named:near>=0?near:0;
    if(!own || desk>=0 || kids || !wantsAnswer(text) || (named<0 && near<0 && together.people.length>0)){void team.react(text,key,own);return;}
    const coming=reach(who,text);
    void team.answer(who,coming);
    void coming.then(({text,more})=>{if(text)together.answered(desks[who].name,more?text+'\n\n'+more:text);});
  };
  /** The phone app has the question box, and shows or reads out what comes back. */
  const answerApp = (requestId: string | undefined, text: string, spoken: boolean, listed = false) => {
    (window as Window & {ReactNativeWebView?: {postMessage:(s:string)=>void}}).ReactNativeWebView
      ?.postMessage(JSON.stringify({type:'hq:reply',requestId,desk:person?.name,text:text.slice(0,420),spoken,listed}));
  };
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
    const tellApp = (text: string, spoken: boolean) => answerApp(requestId,text,spoken);
    const mine = ++asked.current;
    speech.stop();
    if (alarm && question.trim()) {
      // They snap at you first. With the server up, a real answer still follows.
      const line = team.snap(desk);
      if (noServer || !robot || kids) {
        setAnswer({lines:[],text:later});
        if (requestId) tellApp(later,true);
        return;
      }
      void line;
    }
    if (robot && question.trim() && !kids && moodOf(question) && !wantsAnswer(question)) {
      // A thank you or a hello needs no thinking about.
      const mood=moodOf(question)!;
      void team.way(desk,mood).then(pick=>{
        if(mine!==asked.current)return;
        const text=reactions[desk][mood][Math.max(0,pick)];
        if(requestId)tellApp(text,true);
        setAnswer({lines:[],text});
        void team.feel(desk,mood,pick);
      });
    } else if (robot && question.trim() && !kids) {
      // The robot answers for itself, and the board is there when it can't.
      setAnswer({lines:[],text:waiting,coming:true});
      const coming = reach(desk,question.trim());
      void team.answer(desk,coming);
      void coming.then(reply => {
        if (requestId) tellApp(reply.text ?? text,true);
        if (mine === asked.current) {setAnswer(reply.text ? {lines:[],text:reply.text,more:reply.more,audio:reply.audio} : found);if(reply.mood==='added')write('');}
      });
    } else {
      setAnswer(found);
      if (requestId) tellApp(text,false);
      else void team.tell(desk,'report').then(finished=>{ if(finished && sound.on)speech.speak(text); });
    }
    requestAnimationFrame(()=>answerRef.current?.scrollIntoView({block:'nearest'}));
  };
  /** The button for it: no talking about it first. */
  const add = (wish:string,requestId='') => {
    if(noServer){ask(wish,requestId);return;}
    const mine=++asked.current;
    speech.stop();setAnswer({lines:[],text:waiting,coming:true});
    const coming=list(wish);
    void team.answer(desk,coming);
    void coming.then(({text='',mood})=>{
      if(requestId)answerApp(requestId,text,true,mood==='added');
      if(mine===asked.current)setAnswer({lines:[],text});
      if(mood==='added')write('');
    });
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
        if ((data?.type === 'hq:ask' || data?.type === 'hq:list') && data.desk === person.name &&
            typeof data.requestId === 'string' && /^\d{1,18}$/.test(data.requestId) &&
            typeof data.question === 'string') {
          if (data.type === 'hq:list') add(data.question.trim().slice(0,1500),data.requestId);
          else ask(data.question.slice(0,1500),data.requestId,data.live === true);
        }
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
  return createPortal(<><dialog ref={modal} className="night-hq" tabIndex={-1} aria-label="Riftn HQ"
    onCancel={e=>{e.preventDefault();if(desk>=0)select(-1);else close();}}>
    <div className="hq-world" ref={host}/>
    {arriving && <Arrival loaded={ready || failed?1:.85} leave={close} opening={letIn} done={()=>setArriving(false)}/>}
    <p className="sr-only" role="status">{news}</p>
    <header><img className="hq-logo" src="/hq/logo-door-plate.svg" alt="Riftn HQ" width="159" height="38"/><div><VoiceMic className="hq-sound"/><button className="hq-sound" data-off={!sound.on || undefined} aria-label={sound.on?t('hq.soundOff','Turn sound off'):t('hq.soundOn','Turn sound on')} onClick={sound.toggle}>
      {sound.on?<Volume aria-hidden="true"/>:<VolumeX aria-hidden="true"/>}</button>
      <button className="hq-sound hq-chatter" data-off={!team.chatty || undefined} aria-label={team.chatty?t('hq.chatterOff','Stop the team chatting'):t('hq.chatterOn','Let the team chat')} onClick={team.toggle}><Messages aria-hidden="true"/></button>
      <button onClick={close}>{t('hq.leave','Exit HQ')}</button></div></header>
    {desk<0 && <>
      <nav aria-label={t('hq.travel','Visit a desk')}>{desks.map((d,i)=>
        <button key={d.name} aria-pressed={section<0 && near===i} data-full={i===4 && full!=='fine'?full:undefined} onClick={()=>visit(i)}><span aria-hidden="true">0{i+1}</span>{d.name}</button>)}
        {!failed && <button aria-pressed={section>=0} onClick={()=>game.current?.wall()}><span aria-hidden="true">0{desks.length+1}</span>{t('hq.wall','Wall')}</button>}</nav>
      {section>=0 && <nav className="hq-apps" aria-label={t('hq.wall','Wall')}>{lots.map(({name,lines},i)=>
        <button key={name} aria-pressed={section===i} onClick={()=>game.current?.wall(i)}>{name} <b>{formatCount(lines.length)}</b></button>)}</nav>}
      {alarm && section<0 && <p className="hq-ticker hq-alert" role="alert"><i aria-hidden="true"/><b>{broken}</b><span aria-hidden="true">{clock}</span>
        {outage.drill && <small>{t('hq.drill','Preview, only you see this')}</small>}</p>}
      {full==='high' && !alarm && section<0 && <button className="hq-ticker hq-full" onClick={()=>inspect(4)}>
        <i aria-hidden="true"/><b>{fullness}</b><span>{spaceName} {Math.round(used!)}%</span></button>}
      {latest && !alarm && full!=='high' && section<0 && <button className="hq-ticker" key={latest.id+latest.at} data-stale={live.isError || undefined}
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
      {chosen && <p className="hq-pick" aria-live="polite"><b>{chosen.text}</b><small style={{color:chosen.color}}>{chosen.note}</small>
        {picked.startsWith(ASKED) && !embedded && <button onClick={()=>open(picked.slice(ASKED.length))}>{t('hq.openIt','Open')}</button>}</p>}
      {!failed && section>=0 && <footer className="hq-slide">
        <small>{t('hq.slide','Swipe or scroll sideways')}</small>
        <div><button className="hq-cheer" aria-label={t('common.previous','Previous')} onClick={()=>game.current?.slide(-1)}><Previous aria-hidden="true" className="h-5 w-5"/></button>
          <button className="hq-cheer" onClick={()=>game.current?.leaveWall()}>{t('hq.back','Back')}</button>
          <button className="hq-cheer" aria-label={t('common.next','Next')} onClick={()=>game.current?.slide(1)}><Next aria-hidden="true" className="h-5 w-5"/></button></div>
      </footer>}
      {!failed && section<0 && <footer>
        <div>{near>=0 && <button onClick={()=>inspect(near)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>
          </svg>{t('hq.talk','Talk to')} {desks[near].name} <kbd data-keys-hint>E</kbd></button>}
          <button className="hq-cheer" disabled={!!partying || alarm} onClick={start}>{turning?t('hq.celebrateNewYear','Celebrate New Year'):t('hq.celebrate','Celebrate')} <kbd data-keys-hint>C</kbd></button></div>
      </footer>}
    </>}
    {!alone && <HqChat together={together} hidden={desk>=0 || section>=0 || !!opened} signIn={()=>{
      if(embedded){(window as Window & {ReactNativeWebView?:{postMessage:(message:string)=>void}}).ReactNativeWebView?.postMessage('hq:signin');return;}
      close();openLoginModal({path:'/build?hq=1'});
    }}/>}
    {listed && !opened && <div className="hq-listed" role="status">
      <p><b>{listed.state==='undone'?t('hq.undone','Taken off the list'):listed.state==='kept'?t('hq.notUndone','It is still on the list. Try again.'):outcome(listed)}</b></p>
      {listed.state!=='undone' && <div>
        {!embedded && listed.id && <button onClick={()=>open(listed.id!)}>{t('hq.openIt','Open')}</button>}
        {listed.mood==='added' && <button disabled={listed.state==='undoing'} onClick={()=>void undo()}>{t('hq.undo','Undo')}</button>}
      </div>}
      <button className="hq-listed-close" aria-label={t('common.close','Close')} onClick={()=>setListed(null)}><Close aria-hidden="true" className="h-[18px] w-[18px]"/></button>
    </div>}
    {person && !opened && <section>
      <div className="hq-line"><strong>{person.name} · {person.role}</strong><button onClick={()=>select(-1)}>{t('hq.back','Back')}</button></div>
      <nav>{desks.map((d,i)=><button key={d.name} aria-pressed={desk===i} onClick={()=>{
        if(i!==desk)turn(i);
      }}>{d.name}</button>)}</nav>
      <nav>{names.map((name,i)=><button key={i} aria-pressed={feed===i} onClick={()=>{speech.stop();asked.current++;setAnswer(null);show(i);}}>{name}</button>)}</nav>
      {desk===4 && used!==undefined && <div className="hq-space" data-full={full} role="meter" aria-label={spaceName} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}>
        <p><b>{spaceName}</b><small>{fullness}</small><strong>{Math.round(used)}%</strong></p>
        <div><i style={{width:Math.min(100,used)+'%'}}/></div>
      </div>}
      {answer ? <div className="hq-list hq-answer" ref={answerRef} aria-live="polite">
        <small>{person.name} · {t('messages.reply')}</small>
        {!answer.lines.length && <p>{answer.text}</p>}
        {answer.more && <p className="hq-more" dir="auto">{answer.more}</p>}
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
          <GrowingTextarea value={prompt} onValue={write} maxLength={1500} placeholder={t('hq.askOrDescribe','Ask {{name}} anything, or describe a change',{name:person.name})}/>
          <div className="hq-line"><HoldToTalkButton beforeStart={()=>{speech.stop();sound.hush();return false;}} disabled={prompt.length>=1500}
            onText={text=>{const said=(prompt+' '+text).trim().slice(0,1500);write(said);ask(said);}}/>
            <button className="hq-ask" onClick={()=>ask(prompt)}>{t('notifications.catchUp.ask')}</button>
            <button disabled={!prompt.trim()} onClick={()=>add(prompt.trim())}>{t('hq.putOnList','Put on the list')}</button></div>
        </>}
    </section>}
  </dialog>
  {/* Outside the room, so the card looks just as it does on the board. */}
  {opened && <section className="hq-request" aria-label={names[0]} onKeyDown={e=>{if(e.key==='Escape' && !e.defaultPrevented)open('');}}>
    <div><strong>{names[0]}</strong><button autoFocus onClick={()=>open('')}>{t('hq.back','Back')}</button></div>
    <div>{request(opened)}</div>
  </section>}</>,document.body);
}
