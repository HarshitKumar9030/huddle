import { test, expect, type Browser, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Two people in two separate browser contexts (two dev guests) against the real world server
 * and the local LiveKit container. Chromium only: it is the browser with fake media devices.
 */
test.skip(({ browserName }) => browserName !== 'chromium', 'fake camera and microphone are Chromium-only')

const SHOTS = path.resolve(import.meta.dirname, '../../../artifacts/screenshots/m4')
fs.mkdirSync(SHOTS, { recursive: true })
const SEAT = 'leighton:d010'

type Snap = { x: number; y: number; room: string | null; sitting: string | null; peers: { id: string; name: string; seat: string | null }[] }
const snap = (p: Page) => p.evaluate(() => (window as unknown as { __huddle: { snapshot(): Snap } }).__huddle.snapshot())

async function person(browser: Browser, spawnSeat: string | null) {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1366, height: 860 } })
  await ctx.addInitScript((seat) => {
    if (seat) localStorage.setItem('huddle.spawnSeat', seat)
    localStorage.setItem('huddle.theme', 'light')
  }, spawnSeat)
  const page = await ctx.newPage()
  await page.goto('/campus')
  await expect(page.getByTestId('search-trigger')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('state-loading')).toHaveCount(0)
  return { ctx, page }
}

test('spawn seats, presence and a room call between two people', async ({ browser }) => {
  // A starts at the saved seat
  const a = await person(browser, SEAT)
  await expect.poll(async () => (await snap(a.page)).sitting).toBe(SEAT)

  // B saved the same seat: it is taken, so B lands at the nearest free seat in the same room
  const b = await person(browser, SEAT)
  await expect.poll(async () => (await snap(b.page)).sitting).not.toBeNull()
  const sb = await snap(b.page)
  expect(sb.sitting).not.toBe(SEAT)
  expect(sb.sitting!.startsWith('leighton:')).toBe(true)
  await expect(b.page.getByTestId('notice')).toContainText('Your seat was taken')

  // each sees the other, and the room count is real
  // (other people may be on the dev campus too, so look for B specifically)
  await expect.poll(async () => (await snap(a.page)).peers.some((p) => p.seat === sb.sitting)).toBe(true)
  const bId = (await snap(a.page)).peers.find((p) => p.seat === sb.sitting)!.id
  await expect(a.page.getByTestId('place-pill')).toContainText(/[2-9]\d* of 100 here/)

  // A starts a call; B sees it and joins
  await expect(a.page.getByTestId('call-start')).toBeVisible()
  await a.page.getByTestId('call-start').click()
  await expect(a.page.getByTestId('call-controls')).toBeVisible()
  await expect(a.page.getByTestId('call-tile')).toHaveCount(1)
  // nothing is on until clicked
  await expect(a.page.getByTestId('call-mic')).toHaveAttribute('aria-pressed', 'false')
  await expect(a.page.getByTestId('call-camera')).toHaveAttribute('aria-pressed', 'false')
  await expect(b.page.getByTestId('call-prompt')).toContainText('1 on the call')
  await b.page.getByTestId('call-join').click()
  await expect(a.page.getByTestId('call-tile')).toHaveCount(2, { timeout: 20_000 })
  await expect(b.page.getByTestId('call-tile')).toHaveCount(2, { timeout: 20_000 })

  // A turns the camera on (synthetic device); B receives video
  await a.page.getByTestId('call-camera').click()
  await expect(a.page.getByTestId('call-camera')).toHaveAttribute('aria-pressed', 'true')
  await expect(b.page.locator('[data-testid=call-tile] video')).toHaveCount(1, { timeout: 20_000 })
  await a.page.getByTestId('call-mic').click()
  await expect(a.page.getByTestId('call-mic')).toHaveAttribute('aria-pressed', 'true')
  await a.page.waitForTimeout(800)
  await a.page.screenshot({ path: path.join(SHOTS, '01-call-a.png') })
  await b.page.screenshot({ path: path.join(SHOTS, '02-call-b.png') })

  // B saves the current seat as their start seat
  await b.page.getByTestId('spawn-toggle').click()
  await expect(b.page.getByTestId('spawn-toggle')).toHaveAttribute('aria-pressed', 'true')
  expect(await b.page.evaluate(() => localStorage.getItem('huddle.spawnSeat'))).toBe(sb.sitting)

  // B walks out of the room: the server takes B off the call
  await b.page.evaluate(() => (window as unknown as { __huddle: { walkToLandmark(id: string): void; map: { manifest: { landmarks: { id: string }[] } } } }).__huddle.walkToLandmark('fountain'))
  await expect(b.page.getByTestId('notice')).toContainText('You left the call', { timeout: 40_000 })
  await expect(b.page.getByTestId('call-controls')).toHaveCount(0)
  await expect(a.page.getByTestId('call-tile')).toHaveCount(1, { timeout: 20_000 })

  // closing B's tab frees B for everyone
  await b.ctx.close()
  await expect.poll(async () => (await snap(a.page)).peers.some((p) => p.id === bId), { timeout: 20_000 }).toBe(false)
  await a.page.getByTestId('call-leave').click()
  await expect(a.page.getByTestId('call-start')).toBeVisible()
  await a.ctx.close()
})
