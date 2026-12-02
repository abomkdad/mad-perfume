# Builds assets/mad-tr-images.json: product images from the Turkish MAD site (madparfum.com)
import json, re, urllib.request, sys, os
BASE = 'https://www.madparfum.com'
def get(u):
    r = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'})
    return json.load(urllib.request.urlopen(r, timeout=40))
out, page, pages = [], 1, 1
while page <= pages:
    d = get(BASE + '/api/client/list/?page=%d' % page)
    pages = d['pagination']['num_pages']
    for p in d['products']:
        imgs = [i['image'] for i in (p.get('productimage_set') or []) if i.get('image')]
        if not imgs: continue
        out.append({'n': p.get('name', ''), 's': p.get('sku', ''), 'u': BASE + (p.get('absolute_url') or ''), 'i': imgs[:4]})
    page += 1
seen, res = set(), []
for x in out:
    if x['s'] in seen: continue
    seen.add(x['s']); res.append(x)
dst = os.path.join(os.path.dirname(__file__), '..', 'assets', 'mad-tr-images.json')
json.dump(res, open(dst, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(res), 'products')
