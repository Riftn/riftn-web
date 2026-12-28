import { useEffect,useRef,useState } from 'react';
import { dropZeroCounts } from '@/lib/drop-zero-counts';
import { CharCount } from '@/components/ui/CharCount';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Dialog,DialogContent,DialogHeader,DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { getFollowList } from '@/lib/api/dehub/social';
import { inviteCommunityFollowers } from '@/lib/community-invites';
import { INVITE_NOTE_MAX, type InviteOutcome } from '@/lib/community-invites-core';
import { dehubLinkFor } from '@/lib/dehub-links';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

export function InviteFollowers({open,onOpenChange,communityId,slug,wallet}:{open:boolean;onOpenChange:(open:boolean)=>void;communityId:string;slug:string;wallet:string}) {
  const {t}=useTranslation();
  const [page,setPage]=useState(1);
  const [selected,setSelected]=useState<string[]>([]);
  const [results,setResults]=useState<Record<string,InviteOutcome>>({});
  const [note,setNote]=useState('');
  useEffect(()=>{setNote('');},[communityId]);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const active=useRef(false);
  const running=useRef(false);
  const generation=useRef(0);
  useEffect(()=>{active.current=open;generation.current++;return()=>{active.current=false;generation.current++;};},[open,wallet,communityId]);
  useEffect(()=>{setSelected([]);setResults({});setFailed(false);},[page,wallet,communityId,open]);
  const followers=useQuery({queryKey:['community-invite-followers',wallet,page],enabled:open,
    queryFn:()=>getFollowList(wallet,'followers',{page,limit:50,sortBy:'createdAt',sortOrder:'asc'})});
  const rows=(followers.data?.items??[]).filter(row=>row.address&&row.address.toLowerCase()!==wallet.toLowerCase());
  const send=async()=>{
    if(running.current||!selected.length)return;
    running.current=true;setBusy(true);setFailed(false);
    const batch=generation.current;
    try { const outcome=await inviteCommunityFollowers(communityId,wallet,dehubLinkFor.community(slug),selected,()=>active.current&&generation.current===batch,note);
      if(generation.current===batch){setResults(outcome);setSelected(selected.filter(address=>outcome[address.toLowerCase()]==='failed'));}
    } catch {if(generation.current===batch)setFailed(true);} finally {running.current=false;setBusy(false);}
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-md text-white">
    <DialogHeader><DialogTitle>{t('communities.followerInvites.title')}</DialogTitle></DialogHeader>
    <p className="text-sm text-muted-foreground">{t('communities.followerInvites.detail')}</p>
    <div className="relative">
      <Textarea value={note} disabled={busy} rows={2} maxLength={INVITE_NOTE_MAX} aria-label={t('communities.followerInvites.note')} placeholder={t('communities.followerInvites.note')} onChange={event=>setNote(event.target.value.slice(0,INVITE_NOTE_MAX))} className="min-h-[64px] resize-none rounded-xl border-white/10 bg-white/5 pb-5 text-sm text-white placeholder:text-zinc-500"/>
      <CharCount length={note.length} max={INVITE_NOTE_MAX} className="pointer-events-none absolute bottom-1.5 right-2.5 text-[11px] text-zinc-500" />
    </div>
    {rows.length>0&&<div className="flex gap-2"><Button variant="outline" disabled={busy||followers.isFetching} onClick={()=>setSelected(rows.map(row=>row.address!.toLowerCase()))}>{t('communities.followerInvites.selectAll')}</Button>{selected.length>0&&<Button variant="ghost" disabled={busy} onClick={()=>setSelected([])}>{t('communities.followerInvites.clear')}</Button>}</div>}
    <div className="max-h-72 overflow-y-auto space-y-1">
      {followers.isLoading?<PageRowsLoading rows={4} round oneLine noTail picture="h-8 w-8" label={t('common.loading')} className="p-2" />:followers.isLoadingError?<Button onClick={()=>followers.refetch()}>{t('common.retry')}</Button>:rows.length===0?<p className="text-sm text-muted-foreground">{t(page===1?'follow.noFollowersYet':'communities.followerInvites.empty')}</p>:rows.map(row=>{
        const address=row.address!.toLowerCase();
        return <label key={address} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/30"><input type="checkbox" checked={selected.includes(address)} disabled={busy} onChange={event=>setSelected(value=>event.target.checked?[...value,address]:value.filter(item=>item!==address))}/><span className="truncate">{row.displayName||row.username||address}</span></label>;
      })}
    </div>
    {!!Object.keys(results).length&&<p role="status" className="text-sm">{dropZeroCounts(t('communities.followerInvites.summary',Object.fromEntries(['sent','skipped','review','failed'].map(status=>[status,Object.values(results).filter(value=>value===status).length]))))}</p>}
    {failed&&<p role="alert">{t('communities.followerInvites.error')}</p>}
    {(page>1||!!followers.data?.pagination?.hasMore)&&<div className="flex gap-2"><Button variant="ghost" disabled={busy||page===1} onClick={()=>setPage(value=>value-1)}>{t('communities.followerInvites.previous')}</Button><Button variant="ghost" disabled={busy||followers.isFetching||!followers.data?.pagination?.hasMore} onClick={()=>setPage(value=>value+1)}>{t('communities.followerInvites.next')}</Button></div>}
    <Button disabled={busy||!selected.length||followers.isFetching} onClick={send}>{busy?t('communities.followerInvites.sending'):selected.length?t('communities.followerInvites.send',{count:selected.length}):t('communities.followerInvites.title')}</Button>
  </DialogContent></Dialog>;
}
