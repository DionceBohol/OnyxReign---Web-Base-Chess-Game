// Test every possible reply before suggesting an alternative. This only
// establishes safety for one move, not the best move or a winning line.
function avoidImmediateMate(position, played) {
  const options = Chess.legal(position)
  for (const move of options) {
    if (move.from === played.from && move.to === played.to && move.promo === played.promo) continue
    const next = Chess.play(position, move)
    const replies = Chess.legal(next)
    const allowsMate = replies.some((reply) => {
      const after = Chess.play(next, reply)
      return Chess.check(after) && Chess.legal(after).length === 0
    })
    if (!allowsMate) return Chess.notation(position, move, options, next, replies)
  }
}

function gameTip(state, human, result, history, previous) {
  const last = history.at(-1)?.label
  switch (result) {
    case 'Draw by stalemate':
      return state.turn === human
        ? 'Your king was safe, but you had no legal move. When you’re behind, look for ways to leave your opponent with only stalemating captures.'
        : 'The enemy king had no legal move and wasn’t in check. Before closing off its last escape square, make sure your move gives check.'
    case 'Draw by repetition':
      return 'The same position appeared three times. If you want to play for a win, look back through Moves and find where you could break the cycle safely.'
    case 'Draw by fifty-move rule':
      return 'Neither side moved a pawn or made a capture for 50 moves each. In a long endgame, look for a safe pawn advance that brings you closer to promotion.'
    case 'Draw by insufficient material':
      return 'Neither side had enough material left to checkmate. Before trading your last pawn, remember that a lone bishop or knight cannot mate a bare king.'
  }

  const king = state.b.indexOf(state.turn === 1 ? 'K' : 'k')
  const square = Chess.name(king)
  if (state.turn === human) {
    const played = history.at(-2)
    const defense = previous && played && avoidImmediateMate(previous, played.move)
    if (defense)
      return `After ${played.label}, your opponent played ${last}. Instead, ${defense} would have prevented mate on the next move. Before you move, scan for your opponent’s checks.`
    return `Your king was mated on ${square}. Every legal move on your last turn allowed mate in one. Look back one turn earlier for a chance to open an escape square or trade off an attacker.`
  }

  // Identify the king's own pieces occupying potential escape squares.
  const blocked = []
  state.b.forEach((piece, i) => {
    if (i === king || Chess.side(piece) !== state.turn) return
    if (Math.abs(i % 8 - king % 8) <= 1 && Math.abs((i >> 3) - (king >> 3)) <= 1)
      blocked.push(Chess.name(i))
  })
  if (blocked.length)
    return `${last} trapped the king on ${square}. Its own piece on ${blocked[0]} took away an escape square. Look for checks when an enemy king is boxed in by its own pieces.`
  return `${last} sealed every escape from ${square}. Close this banner and trace which of your pieces cover the squares around the king. Try to spot that pattern again.`
}
