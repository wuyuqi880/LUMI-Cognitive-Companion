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
  function shadow(c,x,y,rx,ry){const g=c.createRadialGradient(x,y,1,x,y,rx);g.addColorStop(0,'rgba(63,43,95,.23)');g.addColorStop(1,'rgba(63,43,95,0)');ellipse(c,x,y,rx,ry,g)}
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
  function cat(c,s){
    const black=grad(c,181,145,96,'#52505d','#34313f','#211e2b');
    const body=grad(c,180,199,71,'#565360','#373442','#252131');
    const pawFill=(x,y)=>grad(c,x,y,19,'#5b5665','#3a3547','#2b2639');
    const hx=184+(s.headYaw||0)*7,hy=145+(s.headPitch||0)*4+(s.headOffsetY||0)*.35;
    const tailX=271+Math.sin(s.tailPhase||0)*5;
    line(c,p=>{p.moveTo(231,211);p.bezierCurveTo(273,224,tailX+10,173,tailX,155)},'#302b3b',24);
    line(c,p=>{p.moveTo(237,211);p.bezierCurveTo(270,217,tailX+8,177,tailX,157)},grad(c,tailX,171,78,'#4b4658','#3d3849','#292535'),16);
    ellipse(c,183,202,41,42,body,'#292437',1.4);
    ellipse(c,154,226,22,15,pawFill(154,226));
    ellipse(c,213,226,22,15,pawFill(213,226));
    c.save();c.translate(hx,hy);c.rotate((s.headTilt||0)*.7);c.translate(-184,-145);
    const ear=(left)=>{const dir=left?1:-1,x=left?132:236;
      path(c,p=>{p.moveTo(x-dir*11,118);p.bezierCurveTo(x-dir*15,96,x-dir*11,55,x-dir*4,52);p.bezierCurveTo(x+dir*6,47,x+dir*23,75,x+dir*37,101);p.lineTo(x+dir*22,125)},black,'#302a3c',1.5);
      path(c,p=>{p.moveTo(x-dir*2,103);p.quadraticCurveTo(x-dir*4,76,x+dir*2,65);p.quadraticCurveTo(x+dir*15,80,x+dir*25,103)},grad(c,x,83,38,'#f5c6d7','#d992b0','#a9638b'));
    };
    ear(true);ear(false);
    path(c,p=>{p.moveTo(121,112);p.bezierCurveTo(130,94,154,80,184,85);p.bezierCurveTo(216,85,241,101,251,126);p.bezierCurveTo(266,166,240,193,184,196);p.bezierCurveTo(132,193,103,163,116,133);p.quadraticCurveTo(118,121,121,112)},black,'#292535',1.4);
    const close=Math.max(s.blinkProgress||0,s.sleepiness||0,s.petHead*.55||0),gx=(s.eyeGazeX||0)*4,gy=(s.eyeGazeY||0)*2;
    for(const side of [-1,1]){
      const x=184+side*27+gx,y=147+gy;
      if(close>.65)line(c,p=>{p.moveTo(x-9,y);p.quadraticCurveTo(x,y+5,x+9,y)},'#ffdd89',3);
      else{c.save();c.translate(x,y);c.scale(1,Math.max(.18,1-close));path(c,p=>{p.moveTo(side*2,-12);p.bezierCurveTo(side*-10,-9,side*-10,10,side*2,13);p.quadraticCurveTo(side*-3,0,side*2,-12)},grad(c,0,-2,15,'#fff4ce','#ffe299','#d9a74c'));c.restore()}
      for(let i=0;i<2;i++)line(c,p=>{p.moveTo(184+side*44,159+i*7);p.lineTo(184+side*55,157+i*9)},'#e7aec8',2.7);
    }
    line(c,p=>{p.moveTo(176,163);p.quadraticCurveTo(181,170,184,164);p.quadraticCurveTo(188,170,193,163)},'#eeb6ce',3);
    if(s.lumiMovie)movieGlasses(c,184,147,27);
    c.restore();
    line(c,p=>{p.moveTo(156,197);p.quadraticCurveTo(184,210,212,197)},'#b6a2ed',7.4);
    star(c,184,210,12,grad(c,184,206,13,'#fff3bd','#fbd57d','#daa34e'),'#9e80aa');
    return {color:pawFill,shoulders:[{x:157,y:204},{x:211,y:204}],rest:[{x:162,y:232},{x:206,y:232}],pads:'#bd8ea8'};
  }
  function cloud(c,s){
    const bob=Math.sin((s.time||0)*1.9)*2.3,hy=(s.headOffsetY||0)*.2+bob,hx=(s.headYaw||0)*5;
    c.save();c.translate(hx,hy);
    const fill=grad(c,179,143,105,'#fffefa','#fff9f5','#d6cce9');
    path(c,p=>{p.moveTo(119,199);p.bezierCurveTo(91,198,87,167,103,147);p.bezierCurveTo(96,121,117,96,144,100);p.bezierCurveTo(154,72,182,70,200,91);p.bezierCurveTo(223,69,251,86,253,112);p.bezierCurveTo(281,111,293,140,278,163);p.bezierCurveTo(293,192,262,216,239,211);p.bezierCurveTo(221,234,187,233,170,219);p.bezierCurveTo(143,233,121,221,119,199)},fill,'#a99acb',2.6);
    const closed=Math.max(s.blinkProgress||0,s.sleepiness||0),gx=(s.eyeGazeX||0)*4,gy=(s.eyeGazeY||0)*3;
    for(const side of [-1,1]){
      const x=184+side*25+gx,y=161+gy;ellipse(c,184+side*44,180,13,7,'#f0afd0');
      if(closed>.68)line(c,p=>{p.moveTo(x-7,y);p.quadraticCurveTo(x,y+5,x+7,y)},'#655077',3);
      else ellipse(c,x,y,6.2,Math.max(.8,10*(1-closed)),'#5c496f');
    }
    line(c,p=>{p.moveTo(177,181);p.quadraticCurveTo(184,191,191,181)},'#66517c',3.7);
    star(c,251,97,19,grad(c,251,93,19,'#fff4bd','#ffdc86','#eeb965'),'#b59bc4');
    if(s.lumiMovie)movieGlasses(c,184,161,25);
    c.restore();spark(c,107,106,7,'#f3cd82');spark(c,280,120,6,'#d7c3f2');
    return {color:(x,y)=>grad(c,x,y,21,'#fffefd','#fff7f8','#cdbfe8'),shoulders:[{x:138,y:207+hy},{x:230,y:207+hy}],rest:[{x:153,y:230},{x:215,y:230}],pads:'#f0c4db'};
  }
  function rabbit(c,s){
    const shell=grad(c,179,145,88,'#fffefa','#e8e4f2','#bdb4d9');
    const hx=(s.headYaw||0)*5,hy=(s.headPitch||0)*4;
    ellipse(c,184,207,35,33,shell,'#a79acb',1.4);
    round(c,164,193,40,37,13,grad(c,183,201,32,'#f7f4fc','#d6cde8','#ada0d2'),'#a79acb');
    star(c,184,212,10,'#ffe29d','#c1a7c9');
    c.save();c.translate(hx,hy);c.rotate((s.headTilt||0)*.45);
    for(const side of [-1,1]){
      c.save();c.translate(184+side*28,104);c.rotate(side*.16);ellipse(c,0,-28,16,41,grad(c,0,-31,40,'#fffcfa','#e9e4f6','#b7abd9'),'#a99acb',1.4);
      ellipse(c,0,-32,7,28,grad(c,0,-35,30,'#ffdbea','#e8abce','#c88cbc'));c.restore()
    }
    round(c,116,110,136,81,37,shell,'#a79acb',1.7);
    ellipse(c,118,149,13,18,grad(c,118,147,21,'#e9f9ff','#b3d0f4','#829ac4'),'#a79acb',1.5);
    ellipse(c,250,149,13,18,grad(c,250,147,21,'#e9f9ff','#b3d0f4','#829ac4'),'#a79acb',1.5);
    round(c,130,121,108,57,24,grad(c,183,147,57,'#514e66','#343248','#262436'),'#81779e',1.4);
    const closed=Math.max(s.blinkProgress||0,s.sleepiness||0),gx=(s.eyeGazeX||0)*6,gy=(s.eyeGazeY||0)*3;
    for(const side of [-1,1])round(c,184+side*24+gx-5,142+gy+closed*7,10,Math.max(2,18*(1-closed)),5,'#bcecff');
    line(c,p=>{p.moveTo(178,163);p.quadraticCurveTo(184,169,190,163)},'#bcecff',2.3);
    if(s.lumiMovie)movieGlasses(c,184,151,24);
    c.restore();
    return {color:(x,y)=>grad(c,x,y,18,'#fffefa','#e9e3f4','#bdb0da'),shoulders:[{x:156,y:208},{x:212,y:208}],rest:[{x:158,y:232},{x:210,y:232}],pads:'#bddbf1'};
  }
  function paw(c,start,point,style){
    const dx=point.x-start.x,dy=point.y-start.y;
    if(Math.hypot(dx,dy)>15)line(c,p=>{p.moveTo(start.x,start.y);p.quadraticCurveTo(start.x+dx*.30,start.y+dy*.85,point.x,point.y)},style.color((start.x+point.x)/2,(start.y+point.y)/2),19);
    ellipse(c,point.x,point.y,12,8.4,style.color(point.x,point.y));for(let i=-1;i<=1;i++)ellipse(c,point.x+i*3.4,point.y+3.1,1.25,1.55,style.pads)
  }
  function character(c,state,id,typing){
    const s=state||{};const fn=id==='cloud'?cloud:id==='rabbit'?rabbit:cat;
    // Breathing and hops move the body around its ground line; the shadow stays put.
    const hop=s.hop||0,breath=s.breath||0,lean=s.lean||0;
    shadow(c,184,235,(id==='cloud'?84:73)*(1-Math.min(.22,hop*.013)),11);
    c.save();
    if(hop||breath||lean){c.translate(184,240-hop);c.rotate(lean*.13);c.scale(1-breath*.004,1+breath*.011);c.translate(-184,-240)}
    const style=fn(c,s);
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