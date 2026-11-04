import sys, re, requests
from bs4 import BeautifulSoup
UA={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36'}
LIM=int(__import__('os').environ.get('LIM','4500'))
def clean(node):
    for s in node(['script','style','nav','footer','header','svg','aside','form']): s.decompose()
    txt=node.get_text('\n')
    lines=[l.strip() for l in txt.split('\n')]
    out=[]
    for l in lines:
        if not l: continue
        if len(l)<3 and not re.search(r'\d',l): continue
        out.append(l)
    t='\n'.join(out)
    t=re.sub(r'\n{2,}','\n',t)
    return t
for u in sys.argv[1:]:
    try:
        r=requests.get(u,headers=UA,timeout=30)
    except Exception as e:
        print(f"\n===== {u} [ERR] {e}"); continue
    print(f"\n===== {u} [{r.status_code}] =====")
    if r.status_code!=200:
        print(r.text[:200]); continue
    soup=BeautifulSoup(r.text,'html.parser')
    main=soup.find('main') or soup.find('article') or soup.body or soup
    print(clean(main)[:LIM])
