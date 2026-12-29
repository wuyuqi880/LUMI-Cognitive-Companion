/* LUMI original companion artwork (matte 2.5D canvas), driven by the existing KuroCat motion state. */
(function(global){
  'use strict';
  const R=global.KuroRenderer;
  const themes={
    lavender:{deck:'#baa9db',edge:'#8d78bb',rim:'#e7ddf4',key:'#f8f3fc',accent:'#bda4e5',press:'#8366cf',ink:'#66547f',side:'#b7a6cc',mouse:'#eae0f5',shape:.15},
    matcha:{deck:'#9bbba9',edge:'#618d7a',rim:'#deebe0',key:'#fcf7e5',accent:'#b5d7be',press:'#4c9678',ink:'#496b58',side:'#a9bda9',mouse:'#e6efe4',shape:.30},
    midnight:{deck:'#393b53',edge:'#212233',rim:'#626582',key:'#626784',accent:'#c6b5f3',press:'#7db8f5',ink:'#f4efff',side:'#333650',mouse:'#555974',shape:.035}
  };
  function ellipse(c,x,y,rx,ry,fill,stroke,w=1){
    c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
  }
  function grad(c,x,y,r,top,mid,bottom){
    const g=c.createRadialGradient(x-r*.28,y-r*.43,r*.045,x,y,r*1.18);
    g.addColorStop(0,top);g.addColorStop(.57,mid);g.addColorStop(1,bottom);return g
  }
  function path(c,trace,fill,stroke,w=1.2){
    c.beginPath();trace(c);c.closePath();c.fillStyle=fill;c.fill();
    if(stroke){c.lineJoin='round';c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
  }
  function line(c,trace,color,w=2){
    c.beginPath();trace(c);c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke()
  }
  function star(c,x,y,r,fill,stroke){
    path(c,p=>{for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rad=i%2?r*.43:r;const q=[x+Math.cos(a)*rad,y+Math.sin(a)*rad];i===0?p.moveTo(...q):p.lineTo(...q)}},fill,stroke,1.2)
  }
  function spark(c,x,y,r,fill){path(c,p=>{p.moveTo(x,y-r);p.quadraticCurveTo(x+1,y-1,x+r,y);p.quadraticCurveTo(x+1,y+1,x,y+r);p.quadraticCurveTo(x-1,y+1,x-r,y);p.quadraticCurveTo(x-1,y-1,x,y-r)},fill)}
  function round(c,x,y,w,h,r,fill,stroke,sw=1){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}
  }
  function roundedQuad(c,p,r,fill,stroke,corner=.12){
    c.beginPath();for(let i=0;i<4;i++){const a=p[(i+3)%4],b=p[i],d=p[(i+1)%4],x=b.x+(a.x-b.x)*corner,y=b.y+(a.y-b.y)*corner;
      if(i===0)c.moveTo(x,y);else c.lineTo(x,y);c.quadraticCurveTo(b.x,b.y,b.x+(d.x-b.x)*corner,b.y+(d.y-b.y)*corner)}
    c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.lineWidth=r;c.strokeStyle=stroke;c.stroke()}
  }
  function keyboard(c,state,theme,preview=false,showKeyboard=true,showMouse=true){
    const t=themes[theme]||themes.lavender;const q=(u,v,dy=0)=>{const p=R.screenQuadPoint(u,v);p.y+=dy+(state.kbImpactY||0)*.35;return p};
    if(showKeyboard){
    const plate=(dy)=>[q(-.04,-.12,dy),q(1.04,-.12,dy),q(1.04,1.09,dy),q(-.04,1.09,dy)];
    roundedQuad(c,plate(8),1,'rgba(42,30,70,.16)');
    roundedQuad(c,plate(6),1.4,t.edge);
    roundedQuad(c,plate(0),1.2,t.rim,t.edge);
    roundedQuad(c,[q(-.013,-.046),q(1.013,-.046),q(1.013,1.027),q(-.013,1.027)],.6,t.deck);
    for(const cap of R.KEYCAPS){
      const glow=Math.min(1,state.keyGlow?.[cap.id]||0),u0=(preview?cap.xUnits:1-cap.xUnits-cap.widthUnits)+.005,u1=(preview?cap.xUnits+cap.widthUnits:1-cap.xUnits)-.005,v0=(preview?cap.row/5:1-(cap.row+1)/5)+.02,v1=(preview?(cap.row+1)/5:1-cap.row/5)-.02;
      const points=dy=>[q(u0,v0,dy),q(u1,v0,dy),q(u1,v1,dy),q(u0,v1,dy)];
      const d=glow*1.7;
      roundedQuad(c,points(2.2),.45,t.side,undefined,t.shape);
      roundedQuad(c,points(d),.55,glow>.15?t.press:(cap.isAccent||cap.isSpace||(theme==='matcha'&&cap.widthUnits>.09)?t.accent:t.key),t.side,t.shape);
      if(glow<.15){const a=q(u0+.002,v0+.012,d),b=q(u1-.002,v0+.012,d);line(c,p=>{p.moveTo(a.x,a.y);p.lineTo(b.x,b.y)},'rgba(255,255,255,.26)',.7)}
      const center=q((u0+u1)/2,(v0+v1)/2,d+.15);
      c.save();c.translate(center.x,center.y);if(!preview)c.rotate(Math.PI);c.textAlign='center';c.textBaseline='middle';c.font='600 '+(cap.legend.length===1?4.7:3.6)+'px system-ui';c.fillStyle=glow>.15?'#fff':t.ink;c.fillText(cap.legend,0,0);c.restore();
    }
    ellipse(c,277,289,2,1.4,t.press);
    }
    if(preview||!showMouse)return;
    // Companion mouse echoes the selected keyboard material.
    const mx=75+(state.mouseOffsetX||0)*.3,my=264+(state.mouseOffsetY||0)*.3;
    ellipse(c,mx,my+5,17,23,'rgba(43,32,72,.14)');
    ellipse(c,mx,my,15,22,grad(c,mx,my,25,t.rim,t.mouse,t.edge),t.edge,1);
    line(c,p=>{p.moveTo(mx,my-21);p.lineTo(mx,my-7)},t.edge,1);round(c,mx-2,my-15,4,8,2,t.press);
  }
  function shadow(c,x,y,rx,ry){c.save();c.translate(x,y);c.scale(1,ry/rx);const g=c.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,'rgba(72,52,108,.26)');g.addColorStop(.5,'rgba(72,52,108,.15)');g.addColorStop(1,'rgba(72,52,108,0)');c.beginPath();c.arc(0,0,rx,0,Math.PI*2);c.fillStyle=g;c.fill();c.restore()}

  // Soft matte volume. The space around the shape casts a blurred shadow into the shape's own clip.
  function inner(c,trace,color,dx,dy,blur){
    const m=c.getTransform(),k=Math.hypot(m.a,m.b);
    c.save();c.beginPath();trace(c);c.closePath();c.clip();
    c.shadowColor=color;c.shadowBlur=blur*k;c.shadowOffsetX=dx*k;c.shadowOffsetY=dy*k;
    c.beginPath();c.rect(-300,-300,1000,1000);trace(c);c.closePath();c.fillStyle='#d9cdea';c.fill('evenodd');c.restore()
  }
  function soft(c,trace,fill,ink,o={}){
    const k=o.depth??1;
    c.beginPath();trace(c);c.closePath();c.fillStyle=fill;c.fill();
    if(o.inside){c.save();c.beginPath();trace(c);c.closePath();c.clip();o.inside(c);c.restore()}
    if(o.shade)inner(c,trace,o.shade,-9*k,-12*k,(o.blur??26)*k);
    if(o.light)inner(c,trace,o.light,3.5*k,5*k,7*k);
    if(ink){c.beginPath();trace(c);c.closePath();c.lineJoin='round';c.lineWidth=o.w??2.6;c.strokeStyle=ink;c.stroke()}
  }
  // A drawn line that starts at the outline and thins out.
  function fold(c,a,b,d,color,w=2.6){
    const left=[],right=[];for(let i=0;i<=10;i++){const t=i/10,u=1-t,x=u*u*a[0]+2*u*t*b[0]+t*t*d[0],y=u*u*a[1]+2*u*t*b[1]+t*t*d[1],tx=2*u*(b[0]-a[0])+2*t*(d[0]-b[0]),ty=2*u*(b[1]-a[1])+2*t*(d[1]-b[1]),n=Math.hypot(tx,ty)||1,h=w/2*(1-t*.86);left.push([x-ty/n*h,y+tx/n*h]);right.unshift([x+ty/n*h,y-tx/n*h])}
    c.beginPath();[...left,...right].forEach((q,i)=>i?c.lineTo(...q):c.moveTo(...q));c.closePath();c.fillStyle=color;c.fill()
  }
  function blush(c,x,y,rx,ry,rgb){
    c.save();c.translate(x,y);c.scale(1,ry/rx);const g=c.createRadialGradient(0,0,0,0,0,rx);
    g.addColorStop(0,'rgba('+rgb+',.86)');g.addColorStop(.5,'rgba('+rgb+',.62)');g.addColorStop(1,'rgba('+rgb+',0)');
    c.beginPath();c.arc(0,0,rx,0,Math.PI*2);c.fillStyle=g;c.fill();c.restore()
  }
  // One pair of eyes for the whole family: same oval, two small lights, a soft arc when closed.
  function eyes(c,s,o){
    const closed=Math.max(s.blinkProgress||0,s.sleepiness||0,(s.petHead||0)*(o.pet??0)),gx=(s.eyeGazeX||0)*4,gy=(s.eyeGazeY||0)*3;
    for(const side of [-1,1]){
      const x=184+side*o.gap+gx,y=o.y+gy,rx=o.rx,ry=o.ry*(1-closed);
      if(closed>.68){const up=(s.petHead||0)>.4?-1:1;line(c,p=>{p.moveTo(x-rx-1.2,y);p.quadraticCurveTo(x,y+5.4*up,x+rx+1.2,y)},o.ink,3);continue}
      const g=c.createLinearGradient(0,y-ry,0,y+ry);g.addColorStop(0,o.dark);g.addColorStop(.55,o.ink);g.addColorStop(1,o.glow);
      ellipse(c,x,y,rx,Math.max(.8,ry),g);
      if(closed<.4){ellipse(c,x-rx*.3,y-ry*.42,rx*.36,rx*.42,'rgba(255,255,255,.96)');ellipse(c,x+rx*.34,y+ry*.36,rx*.17,rx*.19,'rgba(255,255,255,.75)')}
    }
  }
  function movieGlasses(c,x,y,spacing=24){
    const left=x-spacing,right=x+spacing,w=35,h=23;
    for(const [i,center] of [left,right].entries()){
      round(c,center-w/2,y-h/2,w,h,7,grad(c,center,y,28,'#6a6582','#3e3a54','#292638'),'#b9a8d6',1.4);
      line(c,p=>{p.moveTo(center-w*.29,y-h*.24);p.lineTo(center-w*.03,y-h*.4)},'rgba(240,232,255,.45)',1.5);
    }
    line(c,p=>{p.moveTo(left+w/2,y);p.quadraticCurveTo(x,y-5,right-w/2,y)},'#a99bc6',2.4)
  }
  function popcorn(c){
    shadow(c,315,278,21,5);
    path(c,p=>{p.moveTo(296,249);p.lineTo(335,249);p.lineTo(329,277);p.quadraticCurveTo(315,283,302,277)},grad(c,315,255,28,'#f9f2e8','#f3d7d9','#c5a5c6'),'#a98aae',1.3);
    for(const i of [-1,0,1])line(c,p=>{p.moveTo(315+i*11,251);p.lineTo(315+i*8,277)},'#c78dad',4);
    ellipse(c,315,249,20,6,'#ae91b0');
    for(const [x,y,r] of [[301,247,6],[309,243,7],[320,243,7],[329,247,6],[315,238,6],[315,249,7]])ellipse(c,x,y,r,r*.78,grad(c,x,y,r*1.4,'#fffaf0','#fff0b9','#e2b974'),'#d2b482',.65);
  }
  // Slow idle movement. It rests at zero while the pet is asked to keep still.
  const wave=(s,speed)=>s.still?0:Math.sin((s.time||0)*speed);
  const GREY='#928cab',CATSHADE='rgba(140,128,176,.32)',CATLIGHT='rgba(255,255,255,.9)';
  const catWhite=c=>grad(c,176,150,100,'#fffefd','#fffcfb','#eceaf4'),catGrey=c=>grad(c,178,120,90,'#e6e4ef','#d3d0e0','#b9b5cd');
  function catHead(c,s){
    const ink=GREY,shade=CATSHADE,light=CATLIGHT,grey=catGrey(c),stripe='#a9a4c0';
    // ears
    for(const d of [-1,1]){c.save();c.translate(184,0);c.scale(d,1);
      soft(c,p=>{p.moveTo(20,112);p.bezierCurveTo(31,96,46,80,57,74);p.bezierCurveTo(64,70,70,73,71,81);p.bezierCurveTo(74,98,75,116,71,136)},grey,ink,{w:2.4,shade,light,depth:.6,
        inside:p=>path(p,q=>{q.moveTo(36,114);q.bezierCurveTo(43,101,51,91,57.5,86.5);q.bezierCurveTo(62,83.5,64,87,64.6,93);q.bezierCurveTo(66,104,66,114,64,128)},grad(p,54,98,30,'#ffdde8','#fbc3d5','#f0adc6'))});
      c.restore()}
    // head
    soft(c,p=>{p.moveTo(184,98);p.bezierCurveTo(218,97,244,112,255,140);p.bezierCurveTo(260,152.7,263.4,162,259.4,173);p.bezierCurveTo(252,193,220,201,184,201);p.bezierCurveTo(148,201,116,193,108.6,173);p.bezierCurveTo(104.6,162,108,152.7,113,140);p.bezierCurveTo(124,112,150,97,184,98)},grey,ink,{shade,light,blur:28,
      inside:p=>{
        path(p,q=>{q.moveTo(184,121);q.bezierCurveTo(180,139,173,150,157,158);q.bezierCurveTo(143,163,133,165,124,168);q.quadraticCurveTo(127,172,126,173);q.quadraticCurveTo(116,173,112,178);q.quadraticCurveTo(114,182,106,186);q.lineTo(106,212);q.lineTo(262,212);q.lineTo(262,186);q.quadraticCurveTo(254,182,256,178);q.quadraticCurveTo(252,173,242,173);q.quadraticCurveTo(241,172,244,168);q.bezierCurveTo(235,165,225,163,211,158);q.bezierCurveTo(195,150,188,139,184,121)},'#fffdfc');
        for(const [x,l,tilt] of [[184,17,0],[171,13,.16],[197,13,-.16]]){p.save();p.translate(x,98);p.rotate(tilt);line(p,q=>{q.moveTo(0,0);q.lineTo(0,l)},stripe,5);p.restore()}
        for(const d of [-1,1])for(const [y,l] of [[146,11],[157,9]])line(p,q=>{q.moveTo(184+d*76,y);q.quadraticCurveTo(184+d*(76-l*.6),y+.5,184+d*(76-l),y+3)},stripe,4.4)
      }});
    for(const side of [-1,1])blush(c,184+side*47,179,16,9.4,'247,170,194');
    eyes(c,s,{gap:28,y:160,rx:7.2,ry:10.4,ink:'#4e4a6b',dark:'#3d3a58',glow:'#7f86b4',pet:1});
    path(c,p=>{p.moveTo(179.4,171);p.quadraticCurveTo(184,169,188.6,171);p.quadraticCurveTo(187,175.2,184,175.6);p.quadraticCurveTo(181,175.2,179.4,171)},'#f09ab4');
    line(c,p=>{p.moveTo(176.6,178);p.quadraticCurveTo(180.6,183,184,177.8);p.quadraticCurveTo(187.4,183,191.4,178)},'#6d6688',2.5);
    for(const d of [-1,1])for(const [y0,y1] of [[172,169],[180,181]])line(c,p=>{p.moveTo(184+d*62,y0);p.quadraticCurveTo(184+d*72,y0-1,184+d*81,y1)},'rgba(146,140,171,.75)',1.7);
    if(s.lumiMovie)movieGlasses(c,184,160,27)
  }
  function catCollar(c){line(c,p=>{p.moveTo(151,197);p.quadraticCurveTo(184,214,217,197)},'#8d7ec0',10.6);line(c,p=>{p.moveTo(151,197);p.quadraticCurveTo(184,214,217,197)},'#b9a8ea',7.4)}
  function catTail(c,q){
    const tl=tail(q,11,10.4,1.6);
    soft(c,tl.trace,'#d3d0e0',GREY,{w:2.4,depth:.5,shade:CATSHADE,light:CATLIGHT,inside:p=>{const m=tl.at(.74),e=tl.at(.8),a=Math.atan2(e[1]-m[1],e[0]-m[0])+Math.PI/2;p.translate(m[0],m[1]);p.rotate(a);path(p,z=>{z.moveTo(-22,4);z.lineTo(-9,-3);z.lineTo(-3,4);z.lineTo(3,-3);z.lineTo(9,4);z.lineTo(22,-3);z.lineTo(30,-70);z.lineTo(-30,-70)},'#fffdfc')}})
  }
  function cat(c,s){
    const ink=GREY,shade=CATSHADE,light=CATLIGHT,bob=wave(s,1.9),held=s.held||0,white=catWhite(c),grey=catGrey(c);
    const hx=(s.headYaw||0)*6,hy=(s.headPitch||0)*4+(s.headOffsetY||0)*.25+bob,wag=Math.sin(s.tailPhase||0)*6;
    if(s.nap){
      // asleep: curled up, the tail around the body
      const breathe=wave(s,1.4)*1.4;
      soft(c,p=>{p.moveTo(126,236);p.bezierCurveTo(116,204,158,190-breathe,206,190-breathe);p.bezierCurveTo(256,190-breathe,282,210,272,236);p.bezierCurveTo(248,244,150,244,126,236)},grey,ink,{shade,light,
        inside:p=>{for(const [x,y,r] of [[222,192,.2],[238,196,.34],[252,203,.5]]){p.save();p.translate(x,y);p.rotate(r);line(p,z=>{z.moveTo(0,-4);z.lineTo(0,12)},'#a9a4c0',5);p.restore()}}});
      catTail(c,[[262,222],[262,243],[214,241],[178,231]]);
      c.save();c.translate(-25,34+breathe*.4);c.translate(184,190);c.rotate(-.03);c.translate(-184,-190);catHead(c,{...s,sleepiness:1,blinkProgress:1});c.restore();
      soft(c,p=>{p.ellipse(134,236,14,7.6,0,0,Math.PI*2)},white,ink,{w:2.3,depth:.4,shade,light});
      return {still:true};
    }
    catTail(c,held?[[212,226],[234,228],[247+wag*.4,230],[250+wag,246]]:[[212,229],[262,240],[262+wag*.5,204],[264+wag,170]]);
    soft(c,p=>{p.moveTo(153,190);p.bezierCurveTo(141,202,135,220,143,233);p.bezierCurveTo(153,242,215,242,225,233);p.bezierCurveTo(233,220,227,202,215,190)},grey,ink,{shade,light,
      inside:p=>path(p,q=>{q.moveTo(162,190);q.bezierCurveTo(153,208,155,232,166,244);q.lineTo(202,244);q.bezierCurveTo(213,232,215,208,206,190)},'#fffdfc')});
    hindFeet(c,white,ink,shade,light,held);
    under(c,184,196,38,20,'rgba(120,106,162,.26)');
    c.save();c.translate(184+hx,190+hy);c.rotate((s.headTilt||0)*.6);c.translate(-184,-190);
    catCollar(c);catHead(c,s);puffStar(c,184,212,11);c.restore();
    return {ink,mid:'#fffcfb',color:(x,y)=>grad(c,x,y,20,'#fffefd','#fffcfb','#eceaf4'),shoulders:[{x:169,y:213},{x:199,y:213}],rest:held?[{x:149,y:226},{x:219,y:226}]:[{x:168.5,y:233},{x:199.5,y:233}],pads:'#f4b2c8',letter:{x:184,y:220}};
  }
  function cloud(c,s){
    if(s.nap)s={...s,sleepiness:1,blinkProgress:1};
    const bob=wave(s,(s.nap?1.4:1.9))*2.3,hy=(s.headOffsetY||0)*.2+bob,hx=(s.headYaw||0)*5,ink='#a99acb';
    c.save();if(s.nap){c.translate(184,238);c.scale(1.05+bob*.004,.84-bob*.006);c.translate(-184,-233)}else c.translate(hx,hy);
    const fill=grad(c,179,143,105,'#fffefa','#fff9f5','#d6cce9');
    soft(c,p=>{p.moveTo(119,199);p.bezierCurveTo(91,198,87,167,103,147);p.bezierCurveTo(96,121,117,96,144,100);p.bezierCurveTo(154,72,182,70,200,91);p.bezierCurveTo(223,69,251,86,253,112);p.bezierCurveTo(281,111,293,140,278,163);p.bezierCurveTo(293,192,262,216,239,211);p.bezierCurveTo(221,234,187,233,170,219);p.bezierCurveTo(143,233,121,221,119,199)},fill,ink,
      {shade:'rgba(168,146,214,.34)',light:'rgba(255,255,255,.95)',blur:30});
    // Little folds where the puffs meet.
    const f=(a,b,d)=>fold(c,a,b,d,'rgba(169,154,203,.72)',2.6);
    f([103,147],[109,140],[117,139]);f([144,100],[153,101],[158,109]);f([200,91],[206,98],[205,107]);
    f([278,163],[272,171],[263,173]);f([239,211],[230,209],[226,201]);f([170,219],[163,213],[163,205]);f([119,199],[118,190],[124,184]);
    for(const side of [-1,1])blush(c,184+side*45,180,16.5,9.5,'240,168,204');
    eyes(c,s,{gap:25,y:161,rx:6.3,ry:10,ink:'#5c496f',dark:'#4d3c61',glow:'#85709f'});
    line(c,p=>{p.moveTo(177,181);p.quadraticCurveTo(184,191,191,181)},'#66517c',3.5);
    puffStar(c,251,97,19);
    if(s.lumiMovie)movieGlasses(c,184,161,25);
    c.restore();spark(c,107,106,7,'#f3cd82');spark(c,280,120,6,'#d7c3f2');
    return {ink,color:(x,y)=>grad(c,x,y,21,'#fffefd','#fffaf8','#e6dcf3'),shoulders:[{x:140,y:205+hy},{x:227,y:204+hy}],rest:s.held?[{x:157,y:246},{x:211,y:246}]:[{x:153,y:230},{x:215,y:230}],pads:'#f0b9d4',still:!!s.nap,letter:{x:184,y:219+hy}};
  }
  function under(c,x,y,w,h,color){c.save();c.beginPath();c.rect(x-w,y,w*2,h*2);c.clip();c.translate(x,y);c.scale(1,h/w);const g=c.createRadialGradient(0,0,0,0,0,w);g.addColorStop(0,color);g.addColorStop(.7,color);g.addColorStop(1,color.replace(/[\d.]+\)$/,'0)'));c.beginPath();c.arc(0,0,w,0,Math.PI*2);c.fillStyle=g;c.fill();c.restore()}
  // The star keeps its place and colours; rounder points and a light on one side.
  function puffStar(c,x,y,r){
    const trace=p=>{const pt=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5+.06,rad=i%2?r*.5:r;pt.push([x+Math.cos(a)*rad,y+Math.sin(a)*rad])}
      for(let i=0;i<10;i++){const a=pt[(i+9)%10],b=pt[i],d=pt[(i+1)%10],k=i%2?.12:.3,p0=[b[0]+(a[0]-b[0])*k,b[1]+(a[1]-b[1])*k],p1=[b[0]+(d[0]-b[0])*k,b[1]+(d[1]-b[1])*k];i?p.lineTo(...p0):p.moveTo(...p0);p.quadraticCurveTo(...b,...p1)}};
    soft(c,trace,grad(c,x,y-4,r,'#fff6cb','#ffdf8f','#f3bf70'),'#b59bc4',{w:1.7,depth:.36,shade:'rgba(240,150,110,.5)',light:'rgba(255,255,255,.9)'});
    line(c,p=>{p.moveTo(x-r*.34,y-r*.2);p.quadraticCurveTo(x-r*.2,y-r*.36,x-r*.05,y-r*.5)},'rgba(255,255,255,.9)',2)
  }
  function moon(c,x,y,r,turn){
    c.save();c.translate(x,y);c.rotate(turn);
    const d=r*.5,q=r*.76,ix=(d*d+r*r-q*q)/(2*d),iy=Math.sqrt(r*r-ix*ix),o=Math.atan2(iy,ix),i=Math.atan2(iy,ix-d);
    const trace=p=>{p.arc(0,0,r,o,Math.PI*2-o);p.arc(d,0,q,Math.PI*2-i,i,true)};
    soft(c,trace,grad(c,-r*.35,-r*.1,r*1.15,'#fff9dc','#ffe9a6','#f9d088'),'#b59bc4',{w:2,depth:.34,shade:'rgba(244,164,120,.42)',light:'rgba(255,255,255,.95)'});
    c.restore()
  }
  // A tapered tail: the centre line is one cubic curve, r0 and r1 are the radii at its two ends.
  function tail(q,r0,r1,bulge=0){
    const at=t=>{const u=1-t;return [0,1].map(k=>u*u*u*q[0][k]+3*u*u*t*q[1][k]+3*u*t*t*q[2][k]+t*t*t*q[3][k])},left=[],right=[],n=26;let ang=0;
    for(let i=0;i<=n;i++){const t=i/n,a=at(Math.max(0,t-.01)),b=at(Math.min(1,t+.01));ang=Math.atan2(b[1]-a[1],b[0]-a[0]);const [x,y]=at(t),r=r0+(r1-r0)*t+Math.sin(t*Math.PI)*bulge;left.push([x+Math.sin(ang)*r,y-Math.cos(ang)*r]);right.unshift([x-Math.sin(ang)*r,y+Math.cos(ang)*r])}
    const [ex,ey]=at(1);
    return {at,trace:p=>{left.forEach((v,i)=>i?p.lineTo(...v):p.moveTo(...v));p.arc(ex,ey,r1,ang-Math.PI/2,ang+Math.PI/2);right.forEach(v=>p.lineTo(...v))}}
  }
  // A narrow lace collar with one bead, sized for the neck between head and body.
  function collar(c,o){
    const n=o.n,L=o.x-o.w/2,step=o.w/n,at=x=>o.y+o.sag*(1-((x-o.x)/(o.w/2))**2);
    const trace=p=>{p.moveTo(L,at(L)-6);p.quadraticCurveTo(o.x,o.y+o.sag*2-6,L+o.w,at(L+o.w)-6);
      for(let i=n-1;i>=0;i--){const x1=L+(i+1)*step,x0=L+i*step;p.lineTo(x1,at(x1)+3);p.bezierCurveTo(x1,at(x1)+step*.95,x0,at(x0)+step*.95,x0,at(x0)+3)}};
    soft(c,trace,o.fill,o.ink,{w:1.8,depth:.35,shade:o.shade});
    for(let i=0;i<n;i++){const x=L+(i+.5)*step;ellipse(c,x,at(x)+4.6,1.5,1.9,o.hole)}
  }
  const PINK='rgba(222,146,192,.3)',SHEEN='rgba(255,255,255,.95)',ROSE='#c79ab6';
  const bunnyFur=c=>grad(c,176,150,100,'#fffefd','#fffaf8','#f8e4ed');
  function rabbitHead(c,s,o={}){
    const ink=ROSE,pink=PINK,light=SHEEN,fur=bunnyFur(c),droop=o.droop||0,sway=wave(s,1.3)*.02;
    // upright ear
    c.save();c.translate(152,112);c.rotate(-.19+sway-droop*.5);
    soft(c,p=>{p.moveTo(-16,14);p.bezierCurveTo(-24,-20,-23,-62,-7,-74);p.bezierCurveTo(3,-81,14,-72,18,-50);p.bezierCurveTo(22,-28,20,-6,17,14)},fur,ink,{w:2.4,shade:pink,light,depth:.8,
      inside:p=>path(p,q=>{q.moveTo(-8,12);q.bezierCurveTo(-14,-18,-13,-51,-4,-60);q.bezierCurveTo(4,-65,10,-55,12,-40);q.bezierCurveTo(15,-20,12,-4,10,12)},grad(p,2,-30,40,'#ffdfe9','#fcc7d8','#f5b0c8'))});
    c.restore();
    // folded ear
    c.save();c.translate(214,111);c.rotate(.2-sway+droop*.32);
    soft(c,p=>{p.moveTo(-17,13);p.bezierCurveTo(-20,-10,-21,-34,-14,-48);p.bezierCurveTo(-5,-60,16,-60,21,-46);p.bezierCurveTo(23,-24,20,-6,16,13)},fur,ink,{w:2.4,shade:pink,light,depth:.8,
      inside:p=>path(p,q=>{q.moveTo(-9,12);q.bezierCurveTo(-12,-10,-12,-28,-7,-40);q.lineTo(14,-36);q.bezierCurveTo(14,-20,12,-4,9,12)},grad(p,2,-24,34,'#fcc7d8','#fcc7d8','#f5b0c8'))});
    soft(c,p=>{p.moveTo(-15,-45);p.bezierCurveTo(-11,-63,10,-69,24,-58);p.bezierCurveTo(39,-48,47,-27,42,-9);p.bezierCurveTo(39,1,30,0,26,-9);p.bezierCurveTo(19,-26,3,-38,-15,-45)},fur,ink,{w:2.4,shade:'rgba(222,146,192,.32)',light,depth:.6});
    c.restore();
    // head
    soft(c,p=>{p.moveTo(184,96);p.bezierCurveTo(216,96,242,112,253,140);p.bezierCurveTo(258,152.7,262,162,258.4,172);p.bezierCurveTo(251.6,193,220,201,184,201);p.bezierCurveTo(148,201,116.4,193,109.6,172);p.bezierCurveTo(106,162,110,152.7,115,140);p.bezierCurveTo(126,112,152,96,184,96)},fur,ink,{shade:pink,light,blur:28});
    // tuft
    path(c,p=>{p.moveTo(176,99);p.quadraticCurveTo(175,89,183,86);p.quadraticCurveTo(181.5,91,184.5,92);p.quadraticCurveTo(188,87,195,88);p.quadraticCurveTo(191,93,193,99)},'#fffefd');
    line(c,p=>{p.moveTo(176,96.4);p.quadraticCurveTo(175,89,183,86);p.quadraticCurveTo(181.5,91,184.5,92);p.quadraticCurveTo(188,87,195,88);p.quadraticCurveTo(191.4,92,192.4,96.6)},ink,2.3);
    for(const side of [-1,1])blush(c,184+side*49,178,17,10,'248,166,196');
    eyes(c,s,{gap:28,y:160,rx:6.8,ry:10.2,ink:'#5f4a69',dark:'#4e3b5b',glow:'#8f7096',pet:1});
    path(c,p=>{p.moveTo(179.6,171);p.quadraticCurveTo(184,168.8,188.4,171);p.quadraticCurveTo(187,175.4,184,175.8);p.quadraticCurveTo(181,175.4,179.6,171)},'#ee96b4');
    line(c,p=>{p.moveTo(177.4,178.2);p.quadraticCurveTo(181,182.8,184,178);p.quadraticCurveTo(187,182.8,190.6,178.2)},'#7a5c80',2.5);
    moon(c,226,119,13.5,-.55);
    if(s.lumiMovie)movieGlasses(c,184,160,27)
  }
  function hindFeet(c,fur,ink,shade,light,held){
    for(const side of [-1,1])soft(c,p=>held?p.ellipse(184+side*20,247,9.4,14,side*-.1,0,Math.PI*2):p.ellipse(184+side*37,234,15,8.4,side*-.08,0,Math.PI*2),fur,ink,{w:2.3,depth:.4,shade,light})
  }
  function rabbit(c,s){
    const ink=ROSE,light=SHEEN,pink=PINK,bob=wave(s,1.9)*1.1,held=s.held||0,fur=bunnyFur(c);
    const hx=(s.headYaw||0)*5,hy=(s.headPitch||0)*4+(s.headOffsetY||0)*.2+bob;
    const puff=(x,y)=>soft(c,p=>{p.moveTo(x-3,y);p.bezierCurveTo(x-10,y-11,x-3,y-22,x+7,y-19);p.bezierCurveTo(x+12,y-28,x+25,y-25,x+25,y-16);p.bezierCurveTo(x+34,y-13,x+33,y-1,x+24,y);p.bezierCurveTo(x+21,y+8,x+6,y+9,x-3,y)},fur,ink,{w:2.3,depth:.45,shade:pink,light});
    if(s.nap){
      // asleep: a loaf with the chin on both paws and the ears laid back
      const breathe=wave(s,1.4)*1.4;
      puff(252,226);
      soft(c,p=>{p.moveTo(128,236);p.bezierCurveTo(118,206,160,194-breathe,206,194-breathe);p.bezierCurveTo(252,194-breathe,276,212,268,236);p.bezierCurveTo(246,243,150,243,128,236)},fur,ink,{shade:'rgba(206,140,190,.34)',light});
      soft(c,p=>{p.ellipse(244,234,17,8.6,.06,0,Math.PI*2)},fur,ink,{w:2.3,depth:.4,shade:pink,light});
      for(const x of [132,186])soft(c,p=>{p.ellipse(x,235,14,8,0,0,Math.PI*2)},fur,ink,{w:2.3,depth:.4,shade:pink,light});
      c.save();c.translate(-25,34+breathe*.4);c.translate(184,190);c.rotate(-.03);c.translate(-184,-190);rabbitHead(c,{...s,sleepiness:1,blinkProgress:1},{droop:1});c.restore();
      return {still:true};
    }
    puff(222,230);
    soft(c,p=>{p.moveTo(155,190);p.bezierCurveTo(143,202,136,220,144,233);p.bezierCurveTo(154,242,214,242,224,233);p.bezierCurveTo(232,220,225,202,213,190)},fur,ink,{shade:'rgba(206,140,190,.34)',light});
    hindFeet(c,fur,ink,pink,light,held);
    under(c,184,196,36,17,'rgba(206,140,190,.26)');
    c.save();c.translate(hx,hy);c.translate(184,190);c.rotate((s.headTilt||0)*.45);c.translate(-184,-190);
    collar(c,{x:184,y:199,w:68,sag:5,n:7,fill:'#fffdfe',ink:'#d3a2bf',hole:'#f3c3d8',shade:'rgba(222,146,192,.3)'});
    rabbitHead(c,s,{droop:held?.55:0});c.restore();
    return {ink,mid:'#fffaf9',color:(x,y)=>grad(c,x,y,20,'#fffefd','#fffaf9','#f8e2ec'),shoulders:[{x:169,y:213},{x:199,y:213}],rest:held?[{x:149,y:226},{x:219,y:226}]:[{x:168.5,y:233},{x:199.5,y:233}],pads:'#f4aec6',letter:{x:184,y:218}};
  }
  function paw(c,start,point,style){
    const dx=point.x-start.x,dy=point.y-start.y,arm=p=>{p.moveTo(start.x,start.y);p.quadraticCurveTo(start.x+dx*.30,start.y+dy*.85,point.x,point.y)},long=Math.hypot(dx,dy)>15,w=style.lw||2.4;
    if(style.ink){
      const along=(stops)=>{const g=c.createLinearGradient(start.x,start.y,point.x,point.y);for(const [t,k] of stops)g.addColorStop(t,k);return g};
      if(long)line(c,arm,along([[0,style.ink+'00'],[.26,style.ink+'00'],[.56,style.ink]]),19+w);
      ellipse(c,point.x,point.y,12.4,9,style.ink,style.ink,w);
      if(long)line(c,arm,along([[0,(style.mid||'#fffaf8')+'00'],[.3,style.mid||'#fffaf8'],[1,style.mid||'#fffaf8']]),19-w*.2);
    }else if(long)line(c,arm,style.color((start.x+point.x)/2,(start.y+point.y)/2),19);
    ellipse(c,point.x,point.y,12,8.6,style.color(point.x,point.y));
    for(let i=-1;i<=1;i++)ellipse(c,point.x+i*3.7,point.y+3.4+(i?0:.7),1.3,1.6,style.pads)
  }
  function letter(c,x,y){
    c.save();c.translate(x,y);c.rotate(-.05);
    const w=54,h=35,box=p=>p.roundRect(-w/2,-h/2,w,h,4.5);
    c.save();c.translate(1,2.4);c.beginPath();box(c);c.fillStyle='rgba(98,76,140,.18)';c.fill();c.restore();
    c.beginPath();box(c);c.fillStyle=grad(c,-4,-6,48,'#ffffff','#fffdfb','#efe6f5');c.fill();
    c.save();c.beginPath();box(c);c.clip();line(c,p=>{p.moveTo(-w/2,h/2);p.lineTo(-5,-1);p.moveTo(w/2,h/2);p.lineTo(5,-1)},'rgba(178,160,206,.6)',1.6);
    path(c,p=>{p.moveTo(-w/2-1,-h/2-1);p.lineTo(w/2+1,-h/2-1);p.quadraticCurveTo(8,4,0,5);p.quadraticCurveTo(-8,4,-w/2-1,-h/2-1)},'#fdf3f8','#c2afd9',1.7);c.restore();
    c.beginPath();box(c);c.strokeStyle='#b3a0cf';c.lineWidth=2;c.stroke();
    path(c,p=>{p.moveTo(0,10);p.bezierCurveTo(-10,3,-7,-4,-2.6,-3.4);p.quadraticCurveTo(-.6,-3,0,-1);p.quadraticCurveTo(.6,-3,2.6,-3.4);p.bezierCurveTo(7,-4,10,3,0,10)},'#f49cb8','#d97b9d',1.1);
    c.restore()
  }
  function character(c,state,id,typing){
    const s=state||{};const fn=id==='cloud'?cloud:id==='rabbit'?rabbit:cat;
    // Breathing and hops move the body around its ground line; the shadow stays put.
    const hop=s.hop||0,breath=s.breath||0,lean=s.lean||0;
    shadow(c,s.nap&&id!=='cloud'?194:184,s.held?252:236,(s.nap?92:id==='cloud'?84:73)*(s.held?.6:1-Math.min(.22,hop*.013)),s.held?7:11);
    c.save();
    if(hop||breath||lean){c.translate(184,240-hop);c.rotate(lean*.13);c.scale(1-breath*.004,1+breath*.011);c.translate(-184,-240)}
    if(s.held)c.translate(0,-13);
    const style=fn(c,s);
    if(style.still){c.restore();return}
    if(s.letter&&style.letter){letter(c,style.letter.x,style.letter.y);const {x,y}=style.letter;style.rest=[{x:x-27,y:y+3},{x:x+27,y:y+3}];style.shoulders=[{x:x-31,y:y-10},{x:x+31,y:y-10}]}
    for(let i=0;i<2;i++){const hit=i===0?s.leftPawActive:s.rightPawActive,raw=i===0?s.leftPaw:s.rightPaw;
      const end=typing&&hit&&raw?{x:raw.x,y:Math.min(286,Math.max(230,raw.y))}:style.rest[i];
      paw(c,style.shoulders[i],end,style)}
    if(typing&&s.hindFootActive>.2&&s.hindFoot)ellipse(c,s.hindFoot.x,s.hindFoot.y,10,7,style.color(s.hindFoot.x,s.hindFoot.y));
    if(typing&&s.tailTyping>.25&&s.tailTip)ellipse(c,s.tailTip.x,s.tailTip.y,7,6,style.color(s.tailTip.x,s.tailTip.y));
    c.restore();
  }
  // A resting keyboard and mouse look the same in every frame, so they are drawn once and reused.
  let resting=null;
  const still=v=>Math.abs(v||0)<.01;
  function desk(c,state,theme,showKeyboard,showMouse){
    if(!showKeyboard&&!showMouse)return;
    if(!still(state.kbImpactY)||!still(state.mouseOffsetX)||!still(state.mouseOffsetY)||Object.keys(state.keyGlow||{}).length){keyboard(c,state,theme,false,showKeyboard,showMouse);return}
    const {width,height}=c.canvas,key=[theme,showKeyboard,showMouse,width,height].join();
    if(resting?.key!==key){
      const picture=document.createElement('canvas');picture.width=width;picture.height=height;
      const p=picture.getContext('2d');p.scale(width/360,height/320);p.translate(0,-14);
      keyboard(p,{keyGlow:{}},theme,false,showKeyboard,showMouse);resting={key,picture}
    }
    c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(resting.picture,0,0);c.restore()
  }
  function scene(c,state,id,theme,movie=false,showKeyboard=true,showMouse=true){
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);c.save();
    c.scale(c.canvas.width/360,c.canvas.height/320);c.translate(0,-14);desk(c,state,theme,showKeyboard,showMouse);character(c,{...state,lumiMovie:movie},id,showKeyboard);
    if(movie)popcorn(c)
    c.restore()
  }
  function portrait(canvas,id,mood){
    const c=canvas.getContext('2d');if(!c)return;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.save();c.scale(canvas.width/300,canvas.height/240);c.translate(-43,-26);c.scale(1.04,1.04);
    character(c,{headPitch:mood==='thinking'?.2:0,headYaw:mood==='thinking'?.3:0,petHead:mood==='alert'?.15:0,time:0},id,false);c.restore()
  }
  // Animated portrait: the same framing as portrait(), with a caller-supplied pose.
  function companion(canvas,id,pose){
    const c=canvas.getContext('2d');if(!c)return;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.save();c.scale(canvas.width/300,canvas.height/240);c.translate(-43,-26);c.scale(1.04,1.04);
    character(c,pose,id,false);c.restore()
  }
  function keyboardPreview(canvas,id){
    const c=canvas.getContext('2d');if(!c)return;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.save();c.scale(canvas.width/225,canvas.height/94);c.translate(-82,-225);keyboard(c,{keyGlow:{}},id,true);c.restore()
  }
  global.LumiPetArt={drawScene:scene,drawPortrait:portrait,drawCompanion:companion,drawKeyboardPreview:keyboardPreview};
  global.dispatchEvent(new Event('lumi-pet-art-ready'));
})(window);