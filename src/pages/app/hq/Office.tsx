import { OutArrow } from '@/components/ui/out-arrow';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HoldToTalkButton } from '@/components/app/features/HoldToTalkButton';
import { useActivity } from '../useActivity';
import { desks } from './floor';
import { enter } from './scene';
import { briefing, type Evidence } from './briefing';
import { useDeskSpeech } from './useDeskSpeech';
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
type Commit = { sha: string; commit: { message: string } };
async function changes(client: string, signal: AbortSignal) {
  const response = await fetch('https://api.github.com/repos/Riftn/riftn-' + client + '/commits?per_page=6', { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('GitHub unavailable');
  const data: Commit[] = await response.json();
  return data.map(item => client + ' · ' + item.sha.slice(0,7) + '  ' + item.commit.message.split('\n')[0]);
}

export default function Office({lists,errors,close,draft,open,embedded}: Props) {
  const { t, i18n } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const game = useRef<ReturnType<typeof enter> | null>(null);
  const [near,setNear] = useState(0);
  const [desk,select] = useState(-1);
  const speech = useDeskSpeech(desk, i18n.resolvedLanguage || i18n.language || 'en');
  const [answer, setAnswer] = useState<{ lines: Evidence[]; text: string } | null>(null);
  const [failed,fail] = useState(false);
  const [prompt,write] = useState('');
  const [full,setFull] = useState(false);
  const [feed,show] = useState(0);
  const activity = useActivity();
  const web = useQuery({queryKey:['hq','web'],queryFn:({signal})=>changes('web',signal),staleTime:300000,retry:false});
  const mobile = useQuery({queryKey:['hq','mobile'],queryFn:({signal})=>changes('mobile',signal),staleTime:300000,retry:false});
  function inspect(i:number) {
    if(i<0)return;
    setAnswer(null);
    select(i);show([0,1,3,2,4][i]);
  }
  useEffect(()=>{
    const root=modal.current!;
    root.showModal();
    const surface=host.current!;
    const unavailable=()=>fail(true);
    surface.addEventListener('webglcontextlost',unavailable,true);
    try { game.current=enter(surface,setNear,inspect); } catch { fail(true); }
    return ()=>{
      surface.removeEventListener('webglcontextlost',unavailable,true);
      game.current?.dispose();game.current=null;root.close();
    };
  },[]);
  useEffect(()=>game.current?.pause(desk>=0||failed,desk),[desk,failed]);
  const names=[t('hq.requests','Requests'),t('hq.queue','Queued'),t('hq.done','Shipped'),t('hq.code','Code'),t('hq.summary','Overview')];
  const waiting=t('hq.loading','Loading…'), unavailable=t('hq.unavailable','Unavailable');
  const items=lists.map(list=>list?.filter(row=>!row.is_private).slice(0,16));
  const rows=items.map((list,i)=>errors[i]?[unavailable]:!list?[waiting]:list.length?list.map(r=>r.title||r.description):[t('hq.empty','No matching requests')]);
  const code=[...(web.data??['Web · '+(web.isError?unavailable:waiting)]),...(mobile.data??['Mobile · '+(mobile.isError?unavailable:waiting)])];
  const overview=[...items.map((list,i)=>names[i]+' · '+(errors[i]?unavailable:list?.length??waiting)),
    activity.history?'Riftn Git · '+activity.history.commits.toLocaleString()+' '+t('hq.commits','commits')+' · '+activity.history.asOf:activity.error?unavailable:waiting];
  const screens=[rows[0],rows[1],code,rows[2],overview];
  const signature=JSON.stringify(screens);
  useEffect(()=>{game.current?.update(JSON.parse(signature));},[signature]);
  const person=desks[desk];
  const feeds=[...rows,code,overview];
  const answerRef = useRef<HTMLDivElement>(null);
  const ask = (question: string, requestId?: string) => {
    if (!person) return;
    const evidence: Evidence[] = lists.flatMap((list,index) =>
      errors[index] ? [] : (list ?? []).filter(r => !r.is_private).map(r => ({
        id:r.id, title:(r.title || r.description).slice(0,180), details:r.description, feed:index,
      })));
    for (const title of [...(web.data ?? []),...(mobile.data ?? [])]) evidence.push({feed:3,title});
    const lines = briefing(desk,question,evidence);
    const empty = errors.some(Boolean) || web.isError || mobile.isError ? unavailable :
      lists.includes(undefined) || web.isLoading || mobile.isLoading ? waiting : t('filters.noMatches');
    const text = lines.length ? lines.map(line => names[line.feed] + ' · ' + line.title.slice(0,90)).join('. ') : empty;
    setAnswer({lines:lines.map(({title,id,feed})=>({title,id,feed})),text});
    if (requestId) {
      const bridge = (window as Window & { ReactNativeWebView?: {postMessage:(s:string)=>void} }).ReactNativeWebView;
      bridge?.postMessage(JSON.stringify({type:'hq:reply',requestId,desk:person.name,text:text.slice(0,420)}));
    } else speech.speak(text);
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
            typeof data.question === 'string') ask(data.question.slice(0,1500),data.requestId);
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
  return createPortal(<dialog ref={modal} className="night-hq" aria-label="Riftn HQ"
    onCancel={e=>{e.preventDefault();if(desk>=0)select(-1);else close();}}>
    <div className="hq-world" ref={host}/>
    <header><strong><i aria-hidden="true"/>Riftn HQ</strong><button onClick={close}>{t('hq.leave','Exit HQ')} ×</button></header>
    {desk<0 && <>
      <nav aria-label={t('hq.travel','Visit a desk')}>{desks.map((d,i)=>
        <button key={d.name} aria-pressed={near===i} onClick={()=>visit(i)}><span aria-hidden="true">0{i+1}</span>{d.name}</button>)}</nav>
      {failed ? <p className="hq-help">{t('hq.no3d','3D unavailable. Choose a name to open their desk.')}</p> :
        <button className="hq-stick" aria-label={t('hq.move','Drag to look · Move with arrows or WASD')}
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
      {!failed && <footer>
        <small>{t('hq.move','Drag to look · Move with arrows or WASD')}</small>
        {near>=0 && <button onClick={()=>inspect(near)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>
          </svg>{t('hq.talk','Talk to')} {desks[near].name} <kbd>E</kbd></button>}
      </footer>}
    </>}
    {person && <section>
      <div className="hq-line"><strong>{person.name} · {person.role}</strong><button onClick={()=>select(-1)}>{t('hq.back','Back')} ↩</button></div>
      <nav>{desks.map((d,i)=><button key={d.name} aria-pressed={desk===i} onClick={()=>{
        if(i===desk)return;
        speech.stop();
        game.current?.visit(i);
        inspect(i);
        if(embedded)draft(d.name);
      }}>{d.name}</button>)}</nav>
      <nav>{names.map((name,i)=><button key={i} aria-pressed={feed===i} onClick={()=>{speech.stop();setAnswer(null);show(i);}}>{name}</button>)}</nav>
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
        {!embedded && <button onClick={()=>speech.speaking?speech.stop():speech.speak(answer.text)}>
          {speech.speaking?t('prompt.stop'):t('debates.listen')}
        </button>}
      </div> : <>
      <small>{feed===3?t('hq.mirror','GitHub mirror · Recent commits, not deployment status'):t('hq.loaded','Public results loaded from Build · Up to 16 per list')}</small>
      <div className="hq-list">{feeds[feed].map((line,i)=>{
        const row=items[feed]?.[i];
        return row&&!embedded&&!errors[feed]?<button key={row.id} onClick={()=>open(row.id)}>{line} <OutArrow /></button>:<p key={i}>{line}</p>;
      })}</div>
      </>}
      {embedded ? <button onClick={()=>draft(person.name)}>{t('hq.native','Start a voice or text draft')}</button> :
        <>
          <textarea value={prompt} onChange={e=>write(e.target.value)} maxLength={1500} placeholder={t('hq.prompt','Describe a change for the team…')}/>
          {full && <small role="alert">{t('hq.full','Build is busy or the combined draft is too long. Shorten your message or try again.')}</small>}
          <div className="hq-line"><HoldToTalkButton beforeStart={()=>{speech.stop();return false;}} disabled={prompt.length>=1500}
            onText={text=>write(prev=>(prev+' '+text).trim().slice(0,1500))}/>
            <button className="hq-ask" onClick={()=>ask(prompt)}>{t('notifications.catchUp.ask')}</button>
            <button disabled={!prompt.trim()} onClick={()=>setFull(!draft(person.name+' · '+prompt.trim()))}>{t('hq.review','Review in Build')} →</button></div>
        </>}
    </section>}
  </dialog>,document.body);
}
