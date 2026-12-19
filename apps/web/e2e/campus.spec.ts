import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const SHOTS = path.resolve(import.meta.dirname, '../../../artifacts/screenshots/m1')
fs.mkdirSync(SHOTS, { recursive: true })

type Snap = { x: number; y: number; room: string | null; zone: string; routing: boolean; sitting: string | null; moving: boolean }
const snap = (page: Page) => page.evaluate(() => (window as unknown as { __huddle: { snapshot(): Snap } }).__huddle.snapshot())
const call = (page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(([f, a]) => (window as unknown as Record<string, Record<string, (...x: unknown[]) => unknown>>).__huddle[f as string]!(...(a as unknown[])), [fn, args] as const)

async function enter(page: Page) {
  await page.goto('/campus')
  await expect(page.getByTestId('search-trigger')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('state-loading')).toHaveCount(0)
  await page.waitForTimeout(400)
}

async function arrive(page: Page, timeout = 40_000) {
  await expect.poll(async () => (await snap(page)).routing, { timeout }).toBe(false)
}

async function shot(page: Page, name: string, browser: string) {
  if (browser !== 'chromium') return
  await page.waitForTimeout(700) // let the camera settle
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

test.describe('explorable campus', () => {
  test('spawns just inside the gate', async ({ page, browserName }) => {
    await enter(page)
    const s = await snap(page)
    expect(s.zone).toBe('gate')
    expect(s.y).toBeLessThan(3930)
    await expect(page.getByTestId('place-pill')).toContainText('Main Gate')
    await shot(page, '01-gate', browserName)
  })

  test('keyboard walks, diagonals are not faster, and the page never scrolls', async ({ page }) => {
    await enter(page)
    await page.getByTestId('campus-canvas').focus()
    const a = await snap(page)
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(600)
    await page.keyboard.up('ArrowUp')
    const b = await snap(page)
    expect(a.y - b.y).toBeGreaterThan(60)
    await page.keyboard.down('KeyW')
    await page.keyboard.down('KeyD')
    await page.waitForTimeout(400)
    await page.keyboard.up('KeyW')
    await page.keyboard.up('KeyD')
    const c = await snap(page)
    const diag = Math.hypot(c.x - b.x, c.y - b.y)
    expect(diag).toBeLessThan(0.4 * 210 * 1.35) // normalized, generous for frame timing
    expect(await page.evaluate(() => window.scrollY + document.scrollingElement!.scrollTop)).toBe(0)
    // the world server agreed with every step
    expect((await snap(page) as unknown as { corrections: number }).corrections).toBe(0)
  })

  test('typing in search never moves the avatar; Escape closes the palette', async ({ page }) => {
    await enter(page)
    const a = await snap(page)
    await page.keyboard.press('/')
    await expect(page.getByTestId('palette')).toBeVisible()
    await page.keyboard.type('wasd dddd')
    await page.waitForTimeout(300)
    const b = await snap(page)
    expect([b.x, b.y]).toEqual([a.x, a.y])
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('palette')).toHaveCount(0)
  })

  test('the F overlay is disabled while typing', async ({ page }) => {
    await enter(page)
    await page.keyboard.press('/')
    await page.keyboard.type('f')
    await expect(page.getByTestId('devpanel')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.getByTestId('campus-canvas').focus()
    await page.keyboard.press('f')
    await expect(page.getByTestId('devpanel')).toBeVisible()
    await expect(page.getByTestId('devpanel')).toContainText('zone')
  })

  test('click to walk, then manual input cancels the route', async ({ page }) => {
    await enter(page)
    const box = (await page.getByTestId('campus-canvas').boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 - 220)
    await expect(page.getByTestId('route-chip')).toBeVisible()
    await page.waitForTimeout(300)
    await page.keyboard.down('ArrowLeft')
    await page.waitForTimeout(150)
    await page.keyboard.up('ArrowLeft')
    await expect(page.getByTestId('route-chip')).toHaveCount(0)
  })

  test('clicking outside the campus explains why', async ({ page }) => {
    await enter(page)
    await call(page, 'walkTo', 300, 4060)
    await expect(page.getByTestId('notice')).toContainText('outside the campus')
  })

  test('walls block: holding left inside a pod stops at its wall', async ({ page }) => {
    await enter(page)
    await call(page, 'walkToRoom', 'focus-pod-3')
    await arrive(page)
    expect((await snap(page)).room).toBe('focus-pod-3')
    await page.getByTestId('campus-canvas').focus()
    await page.keyboard.down('ArrowDown')
    await page.waitForTimeout(1500)
    await page.keyboard.up('ArrowDown')
    // the exit is straight below the inside point, so we leave through the door…
    expect((await snap(page)).room).toBeNull()
    await call(page, 'walkToRoom', 'focus-pod-3')
    await arrive(page)
    await page.keyboard.down('ArrowLeft')
    await page.waitForTimeout(400)
    await page.keyboard.down('ArrowDown')
    await page.waitForTimeout(1500)
    await page.keyboard.up('ArrowDown')
    await page.keyboard.up('ArrowLeft')
    // …but off to the side the bottom wall holds us in
    expect((await snap(page)).room).toBe('focus-pod-3')
  })

  test('sit at a seat in LeCun and stand up', async ({ page, browserName }) => {
    await enter(page)
    await call(page, 'walkToFreeSeat', 'leighton')
    await expect.poll(async () => (await snap(page)).sitting, { timeout: 40_000 }).toMatch(/^leighton:/)
    await expect(page.getByTestId('seat-prompt')).toContainText('Stand up')
    await expect(page.getByTestId('place-pill')).toContainText('LeCun')
    await shot(page, '04-builder-lecun-seated', browserName)
    await page.getByTestId('campus-canvas').focus()
    await page.keyboard.press('e')
    await expect.poll(async () => (await snap(page)).sitting).toBeNull()
    await arrive(page)
    const s = await snap(page)
    expect(s.room).toBe('leighton')
  })

  test('places list walks by keyboard with the same routing', async ({ page }) => {
    await enter(page)
    await page.keyboard.press('p')
    await expect(page.getByTestId('places')).toBeVisible()
    await page.getByRole('button', { name: 'Walk to Hinton' }).click()
    await expect(page.getByTestId('route-chip')).toContainText('Hinton')
    await page.keyboard.press('Escape') // closes the panel, route continues
    await expect(page.getByTestId('places')).toHaveCount(0)
    expect((await snap(page)).routing).toBe(true)
  })

  test('places and map share one side slot with a single active switch', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 820 })
    await enter(page)
    const pressed = () => page.locator('.dock-seg [aria-pressed="true"]')
    await expect(page.getByTestId('minimap')).toBeVisible()
    await expect(pressed()).toHaveCount(1)
    await page.getByTestId('places-toggle').click()
    await expect(page.getByTestId('places')).toBeVisible()
    await expect(page.getByTestId('minimap')).toHaveCount(0) // leaves after its close animation
    await expect(pressed()).toHaveAttribute('data-testid', 'places-toggle')
    await page.getByTestId('minimap-toggle').click()
    await expect(page.getByTestId('places')).toHaveCount(0)
    await expect(page.getByTestId('minimap')).toBeVisible()
    await page.getByTestId('minimap-toggle').click()
    await expect(page.getByTestId('minimap')).toHaveCount(0)
    await expect(pressed()).toHaveCount(0)
  })

  test('profile menu opens, lists account actions, and closes on Escape', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 820 })
    await enter(page)
    await page.getByTestId('profile-trigger').click()
    const menu = page.getByTestId('profile-menu')
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: /Sign out/ })).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(page.getByTestId('profile-trigger')).toHaveAttribute('aria-expanded', 'false')
  })

  test('screenshots: fountain, pod, lounge', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'captures once')
    await enter(page)
    await call(page, 'walkToLandmark', 'fountain')
    await arrive(page)
    await shot(page, '02-fountain', browserName)
    await call(page, 'walkToFreeSeat', 'focus-pod-2')
    await expect.poll(async () => (await snap(page)).sitting, { timeout: 40_000 }).toMatch(/^focus-pod-2:/)
    await shot(page, '03-pod-2-seated', browserName)
    await call(page, 'walkToFreeSeat', 'innovation-lab')
    await expect.poll(async () => (await snap(page)).sitting, { timeout: 40_000 }).toMatch(/^innovation-lab:/)
    await shot(page, '05-lounge-innovation-lab', browserName)
    await page.keyboard.press('p')
    await page.waitForTimeout(600)
    await shot(page, '06-places-panel', browserName)
  })
})

test.describe('touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
  test('joystick walks and tap sets a destination', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox', 'Firefox has no mobile emulation in Playwright')
    await enter(page)
    const joy = page.getByTestId('joystick')
    await expect(joy).toBeVisible()
    const a = await snap(page)
    const b = (await joy.boundingBox())!
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2
    await page.dispatchEvent('[data-testid=joystick]', 'pointerdown', { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: cy, isPrimary: true })
    await page.dispatchEvent('[data-testid=joystick]', 'pointermove', { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: cy - 40, isPrimary: true })
    await page.waitForTimeout(500)
    await page.dispatchEvent('[data-testid=joystick]', 'pointerup', { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: cy - 40, isPrimary: true })
    const c = await snap(page)
    expect(a.y - c.y).toBeGreaterThan(40)
    const canvas = (await page.getByTestId('campus-canvas').boundingBox())!
    await page.touchscreen.tap(canvas.x + canvas.width / 2, canvas.y + 160)
    await expect(page.getByTestId('route-chip')).toBeVisible()
    await shot(page, '07-mobile-375', browserName)
  })
})

test.describe('responsive captures', () => {
  for (const [w, h] of [[768, 1024], [1920, 1080]] as const) {
    test(`renders at ${w}px`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'captures once')
      await page.setViewportSize({ width: w, height: h })
      await enter(page)
      await call(page, 'walkToLandmark', 'fountain')
      await arrive(page)
      await expect(page.getByTestId('search-trigger')).toBeVisible()
      await shot(page, `08-width-${w}`, browserName)
    })
  }
})

test.describe('theme', () => {
  test('follows the system, toggles, persists, and never flashes on load', async ({ page, browserName }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    // the boot script sets the class before hydration
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    // the switch plays a squiggle wipe, flips under it, then lifts it
    await page.getByTestId('theme-toggle').click()
    await expect(page.locator('.theme-wipe')).toHaveCount(1)
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
    await expect(page.locator('.theme-wipe')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('huddle.theme'))).toBe('light')
    await page.getByTestId('theme-toggle').click()
    await expect(page.locator('.theme-wipe')).toHaveCount(0)
    await enter(page)
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await call(page, 'walkToLandmark', 'fountain')
    await arrive(page)
    await shot(page, '09-night-fountain', browserName)
    await page.getByTestId('theme-toggle').click()
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  })
})
