import { useEffect, useMemo, useRef, useState } from 'react';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { pencilPages, usePencilFrames, type PencilPage } from './pencilPages';

function Plate({page}:{page:PencilPage}) {
  const [still,setStill]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const query=window.matchMedia('(prefers-reduced-motion: reduce)');
    const change=()=>setStill(query.matches);
    query.addEventListener('change',change);
    return ()=>query.removeEventListener('change',change);
  },[]);
  const motion=usePencilFrames(page,still);
  if(motion.failed) return <p role="status">{page.alt}</p>;
  const cell=motion.frame%9;
  return <figure className="relative mx-auto w-full max-w-[512px]">
    <div role="img" aria-label={page.alt} className="relative overflow-hidden" style={{aspectRatio:'504 / 332'}}>
      {page.files.map((file,i)=><img key={file} alt="" draggable={false}
        src={DEHUB_API_BASE+'/api/books/plates/longbourn-v1/'+file+'.webp'}
        onLoad={()=>motion.onLoad(file)} onError={motion.onError}
        style={{position:'absolute',maxWidth:'none',width:'304.7619%',height:'308.4337%',
          left:-(4+cell%3*512)*100/504+'%',top:-(5+Math.floor(cell/3)*1024/3)*100/332+'%',
          visibility:i===Math.floor(motion.frame/9)?'visible':'hidden'}}/>)}
    </div>
    <button type="button" className="absolute bottom-2 right-2 rounded-full bg-black/80 px-4 py-2 text-sm text-white" disabled={!motion.loaded} onClick={motion.toggle}>
      {!motion.loaded?'Loading…':motion.ended?'Replay':motion.playing?'Pause':'Play'}
    </button>
  </figure>;
}

export function PencilReader({paragraphs,size,title}:{paragraphs:string[];size:number;title:string}) {
  const pages=useMemo(()=>pencilPages(paragraphs),[paragraphs]);
  const [index,turn]=useState(0);
  const [open,show]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const page=pages[index];
  if(!page)return null;
  return <>
    <button type="button" className="mt-4 rounded-full border border-current px-4 py-2 text-sm" onClick={()=>{dialog.current?.showModal();show(true);}}>Read with pencil illustrations</button>
    <dialog aria-label={title} ref={dialog} onClose={()=>show(false)} className="m-auto w-[min(94vw,600px)] rounded-xl bg-[#faf5e8] p-0 text-[#352921] backdrop:bg-black/70">
      <div className="flex max-h-[90dvh] flex-col">
        <header className="flex items-center justify-between gap-4 px-5 py-3"><strong>{title}</strong><button type="button" onClick={()=>dialog.current?.close()}>Close</button></header>
        {open && <div key={index} tabIndex={0} className="overflow-y-auto overscroll-contain">
          <Plate page={page}/>
          <p className="whitespace-pre-wrap px-6 py-5 font-serif" style={{fontSize:size,lineHeight:1.65}}>{page.body}</p>
        </div>}
        <footer className="flex items-center justify-between border-t border-black/10 px-5 py-4">
          <button type="button" disabled={!index} className="disabled:opacity-40" onClick={()=>turn(index-1)}>Previous</button>
          <span aria-live="polite">{index+1} / {pages.length}</span>
          <button type="button" onClick={()=>index+1===pages.length?dialog.current?.close():turn(index+1)}>{index+1===pages.length?'Done':'Next'}</button>
        </footer>
      </div>
    </dialog>
  </>;
}
