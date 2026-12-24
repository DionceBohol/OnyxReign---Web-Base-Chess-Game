// These rules run in both the browser and the computer's worker.
// Keep helpers inside the factory so the worker can load it independently.
function createChess() {
  // Board indices run from a8 (0) to h1 (63). Uppercase is White (+1),
  // lowercase is Black (-1), and a dot is empty. A missing target is -1.
  // rights records castling availability, ep the en passant square,
  // and half the number of half-moves since a pawn move or capture.
  const initial = () => ({
    b: [...'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR'],
    turn: 1,
    rights: 'KQkq',
    ep: -1,
    half: 0,
  })
  const side = (p) => (!p || p === '.' ? 0 : p === p.toUpperCase() ? 1 : -1)
  const name = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3))

  // Each direction is a file and rank offset. Sliding pieces repeat these steps.
  const diag = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]
  const line = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  const knight = diag.flatMap(([x, y]) => [
    [2 * x, y],
    [x, 2 * y],
  ])
  const directions = { b: diag, r: line, q: line.concat(diag), k: line.concat(diag), n: knight }

  function square(x, y) {
    return x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1
  }

  // Look outward from the target. The first piece on each ray blocks everything behind it.
  // This must be independent of legal() because a pinned piece still attacks squares.
  function attacked(board, target, attacker) {
    const x = target % 8,
      y = target >> 3
    for (const dx of [-1, 1])
      if (board[square(x + dx, y + attacker)] === (attacker === 1 ? 'P' : 'p')) return true
    for (const [dx, dy] of knight)
      if (board[square(x + dx, y + dy)] === (attacker === 1 ? 'N' : 'n')) return true
    for (const [dx, dy] of directions.q) {
      for (let distance = 1; distance < 8; distance++) {
        const piece = board[square(x + distance * dx, y + distance * dy)]
        if (piece === '.') continue
        if (
          side(piece) === attacker &&
          ('q' + (dx * dy ? 'b' : 'r') + (distance === 1 ? 'k' : '')).includes(piece.toLowerCase())
        )
          return true
        break
      }
    }
    return false
  }

  const check = ({ b, turn }, s = turn) => attacked(b, b.indexOf(s === 1 ? 'K' : 'k'), -s)
  // Return a fresh position. The search and Undo both rely on the old board staying intact.
  function play(state, move) {
    const { from, to, promo, castle, ep } = move,
      { turn } = state
    const board = state.b.slice(),
      pawn = board[from].toLowerCase() === 'p'
    const half = pawn || side(board[to]) ? 0 : state.half + 1
    let rights = state.rights
    // Moving a rook or capturing it on its starting square removes that castling right.
    for (const [i, r] of [
      [0, 'q'],
      [7, 'k'],
      [56, 'Q'],
      [63, 'K'],
    ])
      if (i === from || i === to) rights = rights.replace(r, '')
    if (board[from].toLowerCase() === 'k')
      rights = rights.replace(turn === 1 ? /[KQ]/g : /[kq]/g, '')
    if (castle) {
      const rook = from + (to > from ? 3 : -4)
      board[(from + to) / 2] = board[rook]
      board[rook] = '.'
    }
    // The pawn captured en passant is behind the empty destination.
    if (ep) board[to + turn * 8] = '.'
    board[to] = promo ? (turn === 1 ? promo.toUpperCase() : promo) : board[from]
    board[from] = '.'
    return {
      b: board,
      turn: -turn,
      rights,
      ep: pawn && Math.abs(to - from) === 16 ? (to + from) / 2 : -1,
      half,
    }
  }

  function legal(state) {
    const { b: board, turn, rights, ep } = state,
      moves = []
    for (let from = 0; from < 64; from++) {
      if (side(board[from]) !== turn) continue
      const type = board[from].toLowerCase(),
        x = from % 8,
        y = from >> 3
      // Simulate each candidate before accepting it. This also handles pins and discovered checks.
      function addIfLegal(to, options = {}) {
        const move = { from, to, ...options }
        if (check(play(state, move), turn)) return
        if (type === 'p' && (to < 8 || to >= 56)) {
          for (const promo of 'qrbn') moves.push({ ...move, promo })
        } else {
          moves.push(move)
        }
      }
      if (type === 'p') {
        if (board[from - turn * 8] === '.') {
          addIfLegal(from - turn * 8)
          if (y === (turn === 1 ? 6 : 1) && board[from - turn * 16] === '.')
            addIfLegal(from - turn * 16)
        }
        for (const dx of [-1, 1]) {
          const to = square(x + dx, y - turn)
          if (to >= 0 && (side(board[to]) === -turn || to === ep)) addIfLegal(to, { ep: to === ep })
        }
        continue
      }
      for (const [dx, dy] of directions[type]) {
        for (let d = 1; d <= ('kn'.includes(type) ? 1 : 7); d++) {
          const to = square(x + dx * d, y + dy * d)
          if (to < 0 || side(board[to]) === turn) break
          addIfLegal(to)
          if (board[to] !== '.') break
        }
      }
      // Castling requires a safe starting and transit square. addIfLegal() checks the final square.
      if (type === 'k' && rights && !check(state)) {
        for (const d of [1, -1]) {
          const r = d === 1 ? 'K' : 'Q'
          if (
            rights.includes(turn === 1 ? r : r.toLowerCase()) &&
            board[from + d] === '.' &&
            board[from + 2 * d] === '.' &&
            (d === 1 || board[from - 3] === '.') &&
            !attacked(board, from + d, -turn)
          )
            addIfLegal(from + 2 * d, { castle: true })
        }
      }
    }
    return moves
  }

  function notation(state, move, moves, next, replies) {
    const symbol = state.b[move.from],
      piece = symbol.toUpperCase(),
      capture = move.ep || state.b[move.to] !== '.'
    let label = ''
    if (move.castle) label = move.to > move.from ? 'O-O' : 'O-O-O'
    else {
      const from = name(move.from)
      if (piece === 'P') label = capture ? from[0] : ''
      else {
        label = piece
        // Algebraic notation needs the file or rank only if another legal piece could move here.
        const others = moves.filter(
          (a) => a.to === move.to && a.from !== move.from && state.b[a.from] === symbol,
        )
        if (others.length)
          label += !others.some((a) => a.from % 8 === move.from % 8)
            ? from[0]
            : !others.some((a) => a.from >> 3 === move.from >> 3)
              ? from[1]
              : from
      }
      label +=
        (capture ? 'x' : '') + name(move.to) + (move.promo ? '=' + move.promo.toUpperCase() : '')
    }
    return label + (check(next) ? (replies.length ? '+' : '#') : '')
  }

  // For repetition, an en passant target matters only if a capture is actually legal.
  const key = (s, moves) =>
    [s.b.join(''), s.turn, s.rights, moves.some((m) => m.ep) ? s.ep : -1].join('/')
  function result(s, moves, keys) {
    if (!moves.length)
      return check(s)
        ? (s.turn === 1 ? 'Black' : 'White') + ' wins by checkmate'
        : 'Draw by stalemate'
    if (s.half >= 100) return 'Draw by fifty-move rule'
    if (keys.filter((k) => k === keys.at(-1)).length >= 3) return 'Draw by repetition'
    // With only bishops left besides the kings, check whether they all use one square color.
    const material = s.b.join('').toLowerCase().replace(/[.k]/g, '')
    if (
      !material ||
      /^[bn]$/.test(material) ||
      (/^b+$/.test(material) &&
        new Set(s.b.flatMap((p, i) => (p.toLowerCase() === 'b' ? [(i + (i >> 3)) % 2] : [])))
          .size === 1)
    )
      return 'Draw by insufficient material'
    return ''
  }
  return { initial, side, name, legal, play, notation, key, result, check, attacked }
}

const Chess = createChess()
if (typeof module !== 'undefined') module.exports = Chess
