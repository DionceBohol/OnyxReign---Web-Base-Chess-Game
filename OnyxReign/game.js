const $ = (id) => document.getElementById(id)
// Match data and move history.
let human = 1,
  level = 1,
  playing = false
let state, moves, end, keys
let historyStack = []
let lastPlayerPosition
let timer, worker
let localGame = false
let switching = false
let replay = null, lesson = null
const canPlay = () => playing && !switching && (replay ? replay.trying : !end && (localGame || state.turn === human))

// View and gesture changes do not affect the chess position until commit() runs.
let flip = false,
  selected = -1,
  hover = -1
let press = null,
  animation = null,
  frame
let muted = false,
  audio

// A self-contained worker also works when the game is opened from disk.
const workerUrl = URL.createObjectURL(
  new Blob(
    [
      createChess.toString(),
      '\n',
      createComputer.toString(),
      '\nconst Chess=createChess(), Computer=createComputer(); onmessage=e=>postMessage(Computer.choose(...e.data))',
    ],
    { type: 'text/javascript' },
  ),
)
// Synthesize a short downward pitch sweep so the game needs no external audio files.
function sound(capture) {
  if (muted || !window.AudioContext) return
  audio ??= new AudioContext()
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    t = audio.currentTime
  osc.frequency.setValueAtTime(capture ? 420 : 670, t)
  osc.frequency.exponentialRampToValueAtTime(110, t + 0.07)
  gain.gain.setValueAtTime(0.19, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(t + 0.11)
}

// Stop outstanding work whenever the position or play mode changes.
function update() {
  // A computer reply can arrive while the player is rotating the board.
  if (!press?.camera) releasePress()
  clearTimeout(timer)
  if (worker) {
    worker.onmessage = worker.onerror = null
    worker.terminate()
    worker = null
  }
  selected = hover = -1
  end = Chess.result(state, moves, keys)
  renderScore()
  $('showResult').hidden = true
  const turn = localGame ? (state.turn === 1 ? 'White to move' : 'Black to move') : ''
  $('status').textContent = end || [turn, Chess.check(state) && 'Check'].filter(Boolean).join(' · ')
  $('resultBanner').hidden = !playing || !end
  if (end) {
    const draw = end.startsWith('Draw')
    $('outcome').textContent = draw ? 'Draw' : localGame
      ? (state.turn === 1 ? 'Black wins!' : 'White wins!')
      : state.turn === human ? 'You lost' : 'You won!'
    $('reason').textContent = localGame && !draw ? 'Checkmate' : end
    $('gameTip').textContent = lesson ? lesson.text + ' ' + lesson.focus :
      gameTip(state, localGame ? -state.turn : human, end, historyStack, lastPlayerPosition)
    $('lessonTitle').textContent = lesson ? "THE KING’S REVIEW" : 'GAME TIP'
    $('reviewLoss').hidden = $('mentor').hidden = !lesson
    $('memoryNote').hidden = !lesson || lesson.count < 2
    $('memoryNote').textContent = lesson?.count > 1 ? 'I’ve seen this pattern in ' + lesson.count + ' of our losses. ' + lesson.reminder : ''
  }
  renderHistory()
  draw()
  if (playing && !localGame && !end && state.turn !== human) scheduleReply()
}

$('dismissResult').onclick = () => {
  $('resultBanner').hidden = true
  $('showResult').hidden = false
}
$('showResult').onclick = () => update()

$('playAgain').onclick = () => {
  prefs.side.value = human
  prefs.level.value = level
  start()
}

function renderHistory() {
  $('moves').replaceChildren()
  historyStack.forEach(({ label }, i) => {
    if (i % 2 === 0) {
      const row = document.createElement('div')
      row.innerHTML = '<span>' + (i / 2 + 1) + '.</span>'
      $('moves').append(row)
    }
    const span = document.createElement('span')
    span.textContent = label
    $('moves').lastChild.append(span)
  })
  $('moves').scrollTop = $('moves').scrollHeight
}

// Wait for the player move to land before searching off the UI thread.
function scheduleReply() {
  timer = setTimeout(() => {
    worker = new Worker(workerUrl)
    worker.onmessage = (e) => commit(e.data)
    worker.onerror = () => commit(Computer.choose(state, level))
    worker.postMessage([state, level])
  }, 550)
}

// The recording contains three rounds of the four reactions, 2.5 seconds per line.
const kingVoice = new Audio('voice-source/music-30s-dd6ff881357b.wav')
const voiceSlots = { planning: 0, attack: 1, capture: 2, loss: 3 }
const nextTake = { planning: 0, attack: 0, capture: 0, loss: 0 }
let reactionTimer, voiceTimer, planningTimer
let lastPlan = -Infinity

function stopKingVoice() {
  clearTimeout(planningTimer)
  clearTimeout(voiceTimer)
  kingVoice.pause()
}

function speakKing(mood) {
  clearTimeout(planningTimer)
  if (muted || !playing || !mood || kingVoice.error) return
  function playLine() {
    if (muted || !playing || kingVoice.error) return
    stopKingVoice()
    const slot = voiceSlots[mood] + 4 * nextTake[mood]
    nextTake[mood] = (nextTake[mood] + 1) % 3
    kingVoice.currentTime = slot * 2.5
    kingVoice.volume = 0.8
    kingVoice.play().then(() => {
      voiceTimer = setTimeout(stopKingVoice, 2450)
    }).catch(() => {}) // A browser can block playback before user interaction.
  }
  // Don't narrate every quick tap or interrupt a capture with a selection.
  if (mood === 'planning') {
    if (!kingVoice.paused || performance.now() - lastPlan < 12000) return
    planningTimer = setTimeout(() => {
      lastPlan = performance.now()
      playLine()
    }, 450)
  } else playLine()
}

function reactKing(mood) {
  speakKing(mood)
  const portrait = $('kingPortrait')
  clearTimeout(reactionTimer)
  if (!mood) {
    portrait.removeAttribute('data-mood')
    return
  }
  portrait.dataset.mood = mood
  reactionTimer = setTimeout(() => reactKing(null), mood === 'planning' ? 2950 : 2600)
}

// Captures take precedence over new threats, including discovered attacks.
function reactToMove(next, taken) {
  if (taken !== '.') return reactKing(state.turn === human ? 'capture' : 'loss')
  if (state.turn !== human) return
  const attack = next.b.some((piece, i) =>
    Chess.side(piece) === -human &&
    Chess.attacked(next.b, i, human) &&
    !Chess.attacked(state.b, i, human))
  reactKing(attack ? 'attack' : null)
}

// Use one path for human and computer moves so notation and draw tracking stay in sync.
function commit(move, pose) {
  if (replay) return tryDefense(move, pose)
  const next = Chess.play(state, move),
    replies = Chess.legal(next)
  const label = Chess.notation(state, move, moves, next, replies)
  const taken = state.b[move.ep ? move.to + state.turn * 8 : move.to]
  if (!localGame) reactToMove(next, taken)
  if (taken !== '.') showCapture(taken)
  if (state.turn === human) lastPlayerPosition = state
  historyStack.push({ move, label, before: state, taken })
  state = next
  moves = replies
  keys.push(Chess.key(state, moves))
  const result = Chess.result(state, moves, keys)
  if (result) finishMatch(result)
  sound(taken !== '.')
  animation = { ...move, pose, start: performance.now() }
  update()
  // Let the piece land before handing the board to the other player.
  if (localGame && !end) {
    switching = true
    timer = setTimeout(handOver, reducedMotion.matches ? 0 : 320)
  }
}

function handOver() {
  switching = false
  animation = null
  flip = state.turn === -1
  draw()
}

function start() {
  lesson = null
  stopFinale()
  switching = false
  stopKingVoice()
  lastPlan = -Infinity
  reactKing(null)
  clearTimeout(timer)
  human = localGame ? 1 : Number(prefs.side.value)
  level = Number(prefs.level.value)
  flip = human === -1
  state = Chess.initial()
  moves = Chess.legal(state)
  keys = [Chess.key(state, moves)]
  animation = null
  historyStack = []
  lastPlayerPosition = null
  $('enemyLost').replaceChildren()
  $('playerLost').replaceChildren()
  $('playerLost').setAttribute('aria-label', localGame ? 'White pieces lost' : 'Your lost pieces')
  $('enemyLost').setAttribute('aria-label', localGame ? 'Black pieces lost' : 'Captured enemy pieces')
  update()
}

// Record the actual captured model, including promoted pieces and en passant.
const captureIcons = new Map()
function showCapture(code) {
  const type = code.toLowerCase()
  const side = Chess.side(code)
  if (!captureIcons.has(code)) captureIcons.set(code, piece(type, side === 1, true).toDataURL())
  const icon = new Image()
  icon.src = captureIcons.get(code)
  icon.alt = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen' }[type]
  const tray = $(side === human ? 'playerLost' : 'enemyLost')
  tray.append(icon)
  // A side can lose up to 15 pieces. Eight columns keep the tray to two rows.
  tray.style.setProperty('--columns', Math.min(8, tray.childElementCount))
}

$('flip').onclick = () => {
  if (switching) return
  cancelPress()
  animation = null
  flip = !flip
  draw()
}

$('sound').onclick = () => {
  muted = !muted
  if (muted) {
    stopKingVoice()
    stopFinale()
  }
  $('sound').setAttribute('aria-pressed', String(!muted))
  sound(false)
}

$('expand').onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
// Setup can be reopened without replacing the match until the player submits the form.
const prefs = $('preferences')
$('ivory').src = piece('k', true).toDataURL()
$('onyx').src = piece('k', false).toDataURL()
function setPlaying(active) {
  stopKingVoice()
  reactKing(null)
  playing = active
  document.body.classList.remove('at-home')
  $('setup').hidden = active
  document.body.classList.toggle('playing', active)
}

// Screen navigation is independent of the moves in the current match.
// Omitting the URL also supports opening index.html directly from disk.
let hasMatch = false
history.replaceState({ screen: 'home', depth: 0 }, '')

function showScreen(screen, newMatch = false) {
  if (replay) leaveReplay()
  stopFinale()
  releasePress()
  if (switching) handOver()
  if ($('history').matches(':popover-open')) $('history').hidePopover()
  if ($('promotion').open) $('promotion').close()
  if (playing) {
    prefs.side.value = human
    prefs.level.value = level
  }
  setPlaying(screen === 'game')
  document.body.classList.toggle('at-home', screen === 'home')
  const resumable = hasMatch && !end
  $('resume').hidden = !resumable
  $('resumeSetup').hidden = !resumable || localGame
  if (newMatch || !state) start()
  else update()
}

function navigate(screen, newMatch = false) {
  history.pushState({ screen, depth: history.state.depth + 1 }, '')
  if (newMatch) hasMatch = true
  showScreen(screen, newMatch)
}

window.addEventListener('popstate', (event) => {
  const screen = event.state?.screen || 'home'
  if (screen === 'game' && !hasMatch) return showScreen('home')
  showScreen(screen)
})

prefs.onsubmit = (e) => {
  e.preventDefault()
  localGame = false
  navigate('game', true)
}

prefs.onchange = () => {
  if ($('resume').hidden) {
    flip = prefs.side.value === '-1'
    draw()
  }
}

$('matchHome').onclick = () => history.go(-history.state.depth)
$('newGame').onclick = () => {
  if (!localGame) {
    if (history.state.depth === 2) return history.back()
    history.replaceState({ screen: 'setup', depth: 1 }, '')
    return showScreen('setup')
  }
  if (end || window.confirm('Start a new local game and clear this match?')) start()
}
$('single').onclick = () => navigate('setup')

$('local').onclick = () => {
  localGame = true
  navigate('game', true)
}

$('backHome').onclick = () => history.back()
$('resume').onclick = $('resumeSetup').onclick = () => navigate('game')

$('history').ontoggle = () => {
  $('moves').scrollTop = $('moves').scrollHeight
}

let introFallback
function finishIntro() {
  clearTimeout(introFallback)
  $('intro').hidden = true
  $('home').inert = false
}
$('intro').onclick = finishIntro
$('intro').onanimationend = (event) => {
  if (event.target === $('intro')) finishIntro()
}
// Start the clock only once the logo can be painted in a visible tab.
async function showIntro() {
  const logo = document.querySelector('.home-logo')
  try {
    await logo.decode()
  } catch {
    return finishIntro()
  }
  while (document.hidden && !$('intro').hidden) {
    await new Promise(resolve => document.addEventListener('visibilitychange', resolve, { once: true }))
  }
  requestAnimationFrame(() => {
    if ($('intro').hidden) return
    $('intro').classList.add('running')
    introFallback = setTimeout(finishIntro, 4250)
  })
}
showIntro()
