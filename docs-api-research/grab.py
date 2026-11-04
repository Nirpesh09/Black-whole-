import sys, re, os, requests, hashlib
from bs4 import BeautifulSoup
from urllib.parse import urlparse
UA={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36'}
OUT='/app/conversations/6ac7c12c4ce18c3267d885e5/research/pages'
os.makedirs(OUT,exist_ok=True)
def clean(node):
    for s in node(['script','style','nav','footer','header','svg','aside','form','noscript']): s.decompose()
    txt=node.get_text('\n')
    out=[l.strip() for l in txt.split('\n')]
    out=[l for l in out if l and (len(l)>3 or re.search(r'\d',l))]
    return re.sub(r'\n{2,}','\n','\n'.join(out))
for u in sys.argv[1:]:
    try:
        r=requests.get(u,headers=UA,timeout=30)
    except Exception as e:
        print(f"ERR {u} {e}"); continue
    name=re.sub(r'[^a-zA-Z0-9]+','_',urlparse(u).netloc+urlparse(u).path)[:80]
    soup=BeautifulSoup(r.text,'html.parser')
    main=soup.find('main') or soup.find('article') or soup.body or soup
    t=clean(main)
    p=os.path.join(OUT,name+'.txt')
    open(p,'w').write(f"URL: {u}\nSTATUS: {r.status_code}\n\n"+t)
    print(f"{r.status_code} {len(t):6d} {p}")
