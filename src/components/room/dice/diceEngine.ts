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
    var W=window.innerWidth,H=window.innerHeight,S=cmd.size||54;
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
        if(t>=.62&&!k.hit){k.hit=true;burst(p.x,floor-S*.1,9,false);}
      });
      if(t<1){requestAnimationFrame(frame);return;}
      // Aterrizaje exacto en la cara sorteada.
      dice.forEach(function(k){k.d.cube.style.transform='rotateX('+k.rot.x+'deg) rotateY('+k.rot.y+'deg) rotateZ('+k.rot.z+'deg)';});
      burst(cx,floor-S*.9,dbl?26:14,dbl);
      var b=el('badge'+(dbl?' dbl-on':''));
      b.innerHTML='<div class="row"><span class="n">'+vals[0]+'</span>+<span class="n">'+vals[1]+'</span> = <span class="sum">'+sum+'</span></div>'+(dbl?'<div class="dbl">¡DOBLES!</div>':'');
      b.style.left=cx+'px';b.style.top=Math.max(40,floor-S*1.9)+'px';
      requestAnimationFrame(function(){b.style.opacity='1';b.style.transform='translate(-50%,-50%) scale(1)';});
      post({type:'done',id:cmd.id,values:vals,sum:sum,doubles:dbl,seatIndex:cmd.seatIndex,userName:cmd.userName});
      setTimeout(function(){b.style.transition='transform 1s ease-in,opacity 1s';b.style.transform='translate(-50%,-160%) scale(.9)';b.style.opacity='0';},2600);
      setTimeout(function(){dice.forEach(function(k){
        if(k.d.die.animate)k.d.die.animate([{opacity:1},{opacity:0}],{duration:400,fill:'forwards'});else k.d.die.style.opacity='0';
        k.d.shadow.style.opacity='0';});},3000);
      setTimeout(function(){dice.forEach(function(k){k.d.die.remove();k.d.shadow.remove();});b.remove();post({type:'cleared',id:cmd.id});},3700);
    }
    requestAnimationFrame(frame);
  }

  function onMsg(e){try{var d=typeof e.data==='string'?JSON.parse(e.data):e.data;if(d&&d.cmd==='roll')roll(d);}catch(err){}}
  window.addEventListener('message',onMsg);document.addEventListener('message',onMsg);
  window.DiceEngine={roll:roll};
  post({type:'ready'});
})();
`;

/** Página completa (fondo transparente) para el WebView o el iframe. */
export const buildDiceHtml = (logoUri: string): string =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">` +
  `<style>${CSS}</style></head><body><div id="stage"></div>` +
  `<script>window.__DICE_LOGO__=${JSON.stringify(logoUri)};</script><script>${JS}</script></body></html>`;
