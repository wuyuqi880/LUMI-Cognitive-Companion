import type {ReactNode} from 'react'
import {Icon,type IconName} from './Icon'

/** A titled card. It looks the same on every page of the Windows app and in the web app. */
export function Card({icon,title,side,className='',children}:{icon:IconName;title:string;side?:ReactNode;className?:string;children?:ReactNode}):React.JSX.Element{
  return <section className={'l3-card lc '+className}><div className="l3-card-heading"><Icon name={icon} size={22}/><h2>{title}</h2>{side}</div><div className="lc-body">{children}</div></section>
}
