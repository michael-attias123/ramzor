// Walks the demo build like a teacher, tab after tab in one session (one
// query cache), and fails on any page error or crash note. Unit tests check
// each part alone; this catches parts that break each other, like the query
// key that an array and an object once shared (the marking page went blank
// only after the day report had loaded the same week).
//
//   pnpm build:demo && pnpm smoke
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PORT = 4179
const BASE = `http://localhost:${PORT}/`
const CRASH = 'משהו השתבש בדף הזה'

const server = spawn('pnpm', ['exec', 'vite', 'preview', '--outDir', 'dist-demo', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
const problems = []
let browser
try {
  await waitForServer()
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 400, height: 860 } })
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
  // An error a CrashBoundary caught never reaches pageerror; it is logged.
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text().split('\n')[0]}`))

  const step = async (name, act) => {
    await act()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(400)
    if (await page.getByText(CRASH).count()) problems.push(`crash note after: ${name}`)
    console.log(`ok  ${name}`)
  }
  const tab = (label) => page.getByRole('navigation').getByRole('link', { name: label, exact: true }).click()

  await step('login', async () => {
    await page.goto(BASE)
    await page.getByLabel('שם משתמש', { exact: true }).fill('demo')
    await page.getByLabel('סיסמה', { exact: true }).fill('demo')
    await page.getByRole('button', { name: 'כניסה' }).click()
    await page.getByRole('heading', { level: 1 }).waitFor()
  })
  await step('class: this week, back a week', async () => {
    await page.getByRole('button', { name: 'השבוע הקודם' }).click()
    await page.getByRole('button', { name: 'השבוע הבא' }).click()
  })
  // Marking today creates this week, so the report below loads it too.
  await step('mark: a lesson today', async () => {
    await tab('סימון')
    await page.getByRole('button', { name: 'אדום' }).first().click()
  })
  await step('class: daily view', async () => {
    await tab('הכיתה')
    await page.getByRole('button', { name: 'יומי' }).click()
  })
  await step('student page', async () => {
    await page.locator('main li a').first().click()
  })
  await step('class: weekly view', async () => {
    await tab('הכיתה')
    await page.getByRole('button', { name: 'שבועי' }).click()
  })
  // A new visit (an empty cache; the demo keeps its data) that opens the day
  // report first: then the marking page reads what the report cached.
  await step('a new visit: day report first', async () => {
    await page.reload()
    await page.getByRole('heading', { level: 1 }).waitFor()
    await tab('דוחות')
  })
  await step('weekly report', async () => {
    await page.getByRole('button', { name: 'שבועי' }).click()
    await page.getByRole('heading', { name: 'כל הכיתה, כל השבוע' }).waitFor()
  })
  await step('mark after the report (the old crash)', () => tab('סימון'))
  await step('manage', () => tab('ניהול כיתה'))
  await step('class again', () => tab('הכיתה'))
} catch (e) {
  problems.push(`step failed: ${e.message.split('\n')[0]}`)
} finally {
  await browser?.close()
  server.kill()
}

if (problems.length) {
  console.error(`\nsmoke failed:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('\nsmoke passed')

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('the demo preview did not start')
}
