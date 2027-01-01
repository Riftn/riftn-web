import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Minus, Plus, Zap, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { TokenAmount } from '@/components/app/DhbAmount';
import { useAuth } from '@/contexts/AuthContext';
import { remaining, usePurchase, price, useBoosters } from './useGroupBoost';
import translations from './boost-translations.json';

export function GroupBoost({ id, name, locked = false }: { id: string; name: string; locked?: boolean }) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').replace('_','-');
  const { walletAddress } = useAuth();
  const navigate = useNavigate();
  const [open,setOpen] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const members = useBoosters(id,walletAddress || '',open && expanded);
  const {term, balance, busy, months, choose, pay, total, short, next, account} = usePurchase(id,walletAddress || '');
  const title = t('boost.title',{defaultValue:'Boost group'});
  const retry = t('boost.retry',{defaultValue:'Retry'});
  const row = 'flex min-h-14 items-center justify-between gap-2 text-sm';
  if (!walletAddress) return null;
  if (term.isError) return <button className={row+' w-full'} onClick={()=>void term.refetch()}>{title}<span>{retry}</span></button>;
  if (!term.data) return <div className="h-16 py-5"><div className="h-5 w-3/4 rounded bg-white/10"/></div>;
  const form = <div className="px-4 pb-4 text-white">
    <div className={row+' font-bold text-lg'}>{locked ? title : <DrawerTitle>{title}</DrawerTitle>}
      {Number.isFinite(balance) && <span className="text-sm font-normal text-zinc-400"><TokenAmount amount={Math.floor(balance).toLocaleString()}/></span>}
    </div>
    <div className={row}><span className="truncate">{name}</span><TokenAmount amount={price.toLocaleString()}/></div>
    <div className={row}><span>{t('boost.months',{defaultValue:'Months'})}</span>
      <div className="flex items-center">
        <button className="grid size-11 place-items-center" disabled={months<=1 || busy} aria-label={t('boost.less',{defaultValue:'One less month'})} onClick={()=>choose(months-1)}><Minus size={18}/></button>
        <input aria-label={t('boost.months',{defaultValue:'Months'})} inputMode="numeric" className="w-14 bg-transparent text-center text-base" disabled={busy} value={months || ''} onChange={e=>choose(Number(e.target.value.replace(/\D/g,'')))}/>
        <button className="grid size-11 place-items-center" disabled={busy} aria-label={t('boost.more',{defaultValue:'One more month'})} onClick={()=>choose(months+1)}><Plus size={18}/></button>
      </div>
    </div>
    <div className="mb-3 grid grid-cols-4 gap-2">{[1,3,6,12].map(n=><button key={n} disabled={busy} aria-pressed={months===n} onClick={()=>choose(n)} className={'min-h-11 rounded-[10px] text-sm font-semibold '+(months===n?'bg-white text-black':'bg-white/10')}>{n}</button>)}</div>
    {term.active && <div className={row+' border-t border-white/10'}>{t('boost.current',{defaultValue:'Current expiry'})}<span>{new Date(term.end).toLocaleDateString(locale)}</span></div>}
    <div className={row+' border-t border-white/10'}>{t('boost.expiry',{defaultValue:'New expiry'})}<span>{months ? next.toLocaleDateString(locale) : '—'}</span></div>
    {short && <div className={row}>{t('boost.total',{defaultValue:'Total'})}<TokenAmount amount={total.toLocaleString()}/></div>}
    <KitButton className="w-full" variant="primary" disabled={busy || !months || (!Number.isFinite(balance) && !account.isError)} onClick={async()=>{
      if(account.isError){void account.refetch();return;}
      if(short){setOpen(false);navigate('/app/wallet');return;}
      if(await pay())setOpen(false);
      else toast.error(t('boost.check',{defaultValue:'Check your balance and try again'}));
    }}>{account.isError ? retry : short ? t('jackpotPage.getTokens',{defaultValue:'Get tokens'}) : <>{t('boost.pay',{defaultValue:'Boost for'})} <TokenAmount amount={total.toLocaleString()}/></>}</KitButton>
    <button className={row+' mt-2 w-full'} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {t('boost.members', { defaultValue: translations.en.members })}<ChevronRight size={16} className={expanded?'rotate-90':''}/>
    </button>
    {expanded && (members.isError ? <button className={row+' w-full'} onClick={()=>void members.refetch()}>{retry}</button>
      : !members.data ? <div className="h-12 py-3"><div className="h-5 w-3/4 rounded bg-white/10"/></div>
      : members.data.boosters.length ? members.data.boosters.map(({name,months},i)=>
        <div key={i} className={row+' border-t border-white/10'}><span className="truncate">{name}</span>
          <span className="shrink-0 text-zinc-400">{t('boost.month', {
            count: months,
            defaultValue: months === 1 ? translations.en.month_one : translations.en.month_other,
          })}</span></div>)
      : <div className={row+' text-zinc-400'}>{t('boost.empty', { defaultValue: translations.en.empty })}</div>)}
  </div>;
  if (locked && open) return form;
  return <>
    <button className="block min-h-16 w-full py-3 text-white" onClick={()=>setOpen(true)}>
      <span className="flex items-center gap-3 text-sm">{locked ? <Lock size={18}/> : <Zap size={18}/>}
        <span className="mr-auto font-semibold">{locked ? t('boost.bot',{defaultValue:'Buy Bot'}) : term.active ? t('boost.active',{defaultValue:'Boosted'}) : title}</span>
        {term.active ? t('boost.left',{defaultValue:'{{time}} left',time:remaining(term.now,term.end)}) : <TokenAmount amount={price.toLocaleString()}/>}<ChevronRight size={16}/>
      </span>
      {term.active && <span className="mt-3 block h-1 overflow-hidden rounded bg-white/15"><span className="block h-full bg-white" style={{width:term.fraction*100+'%'}}/></span>}
    </button>
    {open && <Drawer open onOpenChange={v=>{if(!busy)setOpen(v)}}><DrawerContent column glass className="max-h-[88dvh] overflow-y-auto">{form}</DrawerContent></Drawer>}
  </>;
}
