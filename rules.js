"use strict";

const Rules = (() => {
  const SIZE = 9;
  const WHITE = "white";
  const BLACK = "black";
  const EMPTY = ".";
  const START = [
    "TCHJGJHCT", "SSSSSSSSS",
    ".........", ".........", ".........", ".........", ".........",
    "sssssssss", "tchjgjhct"
  ].join("");
  const UNITS = {
    g: { name: "General", value: 0, rule: "Moves one square in any direction. Protect it from checkmate." },
    j: { name: "Jet", value: 940, rule: "Slides any distance along a rank, file or diagonal." },
    t: { name: "Tank", value: 510, rule: "Slides any distance along a rank or file." },
    h: { name: "Cannon", value: 340, rule: "Slides any distance along a diagonal." },
    c: { name: "Chopper", value: 320, rule: "Jumps two squares in one direction and one across, even over other units." },
    s: { name: "Soldier", value: 100, rule: "Moves one square forward, or two on its first move if both are clear. Captures one square diagonally forward. Promotes on the far rank." }
  };
  const PROMOTIONS = ["j", "t", "h", "c"];

  const ORTHOGONAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ALL_DIRECTIONS = [...ORTHOGONAL, ...DIAGONAL];
  const CHOPPER_JUMPS = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
  const MOVE_DIRECTIONS = { c: CHOPPER_JUMPS, g: ALL_DIRECTIONS, h: DIAGONAL, j: ALL_DIRECTIONS, t: ORTHOGONAL };

  const rowOf = square => Math.floor(square / SIZE);
  const columnOf = square => square % SIZE;
  const onBoard = (row, col) => row >= 0 && row < SIZE && col >= 0 && col < SIZE;
  const coordinate = square => "ABCDEFGHI"[columnOf(square)] + (SIZE - rowOf(square));
  const otherSide = side => side === WHITE ? BLACK : WHITE;
  const direction = side => side === WHITE ? -1 : 1;
  const kindOf = piece => piece.toLowerCase();
  const sideOf = piece => piece === EMPTY ? null : piece === kindOf(piece) ? WHITE : BLACK;
  const sided = (kind, side) => side === WHITE ? kind : kind.toUpperCase();
  const positionKey = game => game.board.join("") + game.turn;

  function createGame(layout = START, turn = WHITE) {
    if (typeof layout !== "string" || layout.length !== SIZE * SIZE ||
        !/^[.TCHJGStchjgs]+$/.test(layout) ||
        layout.indexOf("g") < 0 || layout.indexOf("g") !== layout.lastIndexOf("g") ||
        layout.indexOf("G") < 0 || layout.indexOf("G") !== layout.lastIndexOf("G") ||
        (turn !== WHITE && turn !== BLACK)) {
      throw new Error("A position needs a 9×9 board, one General per side and a valid turn.");
    }
    const game = {
      board: Array.from(layout),
      generals: { [WHITE]: layout.indexOf("g"), [BLACK]: layout.indexOf("G") },
      turn,
      quietPlies: 0,
      history: [],
      repetitions: new Map()
    };
    game.repetitions.set(positionKey(game), 1);
    return game;
  }

  function isInCheck(game, side = game.turn) {
    const { board, generals } = game;
    const enemy = otherSide(side);
    const row = rowOf(generals[side]);
    const col = columnOf(generals[side]);

    const soldierRow = row - direction(enemy);
    for (const dc of [-1, 1]) {
      if (onBoard(soldierRow, col + dc) && board[soldierRow * SIZE + col + dc] === sided("s", enemy)) {
        return true;
      }
    }
    for (const [dr, dc] of CHOPPER_JUMPS) {
      if (onBoard(row + dr, col + dc) && board[(row + dr) * SIZE + col + dc] === sided("c", enemy)) {
        return true;
      }
    }
    for (const [dr, dc] of ALL_DIRECTIONS) {
      const attacker = dr && dc ? "h" : "t";
      for (let distance = 1; onBoard(row + distance * dr, col + distance * dc); distance++) {
        const piece = board[(row + distance * dr) * SIZE + col + distance * dc];
        if (piece === EMPTY) continue;
        const kind = kindOf(piece);
        if (sideOf(piece) === enemy &&
            (kind === "j" || kind === attacker || (kind === "g" && distance === 1))) {
          return true;
        }
        break;
      }
    }
    return false;
  }

  function candidates(game, from, side) {
    const { board } = game;
    const piece = board[from];
    const kind = kindOf(piece);
    const row = rowOf(from);
    const col = columnOf(from);
    const moves = [];

    function add(to) {
      const captured = board[to];
      if (sideOf(captured) === side || kindOf(captured) === "g") return;
      const move = { from, to, piece, captured, promotion: null };
      if (kind === "s" && rowOf(to) === (side === WHITE ? 0 : SIZE - 1)) {
        for (const promotion of PROMOTIONS) moves.push({ ...move, promotion });
      } else {
        moves.push(move);
      }
    }

    if (kind === "s") {
      const step = direction(side);
      const nextRow = row + step;
      if (!onBoard(nextRow, col)) return moves;
      if (board[nextRow * SIZE + col] === EMPTY) {
        add(nextRow * SIZE + col);
        const start = side === WHITE ? SIZE - 2 : 1;
        if (row === start && board[(row + 2 * step) * SIZE + col] === EMPTY) {
          add((row + 2 * step) * SIZE + col);
        }
      }
      for (const dc of [-1, 1]) {
        const to = nextRow * SIZE + col + dc;
        if (onBoard(nextRow, col + dc) && sideOf(board[to]) === otherSide(side)) add(to);
      }
      return moves;
    }

    const range = kind === "g" || kind === "c" ? 1 : SIZE - 1;
    for (const [dr, dc] of MOVE_DIRECTIONS[kind]) {
      for (let distance = 1; distance <= range; distance++) {
        const r = row + distance * dr;
        const c = col + distance * dc;
        if (!onBoard(r, c)) break;
        const to = r * SIZE + c;
        add(to);
        if (board[to] !== EMPTY) break;
      }
    }
    return moves;
  }

  function placePiece(game, move, side) {
    game.board[move.from] = EMPTY;
    game.board[move.to] = move.promotion ? sided(move.promotion, side) : move.piece;
    if (kindOf(move.piece) === "g") game.generals[side] = move.to;
  }

  function restorePiece(game, move, side) {
    game.board[move.from] = move.piece;
    game.board[move.to] = move.captured;
    if (kindOf(move.piece) === "g") game.generals[side] = move.from;
  }

  function legalMoves(game) {
    const moves = [];
    const side = game.turn;
    for (let from = 0; from < game.board.length; from++) {
      if (sideOf(game.board[from]) !== side) continue;
      let previousDestination = -1;
      let safe = false;
      for (const move of candidates(game, from, side)) {
        // All four promotions occupy the same square and shield the General equally.
        if (move.to !== previousDestination) {
          placePiece(game, move, side);
          safe = !isInCheck(game, side);
          restorePiece(game, move, side);
          previousDestination = move.to;
        }
        if (safe) moves.push(move);
      }
    }
    return moves;
  }

  // Search and undo use the same board, turn and history updates as interactive play.
  function applyLegalMove(game, move) {
    const side = game.turn;
    game.history.push({ move, quietPlies: game.quietPlies });
    placePiece(game, move, side);
    game.turn = otherSide(side);
    const key = positionKey(game);
    game.repetitions.set(key, (game.repetitions.get(key) || 0) + 1);
    game.quietPlies = kindOf(move.piece) === "s" || move.captured !== EMPTY ? 0 : game.quietPlies + 1;
  }

  function undo(game) {
    if (game.history.length === 0) return false;
    const key = positionKey(game);
    const count = game.repetitions.get(key);
    if (count === 1) game.repetitions.delete(key);
    else game.repetitions.set(key, count - 1);
    const { move, quietPlies } = game.history.pop();
    game.turn = otherSide(game.turn);
    game.quietPlies = quietPlies;
    restorePiece(game, move, game.turn);
    return true;
  }

  function drawReason(game) {
    if (game.repetitions.get(positionKey(game)) >= 3) return "repetition";
    if (game.quietPlies >= 100) return "quiet-play";
    let minorUnits = 0;
    for (const piece of game.board) {
      const kind = kindOf(piece);
      if (kind === EMPTY || kind === "g") continue;
      if ((kind !== "h" && kind !== "c") || ++minorUnits > 1) return null;
    }
    return "material";
  }

  function analyze(game) {
    const check = isInCheck(game);
    const moves = legalMoves(game);
    if (moves.length === 0) {
      return check
        ? { kind: "checkmate", check, winner: otherSide(game.turn), moves: [] }
        : { kind: "stalemate", check, moves: [] };
    }
    const draw = drawReason(game);
    return draw ? { kind: draw, check, moves: [] } : { kind: "playing", check, moves };
  }

  function play(game, from, to, promotion = null) {
    const move = analyze(game).moves.find(candidate =>
      candidate.from === from && candidate.to === to && candidate.promotion === promotion
    );
    if (!move) return false;
    applyLegalMove(game, move);
    return true;
  }

  return {
    SIZE, WHITE, BLACK, EMPTY, UNITS, PROMOTIONS, createGame, rowOf, columnOf, coordinate,
    sideOf, kindOf, otherSide, isInCheck, legalMoves, analyze, play, applyLegalMove, undo, drawReason
  };
})();

if (typeof module === "object" && module.exports) module.exports = Rules;
