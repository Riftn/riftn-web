import json,urllib.request as u,urllib.parse as url,os,re,hashlib,collections,datetime,pathlib,subprocess,base64
base=pathlib.Path(os.environ.get('RIFTN_GIT_DATA',pathlib.Path(__file__).resolve().parent))
def request(uri,data=None,headers={}):
 req=u.Request(uri,None if data is None else json.dumps(data).encode(),{'Content-Type':'application/json','User-Agent':'Riftn Build',**headers})
 with u.urlopen(req,timeout=30) as f:return json.load(f)
def rows(path,select,body=None):
 result=[]
 while True:
  params=dict(order='id.asc',limit=1000,select=select)
  if result:params['id']='gt.'+result[-1]['id']
  page=request('https://aigxuutjaqsywioxjefr.supabase.co/rest/v1/'+path+'?'+url.urlencode(params),body,{'apikey':key})
  result.extend(page)
  if len(page)<1000:return result
def day(date):return datetime.datetime.fromisoformat(date.replace('Z','+00:00')).astimezone(datetime.timezone.utc).date().isoformat()
def build():
 req=rows('rpc/builder_request_activity','id,author_wallet_address,created_at,status,shipped_at,vote_count',{'p_since':None})
 comments=rows('feature_request_comments','id,feature_request_id,wallet_address,created_at')
 assistant='0xea0fe14398b96f3ae97f222a6cf0f933c1ccf61c'
 team={assistant,'0xec4e2c7417f781b35d830671f013b3b91f29ba64','0x9324840523a5d17dd12a2f11a9472e5a199c1937','0x18b2a58c33ba8fc924c1e6baaba8b22ad788727b','maldoteth',''}
 people={}
 def person(w):
  return people.setdefault(w,dict(id=hashlib.sha256(w.encode()).hexdigest()[:16],days=collections.Counter(),requests=0,comments=0,replies=0,votes=0,shipped=0,ships=collections.Counter()))
 authors={}
 for r in req:
  w=(r['author_wallet_address'] or '').lower()
  authors[r['id']]=w
  if w in team:continue
  p=person(w);p['requests']+=1;p['days'][day(r['created_at'])]+=1
  p['votes']+=max(0,r['vote_count'] or 0)
  if r['status'] in ('completed','shipped'):
   p['shipped']+=1
   if r.get('shipped_at'):p['ships'][day(r['shipped_at'])]+=1
 turns={};awarded=collections.Counter()
 for c in sorted(comments,key=lambda c:c['created_at']):
  w=(c['wallet_address'] or '').lower();rid=c['feature_request_id'];a=authors.get(rid);at=c['created_at']
  if not a:continue
  if w==assistant and at>='2026-12-13T09:00:00':turns[rid]=at
  if w in team:continue
  p=person(w)
  if a==w:
   p['replies']+=1
   if rid in turns and at>turns[rid] and awarded[rid]<2:
    awarded[rid]+=1;turns.pop(rid);p['credited']=p.get('credited',0)+1
  else:p['comments']+=1
  p['days'][day(at)]+=1
 profiles={}
 wallets=list(people)
 for i in range(0,len(wallets),100):
  res=request('https://api.dehub.io/api/account_info/batch',dict(addresses=wallets[i:i+100]))
  for row in res['result']:profiles[row['address'].lower()]=row
 for w,p in people.items():
  row=profiles.get(w,{})
  username=row.get('username')
  p['name']=username or 'Builder '+p['id'][:6]
  if username:p['profile']='https://riftn.com/'+url.quote(username,safe='')
  avatar=row.get('avatarImageUrl') or ''
  if avatar.startswith('statics/'):avatar=avatar[8:]
  if avatar.startswith('avatars/'):avatar='https://dehubcdn.ams3.cdn.digitaloceanspaces.com/'+avatar
  if avatar.startswith('https://dehubcdn.ams3.cdn.digitaloceanspaces.com/'):p['avatar']=avatar
  p['points']=10*p['shipped']+p['votes']+min(40,2*p['comments']+5*p.get('credited',0))
  p['total']=sum(p['days'].values())
  assert p['total']==p['requests']+p['comments']+p['replies']
 print(len(req),len(comments),len(people),len(profiles),sum('avatar' in p for p in people.values()),sum('profile' in p for p in people.values()))
 return sorted(people.values(),key=lambda p:(-p['total'],-p['points'],p['name']))
if __name__=='__main__':
 src=subprocess.check_output(['git','-C',str(base/'riftn-web.git'),'show','main:src/integrations/supabase/client.ts']).decode()
 key=re.search(r'eyJ[\w.\-]+',src)[0]
 assert json.loads(base64.urlsafe_b64decode(key.split('.')[1]+'==='))['role']=='anon'
 (base/'builders.json').write_text(json.dumps(build(),separators=(',',':')),encoding='utf8')
