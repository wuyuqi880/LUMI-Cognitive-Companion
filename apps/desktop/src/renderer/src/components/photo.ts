import type { PhotoKind } from '../../../shared/life'

function canvas(width:number,height:number):CanvasRenderingContext2D {
  const c=document.createElement('canvas')
  c.width=Math.max(1,Math.round(width))
  c.height=Math.max(1,Math.round(height))
  const ctx=c.getContext('2d')!
  ctx.imageSmoothingQuality='high'
  return ctx
}

async function sticker(source:HTMLCanvasElement,kind:PhotoKind):Promise<HTMLCanvasElement>{
  const size=320,n=size*size
  const small=canvas(size,size)
  small.drawImage(source,0,0,size,size)
  const pixels=small.getImageData(0,0,size,size)
  const rgb=pixels.data
  const input=new Float32Array(n*3)
  const mean=[.485,.456,.406],std=[.229,.224,.225]
  for(let i=0;i<n;i++){
    for(let c=0;c<3;c++) input[c*n+i]=(rgb[4*i+c]/255-mean[c])/std[c]
  }
  const mask=Float32Array.from(await window.api.lifeSegment(input))
  if(kind==='food'){
    // A zoomed second view helps the model recognize the dish boundary.
    let l=size,t=size,r=-1,b=-1
    for(let i=0;i<n;i++)if(mask[i]>.55){const x=i%size,y=Math.floor(i/size);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
    if(r>l&&b>t){
      const dx=Math.max(12,(r-l)*.27),dy=Math.max(12,(b-t)*.27)
      const x=Math.max(0,Math.floor(l-dx)),y=Math.max(0,Math.floor(t-dy)),cw=Math.min(size,Math.ceil(r+dx+1))-x,ch=Math.min(size,Math.ceil(b+dy+1))-y
      if(cw>30&&ch>30&&(cw<size*.94||ch<size*.94)){
        const zoom=canvas(size,size);zoom.drawImage(small.canvas,x,y,cw,ch,0,0,size,size)
        const z=zoom.getImageData(0,0,size,size).data,buf=new Float32Array(n*3)
        for(let i=0;i<n;i++)for(let c=0;c<3;c++)buf[c*n+i]=(z[4*i+c]/255-mean[c])/std[c]
        try{
          const refined=await window.api.lifeSegment(buf)
          for(let j=y;j<y+ch;j++)for(let i=x;i<x+cw;i++){
            const a=refined[Math.min(size-1,Math.floor((j-y)*size/ch))*size+Math.min(size-1,Math.floor((i-x)*size/cw))]
            if(a>.18)mask[j*size+i]=Math.max(mask[j*size+i],a*.85)
          }
        }catch{/* Keep the first pass if the optional second pass fails. */}
      }
    }
  }
  // Reconnect weaker container edges to the foreground, rather than cutting away bowls.
  const seen=new Uint8Array(n),keep=new Uint8Array(n),groups:number[][]=[]
  const threshold=kind==='food'?.025:.22
  for(let i=0;i<n;i++){
    if(seen[i]||mask[i]<threshold)continue
    const queue=[i];seen[i]=1
    for(let k=0;k<queue.length;k++){
      const j=queue[k],x=j%size,y=Math.floor(j/size)
      for(const next of [x>0?j-1:-1,x<size-1?j+1:-1,y>0?j-size:-1,y<size-1?j+size:-1]){
        if(next>=0&&!seen[next]&&mask[next]>=threshold){seen[next]=1;queue.push(next)}
      }
    }
    if(queue.length>n*.002&&queue.some(j=>mask[j]>.48))groups.push(queue)
  }
  const rank=(g:number[])=>g.reduce((sum,j)=>sum+mask[j]*(1-.42*Math.abs(j%size-size/2)/(size/2)),0)
  groups.sort((a,b)=>rank(b)-rank(a))
  const main=groups[0]
  if(!main)throw Error('No clear subject')
  for(const g of groups){
    const edge=g.some(j=>j%size===0||j%size===size-1||j<size||j>=n-size)
    if(g===main||(!edge&&g.length>main.length*.28&&kind==='drink'))for(const j of g)keep[j]=1
  }
  if(kind==='food'){
    // Opening removes narrow background bridges while retaining the connected dish.
    const core=new Uint8Array(n),opened=new Uint8Array(n),radius=9
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x;if(!keep[i])continue;let solid=true;for(let dy=-radius;dy<=radius&&solid;dy++)for(let dx=-radius;dx<=radius;dx++){if(dx*dx+dy*dy>radius*radius)continue;const xx=x+dx,yy=y+dy;if(xx>=0&&xx<size&&yy>=0&&yy<size&&!keep[yy*size+xx]){solid=false;break}}if(solid)core[i]=1}
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x;if(!core[i])continue;for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){const xx=x+dx,yy=y+dy;if(dx*dx+dy*dy<=radius*radius&&xx>=0&&xx<size&&yy>=0&&yy<size)opened[yy*size+xx]=1}}
    if(opened.some(Boolean))keep.set(opened)
    // Close shallow gaps along a curved dish rim without filling large background regions.
    const expanded=new Uint8Array(n),closed=new Uint8Array(n),closeRadius=5
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(keep[y*size+x])for(let dy=-closeRadius;dy<=closeRadius;dy++)for(let dx=-closeRadius;dx<=closeRadius;dx++){const xx=x+dx,yy=y+dy;if(dx*dx+dy*dy<=closeRadius*closeRadius&&xx>=0&&xx<size&&yy>=0&&yy<size)expanded[yy*size+xx]=1}
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(expanded[y*size+x]){
      let solid=true
      for(let dy=-closeRadius;dy<=closeRadius&&solid;dy++)for(let dx=-closeRadius;dx<=closeRadius;dx++){if(dx*dx+dy*dy>closeRadius*closeRadius)continue;const xx=x+dx,yy=y+dy;if(xx>=0&&xx<size&&yy>=0&&yy<size&&!expanded[yy*size+xx]){solid=false;break}}
      if(solid)closed[y*size+x]=1
    }
    for(let i=0;i<n;i++)if(closed[i])keep[i]=1
  }
  // Fill enclosed holes (rice bowls, translucent cups) without painting an exterior rectangle.
  const outside=new Uint8Array(n),queue:number[]=[]
  for(let j=0;j<n;j++)if(!keep[j]&&(j<size||j>=n-size||j%size===0||j%size===size-1)){outside[j]=1;queue.push(j)}
  for(let k=0;k<queue.length;k++){
    const j=queue[k],x=j%size,y=Math.floor(j/size)
    for(const t of [x>0?j-1:-1,x<size-1?j+1:-1,y>0?j-size:-1,y<size-1?j+size:-1])if(t>=0&&!outside[t]&&!keep[t]){outside[t]=1;queue.push(t)}
  }
  let left=size,top=size,right=0,bottom=0,count=0
  for(let i=0;i<n;i++){
    const opacity=outside[i]?0:keep[i]?Math.max(kind==='food'?.72:.15,Math.min(1,(mask[i]-threshold)/.23)):1
    rgb[i*4+3]=Math.round(opacity*255)
    if(opacity>.1){
      count++
      const x=i%size,y=Math.floor(i/size)
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y)
    }
  }
  if(count<n*.006)throw Error('No clear subject')
  small.putImageData(pixels,0,0)
  const {width:w,height:h}=source
  const cut=canvas(w,h)
  cut.drawImage(source,0,0)
  cut.globalCompositeOperation='destination-in'
  cut.drawImage(small.canvas,0,0,w,h)
  const x=Math.floor(left*w/size),y=Math.floor(top*h/size)
  const width=Math.ceil((right+1)*w/size)-x,height=Math.ceil((bottom+1)*h/size)-y
  const border=Math.max(2,Math.round(Math.max(width,height)*.026))
  const pad=border+2
  const out=canvas(width+pad*2,height+pad*2)
  for(let i=0;i<32;i++){
    const angle=i*Math.PI/16
    out.drawImage(cut.canvas,pad-x+border*Math.cos(angle),pad-y+border*Math.sin(angle))
  }
  out.globalCompositeOperation='source-in'
  out.fillStyle='#fff'
  out.fillRect(0,0,out.canvas.width,out.canvas.height)
  out.globalCompositeOperation='source-over'
  out.drawImage(cut.canvas,pad-x,pad-y)
  return out.canvas
}

async function detect(source:HTMLCanvasElement){
  const ctx=canvas(224,224)
  ctx.drawImage(source,0,0,224,224)
  const data=ctx.getImageData(0,0,224,224).data
  const n=224*224,input=new Float32Array(n*3)
  const mean=[.48145466,.4578275,.40821073],std=[.26862954,.26130258,.27577711]
  for(let c=0;c<3;c++)for(let i=0;i<n;i++)input[c*n+i]=(data[i*4+c]/255-mean[c])/std[c]
  return window.api.lifeDetect(input)
}
export function originalFile(file:File):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}
export type CutPoint={x:number;y:number}
export async function manualCutout(file:Blob,points:CutPoint[],kind:PhotoKind){
  if(points.length<3||points.length>10000)throw Error('Draw an outline first')
  const bitmap=await createImageBitmap(file)
  const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height))
  const w=Math.round(bitmap.width*scale),h=Math.round(bitmap.height*scale)
  const coords=points.map(p=>({x:Math.max(0,Math.min(1,p.x))*w,y:Math.max(0,Math.min(1,p.y))*h}))
  const x=Math.floor(Math.min(...coords.map(p=>p.x))),y=Math.floor(Math.min(...coords.map(p=>p.y)))
  const cw=Math.ceil(Math.max(...coords.map(p=>p.x)))-x,ch=Math.ceil(Math.max(...coords.map(p=>p.y)))-y
  if(cw<8||ch<8){bitmap.close();throw Error('Outline too small')}
  const cut=canvas(cw,ch);cut.beginPath();coords.forEach((p,i)=>i?cut.lineTo(p.x-x,p.y-y):cut.moveTo(p.x-x,p.y-y));cut.closePath();cut.clip()
  cut.drawImage(bitmap,-x,-y,w,h);bitmap.close()
  const pad=Math.max(3,Math.round(Math.max(cw,ch)*.018)),out=canvas(cw+pad*2,ch+pad*2)
  for(let i=0;i<32;i++){const a=i*Math.PI/16;out.drawImage(cut.canvas,pad+Math.cos(a)*pad,pad+Math.sin(a)*pad)}
  out.globalCompositeOperation='source-in';out.fillStyle='white';out.fillRect(0,0,out.canvas.width,out.canvas.height);out.globalCompositeOperation='source-over';out.drawImage(cut.canvas,pad,pad)
  const factor=Math.min(1,280/Math.max(out.canvas.width,out.canvas.height)),thumb=canvas(out.canvas.width*factor,out.canvas.height*factor)
  thumb.drawImage(out.canvas,0,0,thumb.canvas.width,thumb.canvas.height)
  return {kind:kind==='scenery'?'food' as const:kind,picture:out.canvas.toDataURL('image/webp',.9),thumb:thumb.canvas.toDataURL('image/webp',.84),fallback:false}
}
export async function preparePhoto(file:Blob,mode:PhotoKind|'auto'){
  if(file.size>32*1024*1024)throw Error('Image too large')
  const bitmap=await createImageBitmap(file)
  const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height))
  const source=canvas(bitmap.width*scale,bitmap.height*scale)
  source.drawImage(bitmap,0,0,source.canvas.width,source.canvas.height)
  bitmap.close()
  let kind:PhotoKind=mode==='auto'?'scenery':mode
  let result=source.canvas
  let fallback=false
  try{
    if(mode==='auto')kind=await detect(source.canvas)
    if(kind!=='scenery')result=await sticker(source.canvas,kind)
  }catch(e){
    if(mode!=='auto')throw e
    kind='scenery'
    fallback=true
  }
  const factor=Math.min(1,280/Math.max(result.width,result.height))
  const thumb=canvas(result.width*factor,result.height*factor)
  thumb.drawImage(result,0,0,thumb.canvas.width,thumb.canvas.height)
  return {kind,fallback,picture:result.toDataURL('image/webp',.9),thumb:thumb.canvas.toDataURL('image/webp',.84)}
}
