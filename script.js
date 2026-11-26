const socket = io();
let nomeUsuario = "";
let fotoUsuario = "";
let historicoCompleto = [];
let indiceHistoricoVisivel = 0;
let salaAtual = "geral";
const MENSAGENS_POR_LOTE = 30;

function entrar() {
    const campoNome = document.getElementById("nome");
    nomeUsuario = campoNome.value.trim();
    if (!nomeUsuario) {
        alert("Digite seu nome para entrar!");
        campoNome.focus();
        return;
    }
    document.getElementById("entrada").hidden = true;
    document.getElementById("app").hidden = false;
    atualizarPerfil();
    socket.emit("entrou", nomeUsuario);
    selecionarSala("geral");
    document.getElementById("texto").focus();
}
function enviarMensagem(event) {
    if (event) event.preventDefault();
    const campo = document.getElementById("texto");
    const texto = campo.value.trim();
    if (!nomeUsuario) return alert("Entre no chat primeiro!");
    if (!texto) return;
    socket.emit("mensagem-sala", { sala: salaAtual, nome: nomeUsuario, texto, foto: fotoUsuario });
    campo.value = "";
    campo.focus();
}
function atualizarPerfil() {
    document.getElementById("nome-mini").textContent = nomeUsuario || "Usuário";
    document.getElementById("nome-novo").value = nomeUsuario;
    const imagens = [document.getElementById("avatar-mini"), document.getElementById("avatar-grande")];
    imagens.forEach(img => {
        img.src = fotoUsuario || "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='50' fill='#5865f2'/><circle cx='50' cy='38' r='19' fill='#dfe3ff'/><path d='M16 94c4-23 18-34 34-34s30 11 34 34' fill='#dfe3ff'/></svg>`);
    });
}
function abrirConfiguracoes() {
    document.getElementById("modal-config").hidden = false;
    atualizarPerfil();
}
function fecharConfiguracoes() { document.getElementById("modal-config").hidden = true; }
function salvarConfiguracoes() {
    const novoNome = document.getElementById("nome-novo").value.trim();
    if (!novoNome) return alert("O nome de usuário não pode ficar vazio.");
    nomeUsuario = novoNome;
    atualizarPerfil();
    fecharConfiguracoes();
}

document.getElementById("foto").addEventListener("change", (event) => {
    const arquivo = event.target.files[0];
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) return alert("Selecione um arquivo de imagem.");
    const leitor = new FileReader();
    leitor.onload = () => { fotoUsuario = leitor.result; atualizarPerfil(); };
    leitor.readAsDataURL(arquivo);
});
document.getElementById("nome").addEventListener("keydown", (event) => { if (event.key === "Enter") entrar(); });
socket.on("historico-sala", (dados) => {
    if (!dados || dados.sala !== salaAtual) return;
    const area = document.getElementById("mensagens");
    const botaoAnteriores = document.getElementById("ver-anteriores");
    area.querySelectorAll(".mensagem, .aviso-sistema, .boas-vindas").forEach(el => el.remove());
    historicoCompleto = Array.isArray(dados.mensagens) ? dados.mensagens : [];
    indiceHistoricoVisivel = Math.max(0, historicoCompleto.length - MENSAGENS_POR_LOTE);
    const recentes = historicoCompleto.slice(indiceHistoricoVisivel);
    if (!historicoCompleto.length) {
        area.insertAdjacentHTML("beforeend", '<div class="boas-vindas"><div class="hashtag-grande">✉</div><h2>Comece esta conversa!</h2><p>Envie uma mensagem para conversar com outras pessoas.</p></div>');
    } else recentes.forEach(dadosMensagem => adicionarMensagem(dadosMensagem, false));
    botaoAnteriores.hidden = indiceHistoricoVisivel === 0;
    area.scrollTop = area.scrollHeight;
});
function selecionarSala(nome) {
    salaAtual = nome;
    const titulo = document.getElementById("titulo-sala");
    if (titulo) titulo.textContent = nome === "geral" ? "Geral" : nome;
    document.querySelectorAll("#lista-salas .conversa").forEach(btn => btn.classList.toggle("ativa", btn.dataset.sala === nome));
    const area = document.getElementById("mensagens");
    area.querySelectorAll(".mensagem, .aviso-sistema, .boas-vindas").forEach(el => el.remove());
    document.getElementById("ver-anteriores").hidden = true;
    socket.emit("entrar-sala", nome);
}
function criarNovaConversa() {
    const nome = prompt("Nome da nova conversa:");
    if (!nome || !nome.trim()) return;
    socket.emit("criar-sala", nome.trim());
}
socket.on("lista-salas", salas => {
    const lista = document.getElementById("lista-salas");
    if (!lista) return;
    const nomes = (salas || []).map(s => s.nome);
    lista.innerHTML = "";
    nomes.forEach(nome => {
        const botao = document.createElement("button");
        botao.className = "conversa" + (nome === salaAtual ? " ativa" : "");
        botao.dataset.sala = nome;
        botao.innerHTML = '<span class="canal-icone">✉</span><span></span>';
        botao.lastElementChild.textContent = nome === "geral" ? "Geral" : nome;
        botao.onclick = () => selecionarSala(nome);
        lista.appendChild(botao);
    });
});
socket.on("sala-criada", nome => selecionarSala(nome));
function verMensagensAnteriores() {
    const area = document.getElementById("mensagens");
    const botao = document.getElementById("ver-anteriores");
    if (indiceHistoricoVisivel <= 0) return;
    const novoIndice = Math.max(0, indiceHistoricoVisivel - MENSAGENS_POR_LOTE);
    const lote = historicoCompleto.slice(novoIndice, indiceHistoricoVisivel);
    const alturaAnterior = area.scrollHeight;
    lote.forEach(dados => adicionarMensagem(dados, false, true));
    indiceHistoricoVisivel = novoIndice;
    botao.hidden = indiceHistoricoVisivel === 0;
    area.scrollTop = area.scrollHeight - alturaAnterior;
}
socket.on("entrou", (nome) => adicionarAviso(`${nome} entrou no chat.`));
socket.on("mensagem-sala", dados => {
    if (!dados || dados.sala !== salaAtual) return;
    historicoCompleto.push(dados.mensagem);
    adicionarMensagem(dados.mensagem);
});
function adicionarMensagem(dados, rolar = true, noInicio = false) {
    const area = document.getElementById("mensagens");
    const boasVindas = area.querySelector(".boas-vindas");
    if (boasVindas) boasVindas.remove();
    const item = document.createElement("article"); item.className = "mensagem";
    const avatar = document.createElement("img"); avatar.className = "avatar-msg"; avatar.alt = "Foto";
    avatar.src = dados.foto || "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='50' fill='#5865f2'/><circle cx='50' cy='38' r='19' fill='#dfe3ff'/><path d='M16 94c4-23 18-34 34-34s30 11 34 34' fill='#dfe3ff'/></svg>`);
    const conteudo = document.createElement("div"); conteudo.className = "mensagem-conteudo";
    const meta = document.createElement("div"); meta.className = "mensagem-meta";
    const autor = document.createElement("strong"); autor.textContent = dados.nome || "Usuário";
    const hora = document.createElement("time"); hora.textContent = new Date(dados.timestamp || Date.now()).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"});
    meta.append(autor, hora);
    const texto = document.createElement("p"); texto.textContent = dados.texto;
    conteudo.append(meta, texto); item.append(avatar, conteudo);
    if (noInicio) { const primeira = area.querySelector(".mensagem"); area.insertBefore(item, primeira || null); } else { area.appendChild(item); }
    if (rolar) area.scrollTop = area.scrollHeight;
}
function adicionarAviso(texto) { const p = document.createElement("p"); p.className = "aviso-sistema"; p.textContent = texto; document.getElementById("mensagens").appendChild(p); }
function adicionarTextoAntigo(texto) { const p = document.createElement("p"); p.textContent = texto; document.getElementById("mensagens").appendChild(p); }

// Personalização do fundo da conversa (fica salva neste navegador).
const fundosChat = { azul: "#e7edf3", branco: "#ffffff", cinza: "#e3e3e3", verde: "#d9f0e4", lilas: "#e8ddf7" };
function alternarPaletaFundo() { const paleta = document.getElementById("paleta-fundo"); if (paleta) paleta.hidden = !paleta.hidden; }
function mudarFundo(nome) {
    const cor = fundosChat[nome] || fundosChat.azul;
    document.getElementById("mensagens").style.backgroundColor = cor;
    localStorage.setItem("telecordia-fundo-chat", nome);
    const paleta = document.getElementById("paleta-fundo"); if (paleta) paleta.hidden = true;
}
(function restaurarFundoChat(){ const salvo = localStorage.getItem("telecordia-fundo-chat"); if (salvo && fundosChat[salvo]) mudarFundo(salvo); })();
