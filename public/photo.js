// Choosing a profile picture: drag it around inside the circle, zoom, save. Only the cropped square ever leaves the browser.
import { icons } from '/icons.js'
const box = document.querySelector('#crop'),
  input = document.querySelector('#photo'),
  SIZE = 320
const says = t => {
  const el = box.querySelector('.error')
  el.textContent = t
  el.hidden = !t
}
let image = null,
  zoom = 1,
  x = 0,
  y = 0,
  saved = null // x and y say where the middle of the circle sits in the picture
const reach = () => Math.min(image.width, image.height) / zoom // how much of the picture the circle shows
function draw() {
  const half = reach() / 2
  x = Math.min(image.width - half, Math.max(half, x))
  y = Math.min(image.height - half, Math.max(half, y))
  const c = box.querySelector('canvas'),
    pen = c.getContext('2d')
  pen.imageSmoothingQuality = 'high'
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, SIZE, SIZE)
  pen.drawImage(image, x - half, y - half, half * 2, half * 2, 0, 0, SIZE, SIZE)
}
function setZoom(z) {
  zoom = Math.min(4, Math.max(1, z))
  const r = box.querySelector('input')
  r.value = zoom
  r.style.setProperty('--at', (zoom - 1) / 3)
  draw()
}
// Opens the file picker. `done` runs once the new picture is saved.
export function choosePhoto(done) {
  saved = done
  input.value = ''
  input.click()
}
input.addEventListener('change', async () => {
  const file = input.files[0]
  if (!file) return
  box.innerHTML = `<div class="title"><h2 id="crop-title">Your picture</h2><button class="fold" data-shut aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">${icons.x}</svg></button></div><div class="out"><div class="lens"><canvas width="${SIZE}" height="${SIZE}" tabindex="0" aria-label="Drag to move the picture"></canvas></div><label class="f" for="zoom">Zoom</label><input type="range" id="zoom" min="1" max="4" step="any" value="1"><button class="btn" data-save>Save picture</button><p class="error" role="alert" hidden></p></div>`
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    image = null
  }
  box.showModal()
  if (!image) {
    box.querySelector('.out').innerHTML =
      '<p class="quiet">That file couldn’t be opened. Choose a JPG or PNG picture.</p><button class="btn" data-again>Choose another</button>'
    return
  }
  x = image.width / 2
  y = image.height / 2
  setZoom(1)
})
const drag = (dx, dy, c) => {
  const k = reach() / c.clientWidth
  x -= dx * k
  y -= dy * k
  draw()
}
box.addEventListener('pointerdown', e => {
  if (e.target.matches('canvas')) {
    e.preventDefault()
    e.target.setPointerCapture(e.pointerId)
    e.target.focus({ preventScroll: true })
  }
})
box.addEventListener('pointermove', e => {
  if (e.target.matches('canvas') && e.target.hasPointerCapture(e.pointerId)) drag(e.movementX, e.movementY, e.target)
})
box.addEventListener(
  'wheel',
  e => {
    if (e.target.matches('canvas')) {
      e.preventDefault()
      setZoom(zoom * Math.exp(-e.deltaY / 500))
    }
  },
  { passive: false }
)
box.addEventListener('input', e => setZoom(+e.target.value))
box.addEventListener('keydown', e => {
  const step = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key]
  if (step && e.target.matches('canvas')) {
    e.preventDefault()
    drag(...step, e.target)
  }
})
box.addEventListener('close', () => {
  image?.close()
  image = null
})
box.addEventListener('click', async e => {
  if (e.target === box || e.target.closest('[data-shut]')) return box.close()
  if (e.target.closest('[data-again]')) {
    box.close()
    return choosePhoto(saved)
  }
  const b = e.target.closest('[data-save]')
  if (!b) return
  b.disabled = true
  says('')
  try {
    const blob = await new Promise(r => box.querySelector('canvas').toBlob(r, 'image/jpeg', 0.9)),
      res = await fetch('/api/photo', { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: blob }).catch(() => {
        throw Error('Can’t reach the server. Check that it’s still running.')
      })
    if (!res.ok) throw Error((await res.json()).error)
    await saved?.()
    box.close()
  } catch (err) {
    says(err.message)
    b.disabled = false
  }
})
