# Monta los Shorts: python3 promo/render.py still 1,2  (hoja de capturas para revisar)
#                    python3 promo/render.py full 1,2   (vídeo final en promo/.cache/)
# Necesita promo/setup.sh hecho y la web en local: npx wrangler dev --port 8787
import sys,json,base64,io,subprocess,os,re
AQUI=os.path.dirname(os.path.abspath(__file__)); K=AQUI+'/.cache'; os.makedirs(K,exist_ok=True)
import numpy as np, soundfile as sf
from playwright.sync_api import sync_playwright
import sherpa_onnx
CHROME=next((c for c in ('/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser') if os.path.exists(c)),None)
D=K+'/kokoro-multi-lang-v1_0/'
ES=os.environ.get('IDIOMA')=='es'   # IDIOMA=es python3 promo/render.py full 1  ->  versión en español
LEX=AQUI+('/lexico-es.txt' if ES else '/lexico-gus.txt,'+D+'lexicon-us-en.txt,'+D+'lexicon-gb-en.txt')
TTS=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=D+'model.onnx',voices=D+'voices.bin',tokens=D+'tokens.txt',data_dir=D+'espeak-ng-data',lexicon=LEX,lang='es' if ES else 'en-us'),num_threads=2)))
# Voz de Gus: la 19 de Kokoro (29 en español). El tono baja conservando el timbre, sin eco, con las
# consonantes realzadas; el robot va en una capa aparte y ROBOT dice cuánto se oye. Así se entiende en un móvil con ruido.
SID,TONO,RITMO,ROBOT=[float(x) if '.' in x else int(x) for x in os.environ.get('VOZ','29,-1.5,1.08,.25' if ES else '19,-1.5,1.05,.25').split(',')]
def say(t,f):
    if ES: t=re.sub(r'\b([A-C])\b(?=\s*[.,?!]| o )',lambda m:'letra'+m.group(1).lower(),t).replace('gravle.app','grável punto app').replace('¿','').replace('¡','')
    else:
        t=re.sub(r'\b([A-D])\b(?=\s*[.,?!:])',lambda m:'letter'+m.group(1).lower(),t)   # A, B y C dichas como letras
        t=re.sub(r"\b[A-Z][a-z]*'[a-z]+",lambda m:m.group().lower(),t)   # el diccionario solo conoce las contracciones en minúscula
    a=TTS.generate(t,sid=SID,speed=RITMO); sf.write(f+'.wav',a.samples,a.sample_rate)
    af=f"rubberband=pitch={2**(TONO/12):.4f}:formant=preserved,highpass=f=95,equalizer=f=320:t=q:w=1:g=-3,equalizer=f=2800:t=q:w=1:g=4,treble=g=3:f=5500,acompressor=threshold=-20dB:ratio=3:attack=4:release=90:makeup=4dB,asplit[a][b];[b]aresample=48000,afftfilt=real='0':imag='hypot(re,im)':win_size=2048:overlap=0.75,highpass=f=200,lowpass=f=7000,volume={ROBOT}[r];[a]aresample=48000[q];[q][r]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.9"
    subprocess.run(['ffmpeg','-v','error','-y','-i',f+'.wav','-filter_complex',af,'-ar','48000','-ac','1',f],check=True)
# Las tipografías de la web, desde npm (Google Fonts no siempre es accesible)
F=K+'/fonts/node_modules/@fontsource'
FONTS={'bri':F+'-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2','fig':F+'-variable/figtree/files/figtree-latin-wght-normal.woff2','sst':F+'/saira-stencil-one/files/saira-stencil-one-latin-400-normal.woff2','m5':F+'/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','m6':F+'/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2'}
CSS=''.join('@font-face{font-family:"%s";font-weight:%s;src:url(http://localhost:8787/__f/%s)}'%x for x in (('Bricolage Grotesque','200 800','bri'),('Figtree','300 900','fig'),('IBM Plex Mono','500','m5'),('IBM Plex Mono','600','m6'),('Saira Stencil One','400','sst')))
def setup(ctx):
    def h(r):
        u=r.request.url
        if 'fonts.googleapis' in u: return r.fulfill(body=CSS,content_type='text/css')
        if '/__f/' in u: return r.fulfill(path=FONTS[u.split('/')[-1]],content_type='font/woff2',headers={'access-control-allow-origin':'*'})
        if '/api/hit' in u: return r.abort()
        return r.continue_() if 'localhost:8787' in u else r.abort()
    ctx.route('**/*',h)
V=json.load(open(K+'/guiones.json'))
if ES:
    T_ES=json.load(open(AQUI+'/guiones-es.json')); V=[{**v,**T_ES[str(v['n'])]} for v in V if str(v['n']) in T_ES]
# Rótulos que dibujan el montador y el propio juego, traducidos al vuelo
ROTULOS="""(()=>{const D={'DAYS SINCE GUS WAS RIGHT':'DÍAS SIN QUE GUS ACIERTE','GUS SAYS':'GUS DICE','YOUR TURN':'TE TOCA','FINISH':'META','START':'SALIDA'},tr=s=>{s=String(s);return D[s]||s.replace(/^(\\d+),(\\d{3})$/,'$1.$2').replace(/^landed (\\d+)$/,'cae en $1').replace(/^play video #(\\d+) · free$/,'reto #$1 · gratis')},P=CanvasRenderingContext2D.prototype;for(const k of ['fillText','strokeText','measureText']){const f=P[k];P[k]=function(s,...a){return f.call(this,tr(s),...a)}}})()"""
META=dict(n=1,W=400,H=600,FLOOR=556,R=10); FPS=30; SR=48000
only=[int(x) for x in sys.argv[2].split(',')]; stills=sys.argv[1]=='still'
INIT="""(()=>{const rn=performance.now.bind(performance);window.__vt=null;performance.now=()=>window.__vt==null?rn():window.__vt;})();"""
OFF="""(dur)=>{ // audio virtual: los efectos se programan en un OfflineAudioContext con nuestro reloj
 const mk=()=>{const o=new OfflineAudioContext(2,Math.ceil(48000*dur),48000);const P=new Proxy(o,{get(t,k){if(k==='currentTime')return (window.__vt||0)/1000;if(k==='state')return 'running';if(k==='resume')return ()=>{};const v=t[k];return typeof v==='function'?v.bind(t):v;}});return [o,P]};
 const [o,P]=mk();window.__off=o;window.AudioContext=function(){return P};}"""
REND="""async(dur)=>{const pack=(b)=>{const a=b.getChannelData(0),f=new Int16Array(a.length);for(let i=0;i<a.length;i++)f[i]=Math.max(-1,Math.min(1,a[i]))*32767;let s='';const u=new Uint8Array(f.buffer);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
 const fx=await window.__off.startRendering();const m=new OfflineAudioContext(1,Math.ceil(48000*dur),48000);const e=Juice.music.engine(m,m.destination);let n=0;for(let t=0.02;t<dur;t+=Juice.music.S16)e.step(n++,t);const mu=await m.startRendering();return [pack(fx),pack(mu)]}"""
def pcm(b): return np.frombuffer(base64.b64decode(b),dtype=np.int16).astype(np.float32)/32768
def voice(txt,f):
    say(txt,f); a,sr=sf.read(f); a=np.interp(np.arange(0,len(a),sr/SR),np.arange(len(a)),a).astype(np.float32)
    nz=np.where(np.abs(a)>.01)[0]; a=a[max(0,nz[0]-600):nz[-1]+1500]; return a/np.max(np.abs(a))*.9
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    for v in V:
        if v['n'] not in only: continue
        cx=b.new_context(viewport={'width':390,'height':844},service_workers='block'); setup(cx); cx.add_init_script(INIT+(ROTULOS if ES else '')); pg=cx.new_page()
        pg.on('pageerror',lambda e:print('ERR',str(e)[:200])); pg.on('console',lambda m:print('C',m.text[:200]) if m.type=='error' and 'ERR_FAILED' not in m.text else None)
        pg.goto('http://localhost:8787/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500)
        pg.evaluate("Promise.all(['800 60px \"Bricolage Grotesque\"','600 30px \"IBM Plex Mono\"','400 40px \"Saira Stencil One\"'].map(f=>document.fonts.load(f)))")
        pg.evaluate("document.getElementById('welcome').hidden=true"); pg.add_script_tag(path=AQUI+'/../public/gus.js'); pg.add_script_tag(path=AQUI+'/montador.js')
        corto=v.get('corto'); ma,mb=[pg.evaluate("s=>Short.measure(s)",v[k]) for k in ('aa' if corto else 'ab')]
        vo=[voice(t.replace('Gravle','Gravel dot app'),K+f'/tmp-vo{i}.wav') for i,t in enumerate(v['l'])]; D=[len(x)/SR for x in vo]
        if corto: D+=[0]*(5-len(D))
        step=.72; t0=.12; cd1=t0+D[0]+.1; pick=cd1+.12; rel1=max(cd1+3*step,pick+D[1]+.12); hit=rel1+(ma['hit'] or ma['end']); fail=rel1+ma['end']+.12
        l3=fail+.4; r2=l3+D[2]+.3; cd2=r2+.35+max(0,D[3]-1.3); rel2=max(cd2+3*step,r2+.15+D[3]+.1)
        fz=rel2+({'race':mb['end']*.34,'tower':.9,'magnet':mb['end']*.55}.get(v['key'],mb['slow']+.25)); l5=fz+.35; end=l5+D[4]+.75
        if corto:   # una ronda: gancho, apuesta de Gus, cuenta atrás, caída y corte justo antes de la respuesta
            NO=1e9; fz=rel1+({'race':ma['end']*.34,'tower':.9,'magnet':ma['end']*.4}.get(v['key'],ma['slow']+.25)); l5=fz+.3; end=l5+D[2]+.6; fail=r2=cd2=rel2=l3=NO
        T=dict(cd1=cd1,pick=pick,rel1=rel1,fail=fail,r2=r2,cd2=cd2,rel2=rel2,freeze=fz); ts=[t0,pick,l5] if corto else [t0,pick,l3,r2+.15,l5]
        lines=[dict(t=ts[i],d=D[i],x=v['l'][i].replace('on Gravle!','on gravle.app!')) for i in range(len(ts))]
        cues=[dict(t=c+i*step,s='tock',a=[1.2]) for c in((cd1,) if corto else (cd1,cd2)) for i in range(3)]+[dict(t=pick,s='pick'),dict(t=fz+.5,s='ding')]+([] if corto else [dict(t=fail,s='bad'),dict(t=fail+.02,s='stamp')])
        if not corto: rh=rel1+(ma['hit'] or ma['end']); apuesta={1:'bet',2:'simple',3:'trust',4:'told',5:'bet'}.get(v['n'],'bet')
        if not corto: acts=[[0,'hook'],[pick,apuesta,'miente'],[pick+D[1]+.05,'cross' if rel1-pick-D[1]>.7 else apuesta],[rel1,'watch'],[rh,'shock']]+([[l3-.1,'blame'],[l3+D[2]+.05,'nojaw']] if v['lose']=='nojaw' else [[l3-.12,v['lose']]])
        if not corto: acts+=[[r2,'talk']]+[[cd2+i*step,p] for i,p in enumerate(('three','two','one'))]+[[rel2,'watch'],[fz+.1,'you'],[l5+D[4]*.45,'hook']]
        if corto: acts=[[0,'hook'],[pick,v.get('pose','bet'),'miente'],[pick+D[1]+.05,'cross'],[rel1,'watch'],[fz+.1,'you'],[l5+D[2]*.5,'hook']]
        else: cues.append(dict(t=l3+D[2]+.05 if v['lose']=='nojaw' else l3-.05,s='clank'))
        mk=lambda k,o:dict(shot=v[k],opts=o,hideMark=True,cover=v.get('cover'))
        spec=dict(n=v['n'],days=10957+v['n'],tapes=min(4,v['n']-1),acts=acts,meta=META,title=v['title'],title2=v.get('title2',''),stamp=v.get('stamp',''),corto=bool(corto),step=step,T=T,lines=lines,cues=cues,rounds=[{**mk('a',v['oa']),'pick':v['pick']}]+([] if corto else [mk('b',v['ob'])]))
        N=int(end*FPS); track=np.zeros(int(end*SR)+SR,dtype=np.float32)
        for i,x in enumerate(vo): s=int(ts[i]*SR); track[s:s+len(x)]+=x
        env=np.array([np.sqrt(np.mean(track[int(i*SR/FPS):int((i+1)*SR/FPS)]**2)) for i in range(N)]); env=np.clip(env/.22,0,1)
        print(v['n'],'dur %.1f'%end,{k:round(x,1) for k,x in T.items() if x<1e8})
        pg.evaluate(OFF,end); pg.evaluate("s=>{window.__vt=0;Short.init(s)}",spec)
        STEP="""([i,q,m])=>{const t=i/30;window.__vt=t*1000;Short.frame(t,1/30,m);return q?Short.cv.toDataURL('image/jpeg',q).split(',')[1]:0}"""
        want={int(x*FPS) for x in ((.05,1.2,pick+.8,rel1-.2,(rel1+fz)/2,fz-.05,fz+.35,end-.3) if corto else (1.2,pick+.8,(rel1+hit)/2,hit+.02,fail+.9,r2+.12,cd2+1,fz-.1,end-.4))} if stills else None
        out=f'{K}/gravle-short-{v["n"]:02d}-{v["key"]}{"-es" if ES else ""}.mp4'; sh=[]
        if not stills: ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','30','-i','-','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p',K+'/tmp-v.mp4'],stdin=subprocess.PIPE)
        for i in range(N):
            q=.93 if (not stills or i in want) else 0; r=pg.evaluate(STEP,[i,q,float(env[i])])
            if r:
                j=base64.b64decode(r)
                if stills: sh.append(j)
                else: ff.stdin.write(j)
        if stills:
            from PIL import Image
            S=Image.new('RGB',(len(sh)*330,587))
            for k,j in enumerate(sh): S.paste(Image.open(io.BytesIO(j)).resize((330,587)),(k*330,0))
            S.save(f'{K}/capturas-{v["n"]}.png')
        else:
            ff.stdin.close(); ff.wait(); fx,mu=[pcm(x) for x in pg.evaluate(REND,end)]
            n=int(end*SR); g=lambda a:np.pad(a,(0,max(0,n-len(a))))[:n]
            e2=np.convolve(np.abs(g(track)),np.ones(4800)/4800,'same'); duck=1-.75*np.clip(e2/.05,0,1)
            mix=g(track)*.95+g(fx)*.75*(1-.35*np.clip(e2/.05,0,1))+g(mu)*.30*duck; mix[-int(.3*SR):]*=np.linspace(1,0,int(.3*SR)); mix=np.tanh(mix*1.1); sf.write(K+'/tmp-a.wav',mix,SR)
            subprocess.run(['ffmpeg','-v','error','-y','-i',K+'/tmp-v.mp4','-i',K+'/tmp-a.wav','-c:v','copy','-af','loudnorm=I=-14:TP=-1.5:LRA=11','-ar','48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',out],check=True)
        cx.close()
    b.close()
