# Imágenes de los perfiles, con el estilo de la web (papel milimetrado, tinta y coral) y Gus dentro.
# Necesita promo/setup.sh y la web en local.   python3 promo/marca.py   ->  promo/.cache/marca/
import os,sys,base64
sys.argv=['render.py','none','0']; AQUI=os.path.dirname(os.path.abspath(__file__))
exec(open(AQUI+'/render.py').read().split("V=json.load")[0])
OUT=K+'/marca/'; os.makedirs(OUT,exist_ok=True)
JS=r"""async([W,H,kind])=>{
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const INK='#18263a',INK2='#536274',PAPER='#e9efeb',PLATE='#f8faf9',CORAL='#e2583a',BLUE='#2c68d0',GREEN='#2f9e5b',VIO='#8350c4',GOLD='#c99312',FD='"Bricolage Grotesque"',FM='"IBM Plex Mono"',FB='Figtree',T=Math.PI*2;
 const paper=(st,x=0,y=0,w=W,h=H,bg=PAPER)=>{g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle=bg;g.fillRect(x,y,w,h);for(let i=0;i*st<=Math.max(w,h);i++){g.strokeStyle=i%5?'rgba(24,38,58,.07)':'rgba(24,38,58,.14)';g.lineWidth=Math.max(1,st/30);g.beginPath();g.moveTo(x+i*st,y);g.lineTo(x+i*st,y+h);g.moveTo(x,y+i*st);g.lineTo(x+w,y+i*st);g.stroke()}g.restore()};
 // La canica del logo, con sus tres rayas
 const ball=(x,y,r,rayas)=>{g.lineCap='round';if(rayas){g.strokeStyle=CORAL;g.globalAlpha=.55;g.lineWidth=r*.26;for(const[d,a]of[[-.7,.18],[0,0],[.7,.18]]){g.beginPath();g.moveTo(x+d*r,y-r*(2.05-a));g.lineTo(x+d*r,y-r*(1.42-a));g.stroke()}g.globalAlpha=1}g.fillStyle=CORAL;g.strokeStyle=INK;g.lineWidth=r*.19;g.beginPath();g.arc(x,y,r,0,T);g.fill();g.stroke();g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=r*.23;g.beginPath();g.arc(x,y,r*.56,Math.PI*1.08,Math.PI*1.5);g.stroke()};
 const badge=(t,x,y,s,col,rot=0)=>{g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=INK;g.beginPath();g.roundRect(-s/2+s*.08,-s/2+s*.08,s,s,s*.25);g.fill();g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=s*.08;g.beginPath();g.roundRect(-s/2,-s/2,s,s,s*.25);g.fill();g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='800 '+s*.68+'px '+FD;g.fillText(t,0,s*.24);g.restore()};
 const plat=(x,y,l,a,w,col=INK)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x-Math.cos(a)*l/2,y-Math.sin(a)*l/2);g.lineTo(x+Math.cos(a)*l/2,y+Math.sin(a)*l/2);g.stroke()};
 const peg=(x,y,r)=>{g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=r*.6;g.beginPath();g.arc(x,y,r,0,T);g.fill();g.stroke()};
 // Lámina con sombra desplazada, como las tarjetas de la web
 const card=(x,y,w,h,r,sh,col)=>{g.fillStyle=col;g.beginPath();g.roundRect(x+sh,y+sh,w,h,r);g.fill();g.fillStyle=PLATE;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();g.strokeStyle=INK;g.lineWidth=sh*.5;g.stroke()};
 // Suelo con regla del juego
 const suelo=(y,u,num)=>{g.fillStyle=INK;g.fillRect(0,y,W,6*u);g.textAlign='center';g.font='600 '+17*u+'px '+FM;for(let i=0,x=0;x<W;i++,x+=17*u){g.fillStyle='rgba(24,38,58,.55)';g.fillRect(x,y+6*u,2*u,(i%5?7:14)*u);if(num&&i%10===5){g.fillStyle=INK2;g.fillText(((i-5)/10*10)%100,x,y+38*u)}}};
 const vars={'--ink':INK,'--ink-2':INK2,'--coral':CORAL,'--azul':BLUE,'--mostaza':GOLD,'--violeta':VIO,'--felt':'#cfe2d4','--wood':'#e9cf9a','--plate':PLATE,'--paper':PAPER,'--good':GREEN,'--warn':'#d39b14','--bad':'#d4513b','--line':'#c3ccd0'};
 const icon=async(k,x,y,s)=>{const el=document.querySelector('.exp[data-how="'+k+'"] svg');if(!el){console.error('sin icono '+k);return}let t=el.outerHTML.replace(/var\((--[\w-]+)(?:,[^)]*)?\)/g,(m,v)=>vars[v]||INK).replace(/currentColor/g,INK).replace('<svg','<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"');const im=new Image();im.src='data:image/svg+xml;utf8,'+encodeURIComponent(t);await im.decode();g.drawImage(im,x-s/2,y-s/2,s,s)};
 const tag=(t,x,y,s,rot,pad=.24)=>{g.font='800 '+s+'px '+FD;const w=g.measureText(t).width+s*pad*2;g.save();g.translate(x,y);g.rotate(rot);g.fillStyle=INK;g.beginPath();g.roundRect(s*.07,-s*.82+s*.07,w,s*1.14,s*.14);g.fill();g.fillStyle=CORAL;g.beginPath();g.roundRect(0,-s*.82,w,s*1.14,s*.14);g.fill();g.fillStyle='#fff';g.textAlign='left';g.fillText(t,s*pad,s*.06);g.restore();return w};
 const logo=(x,y,s)=>{g.textAlign='left';g.font='800 '+s+'px '+FD;const r=s*.2,cx=x+s*.42;ball(cx,y-s*.36,r,1);g.strokeStyle=INK;g.lineCap='round';g.lineWidth=s*.105;g.beginPath();g.moveTo(cx-s*.36,y-.005*s);g.lineTo(cx+s*.36,y-.005*s);g.stroke();g.fillStyle=INK;g.fillText('Grav',x+s*.95,y);const w=g.measureText('Grav').width;g.fillStyle=CORAL;g.fillText('le',x+s*.95+w-s*.03,y)};
 const P=Gus.POSES;
 if(kind==='avatar'){const u=W/1080;paper(54*u);Gus.draw(g,540*u,1668*u,2.04*u,{...P.mira,head:[0,0,0]});ball(562*u,308*u,114*u,1);g.strokeStyle=INK;g.lineWidth=44*u;g.beginPath();g.arc(540*u,540*u,526*u,0,T);g.stroke();}
 else if(kind==='avatar-logo'){const u=W/1080;paper(54*u);ball(540*u,530*u,190*u,1);g.strokeStyle=INK;g.lineCap='round';g.lineWidth=92*u;g.beginPath();g.moveTo(270*u,820*u);g.lineTo(810*u,820*u);g.stroke();g.lineWidth=44*u;g.beginPath();g.arc(540*u,540*u,526*u,0,T);g.stroke();}
 else if(kind==='mark'){g.fillStyle=INK;g.beginPath();g.roundRect(0,0,W,H,W*.2);g.fill();g.save();g.translate(0,-W*.03);ball(W/2,H*.44,W*.19,1);g.restore();g.fillStyle='#fff';g.textAlign='center';g.font='800 '+W*.22+'px '+FD;g.fillText('PLAY',W/2,H*.88);}
 else if(kind==='ranking'){const u=W/1080;g.beginPath();g.arc(540*u,540*u,520*u,0,T);g.fillStyle='#fff3b8';g.fill();g.save();g.clip();Gus.draw(g,540*u,1690*u,2.55*u,{...P.mira,head:[0,0,0]});g.restore();g.strokeStyle=INK;g.lineWidth=40*u;g.beginPath();g.arc(540*u,540*u,518*u,0,T);g.stroke();}
 else {const yt=kind==='yt',[x,y,w,h]=yt?[(W-1235)/2,(H-338)/2,1235,338]:[W*.25,H*.13,W*.735,338*W*.735/1235],u=h/338;   // zona que se ve en todas las pantallas
  paper(yt?40:22);if(yt){g.fillStyle='rgba(226,88,58,.55)';g.fillRect(150,0,4,H)}
  const fl=y+h-2*u;
  if(yt){const I=[['drop',300,640],['loop',540,640],['tower',420,812],['magnet',2030,640],['gears',2290,640],['swing',2160,812]];for(const[k,a,b]of I)await icon(k,a,b,150);
   logo(960,300,190);const J=['laser','pulley','orbit','bridge','float','jump','spring'];for(let i=0;i<J.length;i++)await icon(J[i],480+i*270,1130,170);tag('gravle.app',1040,1360,96,-.02);}
  // titular de la web
  g.textAlign='left';g.fillStyle=INK;g.font='800 '+92*u+'px '+FD;g.fillText('Can you predict',x+2*u,y+88*u);tag('physics?',x+4*u,y+204*u,108*u,-.026);
  g.fillStyle=INK2;g.font='700 '+34*u+'px '+FB;g.fillText('5 experiments a day · free at gravle.app',x+4*u,y+292*u);
  suelo(fl,u,yt);
  // lámina con una ronda del juego
  const px=x+700*u,py=y+14*u,pw=262*u,ph=h-28*u;card(px,py,pw,ph,14*u,9*u,CORAL);paper(17*u,px+5*u,py+5*u,pw-10*u,ph-10*u,PLATE);
  plat(px+96*u,py+92*u,96*u,.42,11*u);plat(px+176*u,py+176*u,92*u,-.4,11*u);peg(px+206*u,py+84*u,7*u);peg(px+52*u,py+178*u,7*u);
  g.setLineDash([2*u,15*u]);g.strokeStyle=CORAL;g.lineWidth=6*u;g.beginPath();g.moveTo(px+66*u,py+44*u);g.quadraticCurveTo(px+74*u,py+58*u,px+92*u,py+72*u);g.quadraticCurveTo(px+150*u,py+66*u,px+174*u,py+146*u);g.stroke();g.setLineDash([]);ball(px+62*u,py+34*u,15*u);
  const by=py+ph-46*u,s=54*u;badge('A',px+48*u,by,s,BLUE);badge('B',px+128*u,by,s,GREEN);badge('C',px+210*u,by,s,CORAL,-.05);
  g.save();g.beginPath();g.rect(0,0,W,fl+1);g.clip();Gus.draw(g,x+w-124*u,fl+40*u,.55*u,{...P.left,armL:{...P.left.armL,h:[70,452]}});g.restore();
 }
 return c.toDataURL('image/png').split(',')[1]}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); cx=b.new_context(service_workers='block'); setup(cx); pg=cx.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:200])); pg.on('console',lambda m:print('C',m.text) if 'sin icono' in m.text else None)
    pg.goto('http://localhost:8787/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500); print(pg.evaluate("[...new Set([...document.querySelectorAll('.exp[data-how]')].map(e=>e.dataset.how))].join(' ')"))
    pg.evaluate("Promise.all(['800 60px \"Bricolage Grotesque\"','700 30px Figtree','600 30px \"IBM Plex Mono\"','400 30px \"Saira Stencil One\"'].map(f=>document.fonts.load(f)))"); pg.add_script_tag(path=AQUI+'/../public/gus.js')
    for n,w,h,k in (('gravle-avatar',1080,1080,'avatar'),('gravle-avatar-logo',1080,1080,'avatar-logo'),('gravle-banner-youtube',2560,1440,'yt'),('gravle-banner-x',1500,500,'x'),('gravle-watermark-youtube',150,150,'mark'),('gus',160,160,'ranking')):
        open(OUT+n+'.png','wb').write(base64.b64decode(pg.evaluate(JS,[w,h,k])))
    b.close()
