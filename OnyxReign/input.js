// One pointer handles a complete gesture, including releases outside the board.
// Short taps use the existing selection. Longer movements drop onto the square below the pointer.
const dragThreshold = 5
const heldScale = 1.07
const liftRatio = 0.34
const pickupMs = 190
const leanRadians = (9 * Math.PI) / 180

// Keep the pointer responsive while the piece eases into its lifted pose.
// Store the current pose on release so even a short tap lands without a jump.
function liftedPose(gesture, time) {
  const [x, y, s] = gesture.pose
  const fraction = reducedMotion.matches
    ? 1
    : Math.max(0, Math.min(1, (time - gesture.start) / pickupMs))
  const eased = smoothStep(fraction)
  return [x, y, s * (1 + (heldScale - 1) * eased), s * liftRatio * eased, leanRadians * eased]
}

function releasePress() {
  const old = press
  if (old?.pose) old.pose = liftedPose(old, performance.now())
  press = null
  if (old && canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id)
  canvas.style.cursor = 'default'
  return old
}

function settle(from, pose) {
  animation = { to: from, pose, start: performance.now() }
  draw()
}

function cancelPress(e) {
  if (!press || (e?.pointerId != null && press.id !== e.pointerId)) return
  if (press.camera) return releasePress()
  const { from, pose } = releasePress()
  selected = hover = -1
  if (pose) settle(from, pose)
  else draw()
}

function follow(e) {
  if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < dragThreshold) return
  press.moved = true
  if (!press.pose) {
    press.camera = true
    hover = -1
    canvas.style.cursor = 'grabbing'
    return dragView(e)
  }
  // Use the square under the pointer, independent of the lifted model's silhouette.
  hover = hit(e, true)
  const [x, y] = pointerPosition(e)
  const s = scaleAt(Math.max(0, Math.min(boardHeight, y)))
  press.pose = [
    Math.max(s - marginX, Math.min(boardWidth + marginX - s, x)),
    Math.max(70 - marginY, Math.min(boardHeight + marginY, y)),
    s,
  ]
}

function dragView(e) {
  const dx = (e.clientX - press.x) / press.width
  const dy = (e.clientY - press.y) / press.height
  setView(press.angle - dx * 180, press.tilt + dy)
}

canvas.onpointerdown = (e) => {
  if (press || !e.isPrimary || e.button !== 0) return
  if (switching) return
  const canMove = canPlay()
  const i = canMove ? hit(e) : -1
  // Keep receiving move and release events if the pointer leaves the canvas.
  canvas.setPointerCapture(e.pointerId)
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, from: i, previous: selected, moved: false }
  // A click can still choose a destination until the drag crosses the threshold.
  if (!canMove || i < 0 || Chess.side(state.b[i]) !== state.turn) {
    const { width, height } = stage.getBoundingClientRect()
    Object.assign(press, { camera: !canMove, width, height, angle: view.angle, tilt: view.tilt })
    return
  }
  const [x, y, s] = center(i)
  press.pose = [x, y, s]
  press.start = performance.now()
  if (!localGame) reactKing(selected === i ? null : 'planning')
  selected = hover = i
  animation = null
  canvas.style.cursor = 'grabbing'
  draw()
}

canvas.onpointermove = (e) => {
  if (press) {
    if (e.pointerId !== press.id) return
    if (!(e.buttons & 1)) return cancelPress(e)
    follow(e)
    if (press.moved && press.pose) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(draw)
    }
    return
  }
  if (!canPlay()) return
  const i = hit(e)
  canvas.style.cursor =
    Chess.side(state.b[i]) === state.turn
      ? 'grab'
      : moves.some((m) => m.from === selected && m.to === i)
        ? 'pointer'
        : 'grab'
  if (i !== hover) {
    hover = i
    draw()
  }
}

canvas.onpointerleave = () => {
  if (!press) {
    hover = -1
    draw()
  }
}

canvas.onpointercancel = canvas.onlostpointercapture = cancelPress
canvas.oncontextmenu = (e) => e.preventDefault()
window.addEventListener('blur', cancelPress)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancelPress()
})
canvas.onpointerup = (e) => {
  if (!press || press.id !== e.pointerId) return
  follow(e)
  if (press.camera) return releasePress()
  const { from, previous, pose, moved } = releasePress()
  hover = -1
  if (pose && !moved) {
    selected = previous === from ? -1 : from
    return settle(from, pose)
  }
  const to = pose ? hit(e, true) : from
  const options = moves.filter((m) => m.from === selected && m.to === to)
  if (options.length === 1) return commit(options[0], pose)
  if (options.length) return choosePromotion(options, pose)
  selected = -1
  if (pose) settle(from, pose)
  else draw()
}

// Promotion produces four legal moves with the same source and destination.
function choosePromotion(options, pose) {
  draw()
  const choices = $('promotion').querySelector('div')
  choices.replaceChildren()
  for (const m of options) {
    const button = document.createElement('button')
    button.textContent = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[m.promo]
    button.onclick = () => {
      $('promotion').close()
      commit(m, pose)
    }
    choices.append(button)
  }
  return $('promotion').showModal()
}
