"""Rebuilds public/plans, public/guides and cover pictures from the project folder.
Usage: python3 tools/content.py /mnt/project-files"""
import json, re, shutil, subprocess, sys, pathlib
SRC=pathlib.Path(sys.argv[1]); OUT=pathlib.Path(__file__).resolve().parent.parent/'public'
H=SRC/'uploads/hearth'
idx={}
for g,G in (('mpc','MPC'),('bipc','BiPC'),('cec','CEC')):
    for n,y,Y in ((1,'first','First'),(2,'second','Second')):
        d=SRC/f'{g}-{y}-year'
        html=(d/f'{G} {Y} Year 60-Day Tracker.html').read_text()
        data=json.loads(re.search(r'<script type="application/json" id="D">(.*?)</script>',html,re.S)[1])
        N=dict(re.findall(r"(\w):'([^']*)'",re.search(r"N=\{([^}]*)\}",html)[1]))
        P={k:[a,b] for k,a,b in re.findall(r"(\d):\['([^']*)','([^']*)'\]",re.search(r"P=\{1:.*?\]\}",html)[0])}
        assert len(P)==4 and N
        tot=int(re.search(r'TOTAL=(\d+)',html)[1])
        assert tot==sum(q for s in data['subj'].values() for c in s['ch'].values() for q in c['q'].values()),(g,n)
        pid=g+str(n); plan={'id':pid,'title':f'{G} {Y} Year','total':tot,'names':N,'phases':P,**data}
        (OUT/f'plans/{pid}.json').write_text(json.dumps(plan,ensure_ascii=False,separators=(',',':')))
        idx[pid]={'title':plan['title'],'questions':tot,'tasks':sum(len(x['t']) for x in data['days']+data['exam']),'exam':next(x['d'] for x in data['exam'] if x['note'].startswith('EXAM'))}
        shutil.copy(d/f'{G} {Y} Year 60-Day Study Plan.pdf',OUT/f'guides/{pid}-60-day-plan.pdf')
(OUT/'plans/index.json').write_text(json.dumps(idx,indent=1))
GUIDES={'1-maths-1a':'4e142973','1-maths-1b':'351a3cdc','1-physics':'38869de2','1-chemistry':'5e88c32e','1-botany':'8d4da05f','1-zoology':'b501fe89',
 '1-commerce':'9e661c5c','1-accountancy':'374c42a0','1-economics':'a6d1983c','1-civics':'23e98307',
 '2-maths-2a':'04b86787','2-maths-2b':'25ce79f0','2-physics':'58d58559','2-chemistry':'2817d006','2-botany':'0278eef2','2-zoology':'67319295',
 '2-commerce':'cd791954','2-accountancy':'73711e70','2-economics':'9be09077','2-civics':'dd6ca59b'}
for k,p in GUIDES.items():
    f,=H.glob(p+'*'); shutil.copyfile(f,OUT/f'guides/year-{k}.pdf')
    subprocess.run(['pdftoppm','-jpeg','-jpegopt','quality=78','-f','1','-l','1','-singlefile','-scale-to-x','300','-scale-to-y','-1',str(f),str(OUT/f'img/year-{k}')],check=True)
print(json.dumps(idx))
