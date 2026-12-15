import {motion} from 'motion/react'; import type {CSSProperties} from 'react'; import type {CoreState} from '../types';
export default function AICore({state='idle',compact=false}:{state:CoreState;compact?:boolean}){
 const speed=state==='thinking'?2.2:state==='listening'?5:state==='speaking'?3.2:12;
 return <div className={`core-wrap ${compact?'core-compact':''} state-${state}`} aria-label={`AI core ${state}`}>
  <motion.div className="core-orbit orbit-one" animate={{rotate:360}} transition={{duration:speed*2,repeat:Infinity,ease:'linear'}}/>
  <motion.div className="core-orbit orbit-two" animate={{rotate:-360}} transition={{duration:speed*1.4,repeat:Infinity,ease:'linear'}}/>
  <motion.div className="core-orbit orbit-three" animate={{rotate:360}} transition={{duration:speed*.8,repeat:Infinity,ease:'linear'}}/>
  <motion.div className="core-halo" animate={{scale:state==='speaking'?[1,1.12,1]:[1,1.045,1],opacity:[.55,.9,.55]}} transition={{duration:state==='thinking'?1.2:2.8,repeat:Infinity}}/>
  <div className="core-center"><div className="core-glyph">U</div><span className="core-scan"/></div>
  {Array.from({length:12},(_,i)=><i key={i} className="core-particle" style={{'--i':i} as CSSProperties}/>) }
 </div>
}
