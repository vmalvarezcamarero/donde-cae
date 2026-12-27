# Hace promo/lexico-es.txt con las palabras de guiones-es.json (pronunciación de espeak, castellano).
#   pip install espeakng-loader phonemizer-fork && python3 promo/lexico-es.py
import json,re,os,espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from phonemizer import phonemize
A=os.path.dirname(os.path.abspath(__file__)); ok={l.rstrip('\n').rsplit(' ',1)[0] for l in open(A+'/.cache/kokoro-multi-lang-v1_0/tokens.txt',encoding='utf8')}
FIJAS={'a':'a','la':'la','el':'el','de':'de','en':'en','me':'me','y':'i','o':'o','grável':'ɡɾˈaβel','punto':'pˈunto','app':'ˈap','letraa':'ˈaː','letrab':'bˈeː','letrac':'θˈeː'}
W=sorted({w.lower() for v in json.load(open(A+'/guiones-es.json')).values() for f in v['l'] for w in re.findall(r'[a-záéíóúüñA-ZÁÉÍÓÚÜÑ]+',f)}|set(FIJAS))
with open(A+'/lexico-es.txt','w',encoding='utf8') as fo:
    for w in W:
        p=(FIJAS.get(w) or phonemize(w,language='es',backend='espeak',strip=True,with_stress=True)).replace('tʃ','ʧ')
        assert all(c in ok for c in p),(w,p); fo.write(w+' '+' '.join(p)+'\n')
