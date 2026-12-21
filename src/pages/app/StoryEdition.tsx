import { useMemo, useRef, useState } from 'react';
import { scene, storyPages } from './storyPages';

export function StoryEdition({ slug, paragraphs, title, size }: {slug:string; paragraphs:string[]; title:string; size:number}) {
  const pages = useMemo(() => storyPages(paragraphs), [paragraphs]);
  const [index, turn] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const s = scene(slug, pages[index] || '');
  if (!s || !pages[index]) return null;
  return <>
    <button type="button" className="mt-4 rounded-full px-4 py-2 text-sm" style={{background:s.sky,color:s.light}} onClick={()=>dialog.current?.showModal()}>Animated pages</button>
    <dialog ref={dialog} aria-label={title} className="m-auto w-[min(94vw,640px)] rounded-xl p-0 backdrop:bg-black/70" style={{background:s.sky,color:s.light}}>
      <div className="flex h-[88dvh] flex-col">
        <header className="flex items-center justify-between gap-4 px-5 py-3"><strong className="truncate">{title}</strong><button type="button" onClick={()=>dialog.current?.close()}>Close</button></header>
        <style>{'@media(prefers-reduced-motion:no-preference){dialog[open] [data-story-art]{animation:storyArrival 3s ease-out both}}@keyframes storyArrival{from{transform:var(--arrival);opacity:.2}to{transform:none;opacity:1}}'}</style>
        <svg key={index} aria-hidden="true" viewBox="0 0 360 130" className="max-h-[24dvh] w-full shrink-0">
          <circle cx={s.left} cy="57" r="44" fill={s.land}/>
          <path d={s.horizon} fill={s.land}/>
          <g stroke={s.light} fill="none" strokeWidth="1.7" strokeLinejoin="round">
            <path transform={'translate('+s.left+' 57)'} d={s.emblem}/>
            <g transform={'translate('+s.x+' 60)'}><path data-story-art="" d={s.subject} style={{'--arrival':'translate('+s.dx+'px,'+s.dy+'px) rotate('+s.angle+'deg)'} as import('react').CSSProperties}/></g>
          </g>
        </svg>
        <div key={'page'+index} tabIndex={0} className="flex-1 overflow-y-auto whitespace-pre-wrap break-words bg-[#faf5e8] px-6 py-5 font-serif text-[#29241e]" style={{fontSize:size,lineHeight:1.65}}>{pages[index]}</div>
        <footer className="flex items-center justify-between px-5 py-4">
          <button type="button" disabled={!index} className="disabled:opacity-40" onClick={()=>turn(index-1)}>Previous</button>
          <span aria-live="polite">{index+1} / {pages.length}</span>
          <button type="button" onClick={()=>index+1===pages.length?dialog.current?.close():turn(index+1)}>{index+1===pages.length?'Done':'Next'}</button>
        </footer>
      </div>
    </dialog>
  </>;
}
