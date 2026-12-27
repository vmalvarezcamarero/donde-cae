# Imágenes de los perfiles (avatar, banners y marca de agua). Necesita promo/setup.sh y la web en local.
#   python3 promo/marca.py   ->  promo/.cache/marca/
import os,sys,base64
sys.argv=['render.py','none','0']; AQUI=os.path.dirname(os.path.abspath(__file__))
exec(open(AQUI+'/render.py').read().split("V=json.load")[0])
OUT=K+'/marca/'; os.makedirs(OUT,exist_ok=True)
JS=r"""([W,H,kind])=>{
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const INK='#13233a',PAPER='#e9efeb',CORAL='#e2583a',GOLD='#e3b341',BLUE='#2c6fd6',GREEN='#22a35a',FD='"Bricolage Grotesque"',FM='"IBM Plex Mono"';
 const grid=(st,a,b)=>{for(let i=0;i<=Math.max(W,H);i+=st){g.strokeStyle=(i/st)%5?a:b;g.lineWidth=Math.max(1,st/28);g.beginPath();g.moveTo(i,0);g.lineTo(i,H);g.moveTo(0,i);g.lineTo(W,i);g.stroke()}};
 const ball=(x,y,r)=>{g.fillStyle=CORAL;g.strokeStyle=INK;g.lineWidth=r*.18;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.stroke();g.strokeStyle='#fff';g.lineWidth=r*.2;g.lineCap='round';g.beginPath();g.arc(x,y,r*.58,3.5,4.6);g.stroke()};
 const badge=(t,x,y,s,col)=>{g.fillStyle=INK;g.beginPath();g.roundRect(x-s/2+s*.07,y-s/2+s*.07,s,s,s*.25);g.fill();g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=s*.07;g.beginPath();g.roundRect(x-s/2,y-s/2,s,s,s*.25);g.fill();g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='800 '+s*.68+'px '+FD;g.fillText(t,x,y+s*.24)};
 if(kind==='avatar'){g.fillStyle=GOLD;g.fillRect(0,0,W,H);grid(W/16,'rgba(19,35,58,.07)','rgba(19,35,58,.13)');Short.drawProf(g,W*.5,H*.545,W/372,{t:.5,mouth:0,mood:'smug',look:[.5,-.5]});}
 else if(kind==='mark'){g.fillStyle=CORAL;g.beginPath();g.roundRect(0,0,W,H,W*.2);g.fill();g.fillStyle='#fff';g.textAlign='center';g.font='800 '+W*.2+'px '+FD;g.fillText('PLAY AT',W/2,H*.4);g.font='800 '+W*.185+'px '+FD;g.fillText('gravle.app',W/2,H*.68);}
 else {g.fillStyle=PAPER;g.fillRect(0,0,W,H);
  // zona que se ve en todas las pantallas: [x, y, ancho, alto]
  const Z=kind==='yt'?[(W-1235)/2,(H-338)/2,1235,338]:[W*.04,H*.1,W*.92,H*.72],[x,y,w,h]=Z,u=h/338;
  grid(36*u,'rgba(19,35,58,.05)','rgba(19,35,58,.11)');
  Short.drawProf(g,x+135*u,y+178*u,.96*u,{t:.5,mouth:.55,mood:'smug',look:[.8,-.4],point:1});
  g.textAlign='left';g.fillStyle=INK;g.font='800 '+92*u+'px '+FD;g.fillText('Can you predict',x+318*u,y+104*u);
  const t='physics?';g.font='800 '+104*u+'px '+FD;const tw=g.measureText(t).width;g.save();g.translate(x+318*u,y+224*u);g.rotate(-.025);g.fillStyle=INK;g.fillRect(8*u,-72*u,tw+44*u,112*u);g.fillStyle=CORAL;g.fillRect(0,-80*u,tw+44*u,112*u);g.strokeStyle=INK;g.lineWidth=5*u;g.strokeRect(0,-80*u,tw+44*u,112*u);g.fillStyle='#fff';g.fillText(t,22*u,12*u);g.restore();
  g.fillStyle=INK;g.font='600 '+31*u+'px '+FM;g.fillText('New puzzles daily · free · gravle.app',x+318*u,y+318*u);
  const bx=x+w-70*u;badge('A',bx-150*u,y+175*u,72*u,BLUE);badge('B',bx-55*u,y+120*u,72*u,GREEN);badge('C',bx+25*u,y+200*u,72*u,'#8b5cd6');
  ball(bx-62*u,y+30*u,24*u);
  if(kind==='yt'){ // decorado solo para televisión y ordenador
   g.strokeStyle=INK;g.lineCap='round';g.lineWidth=16;[[180,330,520,430],[2050,420,2380,320],[260,1130,560,1040],[1980,1050,2330,1160]].forEach(([a,b,c2,d])=>{g.beginPath();g.moveTo(a,b);g.lineTo(c2,d);g.stroke()});ball(300,300,38);ball(2260,290,38);ball(470,1000,38);ball(2090,1010,38);
   g.fillStyle='rgba(19,35,58,.9)';g.fillRect(0,1352,W,10);}
 }
 return c.toDataURL('image/png').split(',')[1]}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); cx=b.new_context(service_workers='block'); setup(cx); pg=cx.new_page()
    pg.goto('http://localhost:8787/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500)
    pg.evaluate("Promise.all(['800 60px \"Bricolage Grotesque\"','600 30px \"IBM Plex Mono\"'].map(f=>document.fonts.load(f)))"); pg.add_script_tag(path=AQUI+'/montador.js')
    for n,w,h,k in (('gravle-avatar',1080,1080,'avatar'),('gravle-banner-youtube',2560,1440,'yt'),('gravle-banner-x',1500,500,'x'),('gravle-watermark-youtube',150,150,'mark')):
        open(OUT+n+'.png','wb').write(base64.b64decode(pg.evaluate(JS,[w,h,k])))
    b.close()
