import {Component,type ReactNode} from 'react'
export class ReasoningBoundary extends Component<{children:ReactNode;onBack:()=>void},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError():{failed:boolean}{return {failed:true}}
 render():ReactNode{return this.state.failed?<div className="l3-env-card" role="alert"><h3>This reasoning view could not load</h3><p>The rest of LUMI is still available. Try returning to task priorities.</p><button type="button" className="l3-env-tab" onClick={this.props.onBack}>Back to task priorities</button></div>:this.props.children}
}
