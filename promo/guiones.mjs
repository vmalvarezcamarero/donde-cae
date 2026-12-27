// Guiones de los Shorts de Gus. Cada V.push es un vídeo:
//   n      número que se ve en pantalla (el mismo que en scripts/videos.mjs)
//   a / b  ronda que se resuelve / ronda que se congela (esta es la que se juega en la web)
//   oa/ob  dónde van las letras A, B, C · pick: la que elige Gus (tiene que fallar, y con un error que comete mucha gente)
//   lose   cómo acaba tras fallar: nohead, noarm, nojaw, noeye o fix (poses de promo/gus.js)
//   l      las cinco frases (gancho, apuesta, fallo, segunda ronda, invitación)
// Ejecuta «node promo/guiones.mjs» antes de render.py. Después de añadir uno: su ronda «b» (mismo tipo, semilla y nivel) va también en scripts/videos.mjs.
import { genDrop, genRace, genTower } from '../scripts/rounds.mjs';
import { genMagnets, genSwing } from '../scripts/rounds3.mjs';
import { publicRound } from '../public/scoring.js';
import { writeFileSync, mkdirSync } from 'fs';
mkdirSync(new URL('./.cache/', import.meta.url), { recursive: true });
const shot=(f,mark,order=[])=>({pub:publicRound(f),full:f,mark,order,pts:20});
const floor=(xs)=>xs.map(x=>({x,y:532}));
const mid=(r,F)=>r.tracks.map((t,i)=>{const p=t.pts[Math.floor(t.pts.length*F[i])];return {x:p[0],y:p[1]}});
const mag=(r)=>r.mags.map(m=>({x:m.x+(m.x>200?-m.r-26:m.r+26),y:m.y}));
const V=[];
{ const a=genDrop(10818,2), b=genDrop(10929,3), X=[a.impactX,205,330], Y=[b.impactX-190,b.impactX-80,b.impactX];
 V.push({n:1,key:'drop',seed2:[ 'drop',10929,3],title:'Where does it land?',title2:'Now a harder one',stamp:'NOPE',pick:2,a:shot(a,null),b:shot(b,null),oa:floor(X),ob:floor(Y),
 lose:'nohead', l:['Where does this marble land? A, B, or C?','C. Thirty years in crash testing. Trust me.','I said A. You heard me say A.','Okay, harder one. Three seconds!','I know this one. You go first. Play it on Gravle!']}); }
{ const a=genRace(11655,3,'curvas'), b=genRace(11803,4,'curvas'); const pk=a.tracks.findIndex(t=>t.color==='azul');
 V.push({n:2,key:'race',seed2:['race',11803,3],title:'Which marble wins?',title2:'Four tracks. One winner.',stamp:'WRONG',pick:pk,a:shot(a,null,[]),b:shot(b,null,[]),oa:mid(a,[.5,.42,.62]),ob:mid(b,[.6,.38,.5,.55]),
 lose:'noarm', l:['Same start, same finish. Which marble wins?','The straight one. It\'s just common sense.','The curve cheated.','Four tracks now. Pick one, quick!','I\'m not saying who wins. Play it on Gravle!'],info:[a.tracks.map(t=>t.color+':'+t.kind),a.order,b.tracks.map(t=>t.color),b.order]}); }
{ const a=genMagnets(12603,2), b=genMagnets(12677,3); const pk=a.mags.map((m,i)=>[m.s,i]).sort((x,y)=>y[0]-x[0])[0][1];
 V.push({n:3,key:'magnet',seed2:['magnet',12677,3],title:'Which magnet grabs it?',title2:'Which one now?',stamp:'TOO FAR!',pick:pk,a:shot(a,null),b:shot(b,null),oa:mag(a),ob:mag(b),
 lose:'noeye', l:['One steel ball, three magnets. Which one grabs it?','The big one. Always buy the big one.','In my day, magnets had more pull.','Another one. Three seconds!','Which one got it? Play it on Gravle!'],info:[a.mags,a.win,b.mags,b.win]}); }
{ const a=genTower(11729,2), b=genTower(11803,3); const O=[{x:110,y:118,txt:'A  STANDS'},{x:290,y:118,txt:'B  FALLS'}];
 V.push({n:4,key:'tower',seed2:['tower',11803,3],title:'Does it fall?',title2:'What about this one?',stamp:'TIMBER!',pick:0,a:shot(a,null),b:shot(b,null),oa:O,ob:O,cover:[90,80,220,70],
 lose:'fix', l:['This tower. Does it stand, or does it fall?','It stands. I built one just like it.','Mine also fell. Nothing a bit of tape can\'t fix.','Seven blocks, one is solid gold. Three seconds!','Did it fall? Play it on Gravle!'],info:[a.answer,b.answer]}); }
{ const a=genSwing(11803,3), b=genSwing(11840,3), X=[a.impactX,205,310], Y=[b.impactX,150,260];
 V.push({n:5,key:'swing',seed2:['swing',11840,3],title:'Cut the rope. Then?',title2:'Again. Harder.',stamp:'SPLAT',pick:1,a:shot(a,null),b:shot(b,null),oa:floor(X),ob:floor(Y),
 lose:'nojaw', l:['We cut the rope at the scissors. Where does the ball land?','Straight down, on B. Everybody knows that.','Nobody told me it was moving.','One more. Three seconds!','Where did it land? Play it on Gravle!'],info:[a.impactX,b.impactX,a.step,b.step]}); }
// Formato corto (desde el 6): una sola ronda «b», que se congela antes de la respuesta y se juega en la web.
//   Tres frases: gancho, apuesta de Gus (tiene que fallar) e invitación. corto:true · pose: la de la apuesta
const corto=(n,key,seed2,title,b,ob,pick,pose,l,x={})=>V.push({n,key,seed2,title,corto:true,a:shot(b,null),b:shot(b,null),oa:ob,ob,pick,pose,l,info:[b.impactX??b.order??b.win??b.answer],...x});
{ const b=genDrop(13043,3); corto(6,'drop',['drop',13043,3],'Where does it land?',b,floor([110,b.startX,b.impactX]),1,'bet',['A, B, or C? Where does it land?','B. Straight down. Easy.','Am I right? Find out on Gravle!']); }
{ const b=genRace(13032,4,'curvas'); corto(7,'race',['race',13032,3],'Which marble wins?',b,mid(b,[.6,.38,.5,.55]),1,'simple',['Four marbles. Which one wins?','The steep one. Obviously.','Think I\'m wrong? Prove it on Gravle!']); }
{ const b=genMagnets(14049,3); corto(8,'magnet',['magnet',14049,3],'Which magnet grabs it?',b,mag(b),2,'trust',['Three magnets. Which one grabs it?','The strongest one. Trust me.','Which one got it? Find out on Gravle!']); }
{ const b=genTower(14063,3); const O=[{x:110,y:118,txt:'A  STANDS'},{x:290,y:118,txt:'B  FALLS'}]; corto(9,'tower',['tower',14063,3],'Does it fall?',b,O,1,'told',['Does this tower stand, or fall?','It falls. I know bad work when I see it.','Did it? Find out on Gravle!'],{cover:[90,80,220,70]}); }
{ const b=genSwing(14000,3); corto(10,'swing',['swing',14000,3],'Cut the rope. Then?',b,floor([60,b.impactX,285]),2,'bet',['We cut the rope. Where does it land?','C. Right below the scissors.','Am I right? Find out on Gravle!']); }
for(const v of V) console.log(v.n,JSON.stringify(v.info||[v.a.full.impactX,v.b.full.impactX]).slice(0,400),v.pick);
writeFileSync(new URL('./.cache/guiones.json', import.meta.url), JSON.stringify(V));
