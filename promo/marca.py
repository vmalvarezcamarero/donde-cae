# Imágenes de los perfiles (avatar, banners y marca de agua). Necesita promo/setup.sh y la web en local.
#   python3 promo/marca.py   ->  promo/.cache/marca/
import os,sys,base64
sys.argv=['render.py','none','0']; AQUI=os.path.dirname(os.path.abspath(__file__))
exec(open(AQUI+'/render.py').read().split("V=json.load")[0])
OUT=K+'/marca/'; os.makedirs(OUT,exist_ok=True)
JS=r"""([W,H,kind])=>{
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const INK='#14121a',YEL='#ffd21f',CORAL='#e2583a',BLUE='#2c6fd6',GREEN='#22a35a',FD='"Bricolage Grotesque"',FS='"Saira Stencil One"',T=Math.PI*2;
 const fill=(x,y,r,a0)=>{g.fillStyle=YEL;g.fillRect(0,0,W,H);g.save();g.translate(x,y);g.rotate(a0);g.fillStyle='rgba(214,160,0,.17)';for(const a of[0,Math.PI]){g.beginPath();g.moveTo(0,0);g.arc(0,0,r,a,a+Math.PI/2);g.fill()}g.restore()};
 // La bola de Gravle: el símbolo del centro de gravedad
 const bola=(x,y,r,rot=.35)=>{g.save();g.translate(x,y);g.rotate(rot);g.fillStyle='#fff';g.beginPath();g.arc(0,0,r,0,T);g.fill();g.fillStyle=INK;for(const a of[-Math.PI/2,Math.PI/2]){g.beginPath();g.moveTo(0,0);g.arc(0,0,r,a,a+Math.PI/2);g.fill()}g.strokeStyle=INK;g.lineWidth=r*.17;g.beginPath();g.arc(0,0,r,0,T);g.stroke();g.restore()};
 const badge=(t,x,y,s,col)=>{g.fillStyle=INK;g.beginPath();g.roundRect(x-s/2+s*.08,y-s/2+s*.08,s,s,s*.25);g.fill();g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=s*.08;g.beginPath();g.roundRect(x-s/2,y-s/2,s,s,s*.25);g.fill();g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='800 '+s*.68+'px '+FD;g.fillText(t,x,y+s*.24)};
 const plat=(x,y,l,a,w,col=INK)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x-Math.cos(a)*l/2,y-Math.sin(a)*l/2);g.lineTo(x+Math.cos(a)*l/2,y+Math.sin(a)*l/2);g.stroke()};
 const peg=(x,y,r)=>{g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=r*.6;g.beginPath();g.arc(x,y,r,0,T);g.fill();g.stroke()};
 const banda=(y,h)=>{g.fillStyle=INK;g.fillRect(0,y,W,h);const b=h*.24,a=h*.5;g.fillStyle='#fff';g.fillRect(0,y+h*.09,W,h*.12);g.fillStyle=YEL;g.fillRect(0,y+h*.32,W,a);g.fillStyle=INK;for(let x=-a*2;x<W+a;x+=a*1.7){g.beginPath();g.moveTo(x,y+h*.32+a);g.lineTo(x+a*.75,y+h*.32);g.lineTo(x+a*1.55,y+h*.32);g.lineTo(x+a*.8,y+h*.32+a);g.fill()}};
 if(kind==='avatar'){const u=W/1080;fill(W*.5,H*.5,W,.5);const a=-.24,R=262*u,cx=560*u,cy=452*u,w=74*u,d=R*1.085+w/2;plat(cx-Math.sin(a)*d*-1*-1,cy+Math.cos(a)*d,760*u,a,w);
  g.strokeStyle=INK;g.lineCap='round';g.lineWidth=34*u;[[-1.02,1.32,1.62],[-.62,1.36,1.78],[-.22,1.32,1.6]].forEach(([q,r0,r1])=>{const s=Math.PI+.35-q*.62;g.beginPath();g.moveTo(cx+Math.cos(s)*R*r0,cy-Math.abs(Math.sin(s))*R*r0*.8-R*.12);g.lineTo(cx+Math.cos(s)*R*r1,cy-Math.abs(Math.sin(s))*R*r1*.8-R*.12);g.stroke()});
  bola(cx,cy,R,.35);}
 else if(kind==='mark'){g.fillStyle=YEL;g.beginPath();g.roundRect(0,0,W,H,W*.2);g.fill();bola(W/2,H*.37,W*.25);g.fillStyle=INK;g.textAlign='center';g.font='400 '+W*.25+'px '+FS;g.fillText('PLAY',W/2,H*.9);}
 else {const yt=kind==='yt',[x,y,w,h]=yt?[(W-1235)/2,(H-338)/2,1235,338]:[W*.25,H*.12,W*.735,338*W*.735/1235],u=h/338;   // zona que se ve en todas las pantallas
  fill(x+w*.5,y+h*.5,W*.75,.32);
  if(yt){plat(330,360,470,.34,30);plat(2210,300,430,-.4,30);plat(1240,180,360,.14,30,'#c98a00');peg(760,300,22);peg(1660,330,22);peg(960,420,22);peg(2020,520,22);peg(500,620,22);peg(210,800,22);bola(560,150,64,.9);bola(1810,130,50,.1);g.setLineDash([4,34]);g.strokeStyle=INK;g.lineWidth=12;g.beginPath();g.moveTo(560,250);g.quadraticCurveTo(560,330,520,388);g.stroke();g.setLineDash([]);}
  g.textAlign='left';g.fillStyle=INK;g.font='800 '+146*u+'px '+FD;const a='Where does',b='it land',lx=x+4*u;g.fillText(a,lx,y+116*u);g.fillText(b,lx,y+248*u);const bw=g.measureText(b).width;
  // interrogación cuyo punto es la bola
  const qx=lx+bw+62*u,qy=y+176*u;g.strokeStyle=INK;g.lineCap='butt';g.lineWidth=26*u;g.beginPath();g.arc(qx,qy-8*u,31*u,Math.PI*1.0,Math.PI*2.3);g.bezierCurveTo(qx+6*u,qy+26*u,qx+1*u,qy+26*u,qx+1*u,qy+42*u);g.stroke();
  const ox=qx+1*u,oy=y+249*u;
  // trayectoria que se pierde antes de caer
  const bx=x+w-520*u,by=y+296*u,s=60*u;g.fillStyle=INK;const p0=[ox+30*u,oy-20*u],p1=[ox+128*u,y+128*u],p2=[bx+6*u,y+150*u];for(let i=1;i<=9;i++){const t=i/9.5,q=1-t;g.globalAlpha=1-t*.75;g.beginPath();g.arc(q*q*p0[0]+2*q*t*p1[0]+t*t*p2[0],q*q*p0[1]+2*q*t*p1[1]+t*t*p2[1],7*u*(1-t*.3),0,T);g.fill()}g.globalAlpha=1;
  plat(bx+44*u,y+176*u,104*u,.36,15*u);peg(bx+172*u,y+112*u,10*u);
  badge('A',bx-10*u,by,s,BLUE);badge('B',bx+76*u,by,s,GREEN);badge('C',bx+162*u,by,s,'#8b5cd6');
  bola(ox,oy,21*u,.35);
  g.textAlign='left';g.fillStyle=INK;g.font='700 '+35*u+'px '+FD;g.fillText('5 physics puzzles a day. Free at gravle.app',lx,y+318*u);
  const suelo=yt?y+h+16:H*.9;Gus.draw(g,x+w-140*u,suelo+34*u,.565*u,'left');
  if(yt){banda(suelo,96);g.fillStyle=INK;g.fillRect(0,suelo+90,W,H);g.fillStyle=YEL;g.textAlign='center';g.font='800 190px '+FD;g.fillText('gravle.app',W/2,H-190);}
  else banda(suelo,H*.1+4);
 }
 return c.toDataURL('image/png').split(',')[1]}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); cx=b.new_context(service_workers='block'); setup(cx); pg=cx.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:200]))
    pg.goto('http://localhost:8787/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500)
    pg.evaluate("Promise.all(['800 60px \"Bricolage Grotesque\"','700 60px \"Bricolage Grotesque\"','400 30px \"Saira Stencil One\"'].map(f=>document.fonts.load(f)))"); pg.add_script_tag(path=AQUI+'/gus.js')
    for n,w,h,k in (('gravle-avatar',1080,1080,'avatar'),('gravle-banner-youtube',2560,1440,'yt'),('gravle-banner-x',1500,500,'x'),('gravle-watermark-youtube',150,150,'mark')):
        open(OUT+n+'.png','wb').write(base64.b64decode(pg.evaluate(JS,[w,h,k])))
    b.close()
