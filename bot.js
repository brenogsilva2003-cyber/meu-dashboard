// bot.js - Monitoramento de https://mapadasvelas.com/history?game=1 via Puppeteer + WebSocket
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const WebSocket = require('ws');
const path = require('path');

const URL_HISTORICO = 'https://mapadasvelas.com/history?game=1';
const RENDER_WS_URL = 'wss://meu-dashboard-0lly.onrender.com';

const INTERVALO_POLLING_MS = 450;
const LIMIAR_ESTABILIDADE = 2;
const JANELA_ANTI_DUPLICATA_MS = 10000;
const INTERVALO_RELOAD_MS = 45 * 60 * 1000;
const TEMPO_MAX_SEM_VELA_MS = 55000; // Se o site travar sem novas velas por 55s, recarrega a aba

let ws;
let pingInterval;
let reconectarTimer = null;
let filaOffline = [];

let baselineCapturado = false;
let chavesEnviadasSet = new Set();
let chavesEnviadasOrdem = [];

let chaveCandidata = null;
let contadorEstabilidade = 0;

let ultimaVelaEnviada = null;
let ultimoTimestampEnvio = 0;
let tempoUltimaAtividadeHumana = Date.now();
let tempoUltimaVelaDetectada = Date.now();
let lendoCiclo = false;

function formatarHorarioAtual() {
  return new Date().toTimeString().split(' ')[0];
}

function registrarChaveEnviada(chave) {
  if (chavesEnviadasSet.has(chave)) return;
  chavesEnviadasSet.add(chave);
  chavesEnviadasOrdem.push(chave);
  if (chavesEnviadasOrdem.length > 250) {
    const antiga = chavesEnviadasOrdem.shift();
    chavesEnviadasSet.delete(antiga);
  }
}

function parseMultiplicador(textoBruto) {
  if (!textoBruto) return NaN;
  let limpo = String(textoBruto)
    .replace(/x/gi, '')
    .replace(/\s+/g, '')
    .trim();

  if (!limpo) return NaN;

  const temVirgula = limpo.includes(',');
  const temPonto = limpo.includes('.');

  if (temVirgula && temPonto) {
    if (limpo.lastIndexOf('.') > limpo.lastIndexOf(',')) {
      limpo = limpo.replace(/,/g, '');
    } else {
      limpo = limpo.replace(/\./g, '').replace(',', '.');
    }
  } else if (temVirgula) {
    const partes = limpo.split(',');
    if (partes.length === 2 && partes[1].length <= 2) {
      limpo = limpo.replace(',', '.');
    } else {
      limpo = limpo.replace(/,/g, '');
    }
  } else if (temPonto) {
    const partes = limpo.split('.');
    if (partes.length > 2) {
      const decimal = partes.pop();
      limpo = partes.join('') + '.' + decimal;
    } else if (partes.length === 2 && partes[1].length === 3 && Number(partes[0]) >= 1 && Number(partes[0]) <= 999) {
      limpo = partes[0] + partes[1];
    }
  }

  return parseFloat(limpo);
}

function conectarWebSocket() {
  if (reconectarTimer) {
    clearTimeout(reconectarTimer);
    reconectarTimer = null;
  }

  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  console.log('[Bot] Conectando ao WebSocket do dashboard...');
  ws = new WebSocket(RENDER_WS_URL);

  ws.on('open', () => {
    console.log('[Bot] WebSocket conectado com sucesso.');

    while (filaOffline.length > 0 && ws.readyState === WebSocket.OPEN) {
      const pendente = filaOffline.shift();
      ws.send(JSON.stringify(pendente));
      console.log(`[Bot] Fila offline enviada: ${pendente.mult.toFixed(2)}x às ${pendente.time}`);
    }

    clearInterval(pingInterval);
    pingInterval = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.ping();
        } catch (_) {}
      }
    }, 25000);
  });

  ws.on('pong', () => {});

  ws.on('error', (err) => {
    console.error('[Bot] Erro no WebSocket:', err.message);
  });

  ws.on('close', (code) => {
    console.warn(`[Bot] WebSocket desconectado (código ${code}). Reconectando em 3s...`);
    clearInterval(pingInterval);
    reconectarTimer = setTimeout(conectarWebSocket, 3000);
  });
}

conectarWebSocket();
iniciarBotResiliente();

async function iniciarBotResiliente() {
  while (true) {
    try {
      await rodarMonitoramento();
    } catch (erroGrave) {
      console.error('[Bot] Erro crítico no ciclo do navegador:', erroGrave.message);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

async function configurarPagina(page) {
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  );
  page.setDefaultTimeout(20000);

  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const tipo = req.resourceType();
    if (tipo === 'media' || tipo === 'font') {
      req.abort().catch(() => {});
    } else {
      req.continue().catch(() => {});
    }
  });
}

async function extrairVelasTopo(frames) {
  for (const frame of frames) {
    try {
      const cards = await frame.evaluate(() => {
        const regexMult = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x\b/i;
        const regexHora = /\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/;
        const todosMultGlobal = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x\b/gi;

        const candidatos = document.querySelectorAll('div, span, button, li, a');
        const encontrados = [];

        for (let i = 0; i < candidatos.length; i++) {
          const el = candidatos[i];
          const texto = (el.innerText || '').trim();
          if (!texto || texto.length > 80 || !regexMult.test(texto)) continue;

          const matches = texto.match(todosMultGlobal);
          if (!matches || matches.length !== 1) continue;

          const rect = el.getBoundingClientRect();
          if (
            rect.width < 28 ||
            rect.height < 22 ||
            rect.width > 340 ||
            rect.height > 240 ||
            rect.top < 120 ||
            rect.bottom < 0
          ) {
            continue;
          }

          const multMatch = texto.match(regexMult);
          const horaMatch = texto.match(regexHora);

          encontrados.push({
            multTexto: multMatch ? multMatch[0] : '',
            horaTexto: horaMatch ? horaMatch[0] : null,
            top: Math.round(rect.top),
            left: Math.round(rect.left),
            area: Math.round(rect.width * rect.height)
          });
        }

        encontrados.sort((a, b) => {
          const diffY = a.top - b.top;
          if (Math.abs(diffY) > 20) return diffY;
          const diffX = a.left - b.left;
          if (Math.abs(diffX) > 15) return diffX;
          return a.area - b.area;
        });

        // Filtra duplicatas muito próximas de mesmo texto/posição e pega até os 6 primeiros cards do topo
        const unicos = [];
        for (let i = 0; i < encontrados.length; i++) {
          const cur = encontrados[i];
          const duplicadoVisual = unicos.some(
            (u) =>
              u.multTexto === cur.multTexto &&
              u.horaTexto === cur.horaTexto &&
              Math.abs(u.top - cur.top) <= 12 &&
              Math.abs(u.left - cur.left) <= 12
          );
          if (!duplicadoVisual) {
            unicos.push(cur);
            if (unicos.length >= 6) break;
          }
        }

        return unicos;
      });

      if (Array.isArray(cards) && cards.length > 0) {
        return cards;
      }
    } catch (_) {}
  }

  return [];
}

async function rodarMonitoramento() {
  const caminhoSessao = path.join(__dirname, 'sessao_mapa_velas');

  baselineCapturado = false;
  chavesEnviadasSet.clear();
  chavesEnviadasOrdem = [];
  chaveCandidata = null;
  contadorEstabilidade = 0;
  lendoCiclo = false;
  tempoUltimaVelaDetectada = Date.now();

  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
    userDataDir: caminhoSessao,
    args: [
      '--start-maximized',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-blink-features=AutomationControlled'
    ]
  });

  const page = await browser.newPage();
  await configurarPagina(page);

  console.log(`[Bot] Acessando ${URL_HISTORICO}...`);
  await page.goto(URL_HISTORICO, { waitUntil: 'domcontentloaded', timeout: 60000 });

  console.log('[Bot] Aguardando carregamento inicial da grade de velas...');
  await new Promise((r) => setTimeout(r, 3500));

  console.log('[Bot] Monitoramento ativo (modo análise manual — sem clique automático de aposta).');
  let ultimoReloadMs = Date.now();

  try {
    while (true) {
      await new Promise((r) => setTimeout(r, INTERVALO_POLLING_MS));

      if (lendoCiclo) continue;
      lendoCiclo = true;

      try {
        if (!page || page.isClosed()) {
          throw new Error('A página do navegador foi fechada.');
        }

        const agora = Date.now();
        const tempoSemVela = agora - tempoUltimaVelaDetectada;
        const tempoDesdeReload = agora - ultimoReloadMs;

        if (tempoDesdeReload >= INTERVALO_RELOAD_MS || tempoSemVela >= TEMPO_MAX_SEM_VELA_MS) {
          const motivoReload = tempoSemVela >= TEMPO_MAX_SEM_VELA_MS
            ? 'site sem novas velas por 55s (possível engasgo da página)'
            : 'reciclagem periódica de 45min';
          console.log(`[Bot] Recarregando aba (${motivoReload})...`);
          await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
          ultimoReloadMs = Date.now();
          tempoUltimaVelaDetectada = Date.now();
          chaveCandidata = null;
          contadorEstabilidade = 0;
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }

        if (agora - tempoUltimaAtividadeHumana > 180000) {
          page.mouse.move(Math.random() * 300 + 150, Math.random() * 250 + 150).catch(() => {});
          tempoUltimaAtividadeHumana = agora;
        }

        const cardsTopo = await extrairVelasTopo(page.frames());
        if (!cardsTopo.length) {
          continue;
        }

        const velasValidas = [];
        for (const card of cardsTopo) {
          const valor = parseMultiplicador(card.multTexto);
          if (isNaN(valor) || valor < 1.0 || valor >= 1000000.0) continue;
          const multFormatado = Number(valor.toFixed(2));
          const horarioExtraido = normalizarHorario(card.horaTexto) || formatarHorarioAtual();
          const chave = `${multFormatado.toFixed(2)}|${horarioExtraido}`;
          velasValidas.push({
            mult: multFormatado,
            time: horarioExtraido,
            chave
          });
        }

        if (!velasValidas.length) continue;

        const topoAtual = velasValidas[0];

        if (!baselineCapturado) {
          if (topoAtual.chave === chaveCandidata) {
            contadorEstabilidade++;
          } else {
            chaveCandidata = topoAtual.chave;
            contadorEstabilidade = 1;
          }

          if (contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
            baselineCapturado = true;
            tempoUltimaVelaDetectada = Date.now();
            // Registra as velas já presentes na grade inicial como baseline para não reenviar histórico antigo
            for (const v of velasValidas) {
              registrarChaveEnviada(v.chave);
            }
            chaveCandidata = null;
            contadorEstabilidade = 0;
            console.log(`[Bot] Baseline inicial ignorado (${topoAtual.mult.toFixed(2)}x às ${topoAtual.time}). Aguardando nova vela...`);
          }
          continue;
        }

        // Verifica se a vela do topo já foi enviada
        if (chavesEnviadasSet.has(topoAtual.chave)) {
          chaveCandidata = null;
          contadorEstabilidade = 0;
          continue;
        }

        if (topoAtual.chave === chaveCandidata) {
          contadorEstabilidade++;
        } else {
          chaveCandidata = topoAtual.chave;
          contadorEstabilidade = 1;
        }

        if (contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
          chaveCandidata = null;
          contadorEstabilidade = 0;

          // Coleta velas ainda não enviadas no topo e envia da mais antiga para a mais nova
          const pendentesParaEnviar = [];
          for (const v of velasValidas) {
            if (!chavesEnviadasSet.has(v.chave)) {
              pendentesParaEnviar.push(v);
            } else {
              break;
            }
          }

          pendentesParaEnviar.reverse();

          const tsBase = Date.now();
          for (let idx = 0; idx < pendentesParaEnviar.length; idx++) {
            const item = pendentesParaEnviar[idx];
            const duplicataCurta =
              item.mult === ultimaVelaEnviada &&
              tsBase - ultimoTimestampEnvio < JANELA_ANTI_DUPLICATA_MS;

            registrarChaveEnviada(item.chave);
            tempoUltimaVelaDetectada = Date.now();

            if (!duplicataCurta) {
              ultimaVelaEnviada = item.mult;
              ultimoTimestampEnvio = tsBase + idx;
              enviarVela(item.mult, item.time, tsBase + idx);
            } else {
              console.log(`[Bot] Leitura redundante ignorada: ${item.mult.toFixed(2)}x (${item.time})`);
            }
          }
        }
      } catch (erroCiclo) {
        if (
          erroCiclo.message.includes('Target closed') ||
          erroCiclo.message.includes('Session closed') ||
          erroCiclo.message.includes('fechada')
        ) {
          throw erroCiclo;
        }
      } finally {
        lendoCiclo = false;
      }
    }
  } finally {
    lendoCiclo = false;
    await browser.close().catch(() => {});
  }
}

function normalizarHorario(horaBruta) {
  if (!horaBruta) return null;
  const partes = horaBruta.split(':');
  if (partes.length === 2) {
    return `${partes[0].padStart(2, '0')}:${partes[1].padStart(2, '0')}:00`;
  }
  if (partes.length === 3) {
    return `${partes[0].padStart(2, '0')}:${partes[1].padStart(2, '0')}:${partes[2].padStart(2, '0')}`;
  }
  return null;
}

function enviarVela(mult, horario, timestamp = Date.now()) {
  const payload = {
    mult: Number(mult),
    time: horario,
    timestamp
  };

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    console.log(`[Bot] Nova vela enviada: ${payload.mult.toFixed(2)}x às ${payload.time}`);
  } else {
    filaOffline.push(payload);
    if (filaOffline.length > 50) {
      filaOffline.shift();
    }
    console.log(`[Bot] WebSocket em reconexão — vela enfileirada (${filaOffline.length}): ${payload.mult.toFixed(2)}x às ${payload.time}`);
  }
}