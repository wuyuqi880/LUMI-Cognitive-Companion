/** The glass ball of a Live talk: a ribbon of light inside it follows the voice. One fragment shader, no library. */
const SKINS = {
  stationery: { top: '#66a0e0', mid: '#95c2f0', low: '#e6f1fd', ring: '#4b8ee6', ink: '#33567c' },
  refined: { top: '#a590d6', mid: '#c3b2e8', low: '#f3edfc', ring: '#8a78dc', ink: '#574576' }
}
export type OrbSkin = keyof typeof SKINS
const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uT,uL,uThink,uPad;uniform vec3 cTop,cMid,cLow,cRing,cInk;
float taper(float x,float w){float k=1.-(x*x)/(w*w);return k>0.?k*k*(1.5-.5*k):0.;}
// A hill of light that stands on the horizon. Red bends up and blue bends down, so white light gets a warm crest and a cool foot.
vec3 hillLight(vec2 q,float up,float foot,float d,float soft,float on){
  vec3 o=vec3(1.15,.10,-.75)*d;
  vec3 hi=1.-smoothstep(up+o-soft*.45,up+o+soft,vec3(q.y));
  vec3 lo=smoothstep(-foot-d*vec3(-.2,.35,1.)-soft*.3,-foot-d*vec3(-.2,.35,1.)+soft*.3,vec3(q.y));
  return hi*lo*on*(1.-.42*smoothstep(0.,max(up,.001),q.y));
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uRes)/(.5*min(uRes.x,uRes.y))*uPad;p.y-=.03;
  float px=2.*uPad/min(uRes.x,uRes.y),ang=atan(p.y,p.x),t=uT,L=uL;
  float R=1.+uL*.018*sin(3.*ang+t*2.6)+uL*.012*sin(2.*ang-t*1.9);
  float r=length(p)/R,inside=smoothstep(1.+px,1.-px,r);
  vec2 s=p/R;float z=sqrt(max(0.,1.-dot(s,s)));
  vec2 q=s*(1.+.30*(1.-z));
  // glass turns the room upside down: sky above, paper below, one horizon between them
  float side=smoothstep(.45,1.,abs(q.x)),hz=q.y-.015*sin(q.x*2.4+t*.6)*(1.-side);
  float m=smoothstep(-mix(.02,.20,side),mix(.02,.20,side),hz);
  vec3 sky=mix(cMid,cTop,smoothstep(.02,.62,q.y)),sea=mix(mix(cLow,cMid,.28),cLow,smoothstep(-1.05,-.15,q.y));
  vec3 col=mix(sea,sky,m);
  // a thin ring of light on its own floor
  vec2 e=(q-vec2(0.,-.60))/vec2(.60,.275);float el=length(e);
  float ring=exp(-pow((el-1.)/.12,2.))*(.22+.78*smoothstep(.9,-.6,e.y));
  col=mix(col,cRing,ring*(.40+.20*uL));
  // three hills of light that run through each other, tallest while someone speaks
  vec2 q0=q-vec2(0.,.010);float tp=taper(q.x,.86),on=smoothstep(0.,.09,tp),th=uThink;
  float beat=.80+.20*sin(t*3.7),A=tp*(.045+.36*L*beat),x=q.x;
  float u0=A*(.72+.28*sin(x*3.0-t*2.6)*sin(t*.9+.6)),u1=A*(.10+.98*pow(.5+.5*sin(x*4.1+t*3.4),1.25)),u2=A*(.08+1.0*pow(.5+.5*sin(x*3.5-t*4.1+2.),1.25));
  float soft=.030+.030*L,dis=(.030+.046*L)*(.3+.7*tp),foot=.010+.022*L*tp;
  // thinking: the light gathers into a small pearl that rolls along the horizon
  float px0=.46*sin(t*2.3),pr=taper(x-px0,.24);u0=mix(u0,pr*.115,th);u1=mix(u1,pr*.09,th);u2=mix(u2,pr*.09,th);on=mix(on,smoothstep(0.,.12,pr),th);
  float top=max(u0,max(u1,u2)),over=max(0.,q0.y-top),near=mix(taper(q.x,.96),pr,th);
  col=mix(col,vec3(1.,.74,.80),near*(.34+.36*uL)*exp(-over/(.045+.075*uL))*step(0.,q0.y));
  float re=max(0.,-q0.y),ru=max(u1,u0)*.55;col=mix(col,vec3(1.),near*.55*(1.-smoothstep(ru*.2,ru+.03,re))*step(q0.y,0.));
  vec3 l0=hillLight(q0,u0,foot,dis,soft,on),l1=hillLight(q0,u1,foot*.6,dis,soft*1.3,on),l2=hillLight(q0,u2,foot*.6,dis,soft*1.3,on);
  col=mix(col,vec3(1.,.90,.93),l1*.62);col=mix(col,vec3(.93,.98,1.),l2*.62);col=mix(col,vec3(1.),l0*.94);
  col=mix(col,cRing,near*(.50+.30*uL)*exp(-pow((q0.y+foot+.026+.022*L)/(.018+.012*L),2.)));
  // glass: a thin bright rim, a soft window of light at the top, a darker floor edge
  float f=pow(1.-z,4.);col=mix(col,vec3(1.),f*.60);
  vec2 h=(s-vec2(-.16,.80))/vec2(.46,.12);h.y+=.55*h.x*h.x*.35;col=mix(col,vec3(1.),.20*exp(-dot(h,h)));
  col=mix(col,cInk,.12*smoothstep(.975,1.,r)*smoothstep(.5,-.9,s.y));
  vec2 sh=(p-vec2(0.,-1.085))/vec2(.60,.070);float sha=.17*exp(-dot(sh,sh));
  float glow=uL*.20*exp(-pow((length(p)-1.)/.12,2.));
  gl_FragColor=vec4(col*inside+(1.-inside)*(cInk*sha+mix(cTop,vec3(1.),.35)*glow),inside+(1.-inside)*min(1.,sha+glow));
}`
const PAD = 1.2
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
type Paint = (seconds: number, level: number, thinking: number) => void

function glassPainter(canvas: HTMLCanvasElement, skin: OrbSkin): Paint | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const shader = (type: number, source: string): WebGLShader | null => {
    const made = gl.createShader(type)
    if (!made) return null
    gl.shaderSource(made, source)
    gl.compileShader(made)
    return gl.getShaderParameter(made, gl.COMPILE_STATUS) ? made : null
  }
  const vertex = shader(gl.VERTEX_SHADER, VERT),
    fragment = shader(gl.FRAGMENT_SHADER, FRAG),
    program = gl.createProgram()
  if (!vertex || !fragment || !program) return null
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name),
    colours = SKINS[skin]
  for (const [name, hex] of [
    ['cTop', colours.top],
    ['cMid', colours.mid],
    ['cLow', colours.low],
    ['cRing', colours.ring],
    ['cInk', colours.ink]
  ])
    gl.uniform3fv(at(name), rgb(hex))
  gl.uniform1f(at('uPad'), PAD)
  const size = at('uRes'),
    clock = at('uT'),
    voice = at('uL'),
    thought = at('uThink')
  gl.clearColor(0, 0, 0, 0)
  return (seconds, level, thinking) => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(size, canvas.width, canvas.height)
    gl.uniform1f(clock, seconds)
    gl.uniform1f(voice, level)
    gl.uniform1f(thought, thinking)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

/** Machines without WebGL get the same colours and one hill of light. */
function plainPainter(canvas: HTMLCanvasElement, skin: OrbSkin): Paint {
  const x = canvas.getContext('2d'),
    colours = SKINS[skin]
  return (seconds, level, thinking) => {
    if (!x) return
    const n = canvas.width,
      c = n / 2,
      r = c / PAD,
      y = c - 0.03 * r,
      busy = thinking > 0.5
    x.clearRect(0, 0, n, n)
    x.save()
    x.beginPath()
    x.arc(c, y, r, 0, 7)
    x.clip()
    const sky = x.createLinearGradient(0, y - r, 0, y + r)
    for (const [stop, colour] of [
      [0, colours.top],
      [0.38, colours.top],
      [0.49, colours.mid],
      [0.54, colours.low],
      [1, colours.mid]
    ] as const)
      sky.addColorStop(stop, colour)
    x.fillStyle = sky
    x.fillRect(0, 0, n, n)
    const w = r * (busy ? 0.2 : 0.8),
      o = busy ? Math.sin(seconds * 2.3) * 0.46 * r : 0,
      h = r * (busy ? 0.14 : 0.06 + 0.43 * level * (0.8 + 0.2 * Math.sin(seconds * 3.7)))
    x.shadowColor = '#ffb9c8'
    x.shadowBlur = r * 0.09
    x.fillStyle = '#fff'
    x.beginPath()
    x.moveTo(c + o - w, y)
    x.bezierCurveTo(c + o - w * 0.4, y, c + o - w * 0.4, y - h, c + o, y - h)
    x.bezierCurveTo(c + o + w * 0.4, y - h, c + o + w * 0.4, y, c + o + w, y)
    x.fill()
    x.shadowBlur = 0
    x.strokeStyle = colours.ring + '88'
    x.lineWidth = r * 0.035
    x.beginPath()
    x.ellipse(c, y + r * 0.58, r * 0.56, r * 0.25, 0, 0, 7)
    x.stroke()
    x.restore()
  }
}

/** Runs the ball in a square canvas and asks for the voice level (0 to 1) before every picture. Returns the stop switch. */
export function startOrb(
  canvas: HTMLCanvasElement,
  skin: OrbSkin,
  voice: () => { level: number; thinking: boolean }
): () => void {
  const paint = glassPainter(canvas, skin) ?? plainPainter(canvas, skin)
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0,
    loud = 0,
    thought = 0,
    last = performance.now()
  const from = last
  const tick = (now: number): void => {
    const box = Math.max(
      1,
      Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1))
    )
    if (canvas.width !== box) canvas.width = canvas.height = box
    const heard = voice(),
      step = Math.min(0.1, (now - last) / 1000),
      want = Math.min(1, Math.max(0.08, heard.level))
    last = now
    // up fast, down slowly, the way a voice feels
    loud += (want - loud) * (1 - Math.exp(-step * (want > loud ? 18 : 6)))
    thought += ((heard.thinking ? 1 : 0) - thought) * (1 - Math.exp(-step * 6))
    paint(calm.matches ? 1.2 : (now - from) / 1000, calm.matches ? 0.25 : loud, thought)
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
