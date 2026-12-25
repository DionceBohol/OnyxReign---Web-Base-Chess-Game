const { test } = require('node:test')
const assert = require('node:assert/strict')
const chess = require('./chess')
const coach = require('./review')(chess)

function review(line) {
  let state = chess.initial()
  const history = [], keys = [chess.key(state, chess.legal(state))]
  for (const token of line.split(' ')) {
    const move = chess.legal(state).find(m => chess.name(m.from) + chess.name(m.to) === token)
    assert.ok(move, token)
    history.push({ before: state, move, label: coach.notation(state, move) })
    state = chess.play(state, move)
    keys.push(chess.key(state, chess.legal(state)))
  }
  assert.match(chess.result(state, chess.legal(state), keys), /checkmate/)
  const lesson = coach.analyze(history, keys)
  const { before, move } = history[lesson.i]
  assert.equal(lesson.i, history.length - 2)
  assert.equal(coach.risk(before, move, keys.slice(0, lesson.i + 1)).cost, 100)
  assert.ok(coach.risk(before, lesson.defense, keys.slice(0, lesson.i + 1)).cost < 100)
  return lesson
}

test('King identifies a diagonal mate and a verified White defense', () => {
  const lesson = review('f2f3 e7e5 g2g4 d8h4')
  assert.equal(lesson.pattern, 'diagonal')
  assert.match(lesson.text, /Qh4#/)
  assert.ok(lesson.focus)
})
test('King checks Black defenses against Scholar’s Mate', () => {
  const lesson = review('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7')
  assert.match(lesson.text, /Qxf7#/)
})
