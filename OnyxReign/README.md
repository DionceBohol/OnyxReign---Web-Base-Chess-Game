# Onyx Reign

*Rule the board. Own the night.*

Onyx Reign is a browser-based chess game with a rotating 3D board, silver and onyx pieces, and a king who reacts to your moves. Play against the computer or share a board with a friend. After the game, review the final position and get a tip based on how the match ended.

![Onyx Reign home screen with game modes and a rotating chess scene](docs/screenshots/home.jpg)

[Quick start](#quick-start) · [Controls](#controls) · [Game review](#game-review) · [Development](#development) · [Deployment](#deployment)

## Quick start

Download and extract the project, then open [index.html](index.html) in a recent desktop browser. From GitHub, use **Code → Download ZIP** to get the whole project. Keep the files and folders together so the game can load its artwork, scripts, and audio.

The opening animation lasts about four seconds. Click it to go straight to the menu. No account, package installation, or build step is required.

| Mode | How to play |
| --- | --- |
| **Single Player** | Choose White or Black, select Easy, Medium, or Hard, then press **Start game**. White moves first, so the computer opens if you choose Black. |
| **Multi-player** | Two players take turns on one device. The board turns to face the next player after each move. The king's reactions and voice lines are disabled in this mode. |
| **Online Match** | Coming soon. Matches between separate devices are currently unavailable. |

![Single-player setup with White and Medium selected](docs/screenshots/setup.jpg)

## Controls

| Action | Control |
| --- | --- |
| Move a piece | Click a piece and then a highlighted destination, or drag it to a legal square. |
| Rotate or tilt | Hold the left mouse button beside the board or on an empty square. Drag horizontally to rotate or vertically to tilt. |
| Cancel a drag | Press **Esc** while holding the piece. |
| Flip the view | Use **Flip board** in the header to see the position from the opposite side. |
| Review the move list | Open **Moves** to read the game in chess notation. |
| Toggle audio | Use the speaker button to mute or restore move sounds and voice lines. |
| Change display | Use **Fullscreen** to enter or leave fullscreen mode. |
| Leave a match | Choose **Back to Home**, then **Resume game** to return to an unfinished match. |

**Progress lasts for the current page session.** Reloading the page, closing the tab, or starting a replacement match clears the current position.

![White's knight selected after 1. e4 Nf6, with legal destinations highlighted and the king in the lower left](docs/screenshots/match.jpg)

In single-player mode, the king reacts when you plan a move, threaten an opposing piece, make a capture, or lose a piece. Captured pieces appear in trays beside the board so you can check which pieces have left play.

### Special moves and draws

- **Castling** — Move the king two squares toward the rook when castling is legal. The rook moves automatically.
- **En passant** — Immediately after an opposing pawn advances two squares past yours, select the legal diagonal capture square behind it.
- **Promotion** — Move a pawn to the last rank and choose a queen, rook, bishop, or knight.
- **Draws** — The game automatically ends on stalemate, threefold repetition, the fifty-move rule, or recognized insufficient-material positions.

## Game review

The result banner explains the outcome and offers a position-specific tip. Close it to inspect the final board and move list, or select **Play again** to restart with the same settings.

![Black wins by checkmate after Qh4, with a game tip and Play again button](docs/screenshots/checkmate.jpg)

**Try the pattern above.** Start a local match and play **1. f3 e5 2. g4 Qh4#**. This is Fool's Mate. Moving the f-pawn opens the diagonal toward White's king, and advancing the g-pawn leaves White unable to block the queen's check. Try **2. e4** instead and see how **g3** can now block a check from h4.

### The King’s review

After a single-player defeat, the King checks whether another move could have prevented immediate mate. If every choice allowed mate, he looks for an earlier costly exchange. This short tactical review cannot guarantee the best move or a winning position.

Select **Replay critical position**. Amber marks the original move and green marks a suggested destination when a defense is available. Step through the original game or select **Try again** to test one move. **Show defense** demonstrates the suggestion. **Result** restores the final board without changing the score.

### Scores and memory

The header tracks wins and draws separately for **You vs AI** and **White vs Black**. The browser stores these totals and counts of recurring tactical patterns locally. Reloading clears the active game but keeps the totals when storage is available. Scores are shared by people using the same browser profile on this site. Clearing site data resets them.

A horn fanfare celebrates victories in either mode. A descending bell marks a single-player defeat. The speaker button mutes both sounds.

## Development

The game uses HTML, CSS, and plain JavaScript. The homepage renders its animated scene with WebGL and falls back to a static image when WebGL is unavailable. The playable board uses Canvas 2D with projected squares, cached piece models, shadows, and reflections.

### Computer opponent

The computer evaluates material and piece placement, then searches legal replies using iterative deepening and alpha-beta pruning. A Web Worker runs the search in the background. Easier levels introduce more randomness into the move scores.

| Difficulty | Maximum search depth | Target thinking time |
| --- | ---: | ---: |
| Easy | 1 ply | 100 ms |
| Medium | 2 plies | 400 ms |
| Hard | 4 plies | 1,300 ms |

One ply is one move by one side. These are search budgets. The actual response time also includes the move animation and can vary by device.

### Project structure

| File or folder | Purpose |
| --- | --- |
| [index.html](index.html) and [style.css](style.css) | Screens, controls, dialogs, layout, and animations |
| [home-scene.js](home-scene.js) | Rotating homepage scene |
| [chess.js](chess.js) | Legal moves, position updates, notation, and end conditions |
| [computer.js](computer.js) | Computer evaluation, search, and difficulty settings |
| [board.js](board.js) and [pieces.js](pieces.js) | Board projection, piece geometry, lighting, and rendering |
| [input.js](input.js) | Pointer gestures, selection, dragging, and promotion choices |
| [game.js](game.js) | Match state, navigation, computer turns, audio, and king reactions |
| [tips.js](tips.js) | Win and draw tips |
| [review.js](review.js) and [match.js](match.js) | Tactical review, replay practice, scorekeeping, memory, and endgame audio |
| [chess.test.js](chess.test.js) | Automated chess rules tests |
| [voice-source/](voice-source/) | Recorded king voice lines |
| Root-level PNG files | Branding, background images, and king portraits |
| [docs/screenshots/](docs/screenshots/) | Screenshots embedded in this README |

### Run the tests

With a recent version of Node.js installed, run this command from the project root.

```sh
node --test chess.test.js review.test.js
```

Two review tests verify suggested defenses for White and Black. The eight rules tests cover castling, castling through check, en passant, checkmate, threefold repetition, promotion, stalemate, and opening move generation. The opening test counts **197,281** legal move sequences at a depth of four plies.

For a quick browser check, play a move against the computer, return home, and resume the match. Then start a local game and verify that the board flips after each turn. Use the Fool's Mate sequence above to check the result banner and replay button.

## Deployment

Onyx Reign can be served by a static web host. Keep `index.html` at the repository root and preserve the spelling and capitalization of all asset paths.

1. Create an empty GitHub repository. This project already includes its own `README.md`.
2. Upload the **contents** of the project folder, including `docs/screenshots/` and `voice-source/`, and commit the files.
3. In Netlify, import the GitHub repository and use the settings below.

| Netlify setting | Value |
| --- | --- |
| Production branch | `main` or your repository's default branch |
| Base directory | Leave blank |
| Build command | Leave blank |
| Publish directory | `.` (repository root) |

After deployment, open the site and check that the homepage, board, and audio load. Hosting makes the game accessible through a web address. The two-player mode still runs on a single device.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| The homepage shows a still picture | Check WebGL support and browser graphics acceleration. The static background is the built-in fallback. |
| The board moves when you try to move a piece | Start dragging directly on the piece, or use two clicks to select the piece and destination. |
| The king is silent | Check the sound toggle, confirm you are in Single Player, and verify that the WAV file is present in `voice-source/`. |
| Images are missing on GitHub | Verify that `docs/screenshots/` was uploaded beside `README.md` and the filenames match exactly. |
| The deployed site returns a 404 | Check that the publish directory contains `index.html` directly. |
