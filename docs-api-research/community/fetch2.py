import sys, re, json, requests, hashlib
from bs4 import BeautifulSoup
H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36",
   "Accept-Language":"en-US,en;q=0.9"}
def get(url):
    try:
        r=requests.get(url,headers=H,timeout=25,allow_redirects=True)
    except Exception as e:
        return url,"ERR "+str(e)[:120],"",[]
    soup=BeautifulSoup(r.text,"html.parser")
    for t in soup(["script","style","noscript","svg"]): t.decompose()
    txt=re.sub(r"[ \t]+"," ",soup.get_text("\n"))
    lines=[l.strip() for l in txt.split("\n") if l.strip()]
    fn="pages/"+re.sub(r"[^a-zA-Z0-9]+","_",url)[:90]+".txt"
    open(fn,"w").write("\n".join(lines))
    return url, f"HTTP {r.status_code} {len(lines)}L final={r.url}", fn, lines
if __name__=="__main__":
    urls=json.load(open(sys.argv[1]))
    pat=re.compile(sys.argv[3] if len(sys.argv)>3 else r"(credit card|payment method|payment details|free tier|free credit|free plan|trial|billing|no card|without a card|phone number|verify)",re.I)
    for name,u in urls:
        url,st,fn,lines=get(u)
        print("="*90); print(f"{name} | {st} | {url}")
        for l in lines:
            if pat.search(l): print("   -",l[:280])
