const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");
const app = express();
const servidor = http.createServer(app);
const io = new Server(servidor);
app.use(express.static(__dirname));
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

const arquivoSalas = path.join(__dirname, "historico-salas.json");
function carregarSalas() {
  try {
    const data = JSON.parse(fs.readFileSync(arquivoSalas, "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : { geral: [] };
  } catch { return { geral: [] }; }
}
let historicosSalas = carregarSalas();
if (!Array.isArray(historicosSalas.geral)) historicosSalas.geral = [];
// Migra mensagens do formato antigo para a sala geral, caso exista um histórico legado.
try {
  const legado = JSON.parse(fs.readFileSync(path.join(__dirname, "historico-mensagens.json"), "utf8"));
  if (Array.isArray(legado) && historicosSalas.geral.length === 0) historicosSalas.geral = legado;
} catch {}
function salvarSalas() {
  try { fs.writeFileSync(arquivoSalas, JSON.stringify(historicosSalas, null, 2), "utf8"); }
  catch (err) { console.error("Não foi possível salvar as conversas:", err.message); }
}
function listarSalas() { return Object.keys(historicosSalas).map(nome => ({ nome })); }
function normalizarSala(valor) {
  const nome = String(valor || "geral").trim().replace(/[<>]/g, "").slice(0, 32);
  return nome || "geral";
}
io.on("connection", socket => {
  socket.emit("lista-salas", listarSalas());
  socket.on("entrar-sala", nome => {
    const sala = normalizarSala(nome);
    if (!historicosSalas[sala]) historicosSalas[sala] = [];
    for (const room of socket.rooms) if (room !== socket.id) socket.leave(room);
    socket.join(sala);
    socket.emit("historico-sala", { sala, mensagens: historicosSalas[sala] });
    io.emit("lista-salas", listarSalas());
  });
  socket.on("criar-sala", nome => {
    const sala = normalizarSala(nome);
    if (!sala || sala.toLowerCase() === "geral") return;
    if (!historicosSalas[sala]) historicosSalas[sala] = [];
    salvarSalas();
    io.emit("lista-salas", listarSalas());
    socket.emit("sala-criada", sala);
  });
  socket.on("entrou", nome => {
    const sala = socket.rooms.size > 1 ? [...socket.rooms].find(r => r !== socket.id) : "geral";
    io.to(sala || "geral").emit("entrou", String(nome).slice(0, 24));
  });
  socket.on("mensagem-sala", dados => {
    if (!dados || typeof dados.texto !== "string" || !dados.texto.trim()) return;
    const sala = normalizarSala(dados.sala);
    if (!historicosSalas[sala]) historicosSalas[sala] = [];
    const mensagem = { nome: String(dados.nome || "Usuário").slice(0,24), texto: dados.texto.trim().slice(0,2000), foto: typeof dados.foto === "string" ? dados.foto : "", timestamp: Date.now() };
    historicosSalas[sala].push(mensagem);
    salvarSalas();
    io.to(sala).emit("mensagem-sala", { sala, mensagem });
  });
});
const PORT = process.env.PORT || 3000;
servidor.listen(PORT, () => console.log(`Servidor Telecordia rodando na porta ${PORT}`));
