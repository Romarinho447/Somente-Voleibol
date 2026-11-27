const canvas = document.getElementById("tela-jogo");
const ctx = canvas.getContext("2d");

const elPontosJogador = document.getElementById("pontos-jogador");
const elPontosBot = document.getElementById("pontos-bot");
const elAvisoRodada = document.getElementById("aviso-rodada");
const telaInicio = document.getElementById("tela-inicio");
const telaFim = document.getElementById("tela-fim");
const tituloFim = document.getElementById("titulo-fim");
const textoFim = document.getElementById("texto-fim");

const btnIniciar = document.getElementById("btn-iniciar");
const btnReiniciar = document.getElementById("btn-reiniciar");
const btnTema = document.getElementById("btn-tema");
const btnAnimacao = document.getElementById("btn-animacao");
const btnAjuda = document.getElementById("btn-ajuda");
const btnEsquerda = document.getElementById("btn-esquerda");
const btnDireita = document.getElementById("btn-direita");
const btnPular = document.getElementById("btn-pular");

const LARGURA = 800;
const ALTURA = 450;
const CHAO_Y = 390;
const REDE_X = LARGURA / 2;
const REDE_ALTURA = 115;
const REDE_LARGURA = 10;
const GRAVIDADE = 0.45;
const PONTOS_PARA_VENCER = 7;

let jogoAtivo = false;
let pausaPonto = false;
let tempoInicioPartida = 0;
let menosAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let temaEscuro = false;

let pontosJogador = 0;
let pontosBot = 0;
let toquesJogador = 0;
let toquesBot = 0;
let ultimoToqueDe = null;

const mouse = { x: 550, y: 200, clicou: false };
const teclas = { esquerda: false, direita: false, pular: false };

const jogador = {
  x: 180, y: CHAO_Y, vx: 0, vy: 0,
  raio: 26, velocidade: 5.5, forcaPulo: -11.5,
  noChao: true, animacaoBraco: 0
};

const bot = {
  x: 620, y: CHAO_Y, vx: 0, vy: 0,
  raio: 26, velocidade: 4.6, forcaPulo: -11,
  noChao: true, animacaoBraco: 0
};

const bola = {
  x: 180, y: 220, vx: 0, vy: 0,
  raio: 16, emJogo: false, ladoSaque: "jogador", rastro: []
};

let particulas = [];

function avisarAlturaPortal() {
  const alturaAtual = document.documentElement.scrollHeight;
  window.parent.postMessage({ type: "vrgame:resize", height: alturaAtual }, "*");
}

window.addEventListener("load", () => {
  window.parent.postMessage({ type: "vrgame:ready" }, "*");
  avisarAlturaPortal();
});

window.addEventListener("resize", avisarAlturaPortal);

window.addEventListener("message", (evento) => {
  const dados = evento.data;
  if (!dados || typeof dados !== "object") return;
  if (dados.type === "vrgame:theme") aplicarTema(dados.theme === "dark");
  if (dados.type === "vrgame:fullscreen") avisarAlturaPortal();
});

function aplicarTema(escuro) {
  temaEscuro = escuro;
  document.documentElement.setAttribute("data-theme", escuro ? "dark" : "light");
  btnTema.textContent = escuro ? "Tema: Escuro" : "Tema: Claro";
}

btnTema.addEventListener("click", () => aplicarTema(!temaEscuro));

btnAnimacao.addEventListener("click", () => {
  menosAnimacao = !menosAnimacao;
  btnAnimacao.textContent = menosAnimacao ? "Efeitos: Mínimo" : "Efeitos: Ligado";
  if (menosAnimacao) {
    bola.rastro = [];
    particulas = [];
  }
});

btnAjuda.addEventListener("click", () => {
  jogoAtivo = false;
  telaInicio.classList.remove("escondido");
  avisarAlturaPortal();
});

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || e.key === "ArrowLeft") teclas.esquerda = true;
  if (k === "d" || e.key === "ArrowRight") teclas.direita = true;
  if (k === "w" || e.key === "ArrowUp" || e.code === "Space") teclas.pular = true;
});

window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || e.key === "ArrowLeft") teclas.esquerda = false;
  if (k === "d" || e.key === "ArrowRight") teclas.direita = false;
  if (k === "w" || e.key === "ArrowUp" || e.code === "Space") teclas.pular = false;
});

function atualizarPosicaoCursor(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const escalaX = LARGURA / rect.width;
  const escalaY = ALTURA / rect.height;
  mouse.x = (clientX - rect.left) * escalaX;
  mouse.y = (clientY - rect.top) * escalaY;
}

canvas.addEventListener("mousemove", (e) => atualizarPosicaoCursor(e.clientX, e.clientY));

canvas.addEventListener("mousedown", (e) => {
  atualizarPosicaoCursor(e.clientX, e.clientY);
  tentarBaterNaBola();
});

canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  const toque = e.touches[0];
  atualizarPosicaoCursor(toque.clientX, toque.clientY);
  tentarBaterNaBola();
}, { passive: false });

function vincularBotaoSegurar(botao, acao) {
  botao.addEventListener("pointerdown", (e) => { e.preventDefault(); teclas[acao] = true; });
  botao.addEventListener("pointerup", () => { teclas[acao] = false; });
  botao.addEventListener("pointerleave", () => { teclas[acao] = false; });
  botao.addEventListener("pointercancel", () => { teclas[acao] = false; });
}

vincularBotaoSegurar(btnEsquerda, "esquerda");
vincularBotaoSegurar(btnDireita, "direita");
vincularBotaoSegurar(btnPular, "pular");

function iniciarPartida() {
  pontosJogador = 0;
  pontosBot = 0;
  atualizarPlacar();
  tempoInicioPartida = Date.now();
  telaInicio.classList.add("escondido");
  telaFim.classList.add("escondido");
  prepararSaque("jogador");
  jogoAtivo = true;
  avisarAlturaPortal();
}

btnIniciar.addEventListener("click", iniciarPartida);
btnReiniciar.addEventListener("click", iniciarPartida);

function prepararSaque(quemSaca) {
  pausaPonto = false;
  toquesJogador = 0;
  toquesBot = 0;
  ultimoToqueDe = null;
  bola.emJogo = false;
  bola.ladoSaque = quemSaca;
  bola.vx = 0;
  bola.vy = 0;
  bola.rastro = [];

  jogador.x = 180; jogador.y = CHAO_Y; jogador.vx = 0; jogador.vy = 0;
  bot.x = 620; bot.y = CHAO_Y; bot.vx = 0; bot.vy = 0;

  if (quemSaca === "jogador") {
    bola.x = jogador.x + 25;
    bola.y = jogador.y - 65;
    mostrarAviso("Sua vez! Mire com o mouse e clique para sacar", 2000);
  } else {
    bola.x = bot.x - 25;
    bola.y = bot.y - 65;
    mostrarAviso("Saque do adversário!", 1200);
    setTimeout(() => {
      if (jogoAtivo && !bola.emJogo && bola.ladoSaque === "bot") executarSaqueBot();
    }, 1000);
  }
}

function mostrarAviso(mensagem, duracao = 1500) {
  elAvisoRodada.textContent = mensagem;
  elAvisoRodada.classList.remove("escondido");
  clearTimeout(elAvisoRodada._timer);
  elAvisoRodada._timer = setTimeout(() => elAvisoRodada.classList.add("escondido"), duracao);
}

function criarParticulasAreia(x, y, cor = "#fde047") {
  if (menosAnimacao) return;
  for (let i = 0; i < 8; i++) {
    particulas.push({
      x, y,
      vx: (Math.random() - 0.5) * 6,
      vy: -Math.random() * 4 - 1,
      vida: 20, cor
    });
  }
}
const canvas = document.getElementById("tela-jogo");
const ctx = canvas.getContext("2d");

const elPontosJogador = document.getElementById("pontos-jogador");
const elPontosBot = document.getElementById("pontos-bot");
const elAvisoRodada = document.getElementById("aviso-rodada");
const telaInicio = document.getElementById("tela-inicio");
const telaFim = document.getElementById("tela-fim");
const tituloFim = document.getElementById("titulo-fim");
const textoFim = document.getElementById("texto-fim");

const btnIniciar = document.getElementById("btn-iniciar");
const btnReiniciar = document.getElementById("btn-reiniciar");
const btnTema = document.getElementById("btn-tema");
const btnAnimacao = document.getElementById("btn-animacao");
const btnAjuda = document.getElementById("btn-ajuda");
const btnEsquerda = document.getElementById("btn-esquerda");
const btnDireita = document.getElementById("btn-direita");
const btnPular = document.getElementById("btn-pular");

const LARGURA = 800;
const ALTURA = 450;
const CHAO_Y = 390;
const REDE_X = 400;
const REDE_ALTURA = 115;
const REDE_LARGURA = 10;
const GRAVIDADE = 0.45;
const PONTOS_PARA_VENCER = 7;

let jogoAtivo = false;
let pausaPonto = false;
let tempoInicioPartida = 0;
let menosAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let temaEscuro = false;

let pontosJogador = 0;
let pontosBot = 0;
let toquesJogador = 0;
let toquesBot = 0;

const mouse = { x: 550, y: 200 };
const teclas = { esquerda: false, direita: false, pular: false };

const jogador = {
  x: 180, y: CHAO_Y, vx: 0, vy: 0,
  raio: 26, velocidade: 5.5, forcaPulo: -11.5,
  noChao: true, animacaoBraco: 0
};

const bot = {
  x: 620, y: CHAO_Y, vx: 0, vy: 0,
  raio: 26, velocidade: 4.6, forcaPulo: -11,
  noChao: true, animacaoBraco: 0
};

const bola = {
  x: 180, y: 220, vx: 0, vy: 0,
  raio: 16, emJogo: false, ladoSaque: "jogador", rastro: []
};

let particulas = [];

function avisarAlturaPortal() {
  window.parent.postMessage({ type: "vrgame:resize", height: document.documentElement.scrollHeight }, "*");
}

window.addEventListener("load", () => {
  window.parent.postMessage({ type: "vrgame:ready" }, "*");
  avisarAlturaPortal();
});

window.addEventListener("resize", avisarAlturaPortal);

window.addEventListener("message", (evento) => {
  const dados = evento.data;
  if (!dados || typeof dados !== "object") return;
  if (dados.type === "vrgame:theme") aplicarTema(dados.theme === "dark");
  if (dados.type === "vrgame:fullscreen") avisarAlturaPortal();
});

function aplicarTema(escuro) {
  temaEscuro = escuro;
  document.documentElement.setAttribute("data-theme", escuro ? "dark" : "light");
  btnTema.textContent = escuro ? "Tema: Escuro" : "Tema: Claro";
}

btnTema.addEventListener("click", () => aplicarTema(!temaEscuro));

btnAnimacao.addEventListener("click", () => {
  menosAnimacao = !menosAnimacao;
  btnAnimacao.textContent = menosAnimacao ? "Efeitos: Mínimo" : "Efeitos: Ligado";
  if (menosAnimacao) {
    bola.rastro = [];
    particulas = [];
  }
});

btnAjuda.addEventListener("click", () => {
  jogoAtivo = false;
  telaInicio.classList.remove("escondido");
  avisarAlturaPortal();
});
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || e.key === "ArrowLeft") teclas.esquerda = true;
  if (k === "d" || e.key === "ArrowRight") teclas.direita = true;
  if (k === "w" || e.key === "ArrowUp" || e.code === "Space") teclas.pular = true;
});

window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || e.key === "ArrowLeft") teclas.esquerda = false;
  if (k === "d" || e.key === "ArrowRight") teclas.direita = false;
  if (k === "w" || e.key === "ArrowUp" || e.code === "Space") teclas.pular = false;
});

function atualizarPosicaoCursor(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (clientX - rect.left) * (LARGURA / rect.width);
  mouse.y = (clientY - rect.top) * (ALTURA / rect.height);
}

canvas.addEventListener("mousemove", (e) => atualizarPosicaoCursor(e.clientX, e.clientY));

canvas.addEventListener("mousedown", (e) => {
  atualizarPosicaoCursor(e.clientX, e.clientY);
  tentarBaterNaBola();
});

canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  const toque = e.touches.item(0);
  if (toque) {
    atualizarPosicaoCursor(toque.clientX, toque.clientY);
    tentarBaterNaBola();
  }
}, { passive: false });

function vincularBotaoSegurar(botao, acao) {
  botao.addEventListener("pointerdown", (e) => { e.preventDefault(); teclas[acao] = true; });
  botao.addEventListener("pointerup", () => { teclas[acao] = false; });
  botao.addEventListener("pointerleave", () => { teclas[acao] = false; });
  botao.addEventListener("pointercancel", () => { teclas[acao] = false; });
}

vincularBotaoSegurar(btnEsquerda, "esquerda");
vincularBotaoSegurar(btnDireita, "direita");
vincularBotaoSegurar(btnPular, "pular");

function iniciarPartida() {
  pontosJogador = 0;
  pontosBot = 0;
  atualizarPlacar();
  tempoInicioPartida = Date.now();
  telaInicio.classList.add("escondido");
  telaFim.classList.add("escondido");
  prepararSaque("jogador");
  jogoAtivo = true;
  avisarAlturaPortal();
}

btnIniciar.addEventListener("click", iniciarPartida);
btnReiniciar.addEventListener("click", iniciarPartida);

function prepararSaque(quemSaca) {
  pausaPonto = false;
  toquesJogador = 0;
  toquesBot = 0;
  bola.emJogo = false;
  bola.ladoSaque = quemSaca;
  bola.vx = 0;
  bola.vy = 0;
  bola.rastro = [];

  jogador.x = 180; jogador.y = CHAO_Y; jogador.vx = 0; jogador.vy = 0;
  bot.x = 620; bot.y = CHAO_Y; bot.vx = 0; bot.vy = 0;

  if (quemSaca === "jogador") {
    bola.x = jogador.x + 25;
    bola.y = jogador.y - 65;
    mostrarAviso("Sua vez! Mire com o mouse e clique para sacar", 2000);
  } else {
    bola.x = bot.x - 25;
    bola.y = bot.y - 65;
    mostrarAviso("Saque do adversário!", 1200);
    setTimeout(() => {
      if (jogoAtivo && !bola.emJogo && bola.ladoSaque === "bot") executarSaqueBot();
    }, 1000);
  }
}

function mostrarAviso(mensagem, duracao = 1500) {
  elAvisoRodada.textContent = mensagem;
  elAvisoRodada.classList.remove("escondido");
  clearTimeout(elAvisoRodada._timer);
  elAvisoRodada._timer = setTimeout(() => elAvisoRodada.classList.add("escondido"), duracao);
}

function criarParticulasAreia(x, y, cor = "#fde047") {
  if (menosAnimacao) return;
  for (let i = 0; i < 8; i++) {
    particulas.push({
      x, y,
      vx: (Math.random() - 0.5) * 6,
      vy: -Math.random() * 4 - 1,
      vida: 20, cor
    });
  }
}

function tentarBaterNaBola() {
  if (!jogoAtivo || pausaPonto) return;
  jogador.animacaoBraco = 12;

  if (!bola.emJogo && bola.ladoSaque === "jogador") {
    bola.emJogo = true;
    toquesJogador = 1;
    elAvisoRodada.classList.add("escondido");
    lancarBolaParaMira(13.5);
    criarParticulasAreia(bola.x, bola.y, "#ffffff");
    return;
  }

  const dx = bola.x - jogador.x;
  const dy = bola.y - (jogador.y - 15);
  const distancia = Math.hypot(dx, dy);
  const alcanceBatida = jogador.raio + bola.raio + 42;

  if (distancia <= alcanceBatida && bola.emJogo) {
    toquesJogador++;
    toquesBot = 0;

    if (toquesJogador > 3) {
      registrarPonto("bot", "Falta! Mais de 3 toques!");
      return;
    }

    const estaPulando = !jogador.noChao;
    const forca = estaPulando ? 15.2 : 12.8;
    lancarBolaParaMira(forca);
    criarParticulasAreia(bola.x, bola.y, estaPulando ? "#f97316" : "#ffffff");
  }
}

function lancarBolaParaMira(forca) {
  const angulo = Math.atan2(mouse.y - bola.y, mouse.x - bola.x);
  bola.vx = Math.cos(angulo) * forca;
  bola.vy = Math.sin(angulo) * forca;
  if (jogador.noChao && bola.vy > -3) bola.vy = -5.5;
}

function executarSaqueBot() {
  bola.emJogo = true;
  toquesBot = 1;
  bot.animacaoBraco = 12;
  const alvoX = 120 + Math.random() * 200;
  const angulo = Math.atan2(180 - bola.y, alvoX - bola.x);
  bola.vx = Math.cos(angulo) * 12.5;
  bola.vy = Math.sin(angulo) * 12.5 - 3;
}
function atualizar() {
  if (!jogoAtivo) return;

  if (teclas.esquerda) jogador.vx = -jogador.velocidade;
  else if (teclas.direita) jogador.vx = jogador.velocidade;
  else jogador.vx = 0;

  if (teclas.pular && jogador.noChao) {
    jogador.vy = jogador.forcaPulo;
    jogador.noChao = false;
    criarParticulasAreia(jogador.x, CHAO_Y);
  }

  jogador.x += jogador.vx;
  jogador.vy += GRAVIDADE;
  jogador.y += jogador.vy;

  if (jogador.x < jogador.raio + 10) jogador.x = jogador.raio + 10;
  if (jogador.x > REDE_X - REDE_LARGURA / 2 - jogador.raio) {
    jogador.x = REDE_X - REDE_LARGURA / 2 - jogador.raio;
  }

  if (jogador.y >= CHAO_Y) {
    jogador.y = CHAO_Y;
    jogador.vy = 0;
    jogador.noChao = true;
  }

  if (jogador.animacaoBraco > 0) jogador.animacaoBraco--;

  if (!bola.emJogo && bola.ladoSaque === "jogador") {
    bola.x = jogador.x + 25;
    bola.y = jogador.y - 65;
  }

  atualizarBot();

  if (bola.emJogo && !pausaPonto) {
    if (!menosAnimacao) {
      bola.rastro.push({ x: bola.x, y: bola.y });
      if (bola.rastro.length > 8) bola.rastro.shift();
    }

    bola.vy += GRAVIDADE * 0.72;
    bola.x += bola.vx;
    bola.y += bola.vy;

    if (bola.x - bola.raio < 0) { bola.x = bola.raio; bola.vx *= -0.75; }
    if (bola.x + bola.raio > LARGURA) { bola.x = LARGURA - bola.raio; bola.vx *= -0.75; }
    if (bola.y - bola.raio < 0) { bola.y = bola.raio; bola.vy *= -0.5; }

    const topoRede = CHAO_Y - REDE_ALTURA;
    const esqRede = REDE_X - REDE_LARGURA / 2;
    const dirRede = REDE_X + REDE_LARGURA / 2;

    if (bola.x + bola.raio > esqRede && bola.x - bola.raio < dirRede && bola.y + bola.raio > topoRede) {
      if (bola.y - bola.vy <= topoRede) {
        bola.y = topoRede - bola.raio;
        bola.vy = -Math.abs(bola.vy) * 0.7;
      } else if (bola.x < REDE_X) {
        bola.x = esqRede - bola.raio;
        bola.vx = -Math.abs(bola.vx) * 0.7;
      } else {
        bola.x = dirRede + bola.raio;
        bola.vx = Math.abs(bola.vx) * 0.7;
      }
    }

    if (bola.y + bola.raio >= CHAO_Y) {
      bola.y = CHAO_Y - bola.raio;
      criarParticulasAreia(bola.x, CHAO_Y, "#facc15");
      if (bola.x < REDE_X) registrarPonto("bot", "Ponto do Bot! Bola caiu no seu lado.");
      else registrarPonto("jogador", "Ponto seu! Bola na areia do adversário!");
    }
  }

  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas.at(i);
    p.x += p.vx; p.y += p.vy; p.vy += 0.2; p.vida--;
    if (p.vida <= 0) particulas.splice(i, 1);
  }
}

function atualizarBot() {
  let alvoX = 600;
  if (bola.emJogo && bola.x > REDE_X - 40) alvoX = bola.x + 15;

  const diffX = alvoX - bot.x;
  bot.vx = Math.abs(diffX) > 8 ? Math.sign(diffX) * bot.velocidade : 0;

  const distBola = Math.hypot(bola.x - bot.x, bola.y - bot.y);
  if (bola.emJogo && bot.noChao && bola.x > REDE_X + 10 && bola.y < CHAO_Y - 90 && distBola < 130) {
    bot.vy = bot.forcaPulo;
    bot.noChao = false;
  }

  bot.x += bot.vx;
  bot.vy += GRAVIDADE;
  bot.y += bot.vy;

  if (bot.x < REDE_X + REDE_LARGURA / 2 + bot.raio) bot.x = REDE_X + REDE_LARGURA / 2 + bot.raio;
  if (bot.x > LARGURA - bot.raio - 10) bot.x = LARGURA - bot.raio - 10;

  if (bot.y >= CHAO_Y) { bot.y = CHAO_Y; bot.vy = 0; bot.noChao = true; }
  if (bot.animacaoBraco > 0) bot.animacaoBraco--;

  if (bola.emJogo && !pausaPonto && distBola <= bot.raio + bola.raio + 26) {
    toquesBot++;
    toquesJogador = 0;
    bot.animacaoBraco = 12;

    if (toquesBot > 3) {
      registrarPonto("jogador", "Ponto seu! Bot deu mais de 3 toques.");
      return;
    }

    if (toquesBot < 3 && bot.x > REDE_X + 160 && Math.random() < 0.45) {
      bola.vx = -2.5;
      bola.vy = -11.5;
    } else {
      const destinoX = 90 + Math.random() * 240;
      const angulo = Math.atan2(230 - bola.y, destinoX - bola.x);
      const forcaBot = !bot.noChao ? 13.8 : 11.8;
      bola.vx = Math.cos(angulo) * forcaBot;
      bola.vy = Math.sin(angulo) * forcaBot - 2.5;
    }
    criarParticulasAreia(bola.x, bola.y, "#ffffff");
  }
}

function registrarPonto(vencedor, mensagem) {
  if (pausaPonto) return;
  pausaPonto = true;
  bola.emJogo = false;
  if (vencedor === "jogador") pontosJogador++; else pontosBot++;
  atualizarPlacar();
  mostrarAviso(mensagem, 1600);

  if (pontosJogador >= PONTOS_PARA_VENCER || pontosBot >= PONTOS_PARA_VENCER) {
    setTimeout(finalizarPartida, 1400);
  } else {
    setTimeout(() => { if (jogoAtivo) prepararSaque(vencedor); }, 1600);
  }
}

function atualizarPlacar() {
  elPontosJogador.textContent = pontosJogador;
  elPontosBot.textContent = pontosBot;
}

function finalizarPartida() {
  jogoAtivo = false;
  const venceu = pontosJogador >= PONTOS_PARA_VENCER;
  tituloFim.textContent = venceu ? "Você Venceu! 🏆" : "Fim de Jogo!";
  textoFim.textContent = `Placar final: Você ${pontosJogador} x ${pontosBot} Bot`;
  telaFim.classList.remove("escondido");

  window.parent.postMessage({
    type: "vrgame:finish",
    score: pontosJogador,
    maxScore: PONTOS_PARA_VENCER,
    timeMs: Date.now() - tempoInicioPartida,
    detail: { jogo: "somente-voleibol" }
  }, "*");
  avisarAlturaPortal();
}

function desenhar() {
  const gradCeu = ctx.createLinearGradient(0, 0, 0, CHAO_Y);
  if (temaEscuro) {
    gradCeu.addColorStop(0, "#0f172a"); gradCeu.addColorStop(1, "#1e3a8a");
  } else {
    gradCeu.addColorStop(0, "#38bdf8"); gradCeu.addColorStop(1, "#bae6fd");
  }
  ctx.fillStyle = gradCeu;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  ctx.beginPath();
  ctx.arc(680, 75, 34, 0, Math.PI * 2);
  ctx.fillStyle = temaEscuro ? "#f8fafc" : "#fde047";
  ctx.fill();

  ctx.fillStyle = temaEscuro ? "#1d4ed8" : "#0284c7";
  ctx.fillRect(0, CHAO_Y - 32, LARGURA, 32);
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.fillRect(0, CHAO_Y - 6, LARGURA, 6);

  ctx.fillStyle = temaEscuro ? "#b45309" : "#fcd34d";
  ctx.fillRect(0, CHAO_Y, LARGURA, ALTURA - CHAO_Y);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(40, CHAO_Y + 6, LARGURA - 80, 4);

  const topoRede = CHAO_Y - REDE_ALTURA;
  ctx.fillStyle = "#475569";
  ctx.fillRect(REDE_X - 4, topoRede, 8, REDE_ALTURA);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(REDE_X - REDE_LARGURA / 2, topoRede, REDE_LARGURA, 65);

  if (bola.emJogo) {
    ctx.fillStyle = temaEscuro ? "#f8fafc" : "#0f172a";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    if (toquesJogador > 0) ctx.fillText(`Seus toques: ${toquesJogador}/3`, 200, 35);
    else if (toquesBot > 0) ctx.fillText(`Toques Bot: ${toquesBot}/3`, 600, 35);
  }

  if (jogoAtivo && !pausaPonto) {
    const dist = Math.hypot(bola.x - jogador.x, bola.y - (jogador.y - 15));
    const podeBater = (!bola.emJogo && bola.ladoSaque === "jogador") || dist <= jogador.raio + bola.raio + 42;
    if (podeBater) {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bola.x, bola.y);
      ctx.lineTo(mouse.x, mouse.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  desenharAtleta(jogador, "#2563eb", "#1d4ed8", 1);
  desenharAtleta(bot, "#dc2626", "#991b1b", -1);

  if (!menosAnimacao) {
    bola.rastro.forEach((pos, idx) => {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, bola.raio * (idx / 10), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.fill();
    });
  }

  desenharBola(bola.x, bola.y, bola.raio);

  particulas.forEach((p) => {
    ctx.fillStyle = p.cor;
    ctx.fillRect(p.x, p.y, 4, 4);
  });
}

function desenharAtleta(atleta, corCamisa, corSombra, direcao) {
  ctx.beginPath();
  ctx.ellipse(atleta.x, CHAO_Y + 4, atleta.raio * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(atleta.x, atleta.y - atleta.raio, atleta.raio, 0, Math.PI * 2);
  ctx.fillStyle = corCamisa;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = corSombra;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(atleta.x + direcao * 10, atleta.y - atleta.raio - 5, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const anguloBraco = atleta.animacaoBraco > 0 ? -0.9 * direcao : 0.3 * direcao;
  ctx.save();
  ctx.translate(atleta.x, atleta.y - atleta.raio + 4);
  ctx.rotate(anguloBraco);
  ctx.fillStyle = "#fed7aa";
  ctx.fillRect(0, -4, direcao * 22, 8);
  ctx.restore();
}

function desenharBola(x, y, raio) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, raio, 0, Math.PI * 2);
  ctx.fillStyle = "#fef08a";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#0f172a";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, raio - 2, -0.5, 1.2);
  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function loopPrincipal() {
  atualizar();
  desenhar();
  requestAnimationFrame(loopPrincipal);
}

loopPrincipal();
