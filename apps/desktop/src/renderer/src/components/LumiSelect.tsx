import {useEffect,useId,useRef,useState,type KeyboardEvent} from 'react'
import {createPortal} from 'react-dom'
type Choice={value:string;label:string}
type Props={label:string;value:string;options:Choice[];onChange:(value:string)=>void}
export function LumiSelect({label,value,options,onChange}:Props):React.JSX.Element{
  const id=useId(),trigger=useRef<HTMLButtonElement>(null),list=useRef<HTMLDivElement>(null)
  const [open,setOpen]=useState(false),[active,setActive]=useState(0)
  const [pos,setPos]=useState({left:0,top:0,width:0,maxHeight:200})
  const selected=Math.max(0,options.findIndex(o=>o.value===value))
  const position=()=>{const r=trigger.current?.getBoundingClientRect();if(!r)return
    const gap=5,desired=Math.min(options.length*34+12,220),below=window.innerHeight-r.bottom-9,above=r.top-9
    const up=below<desired&&above>below
    const height=Math.max(48,Math.min(desired,up?above:below))
    setPos({left:Math.round(r.left),top:Math.round(up?r.top-gap-height:r.bottom+gap),width:Math.round(r.width),maxHeight:height})
  }
  const close=()=>setOpen(false)
  const choose=(i:number)=>{const option=options[i];if(option)onChange(option.value);close();trigger.current?.focus()}
  const show=()=>{setActive(selected);position();setOpen(true)}
  useEffect(()=>{if(!open)return
    const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!trigger.current?.contains(e.target)&&!list.current?.contains(e.target))setOpen(false)}
    const onScroll=(event:Event)=>{if(event.target instanceof Node&&list.current?.contains(event.target))return;position()}
    const onResize=()=>position()
    document.addEventListener('pointerdown',outside,true)
    window.addEventListener('resize',onResize)
    window.addEventListener('scroll',onScroll,true)
    return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',onResize);window.removeEventListener('scroll',onScroll,true)}
  },[open,options.length])
  useEffect(()=>{if(open)list.current?.querySelector('[data-active="true"]')?.scrollIntoView({block:'nearest'})},[open,active])
  const key=(e:KeyboardEvent<HTMLButtonElement>)=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();return}
    if(e.key==='Tab'){close();return}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End'){
      e.preventDefault();if(!open){show();return}
      setActive(i=>e.key==='Home'?0:e.key==='End'?options.length-1:Math.min(options.length-1,Math.max(0,i+(e.key==='ArrowDown'?1:-1))));return
    }
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(open)choose(active);else show()}
  }
  return <div className="lumi-choice">
    <button type="button" ref={trigger} className="lumi-choice-trigger" role="combobox" aria-label={label} aria-expanded={open} aria-haspopup="listbox" aria-controls={open?id:undefined} aria-activedescendant={open?id+'-'+active:undefined} onClick={()=>open?close():show()} onKeyDown={key}>
      <span>{options[selected]?.label??value}</span><svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {open&&createPortal(<div ref={list} id={id} role="listbox" aria-label={label} className={"lumi-choice-popover "+(trigger.current?.closest(".l3-app")?.className.match(/skin-(refined|stationery)/)?.[0]??"skin-refined")} style={pos}>{options.map((option,i)=><button key={option.value} id={id+'-'+i} type="button" role="option" aria-selected={option.value===value} data-active={i===active} onPointerMove={()=>setActive(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(i)}><span>{option.label}</span>{option.value===value&&<svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}</button>)}</div>,document.body)}
  </div>
}
