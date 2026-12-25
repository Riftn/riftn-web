import subprocess as sp,pathlib,json,collections,hashlib,datetime,os
base=pathlib.Path(os.environ.get('RIFTN_GIT_DATA',pathlib.Path(__file__).resolve().parent))
repos={};authors={};seen=set()
for repo in ('web','mobile','tv','xbox'):
 git=['git','-C',str(base/('riftn-'+repo+'.git'))]
 def run(*args):return sp.check_output(git+list(args))
 paths=['src','public','packages','index.html','package.json','package-lock.json','vite.config.ts','tsconfig*.json','tailwind.config.ts','postcss.config.js','eslint.config.js'] if repo=='web' else []
 log=run('log','--full-history','--format=%H%x09%aI%x09%aN%x09%aE','main','--',*paths).decode().splitlines()
 days=collections.Counter();counts=collections.Counter();lines=[]
 for row in log:
  sha,at,name,email=row.split('\t')
  if sha in seen:continue
  seen.add(sha)
  date=datetime.datetime.fromisoformat(at).astimezone(datetime.timezone.utc).date().isoformat()
  alias={'maldoteth':'mal.eth','Alhaji sama':'Alhaji'}.get(name,name)
  slug={'mal.eth':'mal','Alhaji':'alhaji','Dehub Entertainment':'dehub','malik ja':'malik','dependabot[bot]':'dependabot','github-actions[bot]':'actions'}[alias]
  author=authors.setdefault(slug,dict(name=alias,id=slug,bot=alias.endswith('[bot]'),days=collections.Counter(),repos=collections.Counter()))
  author['days'][date]+=1;author['repos'][repo]+=1
  days[date]+=1;counts[slug]+=1
  lines.append([date,slug,sha[:12]])
 for a in authors.values():a['total']=sum(a['days'].values())
 assert sum(counts.values())==sum(days.values())==len(lines)
 print(repo,len(lines),min(days),max(days),dict(counts),flush=True)
 public=['git','-C',str(base/('public-'+repo+'.git'))]
 files=sp.check_output(public+['ls-tree','-rl','main']).decode('utf8','replace').splitlines()
 sizes=collections.Counter()
 for line in files:
  data,file=line.split('\t',1)
  lang={'ts':'TypeScript','tsx':'TypeScript','jsx':'JavaScript','js':'JavaScript','mjs':'JavaScript','css':'CSS','html':'HTML','kt':'Kotlin','swift':'Swift','java':'Java','cpp':'C++','md':'Markdown'}.get(file.split('.')[-1])
  if lang:sizes[lang]+=int(data.split()[-1])
 repos[repo]=dict(days=days,counts=counts,total=len(lines),files=len(files),languages=dict(sizes.most_common()),latest=max(days),head=sp.check_output(public+['rev-parse','main']).decode().strip())
 (base/(repo+'-history.json')).write_text(json.dumps(sorted(lines,reverse=True),separators=(',',':')))
assert sum(a['total'] for a in authors.values())==len(seen)
data=dict(asOf=datetime.datetime.now(datetime.timezone.utc).date().isoformat(),repos=repos,authors=sorted(authors.values(),key=lambda a:-a['total']),commits=len(seen))
print(len(seen))
(base/'history.json').write_text(json.dumps(data,separators=(',',':')))
(base/'riftn.svg').write_bytes(sp.check_output(['git','-C',str(base/'riftn-web.git'),'show','main:public/brand/riftn-icon-white.svg']))
