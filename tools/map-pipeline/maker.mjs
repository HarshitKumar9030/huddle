// Export a named preset without modifying the student roster.
import sharp from 'sharp'
import fs from 'node:fs'
import { avatar, svg } from '../../assets/zenith/huddle-v2/avatar.mjs'
const dir = new URL('../../assets/maker/',import.meta.url)
fs.mkdirSync(dir,{recursive:true})
const look = avatar('Harshit', {
  skin:'#ffe0bf', hair:'#323044', style:'waves', accessory:'phones',
  face:'smile', outfit:'hoodie', top:'#5269d9', pants:'#35405a', gear:'satchel'
})
fs.writeFileSync(new URL('harshit.json',dir), JSON.stringify(look,null,2)+'\n')
const frames = ['down','left','right','up'].flatMap((d,y) =>
  [0,1,2,3].map(x => ({input:Buffer.from(svg(look,d,x)),left:32*x,top:40*y})))
await sharp({create:{width:128,height:160,channels:4,background:'#00000000'}})
  .composite(frames).png().toFile(new URL('harshit-sheet.png',dir).pathname)
await sharp(frames[0].input).resize({width:384,kernel:'nearest'}).png()
  .toFile(new URL('harshit.png',dir).pathname)
