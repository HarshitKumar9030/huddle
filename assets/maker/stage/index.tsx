import { Stage, Text } from '../../kit'
import './card.css'
export default function Maker() {
 return <Stage width={400} height={300} compact={{below:400,width:358,height:300}} className="maker-scene">
 {()=> <>
  <div className="basin" />
  <div className="person"/>
  <div className="credit"><Text>Made by Harshit</Text></div>
 </>}
 </Stage>
}
