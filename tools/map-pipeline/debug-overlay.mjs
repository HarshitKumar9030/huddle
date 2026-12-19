// Renders the collision grid over the campus for visual review: node debug-overlay.mjs <out.png> [x y w h]
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '../..')
const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/campus-map/generated/campus.map.json')))
const bits = Buffer.from(m.grid.blocked, 'base64'), GW = m.grid.width
const out = process.argv[2]; const [x, y, w, h] = (process.argv.slice(3).length ? process.argv.slice(3) : [0, 0, 4096, 4096]).map(Number)
const ov = Buffer.alloc(GW * GW * 4)
for (let k = 0; k < GW * GW; k++) if (bits[k >> 3] & (1 << (k & 7))) { ov[k*4] = 230; ov[k*4+1] = 30; ov[k*4+2] = 60; ov[k*4+3] = 120 }
const ovPng = await sharp(ov, { raw: { width: GW, height: GW, channels: 4 } }).resize(4096, 4096, { kernel: 'nearest' }).png().toBuffer()
const seatSvg = `<svg width="4096" height="4096" xmlns="http://www.w3.org/2000/svg">${m.seats.map(s => `<circle cx="${s.x}" cy="${s.y}" r="4" fill="#00ff88"/>`).join('')}${m.rooms.map(r=>`<rect x="${r.door.threshold[0]}" y="${r.door.threshold[1]}" width="${r.door.threshold[2]}" height="${r.door.threshold[3]}" fill="none" stroke="#2266ff" stroke-width="3"/>`).join('')}</svg>`
let img = sharp(path.join(ROOT, 'assets/zenith/campus-v3/zenith.png')).composite([{ input: ovPng }, { input: Buffer.from(seatSvg) }])
const buf = await img.png().toBuffer()
await sharp(buf).extract({ left: x, top: y, width: w, height: h }).resize({ width: Math.min(w, 1600), kernel: 'nearest' }).png().toFile(out)
