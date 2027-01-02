import json,re,glob
exec(open('pool.py').read().split('sheet(pool(')[0])
P=glob.glob('53097949687/prep/*/run')[0]
a=json.load(open(P+'/topic-bank.json'))
rx=re.compile(r'gas ris|casing|gauge|control room|drilling floor|static kill|valves|lines on the sea floor|blowout|preventer|cement|mud|kick|pressure|well(head| design| schematic)|night|flare|fire',re.I)
items=[];seen=set()
for e in a:
    t=e['title'] or ''
    k=re.sub(r'\W|\d','',t.lower())
    if rx.search(t) and k not in seen: seen.add(k);items.append({'u':e['url'],'t':t,'new':0})
print(len(items))
sheet(items[:84],'pdw')
