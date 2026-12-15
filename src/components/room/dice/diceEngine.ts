/**
 * Motor de los 2 dados 3D (HTML + CSS 3D + JS) que corre dentro de un WebView transparente
 * encima de la sala. Recibe órdenes `roll` y avisa con `done` al terminar el giro.
 */

const CSS = `
html,body{margin:0;padding:0;background:transparent;overflow:hidden;width:100%;height:100%;-webkit-user-select:none;user-select:none}
#stage{position:fixed;inset:0;pointer-events:none;perspective:900px;perspective-origin:50% 40%}
.die{position:absolute;left:0;top:0;will-change:transform;transform-style:preserve-3d}
.tilt{position:absolute;transform-style:preserve-3d;transform:rotateX(-13deg) rotateY(-16deg)}
.cube{position:absolute;inset:0;transform-style:preserve-3d}
.face{position:absolute;inset:0;border-radius:18%;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;
  background-color:#1a0a2e;background-size:cover;background-position:center;
  border:2px solid #f5c542;box-sizing:border-box;
  box-shadow:inset 0 0 0 2px #3a2200,inset 0 0 0 4px rgba(255,224,138,.55),inset 0 0 14px rgba(0,0,0,.7)}
.face:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(10,4,20,.15),rgba(10,4,20,.55));}
.face:after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.35),rgba(255,255,255,0) 40%,rgba(0,0,0,0) 60%,rgba(0,0,0,.35))}
.core{position:absolute;inset:0;border-radius:6%;backface-visibility:hidden;-webkit-backface-visibility:hidden;
  background:linear-gradient(135deg,#ffe08a,#c8901e 45%,#6b4208)}
.pip{position:absolute;width:22%;height:22%;margin:-11% 0 0 -11%;border-radius:50%;z-index:2;box-sizing:border-box;
  background:radial-gradient(circle at 35% 30%,#fffbe0 0,#ffe08a 28%,#f5c542 55%,#a8650a 100%);
  border:2px solid #140700;box-shadow:0 0 0 1px rgba(255,240,180,.6),0 0 6px rgba(255,215,90,.95)}
.shadow{position:absolute;left:0;top:0;border-radius:50%;background:radial-gradient(ellipse at center,rgba(0,0,0,.65),rgba(0,0,0,0) 70%);will-change:transform,opacity}
.spark{position:absolute;left:0;top:0;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;
  background:radial-gradient(circle,#fff 0,#ffe08a 40%,rgba(245,197,66,0) 72%)}
.star{position:absolute;left:0;top:0;width:12px;height:12px;margin:-6px 0 0 -6px;background:#ffe08a;
  clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%);filter:drop-shadow(0 0 4px #f5c542)}
.badge{position:absolute;left:0;top:0;transform:translate(-50%,-50%) scale(.4);opacity:0;white-space:nowrap;text-align:center;
  font-family:-apple-system,Roboto,"Segoe UI",sans-serif;color:#fff;padding:8px 14px;border-radius:16px;
  background:linear-gradient(135deg,rgba(40,16,80,.92),rgba(20,8,40,.92));border:2px solid #f5c542;
  box-shadow:0 0 18px rgba(245,197,66,.55),inset 0 1px 0 rgba(255,255,255,.25);transition:transform .35s cubic-bezier(.2,1.6,.4,1),opacity .3s}
.badge .row{font-size:17px;font-weight:900;letter-spacing:.3px}
.badge .n{display:inline-block;min-width:24px;padding:0 5px;margin:0 2px;border-radius:8px;background:#f5c542;color:#2a1a00}
.badge .sum{color:#ffe08a;font-size:20px}
.badge .dbl{margin-top:3px;font-size:16px;font-weight:900;letter-spacing:1.5px;
  background:linear-gradient(90deg,#ffe08a,#ff5ec8,#7cf0ff,#ffe08a);background-size:300% 100%;
  -webkit-background-clip:text;background-clip:text;color:transparent;animation:shine 1.2s linear infinite}
.badge.dbl-on{border-color:#ff5ec8;box-shadow:0 0 26px rgba(255,94,200,.8)}
@keyframes shine{to{background-position:300% 0}}

.rl-wrap{position:absolute;left:0;top:0;transform-origin:50% 50%;will-change:transform,opacity;font-family:-apple-system,Roboto,"Segoe UI",sans-serif}
.rl-frame{padding:3px;border-radius:28px;background:linear-gradient(135deg,#fff6c2 0,#f5c542 22%,#7a4b08 48%,#ffe08a 70%,#b8860b 100%);
  box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 28px rgba(245,197,66,.55),0 22px 48px rgba(0,0,0,.75);transition:box-shadow .4s}
.rl-frame.glow{box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 46px rgba(255,224,138,.95),0 22px 48px rgba(0,0,0,.75)}
.rl{position:relative;border-radius:25px;padding:50px 12px 14px;box-sizing:border-box;
  background:radial-gradient(120% 70% at 50% 0%,#2c1152 0,#150826 50%,#07030d 100%)}
.rl:before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:radial-gradient(60% 40% at 50% 0%,rgba(255,224,138,.16),rgba(255,224,138,0) 70%)}
.rl-logo{position:absolute;left:50%;top:-40px;width:80px;height:80px;margin-left:-40px;border-radius:50%;background-size:cover;background-position:center;
  border:3px solid #f5c542;box-shadow:0 0 0 3px #2a1600,0 0 22px rgba(245,197,66,.85)}
.rl-title{text-align:center;color:#ffe08a;font-weight:900;font-size:13px;letter-spacing:4px;margin:0 0 10px;text-shadow:0 2px 6px #000}
.rl-bulbs{position:absolute;left:18px;right:18px;top:10px;display:flex;justify-content:space-between}
.rl-bulbs i{width:7px;height:7px;border-radius:50%;background:#ffe08a;box-shadow:0 0 6px #f5c542;animation:bulb 0.9s infinite}
.rl-bulbs i:nth-child(2n){animation-delay:.45s}
@keyframes bulb{0%,100%{opacity:1}50%{opacity:.25}}
.rl-reels{position:relative;display:flex;gap:8px}
.reel{position:relative;flex:1;height:150px;border-radius:14px;overflow:hidden;background:#0a0512;
  border:2px solid #f5c542;box-shadow:inset 0 0 0 2px #3a2200}
.reel-bg{position:absolute;inset:4px;background-size:contain;background-repeat:no-repeat;background-position:center bottom;opacity:.95}
.reel-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,2,10,.85) 0,rgba(5,2,10,.15) 30%,rgba(5,2,10,.15) 70%,rgba(5,2,10,.85) 100%)}
.strip{position:absolute;left:0;right:0;top:0;will-change:transform}
.dg{height:96px;line-height:96px;text-align:center;font-family:Impact,"Arial Black","Roboto Condensed",sans-serif;font-weight:900;font-size:66px;color:#fff;
  -webkit-text-stroke:3px #000;paint-order:stroke fill;text-shadow:0 4px 0 #000,0 0 10px rgba(0,0,0,.95),0 8px 16px rgba(0,0,0,.85)}
.reel-gloss{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(255,255,255,.22) 0,rgba(255,255,255,0) 38%,rgba(255,255,255,0) 80%,rgba(255,255,255,.08) 100%)}
.rl-mark{position:absolute;top:50%;width:0;height:0;margin-top:-9px;border:9px solid transparent;filter:drop-shadow(0 0 4px #f5c542)}
.rl-mark.l{left:-6px;border-left-color:#ffe08a}.rl-mark.r{right:-6px;border-right-color:#ffe08a}
.rl-user{margin-top:10px;text-align:center;color:#fff;font-weight:800;font-size:14px;text-shadow:0 2px 6px #000}
.rl-user b{color:#ffe08a}
`;

const JS = `
(function(){
  var stage=document.getElementById('stage');
  var LOGO=window.__DICE_LOGO__||'';
  var PIPS={1:[[50,50]],2:[[27,27],[73,73]],3:[[27,27],[50,50],[73,73]],4:[[27,27],[73,27],[27,73],[73,73]],
    5:[[27,27],[73,27],[50,50],[27,73],[73,73]],6:[[27,25],[73,25],[27,50],[73,50],[27,75],[73,75]]};
  // Cara -> transform de la cara. 1 frente, 6 atrás, 3 derecha, 4 izquierda, 2 arriba, 5 abajo.
  var FACE_T={1:'',6:'rotateY(180deg)',3:'rotateY(90deg)',4:'rotateY(-90deg)',2:'rotateX(90deg)',5:'rotateX(-90deg)'};
  // Giro del cubo que deja esa cara mirando al frente.
  var TARGET={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],2:[-90,0],5:[90,0]};

  function post(o){var s=JSON.stringify(o);try{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);else if(window.parent&&window.parent!==window)window.parent.postMessage(s,'*');}catch(e){}}
  function rnd(a,b){return a+Math.random()*(b-a)}
  function ri(a,b){return Math.floor(rnd(a,b+1))}
  function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
  function easeOut(t){return 1-Math.pow(1-t,3)}
  function el(cls,parent){var d=document.createElement('div');d.className=cls;(parent||stage).appendChild(d);return d}

  function makeDie(S){
    var die=el('die');die.style.width=S+'px';die.style.height=S+'px';
    var tilt=el('tilt',die);tilt.style.width=S+'px';tilt.style.height=S+'px';
    var cube=el('cube',tilt);
    // Núcleo dorado: rellena las esquinas redondeadas para que el cubo se vea sólido (3D) por todos lados.
    for(var c=1;c<=6;c++){var core=el('core',cube);core.style.transform=FACE_T[c]+' translateZ('+(S/2-1.5)+'px)';}
    for(var f=1;f<=6;f++){
      var face=el('face',cube);
      if(LOGO)face.style.backgroundImage='url('+LOGO+')';
      face.style.transform=FACE_T[f]+' translateZ('+(S/2)+'px)';
      PIPS[f].forEach(function(p){var d=el('pip',face);d.style.left=p[0]+'%';d.style.top=p[1]+'%';});
    }
    var sh=el('shadow');sh.style.width=(S*1.25)+'px';sh.style.height=(S*.38)+'px';
    return {die:die,cube:cube,shadow:sh};
  }

  function burst(x,y,count,big){
    for(var i=0;i<count;i++){
      var p=el(i%3===0?'star':'spark');
      var a=rnd(Math.PI*1.05,Math.PI*1.95),dist=rnd(28,big?95:65);
      var dx=Math.cos(a)*dist,dy=Math.sin(a)*dist,dur=rnd(450,800);
      if(p.animate){
        p.animate([{transform:'translate('+x+'px,'+y+'px) scale(1)',opacity:1},
          {transform:'translate('+(x+dx)+'px,'+(y+dy)+'px) scale(.2) rotate(180deg)',opacity:0}],{duration:dur,easing:'cubic-bezier(.2,.8,.3,1)',fill:'forwards'});
      }else{p.style.transform='translate('+(x+dx)+'px,'+(y+dy)+'px)';}
      (function(n){setTimeout(function(){n.remove()},dur+50)})(p);
    }
  }

  // Trayectoria: lanzamiento hacia arriba, caída parabólica al piso y 2 rebotes.
  function path(o,t){
    var T1=.62,T2=.84,T3=1;
    var drop=o.y1-o.y0;
    if(t<=T1){var u=t/T1;
      var y=o.y0-o.up*4*u*(1-u)*(1-u)+drop*u*u;
      return {x:o.x0+(o.x1-o.x0)*easeOut(u)*.92,y:y,hit:false};}
    var b1=Math.min(70,Math.max(26,drop*.22)),b2=b1*.32;
    if(t<=T2){var v=(t-T1)/(T2-T1);return {x:o.x1-(o.x1-o.x0)*.08*(1-v),y:o.y1-b1*4*v*(1-v),hit:v<.08};}
    var w=(t-T2)/(T3-T2);return {x:o.x1,y:o.y1-b2*4*w*(1-w),hit:false};
  }

  function roll(cmd){
    var W=window.innerWidth,H=window.innerHeight,S=cmd.size||58;ac();
    var vals=cmd.values,sum=vals[0]+vals[1],dbl=vals[0]===vals[1];
    var floor=clamp(cmd.floorY||H-110,S*2,H-6);
    var sx=clamp(cmd.x==null?W/2:cmd.x,S,W-S),sy=clamp(cmd.y==null?H*.25:cmd.y,S,floor-S*2);
    var cx=clamp(sx+(W/2-sx)*.35,S*1.4,W-S*1.4);
    var gap=S*.72+rnd(0,8);
    var DUR=1500;
    var dice=[0,1].map(function(i){
      var d=makeDie(S),side=i===0?-1:1,tg=TARGET[vals[i]];
      var spin=function(){return (Math.random()<.5?-1:1)*360*ri(2,3)};
      return {d:d,o:{x0:sx+side*S*.18,y0:sy,x1:cx+side*gap,y1:floor-S*.62,up:rnd(70,120)},
        rot:{x:tg[0]+spin(),y:tg[1]+spin(),z:90*ri(0,3)+spin()},
        start:{x:rnd(-40,40),y:rnd(-40,40),z:rnd(-40,40)},hit:false};
    });
    var t0=null;
    function frame(ts){
      if(t0===null)t0=ts;
      var t=Math.min(1,(ts-t0)/DUR),r=easeOut(Math.min(1,t/0.97));
      dice.forEach(function(k){
        var p=path(k.o,t);
        k.d.die.style.transform='translate3d('+(p.x-S/2)+'px,'+(p.y-S/2)+'px,0)';
        var rx=k.start.x+(k.rot.x-k.start.x)*r,ry=k.start.y+(k.rot.y-k.start.y)*r,rz=k.start.z+(k.rot.z-k.start.z)*r;
        k.d.cube.style.transform='rotateX('+rx+'deg) rotateY('+ry+'deg) rotateZ('+rz+'deg)';
        var hgt=clamp((k.o.y1-p.y)/260,0,1);
        k.d.shadow.style.transform='translate3d('+(p.x-S*.625)+'px,'+(floor-S*.2)+'px,0) scale('+(1-hgt*.55)+')';
        k.d.shadow.style.opacity=String(.85-hgt*.7);
        if(t>=.62&&!k.hit){k.hit=true;burst(p.x,floor-S*.1,9,false);click(true);}
      });
      if(t<1){requestAnimationFrame(frame);return;}
      // Aterrizaje exacto en la cara sorteada.
      dice.forEach(function(k){k.d.cube.style.transform='rotateX('+k.rot.x+'deg) rotateY('+k.rot.y+'deg) rotateZ('+k.rot.z+'deg)';});
      burst(cx,floor-S*.9,dbl?26:14,dbl);click(true);
      post({type:'done',id:cmd.id,values:vals,sum:sum,doubles:dbl,seatIndex:cmd.seatIndex,userName:cmd.userName});
      // Se quedan 2 s mostrando el resultado y luego desaparecen (el resultado queda en el chat).
      setTimeout(function(){dice.forEach(function(k){
        if(k.d.die.animate)k.d.die.animate([{opacity:1},{opacity:0}],{duration:350,fill:'forwards'});else k.d.die.style.opacity='0';
        k.d.shadow.style.transition='opacity .35s';k.d.shadow.style.opacity='0';});},2000);
      setTimeout(function(){dice.forEach(function(k){k.d.die.remove();k.d.shadow.remove();});post({type:'cleared',id:cmd.id});},2400);
    }
    requestAnimationFrame(frame);
  }


  // ===================== Sonido (clics mecánicos sintetizados) =====================
  var AC=null,NOISE=null,lastClick=0;
  function ac(){try{if(!AC){var C=window.AudioContext||window.webkitAudioContext;if(C){AC=new C();var len=Math.floor(AC.sampleRate*.05);NOISE=AC.createBuffer(1,len,AC.sampleRate);var d=NOISE.getChannelData(0);for(var i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);}}if(AC&&AC.state==='suspended')AC.resume();}catch(e){}return AC}
  function click(strong){
    var a=ac();if(!a||!NOISE)return;var now=performance.now();if(!strong&&now-lastClick<28)return;lastClick=now;
    try{var t=a.currentTime,src=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();
      src.buffer=NOISE;f.type='bandpass';f.frequency.value=strong?1400:3200;f.Q.value=strong?2:6;
      g.gain.setValueAtTime(strong?.9:.35,t);g.gain.exponentialRampToValueAtTime(.001,t+(strong?.12:.04));
      src.connect(f);f.connect(g);g.connect(a.destination);src.start(t);
      if(strong){var o=a.createOscillator(),og=a.createGain();o.type='triangle';o.frequency.setValueAtTime(190,t);o.frequency.exponentialRampToValueAtTime(70,t+.12);
        og.gain.setValueAtTime(.5,t);og.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(og);og.connect(a.destination);o.start(t);o.stop(t+.15);}
    }catch(e){}
  }

  // ===================== Ruleta 000-999 =====================
  var REELS=window.__REEL_IMGS__||[],RLOGO=window.__ROULETTE_LOGO__||LOGO,rq=[],rbusy=false,CH=96;
  function spin(cmd){rq.push(cmd);if(!rbusy)nextSpin();}
  function nextSpin(){var c=rq.shift();if(!c){rbusy=false;return;}rbusy=true;runSpin(c);}
  function easeOutCubic(t){return 1-Math.pow(1-t,3)}
  function runSpin(cmd){
    var W=window.innerWidth,H=window.innerHeight,mw=Math.min(W*.92,370);
    var digits=String(cmd.number).replace(/[^0-9]/g,'').padStart(3,'0').slice(-3).split('').map(Number);
    var wrap=el('rl-wrap');wrap.style.width=mw+'px';
    var frame=el('rl-frame',wrap),box=el('rl',frame);
    var logo=el('rl-logo',box);if(RLOGO)logo.style.backgroundImage='url('+RLOGO+')';
    var bulbs=el('rl-bulbs',box);for(var b=0;b<12;b++)bulbs.appendChild(document.createElement('i'));
    var title=el('rl-title',box);title.textContent='RULETA 000 – 999';
    var row=el('rl-reels',box);el('rl-mark l',row);el('rl-mark r',row);
    var reels=[0,1,2].map(function(i){
      var r=el('reel',row),bg=el('reel-bg',r);if(REELS[i])bg.style.backgroundImage='url('+REELS[i]+')';
      el('reel-shade',r);var strip=el('strip',r);el('reel-gloss',r);
      var s0=ri(0,9),cycles=[3,5,7][i],D=cycles*10+((digits[i]-s0+10)%10),total=s0+D+3;
      for(var k=0;k<total;k++){var dg=el('dg',strip);dg.textContent=String(k%10);}
      return {strip:strip,s0:s0,D:D,dur:[1700,2450,3200][i],last:s0,done:false,blur:0};
    });
    var who=el('rl-user',box);who.innerHTML='<b>'+esc(cmd.userName||'')+'</b> tiró la ruleta';
    var mh=wrap.offsetHeight||300;
    var cx=W/2,cy=clamp(H*.42,mh/2+50,H-mh/2-10);
    wrap.style.left=(cx-mw/2)+'px';wrap.style.top=(cy-mh/2)+'px';
    var sx=cmd.x==null?cx:cmd.x,sy=cmd.y==null?H*.2:cmd.y;
    var from='translate('+(sx-cx)+'px,'+(sy-cy)+'px) scale(.2)';
    function setPos(r,p){r.strip.style.transform='translate3d(0,'+(75-CH/2-p*CH)+'px,0)';}
    reels.forEach(function(r){setPos(r,r.s0);});
    if(wrap.animate){wrap.animate([{transform:from,opacity:0},{transform:'translate(0,0) scale(1.04)',opacity:1,offset:.8},{transform:'translate(0,0) scale(1)',opacity:1}],{duration:700,easing:'cubic-bezier(.2,.85,.25,1)',fill:'forwards'});}
    ac();
    setTimeout(function(){
      var t0=performance.now();
      function tick(now){
        var all=true;
        reels.forEach(function(r){
          if(r.done)return;
          var t=Math.min(1,(now-t0)/r.dur),p=r.s0+r.D*easeOutCubic(t);
          setPos(r,p);
          var sp=r.D*3*Math.pow(1-t,2)/r.dur*1000,bl=sp>40?2:sp>18?1:0;
          if(bl!==r.blur){r.blur=bl;r.strip.style.filter=bl?'blur('+bl+'px)':'none';}
          var fl=Math.floor(p+.5);if(fl!==r.last){r.last=fl;click(false);}
          if(t>=1){r.done=true;r.strip.style.filter='none';click(true);
            if(r.strip.animate)r.strip.animate([{transform:'translate3d(0,'+(75-CH/2-(r.s0+r.D)*CH+7)+'px,0)'},{transform:'translate3d(0,'+(75-CH/2-(r.s0+r.D)*CH)+'px,0)'}],{duration:160,easing:'ease-out'});
          }else all=false;
        });
        if(!all){requestAnimationFrame(tick);return;}
        frame.className='rl-frame glow';
        post({type:'spun',id:cmd.id,number:digits.join(''),seatIndex:cmd.seatIndex,userName:cmd.userName});
        // Se queda 2 s mostrando el número y luego desaparece (el resultado queda en el chat).
        setTimeout(function(){
          var out=function(){wrap.remove();nextSpin();};
          if(wrap.animate){var an=wrap.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate(0,10px) scale(.86)',opacity:0}],{duration:380,easing:'ease-in',fill:'forwards'});an.onfinish=out;}
          else out();
        },2000);
      }
      requestAnimationFrame(tick);
    },720);
  }
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

  function onMsg(e){try{var d=typeof e.data==='string'?JSON.parse(e.data):e.data;if(!d)return;if(d.cmd==='roll')roll(d);else if(d.cmd==='spin')spin(d);}catch(err){}}
  window.addEventListener('message',onMsg);document.addEventListener('message',onMsg);
  window.DiceEngine={roll:roll,spin:spin};
  post({type:'ready'});
})();
`;

/** Página completa (fondo transparente) para el WebView o el iframe. */
export const buildDiceHtml = (logoUri: string, roulette?: { logo: string; reels: readonly string[] }): string =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">` +
  `<style>${CSS}</style></head><body><div id="stage"></div>` +
  `<script>window.__DICE_LOGO__=${JSON.stringify(logoUri)};window.__ROULETTE_LOGO__=${JSON.stringify(roulette?.logo ?? logoUri)};window.__REEL_IMGS__=${JSON.stringify(roulette?.reels ?? [])};</script><script>${JS}</script></body></html>`;
