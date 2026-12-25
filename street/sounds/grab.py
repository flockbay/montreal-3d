"""RAW=folder python3 grab.py id ... : previews of Freesound sounds into $RAW (first 4 MB), with title, author and licence of its page in $RAW/<id>.json"""
import re,sys,html,json,subprocess,os
from concurrent.futures import ThreadPoolExecutor
raw=os.environ["RAW"]
def one(i):
    if os.path.exists(f"{raw}/{i}.json"): return
    t=subprocess.run(["curl","-sL","-m","40","-A","Mozilla/5.0",f"https://freesound.org/s/{i}/"],capture_output=True,text=True).stdout
    lic=re.findall(r'href="(https?://creativecommons\.org/[^"]+)"',t)
    g=lambda k:html.unescape((re.search('data-'+k+'="([^"]*)"',t) or [0,""])[1])
    ogg=g("ogg").replace("-lq.","-hq."); user=g("username")
    if not ogg: return print(i,"NO PAGE",flush=True)
    d=re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',(re.search(r'id="soundDescriptionSection">(.*?)</div>',t,re.S) or [0,""])[1]))).strip()
    if not os.path.exists(f"{raw}/{i}.ogg"): subprocess.run(["curl","-s","-m","100","-r","0-4000000","-o",f"{raw}/{i}.ogg",ogg])
    json.dump(dict(title=g("title"),by=user,licence=sorted(set(lic)),page=f"https://freesound.org/people/{user}/sounds/{i}/",seconds=g("duration"),about=d[:400]),open(f"{raw}/{i}.json","w"),ensure_ascii=False)
    print(i,g("title")[:50],[l.split("org/")[1] for l in lic[:2]],os.path.getsize(f"{raw}/{i}.ogg")//1000,"kB |",d[:200],flush=True)
with ThreadPoolExecutor(5) as p: list(p.map(one,sys.argv[1:]))
