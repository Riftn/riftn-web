import { useEffect, useMemo, useRef, useState } from 'react';
import { draw, edition, usePlayhead } from './storyPages';

function Illustration({page,description}: {page:number;description:string}) {
  const [still,stop] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [take,replay] = useState(0);
  const time = usePlayhead(true,still,page,take);
  return <div className="relative shrink-0">
    <svg viewBox="0 0 480 240" className="mx-auto max-h-[34dvh] w-full" role="img" aria-label={description}>
      {draw(page,time).map((mark,i)=><path key={i} {...mark}/>)}
    </svg>
    <button type="button" className="absolute bottom-1 right-2 rounded-full bg-black/80 px-3 py-1 text-xs text-white" onClick={()=>{
      if (time===1) { stop(false); replay(take+1); } else stop(true);
    }}>{time===1?'Replay':'Skip animation'}</button>
  </div>;
}

export function StoryEdition({ slug, paragraphs, title, size }: {slug:string; paragraphs:string[]; title:string; size:number}) {
  const pages = useMemo(() => edition(slug, paragraphs), [slug,paragraphs]);
  const [index, turn] = useState(0);
  const [open,show] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if (open) dialog.current?.showModal();
  },[open]);
  const page = pages[index];
  if (!page) return null;
  return <>
    <button type="button" className="mt-4 rounded-full bg-[#183c33] px-4 py-2 text-sm text-[#ffe8bf]" onClick={()=>show(true)}>Animated pages</button>
    <dialog ref={dialog} onClose={()=>show(false)} aria-label={title} className="m-auto w-[min(94vw,640px)] rounded-xl bg-[#183c33] p-0 text-[#ffe8bf] backdrop:bg-black/70">
      <div className="flex h-[88dvh] flex-col">
        <header className="flex items-center justify-between gap-4 px-5 py-3"><strong className="truncate">{title}</strong><button type="button" onClick={()=>dialog.current?.close()}>Close</button></header>
        {open && <Illustration key={page.scene} page={page.scene} description={page.description}/>}
        <div key={'page'+index} tabIndex={0} className="flex-1 overflow-y-auto whitespace-pre-wrap break-words bg-[#faf5e8] px-6 py-5 font-serif text-[#29241e]" style={{fontSize:size,lineHeight:1.65}}>{page.body}</div>
        <footer className="flex items-center justify-between px-5 py-4">
          <button type="button" disabled={!index} className="disabled:opacity-40" onClick={()=>turn(index-1)}>Previous</button>
          <span aria-live="polite">{index+1} / {pages.length}</span>
          <button type="button" onClick={()=>index+1===pages.length?dialog.current?.close():turn(index+1)}>{index+1===pages.length?'Done':'Next'}</button>
        </footer>
      </div>
    </dialog>
  </>;
}
