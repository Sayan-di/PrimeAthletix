import { ExercisePlayer, type Mistake, type Sex } from './player'

interface Exercise { id: string; name: string; muscles: { name: string; share: number }[]; mistakes: (Mistake & { label: string })[]; custom?: boolean }
interface Set_ { reps: string; load: string; rpe: string }
interface Entry { date: string; name: string; sets: Set_[] }
interface Client { id: string; name: string; log: Entry[] }
interface Data { clients: Client[]; custom: Exercise[] }

const KEY = 'primeathletix'
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
let data: Data = { clients: [], custom: [] }
try { data = JSON.parse(localStorage.getItem(KEY) ?? '') as Data } catch { /* first visit */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { alert('Could not save. Check phone storage.') } }

let library: Exercise[] = []
let current: Exercise | undefined
let client: Client | undefined
let sex: Sex = 'male'
let player: ExercisePlayer | undefined
const all = () => [...data.custom, ...library]
const today = () => new Date().toLocaleDateString('en-CA')

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Record<string, unknown> = {}): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, { textContent: text }, props)
  return node
}
const button = (text: string, onclick: () => void, className = '') => el('button', text, { onclick, className })
function row(className: string, ...children: (Node | string)[]) {
  const d = el('div', '', { className }); d.append(...children); return d
}

function tab(name: string) {
  for (const id of ['ex', 'cl']) $(id).hidden = id !== name
  for (const b of document.querySelectorAll<HTMLElement>('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === name))
  if (name === 'cl') drawClients()
}

function drawList() {
  const q = $<HTMLInputElement>('search').value.toLowerCase()
  const m = $<HTMLSelectElement>('muscle').value
  const shown = all().filter((e) => e.name.toLowerCase().includes(q) && (!m || e.muscles.some((x) => x.name === m)))
  $('list').replaceChildren(...shown.map((e) => {
    const li = el('li'); li.append(button(e.custom ? `${e.name} (custom)` : e.name, () => void open(e))); return li
  }))
}

async function open(e: Exercise) {
  current = e
  $('viewer').hidden = false
  $('name').textContent = e.name
  $('stage').hidden = Boolean(e.custom)
  for (const id of ['play', 'slow', 'sex']) $(id).hidden = Boolean(e.custom)
  $('mistakes').replaceChildren()
  scrollTo(0, 0)
  if (e.custom) return player?.pause()
  try {
    player ??= new ExercisePlayer($<HTMLCanvasElement>('stage'), { data: import.meta.env.BASE_URL })
    await player.load(e.id, sex, e.muscles.map((m) => m.share))
    if (current !== e) return
    player.play()
    $('play').textContent = 'Pause'
    const show = (m: Mistake | null, b: HTMLElement) => {
      player?.compare(m, true)
      for (const x of $('mistakes').children) x.setAttribute('aria-pressed', String(x === b))
    }
    const good: HTMLElement = button('Correct form', () => show(null, good))
    $('mistakes').append(good, ...e.mistakes.map((m) => { const b: HTMLElement = button(m.label, () => show(m, b)); return b }))
  } catch {
    $('name').textContent = `${e.name}: 3D view could not load. Check your connection.`
  }
}

function addCustom() {
  const name = prompt('Exercise name')?.trim()
  if (!name) return
  const muscle = prompt('Main muscle (optional)')?.trim()
  data.custom.push({ id: `c${Date.now()}`, name, muscles: muscle ? [{ name: muscle, share: 1 }] : [], mistakes: [], custom: true })
  save(); drawList()
}

function drawClients() {
  const box = $('cl')
  if (!client) {
    const add = button('Add client', () => {
      const name = prompt('Client name')?.trim()
      if (name) { data.clients.push({ id: `p${Date.now()}`, name, log: [] }); save(); drawClients() }
    }, 'main')
    const file = el('input', '', { type: 'file', accept: '.json' })
    file.onchange = async () => {
      try {
        const next = JSON.parse(await file.files![0].text()) as Data
        if (!Array.isArray(next.clients) || !Array.isArray(next.custom)) throw new Error()
        if (confirm('Replace all data on this phone with the backup?')) { data = next; save(); drawClients(); drawList() }
      } catch { alert('This is not a PrimeAthletix backup file.') }
    }
    const backup = button('Download backup', () => {
      el('a', '', { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), download: `primeathletix-${today()}.json` }).click()
    })
    box.replaceChildren(row('row', add), ...data.clients.map((c) => row('row', button(c.name, () => { client = c; drawClients() }))),
      el('h3', 'Backup'), row('row', backup), el('p', 'Restore from a backup:'), file)
    return
  }
  const c = client
  const date = el('input', '', { type: 'date', value: today() })
  const pick = el('select')
  pick.append(...all().map((e) => el('option', e.name, { selected: e === current })))
  const add = button('Add exercise', () => {
    const last = c.log.find((x) => x.name === pick.value)
    c.log.unshift({ date: date.value || today(), name: pick.value, sets: last ? last.sets.map((s) => ({ ...s })) : [{ reps: '', load: '', rpe: '' }] })
    save(); drawClients()
  }, 'main')
  const cards = [...c.log].sort((a, b) => b.date.localeCompare(a.date)).map((entry) => {
    const total = el('p')
    const sum = () => { total.textContent = `Volume load: ${entry.sets.reduce((t, s) => t + (+s.reps || 0) * (+s.load || 0), 0)} kg` }
    const sets = entry.sets.map((s, i) => {
      const inputs = (['reps', 'load', 'rpe'] as const).map((k) => {
        const input = el('input', '', { value: s[k], placeholder: k === 'load' ? 'kg' : k === 'rpe' ? 'RPE' : 'reps', inputMode: 'decimal', ariaLabel: k })
        input.oninput = () => { s[k] = input.value.replace(',', '.'); save(); sum() }
        return input
      })
      return row('set', String(i + 1), ...inputs, button('✕', () => { entry.sets.splice(i, 1); save(); drawClients() }))
    })
    sum()
    return row('card', el('h3', entry.name), el('p', entry.date), ...sets, total, row('row',
      button('Add set', () => { entry.sets.push({ ...(entry.sets.at(-1) ?? { reps: '', load: '', rpe: '' }) }); save(); drawClients() }),
      button('Delete', () => { if (confirm('Delete this exercise?')) { c.log.splice(c.log.indexOf(entry), 1); save(); drawClients() } })))
  })
  box.replaceChildren(row('row', button('All clients', () => { client = undefined; drawClients() }), button('Delete client', () => {
    if (confirm(`Delete ${c.name} and all their workouts?`)) { data.clients.splice(data.clients.indexOf(c), 1); client = undefined; save(); drawClients() }
  })), el('h2', c.name), date, row('row', pick), row('row', add), ...cards)
}

for (const b of document.querySelectorAll<HTMLElement>('[data-tab]')) b.onclick = () => tab(b.dataset.tab!)
$('search').oninput = drawList
$('muscle').onchange = drawList
$('custom').onclick = addCustom
$('close').onclick = () => { $('viewer').hidden = true; player?.pause() }
$('log').onclick = () => tab('cl')
$('play').onclick = () => { if (!player) return; if (player.playing) player.pause(); else player.play(); $('play').textContent = player.playing ? 'Pause' : 'Play' }
$('slow').onclick = () => { if (!player) return; player.speed = player.speed === 1 ? 0.5 : 1; $('slow').setAttribute('aria-pressed', String(player.speed !== 1)) }
$('sex').onclick = () => { sex = sex === 'male' ? 'female' : 'male'; $('sex').textContent = sex === 'male' ? 'Female body' : 'Male body'; if (current) void open(current) }

tab('ex')
drawList()
void fetch(`${import.meta.env.BASE_URL}catalog.json`).then((r) => r.json()).then((list: Exercise[]) => {
  library = list
  $('muscle').append(...[...new Set(list.flatMap((e) => e.muscles.map((m) => m.name)))].sort().map((m) => el('option', m)))
  drawList()
})
if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js')
