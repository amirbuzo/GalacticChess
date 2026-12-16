# Galactic Chess · BattleChess

![Galactic Chess preview](./image.png)

Download or clone this repository and open `index.html` in a modern browser. The game and all artwork run offline.

**Vs computer** starts with you as Aurora (Black) against Eclipse (Red). Use **New game** to switch to **Two players** and share the board locally. Select a unit, then choose a highlighted destination. On a keyboard, use the arrow keys to navigate, Enter or Space to select or move, and Escape to clear the selection.

Undo rewinds to your previous turn against the computer, or by one move in a two-player match. The move log and captures rewind with the board.

## Rules

The formation and six movement patterns follow the playable BattleChess prototype. Aurora moves first. Tank, Cannon, and Jet slide until blocked. The Chopper jumps. Soldiers step forward and capture diagonally, and a Soldier reaching the far rank must promote to a Jet, Tank, Cannon, or Chopper. The General moves one square in any direction and must stay out of check. Checkmate wins.

Automatic draws cover stalemate, the same position three times with the same side to move, 100 half-moves without a Soldier move or capture, and insufficient material (only Generals remain, with at most one Chopper or Cannon).

## Source

- `rules.js` holds move generation, end conditions, and undo.
- `opponent.js` searches legal moves and replies within a time budget.
- `game.js` connects the board, controls, and status panels.
- `assets/licenses/` contains the bundled font licenses.
