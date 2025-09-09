// server.js
const express = require('express');
const socketIo = require("socket.io");
const http = require("http");
const { Chess } = require("chess.js");
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const chess = new Chess();
let players = {}; // players.white = socketId, players.black = socketId

app.set("view engine", "ejs");
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.render("index", { title: "Chess Game" });
});

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  // assign role
  if (!players.white) {
    players.white = socket.id;
    socket.emit("playerRole", "w");
    console.log("Assigned white:", socket.id);
  } else if (!players.black) {
    players.black = socket.id;
    socket.emit("playerRole", "b");
    console.log("Assigned black:", socket.id);
  } else {
    socket.emit("spectatorRole"); // fixed typo
    console.log("Assigned spectator:", socket.id);
  }

  // send current board state to the new client
  socket.emit("boardState", chess.fen());

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    if (socket.id === players.white) {
      delete players.white;
      console.log("White left");
      io.emit("playerLeft", { color: "w" });
    } else if (socket.id === players.black) {
      delete players.black;
      console.log("Black left");
      io.emit("playerLeft", { color: "b" });
    }
  });

  socket.on("move", (move) => {
    try {
      // ensure it's the correct player's turn
      const turn = chess.turn(); // 'w' or 'b'
      if (turn === 'w' && socket.id !== players.white) {
        socket.emit("invalidMove", { reason: "Not your turn" });
        return;
      }
      if (turn === 'b' && socket.id !== players.black) {
        socket.emit("invalidMove", { reason: "Not your turn" });
        return;
      }

      // Try move on server
      const result = chess.move(move);
      if (result) {
        // broadcast accepted move and new FEN
        io.emit("moveMade", move);
        io.emit("boardState", chess.fen());
      } else {
        socket.emit("invalidMove", { reason: "Illegal move", move });
      }
    } catch (err) {
      console.error("Error applying move:", err);
      socket.emit("invalidMove", { reason: "Server error", message: err.message });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Listening on port ${PORT}`);
});
