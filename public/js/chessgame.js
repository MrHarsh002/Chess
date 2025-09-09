// public/js/chessgame.js
const socket = io();
const chess = new Chess(); // expects chess.js included
const boardElement = document.querySelector('.chessboard');

let draggedPiece = null;
let sourceSquare = null;
let playerRole = null; // 'w' | 'b' | null

const coordFromIndex = ({ row, col }) => `${String.fromCharCode(97 + col)}${8 - row}`;

const renderBoard = () => {
  const board = chess.board();
  boardElement.innerHTML = "";

  board.forEach((row, rowindex) => {
    row.forEach((square, squareindex) => {
      const squareElement = document.createElement("div");
      squareElement.classList.add("square", (rowindex + squareindex) % 2 === 0 ? "light" : "dark");
      squareElement.dataset.row = rowindex;
      squareElement.dataset.col = squareindex;

      if (square) {
        const pieceElement = document.createElement("div");
        pieceElement.classList.add("piece", square.color === "w" ? "white" : "black");
        pieceElement.innerText = getPieceUnicode(square);

        // only allow dragging if this client is a player and the piece matches their color
        pieceElement.draggable = (playerRole !== null) && (playerRole === square.color);

        pieceElement.addEventListener("dragstart", (e) => {
          try { e.dataTransfer.setData("text/plain", ""); } catch (err) {}
          if (pieceElement.draggable) {
            draggedPiece = pieceElement;
            sourceSquare = { row: rowindex, col: squareindex };
          } else {
            e.preventDefault();
          }
        });

        pieceElement.addEventListener("dragend", () => {
          draggedPiece = null;
          sourceSquare = null;
        });

        squareElement.appendChild(pieceElement);
      }

      squareElement.addEventListener("dragover", (e) => e.preventDefault());

      squareElement.addEventListener("drop", (e) => {
        e.preventDefault();
        if (draggedPiece && sourceSquare) {
          const targetSource = {
            row: parseInt(squareElement.dataset.row, 10),
            col: parseInt(squareElement.dataset.col, 10)
          };
          handleMove(sourceSquare, targetSource);
        }
      });

      boardElement.appendChild(squareElement);
    });
  });

  // flip board visually for black player
  if (playerRole === 'b') boardElement.classList.add("flipped");
  else boardElement.classList.remove("flipped");
};

const handleMove = (source, target) => {
  if (!source || !target) return;

  const from = coordFromIndex(source);
  const to = coordFromIndex(target);
  const move = { from, to, promotion: 'q' };

  // Basic client-side checks before emitting:
  const piece = chess.get(from);
  if (!piece) { console.log("No piece at source:", from); return; }
  if (playerRole !== null && piece.color !== playerRole) {
    console.log("Cannot move opponent piece.");
    return;
  }
  if (playerRole !== null && playerRole !== chess.turn()) {
    console.log("Not your turn.");
    return;
  }

  // Try move locally (this prevents flicker if move illegal)
  const result = chess.move(move);
  if (result) {
    renderBoard();
    socket.emit("move", move);
  } else {
    console.log("Illegal move (client):", move);
  }
};

const getPieceUnicode = (piece) => {
  const white = { p: "♙", r: "♖", n: "♘", b: "♗", q: "♕", k: "♔" };
  const black = { p: "♟", r: "♜", n: "♞", b: "♝", q: "♛", k: "♚" };
  return piece.color === "w" ? (white[piece.type] || "") : (black[piece.type] || "");
};

/* socket handlers */
socket.on("playerRole", (role) => {
  playerRole = role; // 'w' or 'b'
  renderBoard();
});

socket.on("spectatorRole", () => {
  playerRole = null;
  renderBoard();
});

socket.on("boardState", (fen) => {
  const ok = chess.load(fen);
  if (!ok) console.warn("Invalid FEN from server:", fen);
  renderBoard();
});

socket.on("moveMade", (move) => {
  // server move applied
  const res = chess.move(move);
  if (!res) {
    // if move couldn't be applied, reload entire FEN from server to sync
    socket.emit("requestBoard");
  }
  renderBoard();
});

socket.on("invalidMove", (data) => {
  // show console message; ideally show UI feedback
  console.warn("Invalid move:", data);
  // resync board from server (server emits boardState on valid moves, but this keeps client safe)
  socket.emit("requestBoard");
});

// requestBoard server handler not implemented in server above, but we can rely on server's boardState emits.
// initial render
renderBoard();
