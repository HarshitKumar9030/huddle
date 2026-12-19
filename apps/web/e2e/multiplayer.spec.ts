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

test('roles, edit profile, chat, room music, private meetings and full screen', async ({ browser }) => {
  const a = await person(browser, 'leighton:d020')
  const b = await person(browser, 'leighton:d021')
  await expect.poll(async () => (await snap(a.page)).sitting).toBe('leighton:d020')
  await expect.poll(async () => (await snap(b.page)).sitting).toBe('leighton:d021')

  // A becomes an admin through the development-only role switch
  await a.page.getByTestId('profile-trigger').click()
  await a.page.getByTestId('role-admin').click()
  await expect(a.page.getByTestId('profile-menu')).toContainText('Admin')
  // and edits their profile; B sees the new name live
  await a.page.getByTestId('menu-edit-profile').click()
  await expect(a.page.getByTestId('edit-profile')).toBeVisible()
  await a.page.getByTestId('ep-name').fill('Ada Admin')
  await a.page.getByTestId('ep-avatar').nth(3).click()
  await a.page.screenshot({ path: path.join(SHOTS, '03-edit-profile.png') })
  await a.page.getByTestId('ep-save').click()
  await expect(a.page.getByTestId('edit-profile')).toHaveCount(0)
  await expect(a.page.getByTestId('profile-trigger')).toContainText('Ada Admin')
  await expect.poll(async () => (await snap(b.page)).peers.some((p) => p.name === 'Ada Admin')).toBe(true)

  // room chat arrives instantly, with an unread badge when the panel is closed
  await b.page.getByTestId('chat-toggle').click()
  await b.page.getByTestId('chat-input').fill('hello from the lab')
  await b.page.getByTestId('chat-input').press('Enter')
  await expect(b.page.getByTestId('chat-msg')).toContainText('hello from the lab')
  await expect(a.page.getByTestId('chat-unread')).toHaveText('1')
  await a.page.getByTestId('chat-toggle').click()
  await expect(a.page.getByTestId('chat-msg')).toContainText('hello from the lab')
  // People: B sees who's free, waves; A gets a card and waves back
  const bName = (await b.page.getByTestId('profile-trigger').innerText()).trim()
  const bId = (await b.page.getByTestId('profile-trigger').getAttribute('data-person'))!
  await b.page.getByTestId('chat-tab-people').click()
  const adaRow = b.page.getByTestId('person').filter({ hasText: 'Ada Admin' })
  await expect(adaRow).toContainText('Free')
  await adaRow.getByTestId('person-wave').click()
  await expect(adaRow).toContainText('Waved')
  await expect(a.page.getByTestId('ping-wave')).toContainText(`${bName} waved at you`)
  await a.page.screenshot({ path: path.join(SHOTS, '07-wave.png') })
  await a.page.getByTestId('ping-wave-back').click()
  await expect(b.page.getByTestId('ping-wave')).toContainText('Ada Admin waved at you')
  // focusing turns waves away
  await b.page.getByTestId('status-focus').click()
  await a.page.getByTestId('chat-tab-people').click()
  const bRow = a.page.locator(`[data-testid=person][data-person="${bId}"]`)
  await expect(bRow).toContainText('Focusing')
  await expect(bRow.getByTestId('person-wave')).toHaveCount(0)
  await b.page.screenshot({ path: path.join(SHOTS, '08-people.png') })
  await b.page.getByTestId('status-free').click()
  await expect(bRow).toContainText('Free')
  await b.page.getByTestId('ping-wave').getByRole('button', { name: 'Dismiss' }).click()
  await b.page.getByTestId('chat-tab-everyone').click()
  await a.page.getByTestId('chat-toggle').click()

  // only admins choose room music; members see it and can silence it on their device
  await expect(b.page.getByTestId('music-edit')).toHaveCount(0)
  await a.page.getByTestId('music-edit').click()
  await a.page.getByTestId('music-url').fill('https://evil.example/not-music')
  await a.page.getByTestId('music-save').click()
  await expect(a.page.getByTestId('music-editor')).toContainText('YouTube or Spotify')
  // a queue: a video and a playlist, played on one clock for the whole room
  // start from an empty queue, whatever an earlier visit left
  while (await a.page.getByRole('button', { name: /^Remove link/ }).count()) await a.page.getByRole('button', { name: /^Remove link/ }).first().click()
  await a.page.getByTestId('music-url').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  await a.page.getByTestId('music-add').click()
  await a.page.getByTestId('music-url').fill('https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI')
  await a.page.getByTestId('music-add').click()
  await expect(a.page.getByTestId('music-queue').locator('li')).toHaveCount(2)
  await a.page.screenshot({ path: path.join(SHOTS, '09-music-queue.png') })
  await a.page.getByTestId('music-save').click()
  await expect(b.page.getByTestId('room-music')).toContainText('2 in the queue')
  await expect(b.page.getByTestId('room-music').getByRole('img', { name: 'YouTube' })).toBeVisible()
  await expect(b.page.locator('.music-yt iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\//)

  // a private meeting: B is in the room but can neither hear nor join it
  await a.page.getByTestId('call-start-private').click()
  await expect(a.page.getByTestId('invite-picker')).toBeVisible()
  await a.page.getByTestId('invite-confirm').click()
  await expect(a.page.getByTestId('call-controls')).toBeVisible()
  await expect(b.page.getByTestId('call-prompt')).toContainText('Private meeting')
  await expect(b.page.getByTestId('call-prompt')).toContainText('invite only')
  await expect(b.page.getByTestId('call-join')).toHaveCount(0)
  // the music keeps playing for B, and pauses for A, who is in the meeting
  await expect(b.page.getByTestId('room-music')).toContainText('2 in the queue')
  await expect(a.page.getByTestId('room-music')).toContainText('Paused for the meeting')
  await b.page.screenshot({ path: path.join(SHOTS, '04-private-locked.png') })

  // A invites B: B hears it at once and can join
  await a.page.getByTestId('call-invite').click()
  await a.page.locator(`[data-testid=invite-row][data-person="${bId}"]`).click()
  await a.page.getByTestId('invite-confirm').click()
  await expect(b.page.getByTestId('ping-invite')).toContainText('Ada Admin invited you to a meeting')
  await b.page.getByTestId('ping-invite').getByRole('button', { name: 'Dismiss' }).click()
  await expect(b.page.getByTestId('call-prompt')).toContainText('you’re invited')
  await expect(b.page.getByTestId('call-prompt')).toContainText('You can hear it')
  await expect(b.page.getByTestId('room-music')).toContainText('Paused for the meeting')
  await b.page.getByTestId('call-join').click()
  await expect(a.page.getByTestId('call-tile')).toHaveCount(2, { timeout: 20_000 })

  // full screen and back
  await a.page.getByTestId('call-fullscreen').click()
  await expect(a.page.getByTestId('call-full')).toBeVisible()
  await expect(a.page.locator('[data-testid=call-full] [data-testid=call-tile]')).toHaveCount(2)
  await a.page.waitForTimeout(600)
  await a.page.screenshot({ path: path.join(SHOTS, '05-call-full.png') })
  await a.page.keyboard.press('Escape')
  await expect(a.page.getByTestId('call-full')).toHaveCount(0)

  // call chat reaches only the call
  await b.page.getByTestId('call-chat').click()
  await expect(b.page.getByTestId('chat-tab-call')).toHaveAttribute('aria-selected', 'true')
  await b.page.getByTestId('chat-input').fill('call only')
  await b.page.getByTestId('chat-input').press('Enter')
  await a.page.getByTestId('call-chat').click()
  await expect(a.page.getByTestId('chat-msg')).toContainText('call only')
  await a.page.screenshot({ path: path.join(SHOTS, '06-call-chat.png') })

  // tidy up shared state for later runs
  await a.page.getByTestId('chat-toggle').click()
  await a.page.getByTestId('music-edit').click()
  await a.page.getByTestId('music-remove').click()
  await a.page.getByTestId('profile-trigger').click()
  await a.page.getByTestId('role-member').click()
  await a.ctx.close()
  await b.ctx.close()
})
