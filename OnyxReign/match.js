const coach = createReview(Chess)
const recordKey = 'onyx-reign.record.v1'
const record = { solo: [0, 0, 0], local: [0, 0, 0], patterns: {} }
try {
  const saved = JSON.parse(localStorage.getItem(recordKey))
  for (const mode of ['solo', 'local']) {
    const score = saved?.[mode]
    if (Array.isArray(score) && score.length === 3 && score.every(Number.isSafeInteger)) record[mode] = score
  }
  for (const [key, n] of Object.entries(saved?.patterns || {})) {
    if (Number.isSafeInteger(n) && n > 0) record.patterns[key] = n
  }
} catch { /* Keep an in-memory record when storage is disabled. */ }

function renderScore() {
  const [left, draws, right] = localGame ? record.local : record.solo
  $('leftSide').textContent = localGame ? 'White' : 'You'
  $('rightSide').textContent = localGame ? 'Black' : 'AI'
  $('leftWins').textContent = left
  $('rightWins').textContent = right
  $('drawCount').textContent = draws + (draws === 1 ? ' draw' : ' draws')
  $('score').dataset.turn = end || replay ? '' : state.turn === human ? 'left' : 'right'
  $('score').dataset.color = human === 1 ? 'white' : 'black'
}

// Only a committed move can finish a game. Redraws, navigation and retries never score.
function finishMatch(result) {
  const draw = result.startsWith('Draw')
  const leftWon = state.turn !== human
  const score = localGame ? record.local : record.solo
  score[draw ? 1 : leftWon ? 0 : 2]++
  stopKingVoice()
  reactKing(null)
  if (!draw) playFinale(localGame || leftWon)
  if (!localGame && !draw && !leftWon) {
    lesson = coach.analyze(historyStack, keys)
    lesson.count = record.patterns[lesson.pattern] = (record.patterns[lesson.pattern] || 0) + 1
    lesson.reminder = ({
      diagonal: 'Next game, pause before moving a pawn that guards a diagonal near me.',
      file: 'Watch for enemy rooks and queens entering an open file.',
      rank: 'Check whether our own pawns are blocking my escape from the back rank.',
      n: 'I can’t block a knight check. Plan a capture or an escape square.',
      material: 'When a defender moves, check which of our pieces it leaves behind.',
      forced: 'Look two turns earlier for a chance to trade an attacker.'
    })[lesson.pattern] || 'Before attacking, name the opponent’s strongest check.'
  }
  try { localStorage.setItem(recordKey, JSON.stringify(record)) } catch { /* Session only. */ }
}

let finale
function stopFinale() {
  finale?.disconnect()
  finale = null
}
function playFinale(won) {
  if (muted || !window.AudioContext) return
  audio ??= new AudioContext()
  stopFinale()
  finale = audio.createGain()
  finale.gain.value = 0.13
  finale.connect(audio.destination)
  // Staggered brass harmonics for victory and a descending, inharmonic bell for defeat.
  const notes = won ? [[196,0,.34],[261.63,.25,.34],[329.63,.5,.34],[392,.75,1.24],[261.63,.76,1.15]]
    : [[196,0,1.5],[155.56,.47,1.6],[130.81,.96,2.1]]
  const partials = won ? [[1,1],[2,.65],[3,.43],[4,.22],[5,.12],[6,.07],[7,.035]]
    : [[1,1],[2.01,.42],[2.98,.2],[4.17,.13]]
  const start = audio.currentTime + .16
  for (const [hz, delay, length] of notes) {
    for (const [ratio, amplitude] of partials) {
      const osc = audio.createOscillator(), env = audio.createGain(), t = start + delay
      osc.frequency.setValueAtTime(hz * ratio * (won ? .975 : 1), t)
      osc.frequency.exponentialRampToValueAtTime(hz * ratio, t + .052)
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(amplitude, t + (won ? .055 : .01))
      if (won) env.gain.linearRampToValueAtTime(amplitude * .68, t + length * .63)
      env.gain.exponentialRampToValueAtTime(.0001, t + length)
      osc.connect(env).connect(finale)
      osc.start(t)
      osc.stop(t + length)
    }
  }
}

function restoreTrays() {
  $('playerLost').replaceChildren()
  $('enemyLost').replaceChildren()
  for (const step of historyStack) if (step.taken !== '.') showCapture(step.taken)
}

$('reviewLoss').onclick = () => {
  stopFinale()
  replay = { history: historyStack, final: state, flip, index: lesson.i }
  $('resultBanner').hidden = true
  $('reviewPanel').hidden = false
  document.body.classList.add('reviewing')
  flip = human === -1
  showStep(lesson.i)
}

function showStep(index, trying = false) {
  releasePress()
  selected = hover = -1
  animation = null
  const { history, final } = replay
  replay.trying = trying
  replay.index = index
  historyStack = history.slice(0, index)
  state = history[index]?.before || final
  moves = Chess.legal(state)
  const played = history[index - 1]
  const moveNumber = Math.floor(Math.min(index, history.length - 1) / 2) + 1
  $('reviewTitle').textContent = trying ? 'Your turn • Find a defense' :
    'Move ' + moveNumber + ' · ' + (index === history.length ? 'Checkmate' : state.turn === human ? 'Your turn' : 'AI to move')
  $('reviewText').textContent = trying ? 'Play a different move on the board. I’ll check the immediate replies.' :
    index === lesson.i ? lesson.text + (lesson.defense ? ' Amber marks the original move. Green shows the alternative destination.' : '') :
    index === lesson.i + 1 ? 'You played ' + played.label + '. Now look for ' + history[index].label + ' from ' +
      Chess.name(history[index].move.from) + ' to ' + Chess.name(history[index].move.to) + '.' :
    index === lesson.i + 2 ? 'The AI played ' + played.label + '. ' + lesson.focus :
    (played ? (played.before.turn === human ? 'You played ' : 'The AI played ') + played.label + '. ' : '') +
      (index === history.length ? 'Checkmate.' : 'Next move: ' + history[index].label)
  $('previousStep').disabled = !index
  $('nextStep').disabled = index === history.length
  $('nextStep').textContent = index === lesson.i ? 'See mistake' : index === lesson.i + 1 ? 'See reply' : 'Next'
  $('practice').hidden = !lesson.defense
  $('practice').textContent = trying ? 'Show defense' : 'Try again'
  $('status').textContent = 'Match review'
  restoreTrays()
  renderHistory()
  draw()
}

function tryDefense(move, pose) {
  if (!replay.trying) return
  const i = lesson.i
  const { cost, reply } = coach.risk(state, move, keys.slice(0, i + 1))
  const label = coach.notation(state, move)
  const taken = state.b[move.ep ? move.to + state.turn * 8 : move.to]
  historyStack.push({ before: state, label, move, taken })
  state = Chess.play(state, move)
  moves = Chess.legal(state)
  selected = hover = -1
  replay.trying = false
  $('practice').textContent = 'Try again'
  $('reviewTitle').textContent = 'Your alternative · ' + label
  $('reviewText').textContent = cost === 100 ? 'The AI can still mate with ' + coach.notation(state, reply) + '. Try ' + lesson.suggestion + '.' :
    cost < lesson.cost ? 'You avoided the immediate ' + (lesson.cost === 100 ? 'mate' : 'material loss of ' + lesson.cost + ' points') +
      (reply ? ', but watch for ' + coach.notation(state, reply) + '.' : '. Check the next threat before attacking.') :
      'Watch for ' + coach.notation(state, reply) + '. Try ' + lesson.suggestion + ' instead.'
  $('nextStep').textContent = 'Original line'
  animation = { ...move, pose, start: performance.now() }
  sound(taken !== '.')
  restoreTrays()
  renderHistory()
  draw()
}

function leaveReplay() {
  releasePress()
  state = replay.final
  historyStack = replay.history
  flip = replay.flip
  replay = null
  moves = Chess.legal(state)
  animation = null
  $('reviewPanel').hidden = true
  document.body.classList.remove('reviewing')
  restoreTrays()
}
$('previousStep').onclick = () => showStep(replay.index - 1)
$('nextStep').onclick = () => showStep(replay.index + 1)
$('practice').onclick = () => replay.trying ? tryDefense(lesson.defense) : showStep(lesson.i, true)
$('exitReview').onclick = () => {
  leaveReplay()
  update()
}
