# Builds src/playtest/swaps.ts from scripts/swaps.txt: "Card name @ from-to => what to read instead".
# The check is of the card's own text, read from a file of cards (one JSON object per line) given as arguments.
import json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parent.parent
faces={}
for f in sys.argv[1:]:
    for l in open(f):
        if l.strip():
            c=json.loads(l); faces[c['name']]=c['text']
            for x in c.get('faces') or []: faces.setdefault(x['name'],x['text'])
def check(s):
    n=7; b=s.encode('utf-16-le')
    for i in range(0,len(b),2): n=(n*31+b[i]+256*b[i+1])&0xffffffff
    return n-(1<<32) if n>>31 else n
out={}
for l in (root/'scripts/swaps.txt').read_text().split('\n'):
    if not l.strip() or l.startswith('#'): continue
    m=re.match(r'(.+?) @ (\d+)(?:-(\d+))? =>(.*)$',l)
    if not m: print('BAD',l); continue
    n,a,b,to=m[1],int(m[2]),int(m[3] or m[2]),m[4].strip()
    if n not in faces: print('NO CARD',n); continue
    said='\n'.join(faces[n].split('\n')[a-1:b])
    if not said: print('NO LINE',n,a); continue
    out.setdefault(n,[]).append([a,b,check(said),to.replace('\\n','\n')])
rows='\n'.join(f"  {json.dumps(k,ensure_ascii=False)}: {json.dumps(sorted(v),ensure_ascii=False)}," for k,v in out.items())
p=root/'src/playtest/swaps.ts'; s=p.read_text(); i=s.index('= {\n',s.index('VERSED'))+4; j=s.index('\n};',i-2) if s[i:i+2]!='};' else i-1
p.write_text(s[:i]+rows+s[j:]); print(len(out),'cards')
