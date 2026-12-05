// bot.js - Monitoramento de https://mapadasvelas.com/history via Puppeteer + WebSocket
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const WebSocket = require('ws');
const path = require('path');

const URL_HISTORICO = 'https://mapadasvelas.com/history';
const RENDER_WS_URL = 'wss://meu-dashboard-0lly.onrender.com';

const INTERVALO_POLLING_MS = 450;
const LIMIAR_ESTABILIDADE = 2;
const JANELA_ANTI_DUPLICATA_MS = 10000;
const INTERVALO_RELOAD_MS = 45 * 60 * 1000; // Recicla a aba a cada 45 min para evitar lentidão em longas sessões

let ws;
let pingInterval;
let reconectarTimer = null;
let filaOffline = [];

let primeiraLeituraIgnorada = false;
let ultimaChaveEnviada = null;
let chaveCandidata = null;
let contadorEstabilidade = 0;

let ultimaVelaEnviada = null;
let ultimoTimestampEnvio = 0;
let tempoUltimaAtividadeHumana = Date.now();
let lendoCiclo = false;

function formatarHorarioAtual() {
  return new Date().toTimeString().split(' ')[0];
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
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

async function configurarPagina(page) {
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  );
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

async function rodarMonitoramento() {
  const caminhoSessao = path.join(__dirname, 'sessao_mapa_velas');

  primeiraLeituraIgnorada = false;
  ultimaChaveEnviada = null;
  chaveCandidata = null;
  contadorEstabilidade = 0;
  lendoCiclo = false;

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

  let page = await browser.newPage();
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

        // Reciclagem periódica da página para evitar degradação de memória em sessões longas
        if (Date.now() - ultimoReloadMs >= INTERVALO_RELOAD_MS) {
          console.log('[Bot] Reciclando aba do histórico para manter desempenho estável...');
          await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
          ultimoReloadMs = Date.now();
          primeiraLeituraIgnorada = false;
          chaveCandidata = null;
          contadorEstabilidade = 0;
          await new Promise((r) => setTimeout(r, 2500));
        }

        if (Date.now() - tempoUltimaAtividadeHumana > 180000) {
          page.mouse.move(Math.random() * 300 + 150, Math.random() * 250 + 150).catch(() => {});
          tempoUltimaAtividadeHumana = Date.now();
        }

        const frames = page.frames();
        let velaTopo = null;

        for (const frame of frames) {
          try {
            velaTopo = await frame.evaluate(() => {
              const regexMult = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x\b/i;
              const regexHora = /\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/;
              const todosMultGlobal = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x\b/gi;

              const candidatos = document.querySelectorAll('div, span, button, li, a');
              let melhor = null;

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
                const top = Math.round(rect.top);
                const left = Math.round(rect.left);
                const area = Math.round(rect.width * rect.height);

                const item = {
                  multTexto: multMatch ? multMatch[0] : '',
                  horaTexto: horaMatch ? horaMatch[0] : null,
                  top,
                  left,
                  area
                };

                if (!melhor) {
                  melhor = item;
                } else {
                  const diffY = item.top - melhor.top;
                  if (diffY < -20) {
                    melhor = item;
                  } else if (Math.abs(diffY) <= 20) {
                    const diffX = item.left - melhor.left;
                    if (diffX < -15) {
                      melhor = item;
                    } else if (Math.abs(diffX) <= 15 && item.area < melhor.area) {
                      melhor = item;
                    }
                  }
                }
              }

              return melhor;
            });

            if (velaTopo && velaTopo.multTexto) {
              break;
            }
          } catch (_) {}
        }

        if (!velaTopo || !velaTopo.multTexto) {
          continue;
        }

        const valor = parseMultiplicador(velaTopo.multTexto);
        if (isNaN(valor) || valor < 1.0 || valor >= 1000000.0) {
          continue;
        }

        const multFormatado = Number(valor.toFixed(2));
        const horarioExtraido = normalizarHorario(velaTopo.horaTexto) || formatarHorarioAtual();
        const chaveAtual = `${multFormatado.toFixed(2)}|${horarioExtraido}`;

        if (!primeiraLeituraIgnorada) {
          if (chaveAtual === chaveCandidata) {
            contadorEstabilidade++;
          } else {
            chaveCandidata = chaveAtual;
            contadorEstabilidade = 1;
          }

          if (contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
            primeiraLeituraIgnorada = true;
            ultimaChaveEnviada = chaveAtual;
            chaveCandidata = null;
            contadorEstabilidade = 0;
            console.log(`[Bot] Baseline inicial ignorado (${multFormatado.toFixed(2)}x às ${horarioExtraido}). Aguardando nova vela...`);
          }
          continue;
        }

        if (chaveAtual === ultimaChaveEnviada) {
          chaveCandidata = null;
          contadorEstabilidade = 0;
          continue;
        }

        if (chaveAtual === chaveCandidata) {
          contadorEstabilidade++;
        } else {
          chaveCandidata = chaveAtual;
          contadorEstabilidade = 1;
        }

        if (contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
          const agora = Date.now();
          const mesmaChave = chaveAtual === ultimaChaveEnviada;
          const duplicataCurta =
            multFormatado === ultimaVelaEnviada &&
            agora - ultimoTimestampEnvio < JANELA_ANTI_DUPLICATA_MS;

          ultimaChaveEnviada = chaveAtual;
          chaveCandidata = null;
          contadorEstabilidade = 0;

          if (!mesmaChave && !duplicataCurta) {
            ultimaVelaEnviada = multFormatado;
            ultimoTimestampEnvio = agora;
            enviarVela(multFormatado, horarioExtraido, agora);
          } else {
            console.log(`[Bot] Leitura redundante ignorada: ${multFormatado.toFixed(2)}x (${horarioExtraido})`);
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