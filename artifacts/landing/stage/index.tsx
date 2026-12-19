import {Stage,Text} from '../../kit'
import './card.css'
const people=[['Priya',12,30,53],['Mei',101,69,52],['Jonah',230,26,78],['Ade',6,73,74],['Tomás',45,47,91]]
export default function Quad(){
 return <Stage width={1024} height={456} compact={{below:600,width:358,height:320}} className="quad">
 {()=> <>{people.map(([name,id,x,y])=><div key={id} className={'student p'+id} style={{left:x+'%',top:y+'%',backgroundImage:'url('+new URL('./'+id+'.png',import.meta.url).href+')'}}><Text>{name}</Text></div>)}</>}
 </Stage>
}
