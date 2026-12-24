// Run with node --test chess.test.js
const { test } = require('node:test')
const assert = require('node:assert/strict')
const c = require('./chess')
const square = (name) => 8 * (8 - Number(name[1])) + 'abcdefgh'.indexOf(name[0])
// Replay coordinate moves through the same public functions used by the game.
function sequence(line) {
  let s = c.initial(),
    moves = c.legal(s),
    keys = [c.key(s, moves)],
    label
  for (const text of line.split(' ')) {
    const m = moves.find((m) => c.name(m.from) + c.name(m.to) === text)
    assert.ok(m, text)
    const next = c.play(s, m),
      replies = c.legal(next)
    label = c.notation(s, m, moves, next, replies)
    s = next
    moves = replies
    keys.push(c.key(s, moves))
  }
  return { s, label, result: c.result(s, moves, keys) }
}

// Perft counts legal move sequences at a fixed depth to catch move-generation regressions.
function count(s, d) {
  return d ? c.legal(s).reduce((sum, m) => sum + count(c.play(s, m), d - 1), 0) : 1
}
test('opening perft', () => assert.equal(count(c.initial(), 4), 197281))
test('castling', () => {
  const { s, label } = sequence('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1')
  assert.equal(label, 'O-O')
  assert.equal(s.b.slice(60).join(''), '.RK.')
})
test('en passant', () => {
  const { s, label } = sequence('e2e4 a7a6 e4e5 d7d5 e5d6')
  assert.equal(label, 'exd6')
  assert.equal(s.b[square('d5')], '.')
})
test('mate', () => {
  const { result, label } = sequence('f2f3 e7e5 g2g4 d8h4')
  assert.equal(label, 'Qh4#')
  assert.equal(result, 'Black wins by checkmate')
})
test('threefold repetition', () => {
  assert.equal(sequence('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').result, 'Draw by repetition')
})
function position(pieces) {
  const s = { ...c.initial(), rights: '', b: Array(64).fill('.') }
  for (const [name, p] of Object.entries(pieces)) s.b[square(name)] = p
  return s
}
test('promotion', () => {
  const s = position({ a7: 'P', e1: 'K', e8: 'k' })
  assert.deepEqual(
    c
      .legal(s)
      .filter((m) => m.promo)
      .map((m) => c.play(s, m).b[0]),
    [...'QRBN'],
  )
})
test('stalemate', () => {
  const s = position({ a1: 'K', b3: 'q', c2: 'k' })
  assert.equal(c.result(s, c.legal(s), []), 'Draw by stalemate')
})
test('cannot castle through check', () => {
  const s = position({ e1: 'K', h1: 'R', f8: 'r', a8: 'k' })
  s.rights = 'K'
  assert.ok(!c.legal(s).some((m) => m.castle))
})
