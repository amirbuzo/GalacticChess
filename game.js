"use strict";

const { SIZE, WHITE, BLACK, EMPTY, UNITS, PROMOTIONS, rowOf, columnOf, coordinate, kindOf, sideOf } = Rules;
const FLEET = { [WHITE]: "Aurora", [BLACK]: "Eclipse" };
const BOARD_START_FOCUS = SIZE * (SIZE - 2) + 4;
const byId = id => document.getElementById(id);

const board = byId("board");
const squares = [];
const ranks = byId("ranks");
const files = byId("files");
const turnPanel = byId("turn-panel");
const newDialog = byId("new-dialog");
const newForm = byId("new-form");
const promotionDialog = byId("promotion-dialog");
const rulesDialog = byId("rules-dialog");
const undoButton = byId("undo");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let game = Rules.createGame();
let status = Rules.analyze(game);
let mode = "computer";
let selected = null;
let focusSquare = BOARD_START_FOCUS;
let computerTimer = null;
let feedback = "";
let promotionMoves = [];

function unitImage(side, kind, alt = "") {
  const image = document.createElement("img");
  image.className = "unit " + side;
  image.src = "assets/" + side + "-" + kind + ".png";
  image.alt = alt;
  image.draggable = false;
  return image;
}

function createBoard() {
  for (let row = 0; row < SIZE; row++) {
    const rank = document.createElement("span");
    rank.textContent = SIZE - row;
    ranks.append(rank);

    const file = document.createElement("span");
    file.textContent = "ABCDEFGHI"[row];
    files.append(file);

    const rowElement = document.createElement("div");
    rowElement.className = "board-row";
    rowElement.setAttribute("role", "row");

    for (let col = 0; col < SIZE; col++) {
      const index = row * SIZE + col;
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.setAttribute("role", "gridcell");

      const square = document.createElement("button");
      square.type = "button";
      square.dataset.square = index;
      square.className = "square" + ((row + col) % 2 === 0 ? " light" : "");
      square.tabIndex = index === focusSquare ? 0 : -1;
      squares.push(square);
      cell.append(square);
      rowElement.append(cell);
    }
    board.append(rowElement);
  }
}

function makeUnitGuide() {
  const guide = byId("unit-guide");
  for (const [kind, unit] of Object.entries(UNITS)) {
    const row = document.createElement("li");
    const copy = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = unit.name;
    copy.append(name, unit.rule);
    row.append(unitImage(WHITE, kind), copy);
    guide.append(row);
  }
}

function setFocus(index, moveFocus = false) {
  squares[focusSquare].tabIndex = -1;
  focusSquare = index;
  squares[index].tabIndex = 0;
  if (moveFocus) squares[index].focus();
}

function computerTurn() {
  return mode === "computer" && game.turn === BLACK;
}

function renderBoard() {
  const last = game.history.at(-1)?.move;
  const available = status.kind === "playing" && !computerTurn();
  const targets = new Set(status.moves.filter(move => move.from === selected).map(move => move.to));

  for (let index = 0; index < squares.length; index++) {
    const piece = game.board[index];
    const side = sideOf(piece);
    const square = squares[index];
    const target = targets.has(index);
    const capture = target && piece !== EMPTY;
    const checked = status.check && game.generals[game.turn] === index;

    if (square.dataset.piece !== piece) {
      square.replaceChildren(...(side ? [unitImage(side, kindOf(piece))] : []));
      square.dataset.piece = piece;
      square.title = side ? FLEET[side] + " " + UNITS[kindOf(piece)].name : "";
    }
    square.classList.toggle("selected", selected === index);
    square.classList.toggle("destination", target);
    square.classList.toggle("capture", capture);
    square.classList.toggle("check", checked);
    square.classList.toggle("last-move", index === last?.from || index === last?.to);
    square.classList.toggle("actionable", available && (side === game.turn || target));
    square.parentElement.setAttribute("aria-selected", String(selected === index));

    const label = [coordinate(index), side ? FLEET[side] + " " + UNITS[kindOf(piece)].name : "empty"];
    if (checked) label.push("in check");
    if (target) label.push(capture ? "legal capture" : "legal move");
    square.setAttribute("aria-label", label.join(", "));
  }
}

function renderTurn() {
  let side = game.turn;
  let title = FLEET[side] + " to move";
  let detail = "Select a unit to see its legal moves.";

  switch (status.kind) {
    case "checkmate":
      side = status.winner;
      title = FLEET[side] + " wins";
      detail = "Checkmate. " + FLEET[game.turn] + " has no legal response.";
      break;
    case "stalemate":
      title = "Draw by stalemate";
      detail = FLEET[side] + " has no legal move and its General is safe.";
      break;
    case "repetition":
      title = "Draw by repetition";
      detail = "The same position occurred three times.";
      break;
    case "quiet-play":
      title = "Draw by 50-move rule";
      detail = "Both sides played 50 moves without a capture or Soldier move.";
      break;
    case "material":
      title = "Draw by material";
      detail = "The remaining units cannot deliver checkmate.";
      break;
    default:
      if (status.check) {
        title = FLEET[side] + " in check";
        detail = computerTurn() ? "Computer is choosing a response." : "Move or protect your General.";
      } else if (computerTurn()) {
        title = "Eclipse is thinking";
        detail = "Computer is evaluating its next move.";
      }
      if (feedback) detail = feedback;
  }

  const plies = game.history.length;
  const round = status.kind === "playing" ? Math.floor(plies / 2) + 1 : Math.max(1, Math.ceil(plies / 2));
  byId("round").textContent = "Turn " + String(round).padStart(2, "0");
  byId("match-mode").textContent = mode === "computer" ? "Vs computer" : "Two players";
  byId("turn-title").textContent = title;
  byId("turn-detail").textContent = detail;
  byId("turn-piece").src = "assets/" + side + "-g.png";
  turnPanel.className = "panel turn-panel " + side;
  turnPanel.dataset.state = status.kind === "playing" && status.check ? "check" : status.kind;

  byId("white-bar").classList.toggle("active", game.turn === WHITE && status.kind === "playing");
  byId("black-bar").classList.toggle("active", game.turn === BLACK && status.kind === "playing");
  byId("white-role").textContent = mode === "computer" ? "Black · You" : "Black fleet";
  byId("black-role").textContent = mode === "computer" ? "Red · Computer" : "Red fleet";
}

function renderActivity() {
  const log = byId("history-body");
  const captures = { [WHITE]: [], [BLACK]: [] };
  const plies = game.history.length;
  const rows = document.createDocumentFragment();

  for (let index = 0; index < plies; index += 2) {
    const row = document.createElement("tr");
    const turn = document.createElement("th");
    turn.scope = "row";
    turn.textContent = index / 2 + 1;
    row.append(turn);

    for (const offset of [0, 1]) {
      const move = game.history[index + offset]?.move;
      const cell = document.createElement("td");
      if (move) {
        const side = sideOf(move.piece);
        const didCapture = move.captured !== EMPTY;
        const notation = document.createElement("span");
        notation.className = "history-move";
        cell.className = side;
        notation.append(
          unitImage(side, kindOf(move.piece), UNITS[kindOf(move.piece)].name),
          coordinate(move.from) + (didCapture ? "×" : "–") + coordinate(move.to)
        );
        if (move.promotion) {
          const upgrade = document.createElement("span");
          upgrade.className = "move-promotion";
          upgrade.textContent = "=" + UNITS[move.promotion].name[0];
          upgrade.title = "Promoted to " + UNITS[move.promotion].name;
          notation.append(upgrade);
        }
        if (didCapture) captures[side].push(move.captured);
        cell.append(notation);
      }
      row.append(cell);
    }
    rows.append(row);
  }

  for (const side of [WHITE, BLACK]) {
    byId(side + "-count").textContent = captures[side].length;
    const units = captures[side].map(piece => {
      const kind = kindOf(piece);
      const image = unitImage(sideOf(piece), kind, UNITS[kind].name);
      image.title = UNITS[kind].name;
      return image;
    });
    byId(side + "-captures").replaceChildren(...units);
  }
  log.replaceChildren(rows);
  const scroll = byId("history-scroll");
  byId("history-empty").hidden = plies !== 0;
  scroll.hidden = plies === 0;
  byId("history-count").textContent = plies + (plies === 1 ? " move" : " moves");
  scroll.scrollTop = scroll.scrollHeight;
  undoButton.disabled = plies === 0;
}

function refreshMatch() {
  selected = null;
  feedback = "";
  status = Rules.analyze(game);
  renderBoard();
  renderTurn();
  renderActivity();
}

function cancelComputerMove() {
  if (computerTimer === null) return;
  clearTimeout(computerTimer);
  computerTimer = null;
}

function queueComputerMove() {
  if (!computerTurn() || status.kind !== "playing" || computerTimer !== null) return;
  const match = game;
  computerTimer = setTimeout(() => {
    computerTimer = null;
    if (game !== match || !computerTurn() || status.kind !== "playing") return;
    const move = Opponent.chooseMove(game);
    if (move) commit(move);
  }, 260);
}

function commit(move) {
  if (!Rules.play(game, move.from, move.to, move.promotion)) return;
  refreshMatch();
  if (!reducedMotion.matches) {
    squares[move.to].querySelector(".unit").animate(
      [{ opacity: .44, transform: "scale(.84)" }, { opacity: 1, transform: "scale(1)" }],
      { duration: 190, easing: "ease-out" }
    );
  }
  queueComputerMove();
}

function choosePromotion(moves) {
  promotionMoves = moves;
  const choices = byId("promotion-choices");
  byId("promotion-square").textContent = coordinate(moves[0].to);
  choices.replaceChildren();
  for (const kind of PROMOTIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "action secondary";
    button.dataset.promotion = kind;
    button.append(unitImage(game.turn, kind), UNITS[kind].name);
    choices.append(button);
  }
  promotionDialog.showModal();
}

function selectSquare(index) {
  if (computerTurn() || status.kind !== "playing") return;
  const piece = game.board[index];

  if (selected === index) {
    selected = null;
    feedback = "";
  } else if (sideOf(piece) === game.turn) {
    selected = index;
    const hasMove = status.moves.some(move => move.from === index);
    const name = UNITS[kindOf(piece)].name;
    feedback = hasMove ? name + " selected. Choose a highlighted square." : name + " has no legal moves.";
  } else if (selected !== null) {
    const moves = status.moves.filter(move => move.from === selected && move.to === index);
    if (moves.length) {
      if (moves[0].promotion) choosePromotion(moves);
      else commit(moves[0]);
      return;
    }
    feedback = "Choose a highlighted destination.";
  }

  renderBoard();
  renderTurn();
}

board.addEventListener("click", event => {
  const square = event.target.closest(".square");
  if (!square) return;
  const index = Number(square.dataset.square);
  setFocus(index);
  selectSquare(index);
});

board.addEventListener("keydown", event => {
  const square = event.target.closest(".square");
  if (!square) return;
  const index = Number(square.dataset.square);
  let row = rowOf(index);
  let col = columnOf(index);
  switch (event.key) {
    case "ArrowUp": row--; break;
    case "ArrowDown": row++; break;
    case "ArrowLeft": col--; break;
    case "ArrowRight": col++; break;
    case "Home": col = 0; break;
    case "End": col = SIZE - 1; break;
    case "Escape":
      selected = null;
      feedback = "";
      renderBoard();
      renderTurn();
      return;
    default: return;
  }
  event.preventDefault();
  if (row >= 0 && row < SIZE && col >= 0 && col < SIZE) setFocus(row * SIZE + col, true);
});

undoButton.addEventListener("click", () => {
  cancelComputerMove();
  if (!Rules.undo(game)) return;
  if (mode === "computer" && game.turn === BLACK) Rules.undo(game);
  refreshMatch();
  if (undoButton.disabled) setFocus(focusSquare, true);
});

byId("new-game").addEventListener("click", () => {
  newForm.elements.mode.value = mode;
  byId("reset-note").hidden = game.history.length === 0;
  newDialog.showModal();
});

newForm.addEventListener("submit", event => {
  event.preventDefault();
  cancelComputerMove();
  mode = newForm.elements.mode.value;
  game = Rules.createGame();
  newDialog.close();
  refreshMatch();
  setFocus(BOARD_START_FOCUS, true);
});

byId("show-rules").addEventListener("click", () => rulesDialog.showModal());
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

byId("promotion-choices").addEventListener("click", event => {
  const button = event.target.closest("[data-promotion]");
  if (!button) return;
  const move = promotionMoves.find(candidate => candidate.promotion === button.dataset.promotion);
  if (!move) return;
  promotionDialog.close();
  commit(move);
});

promotionDialog.addEventListener("close", () => {
  promotionMoves = [];
  setFocus(focusSquare, true);
});

createBoard();
makeUnitGuide();
refreshMatch();
