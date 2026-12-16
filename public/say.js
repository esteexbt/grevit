// Two ways of telling people something. `ask` is a pop-up, for a choice that needs an answer. `note` slides in at the top, for something that just happened.
import { icons } from '/icons.js'
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${icons[n]}</svg>`
const box = document.querySelector('#ask'), shelf = document.querySelector('#notes')

// Resolves to true only if the person presses the button that says what will happen.
export function ask({ title, text, yes }) {
  return new Promise(answer => {
    box.innerHTML = `<h2 id="ask-title">${esc(title)}</h2><p id="ask-text" class="quiet">${esc(text)}</p><div class="btns"><button class="btn plain" value="" autofocus>Cancel</button><button class="btn" value="yes">${esc(yes)}</button></div>`
    box.returnValue = ''; box.onclick = e => { const b = e.target.closest('button'); if (b || e.target === box) box.close(b?.value ?? '') }
    box.onclose = () => answer(box.returnValue === 'yes'); box.showModal()
  })
}

// `to` is a page to open from the note, with `label` on the button. Notes leave by themselves, but wait while someone is reading them.
export function note(text, { bad = false, to, label } = {}) {
  for (const n of shelf.children) if (n.dataset.text === text) n.remove()
  if (shelf.matches(':popover-open') && document.querySelector('dialog[open]')) shelf.hidePopover() // so it comes back above the open pop-up
  if (!shelf.matches(':popover-open')) shelf.showPopover(); while (shelf.children.length > 2) shelf.firstChild.remove()
  const n = document.createElement('div'); n.className = 'note' + (bad ? ' bad' : ''); n.dataset.text = text
  n.innerHTML = `<span class="seal">${icon(bad ? 'circle-alert' : 'check')}</span><p>${esc(text)}</p>${to ? `<a class="text" href="${esc(to)}">${esc(label)}</a>` : ''}<button class="shut" aria-label="Dismiss">${icon('x')}</button>`
  let timer; const leave = () => { clearTimeout(timer); if (n.classList.contains('bye')) return; n.classList.add('bye'); setTimeout(() => { n.remove(); if (!shelf.children.length && shelf.matches(':popover-open')) shelf.hidePopover() }, 200) }
  const wait = () => { clearTimeout(timer); timer = setTimeout(leave, bad || to ? 7000 : 3800) }
  n.addEventListener('click', e => { if (e.target.closest('button, a')) leave() }); n.addEventListener('pointerenter', () => clearTimeout(timer)); n.addEventListener('pointerleave', wait); n.addEventListener('focusin', () => clearTimeout(timer)); n.addEventListener('focusout', wait)
  shelf.append(n); wait()
}
// For when the page is about to reload: the note shows on the other side.
export const noteLater = text => { try { sessionStorage.setItem('note', text) } catch {} }
export const noteWaiting = () => { try { const t = sessionStorage.getItem('note'); sessionStorage.removeItem('note'); return t } catch { return null } }
