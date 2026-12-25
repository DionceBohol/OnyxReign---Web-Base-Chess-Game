/* Evaluate concrete replies, without treating a one-move defense as a forced win. */
function createReview(chess) {
  const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0, '.': 0 }
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
  const gain = (s, m) => (m.ep ? 1 : value[s.b[m.to].toLowerCase()]) + (m.promo ? value[m.promo] - 1 : 0)
  const notation = (s, m) => {
    const next = chess.play(s, m)
    return chess.notation(s, m, chess.legal(s), next, chess.legal(next))
  }

  function explainDefense(s, defense, threat) {
    const next = chess.play(s, defense)
    const same = chess.legal(next).find(m => m.from === threat.from && m.to === threat.to && m.promo === threat.promo)
    const target = chess.name(threat.to)
    if (!same) return 'Their move to ' + target + ' is no longer legal.'
    const after = chess.play(next, same)
    if (!chess.check(after)) return 'Their move to ' + target + ' no longer gives check.'
    const answers = chess.legal(after)
    const answer = answers.find(m => m.to === threat.to) || answers[0]
    if (!answer) return ''
    const action = answer.to === threat.to ? 'capture the attacker' :
      after.b[answer.from].toLowerCase() === 'k' ? 'move me to safety' : 'block the check'
    return 'If they play ' + notation(next, same) + ', we can ' + action + ' with ' + notation(after, answer) + '.'
  }

  // Test all checking replies. For exchanges, credit the best immediate recapture.
  function risk(s, move, keys) {
    const next = chess.play(s, move)
    const replies = chess.legal(next)
    if (chess.result(next, replies, [...keys, chess.key(next, replies)])) return { cost: 0 }
    let worst = { cost: 0 }
    for (const reply of replies) {
      const after = chess.play(next, reply)
      const check = chess.check(after)
      const swing = gain(next, reply) - gain(s, move)
      if (!check && swing <= worst.cost) continue
      const answers = chess.legal(after)
      if (check && !answers.length) return { cost: 100, reply }
      if (!answers.length) continue
      const recovery = Math.max(0, ...answers.filter(m => m.to === reply.to).map(m => gain(after, m)))
      if (swing - recovery > worst.cost) worst = { cost: swing - recovery, reply }
    }
    return worst
  }

  function analyze(history, keys) {
    const last = history.length - 2
    const final = history[last]
    const mate = history[last + 1]
    const king = mate.before.b.indexOf(final.before.turn === 1 ? 'K' : 'k')
    const square = chess.name(king)
    const candidates = []
    for (let i = last; i >= 0; i -= 2) {
      const a = history[i], b = history[i + 1]
      const response = history[i + 2]
      const recovery = response && response.move.to === b.move.to ? gain(response.before, response.move) : 0
      const cost = i === last ? 100 : gain(b.before, b.move) - gain(a.before, a.move) - recovery
      if (cost >= 1) candidates.push({ i, cost })
    }
    candidates.sort((a, b) => b.cost - a.cost)
    for (const { i, cost } of candidates) {
      const a = history[i], b = history[i + 1]
      const s = a.before
      const prefix = keys.slice(0, i + 1)
      const moves = chess.legal(s).filter(m => m.from !== a.move.from || m.to !== a.move.to || m.promo !== a.move.promo)
      // Prefer taking the threat, guarding the target or developing toward the center.
      const priority = m => gain(s, m) * 10 + (m.to === b.move.from ? 9 : 0) +
        (chess.attacked(chess.play(s, m).b, b.move.to, s.turn) ? 4 : 0) +
        ([27, 28, 35, 36].includes(m.to) ? 2 : 0) + (m.castle ? 3 : 0)
      moves.sort((x, y) => priority(y) - priority(x))
      let limit = cost, defense
      for (const move of moves) {
        const { cost: danger } = risk(s, move, prefix)
        if (danger < limit) {
          limit = danger
          defense = move
          if (!limit) break
        }
      }
      if (!defense) continue
      const alternative = notation(s, defense)
      const route = chess.name(defense.from) + ' → ' + chess.name(defense.to)
      const suggestion = alternative + ' (' + route + ')'
      if (i === last) {
        const target = chess.name(b.move.to)
        const attacker = b.before.b[b.move.from].toLowerCase()
        const diagonal = Math.abs((king % 8) - (b.move.to % 8)) === Math.abs((king >> 3) - (b.move.to >> 3))
        const line = ['q','b','r'].includes(attacker) && chess.name(king)[0] === target[0] ? 'file'
          : ['q','r'].includes(attacker) && square[1] === target[1] ? 'rank'
          : ['b','q'].includes(attacker) && diagonal ? 'diagonal' : ''
        const pattern = line || attacker
        const focus = explainDefense(s, defense, b.move)
        return { i, cost, defense, suggestion, pattern, focus,
          text: 'After ' + a.label + ', ' + b.label + ' trapped me on ' + square + '. The ' + names[attacker] +
            ' moved from ' + chess.name(b.move.from) + ' to ' + target + '. I had no escape. ' + suggestion + ' would have prevented mate on the next move.' }
      }
      const lost = b.move.ep ? 'pawn' : names[b.before.b[b.move.to].toLowerCase()]
      return { i, cost, defense, suggestion, pattern: 'material', focus: 'Before moving, count what each side can capture and recapture.',
        text: 'By ' + final.label + ', every choice allowed mate. I would go back to ' + a.label + '. ' + b.label +
          ' took our ' + lost + ', costing us about ' + cost + ' point' + (cost === 1 ? '' : 's') +
          ' in that exchange. Try ' + suggestion + ' to reduce the immediate risk.' }
    }
    return { i: last, cost: 100, pattern: 'forced', focus: 'Look for an escape square before the attack closes in.',
      text: 'After ' + final.label + ', ' + mate.label + ' trapped me on ' + square +
        '. Every legal move on our last turn allowed mate in one. Step back through the earlier moves to see how my escape routes closed.' }
  }
  return { analyze, risk, notation }
}
if (typeof module !== 'undefined') module.exports = createReview
