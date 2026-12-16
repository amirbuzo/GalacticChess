"use strict";

const Opponent = (() => {
  const rules = typeof module === "object" && module.exports ? require("./rules.js") : Rules;
  const { WHITE, EMPTY, UNITS, SIZE, rowOf, columnOf, kindOf, sideOf,
    analyze, legalMoves, isInCheck, drawReason, applyLegalMove, undo } = rules;
  const MATE = 100_000;

  function value(piece) {
    return piece === EMPTY ? 0 : UNITS[kindOf(piece)].value;
  }

  function centrality(square) {
    const middle = (SIZE - 1) / 2;
    return SIZE - Math.abs(middle - rowOf(square)) - Math.abs(middle - columnOf(square));
  }

  function evaluate(game) {
    let total = 0;
    for (let square = 0; square < game.board.length; square++) {
      const piece = game.board[square];
      if (piece === EMPTY) continue;
      const kind = kindOf(piece);
      const side = sideOf(piece);
      const advancement = side === WHITE ? SIZE - 1 - rowOf(square) : rowOf(square);
      let score = value(piece);
      if (kind === "s") score += 7 * advancement + 3 * centrality(square);
      else if (kind === "c" || kind === "h") score += 8 * centrality(square);
      else if (kind === "g") score -= 6 * advancement;
      else if (kind === "t") score += 3 * centrality(square);
      else score += 2 * centrality(square);
      total += side === game.turn ? score : -score;
    }
    return total;
  }

  function priority(move) {
    const capture = move.captured === EMPTY ? 0 : 1_000 + 6 * value(move.captured) - value(move.piece);
    const promotion = move.promotion ? value(move.promotion) : 0;
    return capture + promotion + centrality(move.to) - centrality(move.from);
  }

  function order(moves, preferred) {
    moves.sort((left, right) =>
      Number(right === preferred) - Number(left === preferred) || priority(right) - priority(left)
    );
  }

  function chooseMove(game, { milliseconds = 180, maxDepth = 3 } = {}) {
    const { moves } = analyze(game);
    if (moves.length === 0) return null;
    order(moves);
    if (moves.length === 1) return moves[0];

    const deadline = performance.now() + milliseconds;
    const expired = Symbol("search expired");
    let nodes = 0;
    let best = moves[0];

    function search(depth, alpha, beta, ply, extensions) {
      if (++nodes % 16 === 0 && performance.now() >= deadline) throw expired;
      const legal = legalMoves(game);
      const check = isInCheck(game);
      if (legal.length === 0) return check ? -MATE + ply : 0;
      if (drawReason(game)) return 0;
      if (depth === 0 && extensions === 0) return evaluate(game);

      let next = legal;
      let score = -Infinity;
      if (depth === 0 && !check) {
        score = evaluate(game);
        if (score >= beta) return score;
        alpha = Math.max(alpha, score);
        next = legal.filter(move => move.captured !== EMPTY || move.promotion);
      }

      order(next);
      for (const move of next) {
        applyLegalMove(game, move);
        let reply;
        try {
          reply = -search(Math.max(0, depth - 1), -beta, -alpha, ply + 1,
            depth === 0 ? extensions - 1 : extensions);
        } finally {
          undo(game);
        }
        score = Math.max(score, reply);
        alpha = Math.max(alpha, reply);
        if (alpha >= beta) break;
      }
      return score;
    }

    for (let depth = 1; depth <= maxDepth; depth++) {
      let score = -Infinity;
      let candidate = best;
      order(moves, best);
      try {
        for (const move of moves) {
          if (performance.now() >= deadline) throw expired;
          applyLegalMove(game, move);
          let reply;
          try {
            reply = -search(depth - 1, -Infinity, -score, 1, 2);
          } finally {
            undo(game);
          }
          if (reply > score) {
            score = reply;
            candidate = move;
          }
        }
        best = candidate;
        if (score >= MATE - depth) break;
      } catch (error) {
        if (error !== expired) throw error;
        break;
      }
    }
    return best;
  }

  return { chooseMove };
})();

if (typeof module === "object" && module.exports) module.exports = Opponent;
