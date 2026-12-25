const canvas = document.querySelector('.stage canvas'),
  ctx = canvas.getContext('2d')
// Keep projection coordinates stable as the canvas expands around the board.
const resolution = 2
const boardWidth = canvas.width / resolution
const boardHeight = canvas.height / resolution
const originX = boardWidth / 2
const originY = 395
const tileSize = 101
const perspective = 0.034
const defaultTilt = 0.755
ctx.scale(resolution, resolution)
const stage = canvas.parentElement
let marginX = 0, marginY = 0
function resizeBoard() {
  const box = canvas.getBoundingClientRect()
  const scale = stage.getBoundingClientRect().width / boardWidth
  if (!scale || !box.height) return
  marginX = (box.width / scale - boardWidth) / 2
  marginY = (box.height / scale - boardHeight) / 2
  const density = Math.min(resolution / scale, 4096 / Math.max(box.width, box.height))
  canvas.width = Math.round(box.width * density)
  canvas.height = Math.round(box.height * density)
  const unit = density * scale
  ctx.setTransform(unit, 0, 0, unit, unit * marginX, unit * marginY)
  if (state) draw()
}
const layoutObserver = new ResizeObserver(resizeBoard)
layoutObserver.observe(stage)
layoutObserver.observe(canvas)

const view = { angle: 0, tilt: defaultTilt, cosine: 1, sine: 0, distance: 1 }
const smoothStep = (t) => t * t * (3 - 2 * t)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Rotate the board around its vertical axis. Pull back enough to keep all four corners visible.
function setView(degrees, tilt) {
  view.tilt = Math.max(0.45, Math.min(0.95, tilt))
  const radians = (degrees * Math.PI) / 180
  view.angle = degrees
  view.cosine = Math.cos(radians)
  view.sine = Math.sin(radians)
  const span = Math.abs(view.cosine) + Math.abs(view.sine)
  view.distance = span * Math.max(1, view.tilt / defaultTilt)
  draw()
}

function scaleAt(y) {
  return (tileSize + (perspective * (y - originY)) / view.tilt) / view.distance
}

// Reuse the same outline across frames. The model mask keeps the glow off transparent pixels.
const halos = new WeakMap()
function halo(model) {
  if (halos.has(model)) return halos.get(model)
  const mask = document.createElement('canvas')
  mask.width = model.width
  mask.height = model.height
  const c = mask.getContext('2d')
  c.drawImage(model, 0, 0)
  c.globalCompositeOperation = 'source-in'
  c.fillStyle = '#c2f5ff'
  c.fillRect(0, 0, mask.width, mask.height)
  const glow = mask.cloneNode()
  const g = glow.getContext('2d')
  g.shadowColor = '#369aff'
  g.shadowBlur = mask.width * 0.15
  for (let i = 0; i < 4; i++) g.drawImage(mask, 0, 0)
  g.shadowBlur = 0
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8)
    g.drawImage(mask, Math.cos(a) * mask.width * 0.023, Math.sin(a) * mask.width * 0.023)
  halos.set(model, glow)
  return glow
}

// Convert board coordinates into screen positions. Nearer squares appear larger.
const project = (x, z) => {
  const lateral = x * view.cosine - z * view.sine
  const depth = x * view.sine + z * view.cosine
  const scale = tileSize / (view.distance - perspective * depth)
  return [originX + lateral * scale, originY + depth * view.tilt * scale, scale]
}

// Flipping changes only the view. The engine always numbers squares from a8 to h1.
const coords = (i) => {
  const n = flip ? 63 - i : i
  return [(n % 8) - 3.5, (n >> 3) - 3.5]
}

const center = (i) => project(...coords(i))
function quad(points, color) {
  ctx.beginPath()
  points.forEach(([x, y]) => ctx.lineTo(x, y))
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function rect(x, z, w, color) {
  quad([project(x, z), project(x + w, z), project(x + w, z + w), project(x, z + w)], color)
}

function draw(time = performance.now()) {
  ctx.clearRect(-marginX - 1, -marginY - 1, boardWidth + 2 * marginX + 2, boardHeight + 2 * marginY + 2)
  drawFrame()
  drawSquares()
  const pieces = positionPieces(time)
  drawReflections(pieces)
  drawShadows(pieces)
  drawModels(pieces)
}

function drawFrame() {
  const left = project(-4.36, 4.36),
    right = project(4.36, 4.36)
  const silver = ctx.createLinearGradient(0, 0, 1060, 0)
  const glass = ctx.createLinearGradient(0, 80, 980, 600)
  const corners = [project(-4.36, -4.36), project(4.36, -4.36), right, left]
  // Stacking the rim at decreasing depths also draws the newly visible side face.
  const bevel = ctx.createLinearGradient(0, 0, boardWidth, 0)
  ;[
    '#596489',
    '#fff',
    '#656e92',
    '#191d32',
    '#bbc9ef',
    '#fff',
    '#525b7d',
    '#151a29',
    '#7380ae',
    '#fff',
    '#575e82',
  ].forEach((c, i) => silver.addColorStop(i / 10, c))
  ;['#08091a', '#3b435f', '#050513', '#11162a', '#525978', '#090b18', '#050616'].forEach((c, i) =>
    glass.addColorStop(i / 6, c),
  )
  ;['#9ba8d5', '#141729', '#030510', '#313852', '#03040c'].forEach((c, i) =>
    bevel.addColorStop(i / 4, c),
  )
  for (const [d, color] of [
    [22, silver],
    [20, bevel],
    [5, silver],
    [3, glass],
  ]) {
    for (let i = 0; i < 4; i++) {
      const [x, y] = corners[i],
        [u, v] = corners[(i + 1) % 4]
      if (u >= x) continue
      quad(
        [
          [x, y],
          [u, v],
          [u, v + d],
          [x, y + d],
        ],
        color,
      )
    }
  }
  for (const [r, c] of [
    [4.36, silver],
    [4.34, glass],
    [4.29, silver],
    [4.278, '#090c19'],
    [4.044, silver],
    [4.021, '#101324'],
  ])
    rect(-r, -r, 2 * r, c)
  ctx.fillStyle = '#dce3ff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < 8; i++) {
    const n = flip ? 7 - i : i
    for (const edge of [-4.16, 4.16]) {
      const label = (text, [x, y, s]) => {
        ctx.font = '600 ' + s * 0.143 + 'px Georgia'
        ctx.fillText(text, x, y)
      }
      label('abcdefgh'[n], project(i - 3.5, edge))
      label(8 - n, project(edge, i - 3.5))
    }
  }
}

function drawSquares() {
  const last = historyStack.at(-1)?.move,
    check = Chess.check(state)
  const critical = replay && !replay.trying && replay.index === lesson.i &&
    historyStack.length === lesson.i && replay.history[lesson.i].move
  const targets = moves.filter((m) => m.from === selected)
  const tiles = [false, true].map((dark) => {
    const gradient = ctx.createLinearGradient(40, 240, 1020, 590)
    const stops = dark
      ? ['#050616', '#161a31', '#07091a', '#212641', '#090a17', '#151a32', '#02030b']
      : ['#858ca9', '#dce3fa', '#a5aecb', '#edf2ff', '#b9c0d9', '#d1d9ef', '#8b94b1']
    stops.forEach((c, j) => gradient.addColorStop(j / 6, c))
    return gradient
  })
  for (let i = 0; i < 64; i++) {
    const [x, z] = coords(i),
      [cx, cy, s] = center(i)
    rect(x - 0.501, z - 0.501, 1.004, tiles[(i + (i >> 3)) % 2])
    let tint = ''
    if (last && (last.from === i || last.to === i)) tint = '#648dff94'
    if (critical) {
      tint = ''
      if (critical.from === i || critical.to === i) tint = '#ec9955bb'
      if (lesson.defense?.to === i) tint = '#42d5b1bf'
    }
    if (i === hover && canPlay()) tint = '#ffffff35'
    if (i === hover && press?.moved && targets.some((m) => m.to === i)) tint = '#50dfffad'
    if (i === selected) tint = '#749bffe0'
    if (check && state.b[i] === (state.turn === 1 ? 'K' : 'k')) tint = '#da4034cf'
    if (tint) rect(x - 0.5, z - 0.5, 1, tint)
    if (targets.some((m) => m.to === i)) {
      const capture = state.b[i] !== '.'
      ctx.beginPath()
      ctx.ellipse(
        cx,
        cy,
        s * (capture ? 0.45 : 0.137),
        s * (capture ? 0.34 : 0.105),
        0,
        0,
        Math.PI * 2,
      )
      if (capture) {
        ctx.lineWidth = 0.06 * s
        ctx.strokeStyle = '#ae4025'
        ctx.stroke()
      } else {
        ctx.fillStyle = '#557ceb'
        ctx.fill()
        ctx.strokeStyle = '#f4f8ff'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
  }
}

// A dragged piece starts its landing at the pointer. Click and computer moves follow an arc.
function positionPieces(time) {
  const progress = animation
    ? Math.min(1, Math.max(0, (time - animation.start) / (animation.pose ? 220 : 240)))
    : 1
  const pieces = []
  for (let i = 0; i < 64; i++) {
    const p = state.b[i]
    if (p === '.') continue
    let [x, y, s] = center(i),
      lift = 0,
      lean = 0
    const held = !!press?.pose && press.from === i
    if (held) {
      ;[x, y, s, lift, lean] = liftedPose(press, time)
    } else if (progress < 1 && animation.to === i && animation.pose) {
      const [a, b, c, h, angle] = animation.pose,
        remaining = 1 - smoothStep(progress)
      lean = angle * remaining
      x += (a - x) * remaining
      y += (b - y) * remaining
      s += (c - s) * remaining
      lift = h * remaining
    } else if (progress < 1 && animation.to === i) {
      const [a, b, c] = center(animation.from),
        t = smoothStep(progress)
      x = a + (x - a) * t
      y = b + (y - b) * t
      s = c + (s - c) * t
      lift = 32 * Math.sin(t * Math.PI)
    }
    pieces.push({ x, y, s, lift, lean, p, i, front: held || lift > 0 })
  }
  pieces.sort((a, b) => Number(a.front) - Number(b.front) || a.y - b.y)
  cancelAnimationFrame(frame)
  if (progress === 1) animation = null
  const lifting = press?.pose && !reducedMotion.matches && time - press.start < pickupMs
  if (progress < 1 || lifting) frame = requestAnimationFrame(draw)
  return pieces
}

// Clip the mirror image to the playing surface so it cannot spill over the bevel.
function drawReflections(pieces) {
  ctx.save()
  ctx.beginPath()
  for (const [x, y] of [project(-4, -4), project(4, -4), project(4, 4), project(-4, 4)])
    ctx.lineTo(x, y)
  ctx.clip()
  ctx.globalAlpha = 0.11
  for (const { x, y, s, lift, lean, p } of pieces) {
    ctx.save()
    ctx.translate(x, y + lift)
    ctx.scale(1, -0.83)
    ctx.rotate(lean)
    ctx.drawImage(piece(p.toLowerCase(), Chess.side(p) === 1), -s / 2, -1.55 * s, s, 2 * s)
    ctx.restore()
  }
  ctx.restore()
}

function drawShadows(pieces) {
  for (const { x, y, s } of pieces) {
    ctx.save()
    ctx.translate(x + 4, y + 2)
    ctx.scale(s, 0.72 * s)
    const shadow = ctx.createRadialGradient(0, 0, 0.19, 0, 0, 0.53)
    shadow.addColorStop(0, '#120e0cbb')
    shadow.addColorStop(1, '#100e0c00')
    ctx.fillStyle = shadow
    ctx.fillRect(-0.54, -0.54, 1.08, 1.08)
    ctx.restore()
  }
}

function drawModels(pieces) {
  for (const { x, y, s, lift, lean, p, i } of pieces) {
    const model = piece(p.toLowerCase(), Chess.side(p) === 1)
    // Pivot at the base so the outline stays aligned as the top leans sideways.
    ctx.save()
    ctx.translate(x, y - lift)
    ctx.rotate(lean)
    const bounds = [-s / 2, -s * 1.55, s, s * 2]
    if (i === selected) ctx.drawImage(halo(model), ...bounds)
    ctx.drawImage(model, ...bounds)
    ctx.restore()
  }
}

// Convert CSS pixels to the same units used by the renderer.
function pointerPosition(e) {
  const box = canvas.getBoundingClientRect()
  return [
    ((e.clientX - box.left) * (boardWidth + 2 * marginX)) / box.width - marginX,
    ((e.clientY - box.top) * (boardHeight + 2 * marginY)) / box.height - marginY,
  ]
}

// Invert the board projection for drops. Picking up a piece also checks its visible outline.
function hit(e, boardOnly = false) {
  const [px, py] = pointerPosition(e),
    X = px - originX,
    Y = py - originY
  const scale = scaleAt(py)
  const lateral = X / scale,
    depth = Y / (view.tilt * scale)
  const x = lateral * view.cosine + depth * view.sine
  const z = depth * view.cosine - lateral * view.sine
  const i = Math.floor(z + 4) * 8 + Math.floor(x + 4)
  const square = Math.abs(x) >= 4 || Math.abs(z) >= 4 ? -1 : flip ? 63 - i : i
  if (boardOnly || moves.some((m) => m.from === selected && m.to === square)) return square
  // Keep the center selectable even if a taller piece overlaps it from the next rank.
  if (square >= 0 && state.b[square] !== '.') {
    const [cx, cy, s] = center(square)
    if (Math.hypot(px - cx, py - cy) < 0.16 * s) return square
  }

  // Test front to back, ignoring transparent pixels in each rendered model.
  const visible = state.b.flatMap((p, i) => (p === '.' ? [] : [i]))
  visible.sort((a, b) => center(b)[1] - center(a)[1] || b - a)
  for (const index of visible) {
    const p = state.b[index]
    const [cx, cy, s] = center(index)
    const u = (px - cx) / s + 0.5,
      v = (py - cy) / s + 1.55
    if (piece(p.toLowerCase(), Chess.side(p) === 1).opaque(u, v)) return index
  }
  return square
}
