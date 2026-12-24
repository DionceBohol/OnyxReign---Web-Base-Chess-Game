function createComputer() {
  // Scores are in centipawns. Easier levels search fewer moves ahead and add more variation.
  const difficulties = [
    { timeMs: 100, maxDepth: 1, variation: 135 },
    { timeMs: 400, maxDepth: 2, variation: 18 },
    { timeMs: 1300, maxDepth: 4, variation: 8 },
  ]
  const cost = { p: 100, n: 320, b: 335, r: 500, q: 910, k: 20000, '.': 0 }
  const value = (p) => cost[p.toLowerCase()]
  function evaluate(s) {
    let score = 0
    s.b.forEach((p, i) => {
      const color = Chess.side(p)
      if (!color) return
      const rank = color === 1 ? 7 - (i >> 3) : i >> 3
      const center = 7 - Math.abs((i % 8) - 3.5) - Math.abs(rank - 3.5)
      let bonus = 0
      switch (p.toLowerCase()) {
        case 'p':
          bonus = rank * 7 + center * 4
          break
        case 'n':
          bonus = center * 10
          break
        case 'b':
          bonus = center * 5
          break
        case 'r':
          bonus = rank * 2
          break
        case 'q':
          bonus = center * 2
          break
        case 'k':
          bonus = rank === 0 && [2, 6].includes(i % 8) ? 45 : -center * 6
      }
      score += color * (value(p) + bonus)
    })
    // Negamax evaluates every position from the side about to play.
    return score * s.turn
  }

  function choose(s, level) {
    const { timeMs, maxDepth, variation } = difficulties[level]
    const deadline = performance.now() + timeMs
    let nodes = 0,
      abort = false
    // Alpha and beta bound the scores that can still change the parent's choice.
    function search(pos, depth, alpha, beta, ply) {
      if (++nodes % 128 === 0 && performance.now() > deadline) abort = true
      if (abort) return 0
      const moves = Chess.legal(pos)
      if (!moves.length) return Chess.check(pos) ? -100000 + ply : 0
      if (pos.half >= 100) return 0
      if (depth <= 0) return evaluate(pos)
      // Search valuable captures first to find cutoffs sooner.
      const order = (m) => 10 * value(pos.b[m.to]) - value(pos.b[m.from]) + (m.promo ? 9000 : 0)
      moves.sort((m, n) => order(n) - order(m))
      for (const m of moves) {
        alpha = Math.max(alpha, -search(Chess.play(pos, m), depth - 1, -beta, -alpha, ply + 1))
        if (alpha >= beta || abort) break
      }
      return alpha
    }
    // Iterative deepening keeps the best fully evaluated depth if the next one times out.
    let list = Chess.legal(s).map((m) => ({ m, score: Math.random() }))
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -Infinity
      const ranked = []
      for (const { m } of list) {
        const noise = Math.random() * variation
        const score = noise - search(Chess.play(s, m), depth - 1, -Infinity, noise - alpha, 1)
        if (abort) break
        ranked.push({ m, score })
        alpha = Math.max(alpha, score)
      }
      if (abort) break
      list = ranked.sort((a, b) => b.score - a.score)
    }
    return list[0]?.m
  }
  return { choose }
}

const Computer = createComputer()
