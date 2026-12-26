"""Update the public directory from verified public GitHub account activity.
Inputs live outside the checkout. Export only aggregated activity from other branches.
"""
import collections,datetime,hashlib,json,os,pathlib,subprocess
base=pathlib.Path(os.environ.get('RIFTN_GIT_DATA',pathlib.Path(__file__).resolve().parent))
out=base/'directory-update'
out.mkdir(exist_ok=True)
def read(name):return json.loads((base/name).read_text(encoding='utf8'))
def save(name,obj):(out/name).write_text(json.dumps(obj,sort_keys=False,separators=(',',':')),encoding='utf8')
def day(s):return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone(datetime.timezone.utc).date().isoformat()
identities=read('verified-identities.json')
account=116843671
verified={key for key,v in identities.items() if v[0]==account and v[1]=='maldoteth'}
assert verified
def logs(client,revision):
 repo=base/('riftn-'+client+'.git')
 args=['git','-C',str(repo),'log','--format=%H%x09%aI%x09%ae',*revision]
 for row in subprocess.check_output(args).decode().splitlines():
  sha,date,email=row.split('\t')
  if hashlib.sha256(email.lower().encode()).hexdigest() in verified:yield sha,day(date)
source=read('history.json')
mal=next(p for p in source['authors'] if p['id']=='mal')
mal.update(name='maldoteth',days=collections.Counter(),repos={},branches={},outside={},extraDays=collections.Counter(),otherDays=collections.Counter())
seen=set()
for client in source['repos']:
 commits=list(logs(client,['main']))
 byid={sha[:12]:(sha,date) for sha,date in commits}
 assert len(byid)==len(commits)
 history=read(client+'-history.json')
 credited=0
 for item in history:
  date,slug,short=item
  if slug in ('mal','dehub'):
   sha,original=byid[short]
   assert date==original and sha not in seen
   seen.add(sha);mal['days'][date]+=1;credited+=1;item[1]='mal'
  elif slug=='alhaji':item[1]='anonymous'
 counts=collections.Counter(line[1] for line in history)
 assert len(history)==source['repos'][client]['total']==sum(counts.values())
 source['repos'][client]['counts']=counts
 mal['repos'][client]=credited
 save(client+'-history.json',history)
 for sha,date in commits:
  if sha not in seen:
   seen.add(sha);mal['days'][date]+=1;mal['otherDays'][date]+=1
 branch=0
 for sha,date in logs(client,['--branches','--not','main']):
  if sha not in seen:
   seen.add(sha);branch+=1;mal['days'][date]+=1;mal['extraDays'][date]+=1
 mal['branches'][client]=branch
 print(client,credited,len(commits),branch)
external=read('history-extra-1.json')
assert not external['incomplete_results'] and len(external['items'])==external['total_count']
for c in external['items']:
 if not c['author'] or c['author']['id']!=account or c['repository']['private'] or c['sha'] in seen:continue
 date=day(c['commit']['author']['date'])
 seen.add(c['sha']);mal['days'][date]+=1
 repo=c['repository']['full_name']
 mal['outside'][repo]=mal['outside'].get(repo,0)+1
mal['total']=sum(mal['days'].values())
assert len(seen)==mal['total']==sum(mal['repos'].values())+sum(mal['branches'].values())+sum(mal['otherDays'].values())+sum(mal['outside'].values())
mal['eventTotals']=collections.Counter()
mal['eventDays']=collections.defaultdict(collections.Counter)
for e in read('public-events.json'):
 label={('PullRequestEvent','opened'):'PRs opened',('PullRequestEvent','merged'):'PRs merged',('IssueCommentEvent','created'):'Comments',('ReleaseEvent','published'):'Releases',('PushEvent','none'):'Pushes',('CreateEvent','none'):'Refs created',('DeleteEvent','none'):'Refs deleted',('PullRequestEvent','assigned'):'PR assignments',('PullRequestEvent','closed'):'PRs closed'}.get((e['event_type'],e['action']))
 if label:
  mal['eventTotals'][label]+=int(e['n'])
  mal['eventDays'][e['d']][label]+=int(e['n'])
print('author',mal['total'],min(mal['days']),max(mal['days']),len(mal['days']),'other',sum(mal['otherDays'].values()),'outside',mal['outside'])
source['authors']=[a for a in source['authors'] if a['id'] not in ('alhaji','dehub')]
save('history.json',source)
save('contributors.json',[a['name'] for a in source['authors'] if not a['bot']])
