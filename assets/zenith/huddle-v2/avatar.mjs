// Original campus sprites. All coordinates are in a transparent 32 x 40 cell.
const colors = s => s.split(' ').map(x=>'#'+x)
export const choices = {
 skin: colors('693d35 90523c b46b49 d18a5b e7a471 f5be8c ffceaa ffe0bf'),
 hair: colors('323044 493337 664033 9d4831 e5ac59 a7abbc 694c98 285563'),
 style: ['crop','waves','bun','long','bob','curls','part','shaved'],
 top: colors('5269d9 248d82 e35653 f4ac38 7556bf e87ba2 394566 89b954 eae2d1 3b93ce'),
 outfit: ['varsity','stripe','hoodie','shirt','tee'],
 pants: colors('35405a 546e96 545568 906657 366361'),
 accessory: ['none','glasses','phones','earrings','cap'],
 face:['smile','freckles','beard','calm'],
 gear:['satchel','plain','id','plain']
}
export function avatar(seed, edits={}) {
 let h=2166136261
 for(const c of String(seed)) h=Math.imul(h^c.codePointAt(0),16777619)
 const a={}
 for(const [k,v] of Object.entries(choices)){
  h=(Math.imul(1664525,h)+1013904223)>>>0
  a[k]=edits[k]??v[Math.floor(h/4294967296*v.length)]
  if(!v.includes(a[k])) throw Error('Invalid '+k)
 }
 return a
}
const ink='#241f34',white='#fff5df'
function tint(c,d){
 return '#'+c.slice(1).match(/../g).map(v=>Math.max(0,Math.min(255,parseInt(v,16)+d)).toString(16).padStart(2,'0')).join('')
}
export function pixels(config, direction='down', frame=0){
 const {skin:s,hair:h,top:t,pants:p,style:f,outfit:o,face,gear,accessory:a}=avatar('',config)
 const side=['left','right'].includes(direction), back=direction==='up'
 const step=[0,1,0,-1][frame%4], b=Math.abs(step)
 const grid=Array.from({length:40},()=>Array(32).fill(null))
 let dy=0
 function rect(x,y,w,l,c){
  for(let j=y+dy;j<y+dy+l;j++)for(let i=x;i<x+w;i++) grid[j][direction==='left'?31-i:i]=c
 }
 function oval(x,y,w,l,c){
  for(let j=0;j<l;j++){
   const z=Math.round(w/2*(1-Math.sqrt(1-((2*j+1)/l-1)**2)))
   rect(x+z,y+j,w-2*z,1,c)
  }
 }
 function outline(){
  const edge=[]
  grid.forEach((row,y)=>row.forEach((c,x)=>{
   if(!c && [row[x-1],row[x+1],grid[y-1]?.[x],grid[y+1]?.[x]].some(v=>v&&v!==ink))edge.push([x,y])
  }))
  for(const [x,y] of edge)grid[y][x]=ink
 }
 const shadow=tint(s,-37), dark=tint(h,-21), light=tint(h,29), shade=tint(t,-40), hi=tint(t,30)
 const long=f==='long'||f==='bob', bun=f==='bun'
 for(const i of [-1,1]){
  const x=side?14+i*step*4:9+(i+1)*4, lift=i*step>0?2:0
  rect(x,29,5,7-lift,tint(p,-20))
  rect(x+1,30,3,4-lift,p)
  rect(x+(side?0:i===1?0:-1),35-lift,6,3,ink)
  rect(x+(side?1:0),36-lift,5,1,white)
 }
 outline()
 dy=-b
 function arm(x,y){
  oval(x,y+5,4,5,shadow);rect(x+1,y+6,2,3,s)
  rect(x,y,4,7,o==='varsity'?white:shade)
  rect(x+1,y,2,5,o==='varsity'?'#e5d9ca':t)
  rect(x,y+5,4,1,shade)
 }
 if(!side) {arm(7,22+step);arm(21,22-step);outline()}
 const x=side?11:10,w=32-2*x
 rect(x,21,w,10,shade);rect(x+1,22,w-2,7,t)
 rect(x+1,23,1,5,hi)
 if(o==='stripe')for(const y of [24,27])rect(x,y,w,1,white)
 if(o==='hoodie'){
  rect(13,27,6,2,shade)
  if(!back&&!side)for(const i of [14,17])rect(i,22,1,4,white)
  if(back)oval(11,20,10,6,shade)
 }
 if(!back&&!side){
  if(o==='varsity'||o==='shirt'){
   rect(15,22,1,8,shade);rect(18,24,2,2,white)
   for(const i of [12,17])rect(i,21,3,2,white)
   if(o==='shirt')rect(15,22,2,5,ink)
  }
  if(o==='tee')rect(17,24,3,1,white)
 }
 for(const i of [10,18]){
  if(!side){rect(i,32+b,2,1,tint(p,36));rect(i,33+b,1,1,tint(p,18))}
 }
 rect(x,30,w,1,tint(shade,-22))
 for(let i=x+1;i<x+w;i+=2)rect(i,29,1,1,hi)
 if(!side){
  for(const i of [7,21]){
   rect(i,25,4,1,o==='varsity'?'#d4bfaf':shade)
   rect(i+1,23,2,1,o==='varsity'?white:hi)
   rect(i+1,28,2,1,hi)
  }
  if(o==='varsity')for(const y of [24,26,28])rect(15,y,1,1,white)
  if(gear==='id'&&!back){
   for(let i=0;i<4;i++){rect(12+i,22+i,1,1,ink);rect(19-i,22+i,1,1,ink)}
   rect(14,25,4,4,ink);rect(14,25,3,3,white);rect(14,25,3,1,'#4ccfcb')
  }
  if(gear==='satchel'){
   for(let i=0;i<9;i++)rect(11+i,21+i,2,1,'#654049')
   rect(17,27,6,5,ink);rect(18,28,4,3,'#bd7048');rect(18,28,4,1,'#ffbe71');rect(19,29,1,1,white)
  }
 }
 if(side){outline();arm(13-step*3,22)}
 outline()
 if(long){
  const len=f==='long'?19:13
  if(back)oval(6,8,20,len,dark)
  for(const i of side?[7]:[7,22])rect(i,12,side?6:3,len-5,h)
 }
 if(bun){oval(side?5:11,3,10,9,dark);oval(side?6:12,3,7,5,h);rect(side?8:12,8,8,2,t)}
 if(!back){
  oval(7,6,18,16,shadow);oval(8,7,17,13,s)
  rect(12,19,9,2,s)
  for(const i of side?[21]:[11,19]){
   rect(i-1,13,4,1,dark);rect(i,15,2,3,ink);rect(i,15,1,1,white)
   rect(i-1,18,3,1,tint(s,-17))
   rect(i-1,16,1,2,tint(s,42)); rect(i+1,17,1,1,'#714454')
   rect(i-1,15,4,1,ink);rect(i,16,1,1,white)
   if(face==='freckles')for(const j of [-1,1])rect(i+j,18,1,1,shadow)
   if(a==='glasses')rect(i+2,15,1,2,'#96d7e0')
   if(a==='glasses'){
    rect(i-2,14,6,1,ink);rect(i-1,18,4,1,ink)
    for(const u of [-2,3])rect(i+u,15,1,3,ink)
   }
  }
  if(a==='glasses')rect(14,15,side?5:3,1,ink)
  const m=side?22:15
  if(face==='beard'){
   rect(side?17:11,19,side?6:10,2,dark);rect(side?19:13,21,side?3:6,1,h)
   for(const u of side?[17]:[10,21])rect(u,17,1,3,h)
   rect(m-1,19,3,1,s)
  }
  rect(m,17,1,1,tint(s,29));rect(m+1,18,1,1,shadow)
  rect(m,19,2,1,tint(shadow,-38))
  if(face==='smile')rect(m+2,18,1,1,shadow)
 }else oval(7,6,18,16,f==='shaved'?shadow:dark)
 if(f!=='shaved'){
  oval(6,5,20,back?16:8,dark)
  oval(7,5,18,back?14:7,h)
  if(!back){
   rect(7,10,side?9:3,6,dark);rect(7,10,side?8:2,5,h)
   if(!side)rect(22,10,3,6,dark)
   if(f==='part'||long||bun){
    oval(7,7,10,7,h);oval(17,7,8,5,h)
    rect(10,10,4,1,light)
   }
   if(f==='waves')for(const i of [7,11,15,20])oval(i,8,5,i===15?6:5,h)
   if(side)oval(8,10,9,10,h)
  }
  const curl=f==='curls', wave=f==='waves'
  if(bun){oval(side?4:10,3,11,8,dark);oval(side?5:11,3,8,5,h)}
  if(wave||curl){
   for(const [u,v] of [[5,8],[7,5],[11,3],[16,4],[20,5],[22,8],...(curl?[[4,11],[22,11],[9,8],[14,7],[18,9]]:[])]){
    oval(u,v,6,6,dark);oval(u,v,5,5,h)
    rect(u+1,v+1,2,1,light);rect(u,v+2,1,1,light)
   }
  }else if(f==='part'||long||bun){
   oval(7,4,12,8,h);oval(16,5,9,7,h)
   if(!back)for(let k=0;k<5;k++)rect(10+k,13-Math.floor(k/2),1,1,dark)
  }
  for(let y=3;y<26;y++)for(let u=5;u<27;u++){
   const c=grid[y+dy][direction==='left'?31-u:u]
   if(c!==h&&c!==dark)continue
   const strand=(u+Math.floor((y-9)**2/14)+Math.floor(u/4))%5
   const glint=y===7+(u%4===0?1:0)||y===8&&strand===1
   const d=(c===dark?-19:0)+(u>19?-10:0)+(y>14?-11:0)+(glint?33:strand===1?13:strand===3?-9:0)
   rect(u,y,1,1,tint(h,d))
  }
 }else{
  oval(9,6,14,6,tint(s,9));rect(12,7,4,1,tint(s,21))
 }
 if(!back)for(const u of side?[14]:[6,23]){
  oval(u,15,3,4,shadow);rect(u+1,16,1,2,s)
  if(a==='earrings')rect(u+1,18,1,2,'#ffcf44')
 }
 if(a==='phones'){
  rect(11,4,10,1,ink);rect(12,5,8,1,hi)
  for(const u of side?[14]:[5,23]){
   rect(u+1,9,2,8,ink);oval(u,13,4,6,ink);rect(u+1,14,2,4,hi)
  }
  if(side)rect(15,5,2,8,ink)
  else for(let i=0;i<4;i++){rect(9-i,5+i,2,2,ink);rect(21+i,5+i,2,2,ink)}
 }
 if(a==='cap'){
  oval(6,4,20,10,shade);oval(7,4,18,8,t)
  rect(side?15:6,11,side?14:20,2,shade)
  rect(10,6,4,1,hi);rect(9,7,1,3,hi);rect(9,11,14,1,hi);if(!back)rect(side?21:15,7,3,3,white)
 }
 outline()
 return grid
}
export function svg(config,direction,frame){
 const paths=new Map()
 pixels(config,direction,frame).forEach((row,y)=>{
  for(let i=0,j;i<32;i=j){
   const c=row[i]
   for(j=i+1;j<32&&row[j]===c;j++);
   if(c)paths.set(c,(paths.get(c)||'')+'M'+i+' '+y+'h'+(j-i)+'v1H'+i+'z')
  }
 })
 return '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" shape-rendering="crispEdges">'+Array.from(paths,([c,d])=>'<path fill="'+c+'" d="'+d+'"/>').join('')+'</svg>'
}
