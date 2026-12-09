// monitor_duplo.js - Monitoramento paralelo resiliente via Puppeteer + WebSocket
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const WebSocket = require('ws');
const path = require('path');

// ====================== CONFIGURAÇÃO (PREENCHA COM SEUS DADOS) ======================
const RENDER_WS_URL = process.env.DASHBOARD_WS_URL || 'wss://seu-servidor.onrender.com';

const CREDENCIAIS = {
  email: process.env.MONITOR_EMAIL || 'gsilva.breno12@gmail.com',
  senha: process.env.MONITOR_SENHA || 'Breno2003.'
};

// Configure aqui as duas URLs / instâncias que deseja monitorar em paralelo
const FONTES_MONITORAMENTO = [
  {
    id: 'fonte_1',
    nome: 'Monitor 1',
    url: process.env.URL_FONTE_1 || 'https://pingol.io/game?gameId=6819432&isDemo=false&gameType=SLOT',
    pastaSessao: path.join(__dirname, 'sessao_monitor_1')
  },
  {
    id: 'fonte_2',
    nome: 'Monitor 2',
    url: process.env.URL_FONTE_2 || 'https://pingol.io/game?gameId=6819212&isDemo=false&gameType=SLOT',
    pastaSessao: path.join(__dirname, 'sessao_monitor_2')
  }
];

// Seletores opcionais (ajuste conforme o HTML da página alvo)
const SELETORES_HTML = {
  inputEmail: 'input[type="email"], input[name*="email" i], input[name*="user" i], input[name*="login" i]',
  inputSenha: 'input[type="password"]',
  // Ex.: '.card-valor, .historico-item' ou deixe genérico para varredura por padrão numérico
  containerItens: 'div, span, button, li, a'
};

// Parâmetros de resiliência e leitura
const INTERVALO_POLLING_MS = 500;
const LIMIAR_ESTABILIDADE = 2;
const JANELA_ANTI_DUPLICATA_MS = 10000;
const INTERVALO_RELOAD_MS = 60 * 60 * 1000; // Recicla a página a cada 60 min para liberar memória
const TEMPO_MAX_SEM_DADO_MS = 90000;      // Recarrega se ficar 90s sem detectar novos registros
const COOLDOWN_LOGIN_MS = 20000;

// ====================== WEBSOCKET COMPARTILHADO COM FILA OFFLINE ======================
let ws = null;
let pingInterval = null;
let reconectarTimer = null;
const filaOffline = [];

function conectarWebSocket() {
  if (reconectarTimer) {
    clearTimeout(reconectarTimer);
    reconectarTimer = null;
  }

  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  console.log('[WS] Conectando ao servidor WebSocket...');
  ws = new WebSocket(RENDER_WS_URL);

  ws.on('open', () => {
    console.log('[WS] Conectado com sucesso.');

    while (filaOffline.length > 0 && ws.readyState === WebSocket.OPEN) {
      const pendente = filaOffline.shift();
      ws.send(JSON.stringify(pendente));
      console.log(`[WS][${pendente.origem}] Fila offline enviada: ${pendente.mult.toFixed(2)} às ${pendente.time}`);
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
    console.error('[WS] Erro na conexão:', err.message);
  });

  ws.on('close', (code) => {
    console.warn(`[WS] Desconectado (código ${code}). Reconectando em 3s...`);
    clearInterval(pingInterval);
    reconectarTimer = setTimeout(conectarWebSocket, 3000);
  });
}

function enviarRegistro(origem, mult, horario, timestamp = Date.now()) {
  const payload = {
    origem,
    mult: Number(mult),
    time: horario,
    timestamp
  };

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    console.log(`[${origem}] Novo registro enviado: ${payload.mult.toFixed(2)} às ${payload.time}`);
  } else {
    filaOffline.push(payload);
    if (filaOffline.length > 100) {
      filaOffline.shift();
    }
    console.log(`[${origem}] WS offline — registro enfileirado (${filaOffline.length}): ${payload.mult.toFixed(2)} às ${payload.time}`);
  }
}

// ====================== UTILITÁRIOS DE PARSE & TEMPO ======================
function formatarHorarioAtual() {
  return new Date().toTimeString().split(' ')[0];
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

function parseValorNumerico(textoBruto) {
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

// ====================== AUTOMAÇÃO DE NAVEGADOR POR INSTÂNCIA ======================
async function configurarPagina(page) {
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  );
  page.setDefaultTimeout(25000);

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

async function tentarAutoLoginSeNecessario(page, fonte, estado) {
  if (!CREDENCIAIS.email || !CREDENCIAIS.senha) return false;

  const agora = Date.now();
  if (agora - estado.ultimoTentativaLoginMs < COOLDOWN_LOGIN_MS) {
    return false;
  }

  try {
    const estadoAuth = await page.evaluate((seletores) => {
      const urlAtual = window.location.href.toLowerCase();
      const inputSenha = document.querySelector(seletores.inputSenha);
      const inputEmail = document.querySelector(seletores.inputEmail);
      const textoPagina = (document.body?.innerText || '').toLowerCase();

      const precisaLogin =
        Boolean(inputSenha) ||
        urlAtual.includes('login') ||
        urlAtual.includes('entrar') ||
        urlAtual.includes('auth') ||
        (textoPagina.includes('entrar') && textoPagina.includes('senha'));

      return {
        precisaLogin,
        temSenha: Boolean(inputSenha),
        temEmail: Boolean(inputEmail)
      };
    }, SELETORES_HTML);

    if (!estadoAuth.precisaLogin) {
      return false;
    }

    estado.ultimoTentativaLoginMs = agora;
    console.log(`[${fonte.nome}] Tela de autenticação detectada. Executando auto-login...`);

    if (!estadoAuth.temSenha) {
      await page.evaluate(() => {
        const alvos = Array.from(document.querySelectorAll('a, button'));
        const gatilho = alvos.find((el) => {
          const t = (el.innerText || '').trim().toLowerCase();
          return t === 'entrar' || t === 'login' || t === 'fazer login' || t === 'acessar';
        });
        if (gatilho) gatilho.click();
      });
      await new Promise((r) => setTimeout(r, 1500));
    }

    const campoEmail = await page.$(SELETORES_HTML.inputEmail);
    const campoSenha = await page.$(SELETORES_HTML.inputSenha);

    if (campoEmail) {
      await campoEmail.click({ clickCount: 3 }).catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await campoEmail.type(CREDENCIAIS.email, { delay: 35 }).catch(() => {});
    }

    if (campoSenha) {
      await campoSenha.click({ clickCount: 3 }).catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await campoSenha.type(CREDENCIAIS.senha, { delay: 35 }).catch(() => {});
      await page.keyboard.press('Enter').catch(() => {});
    }

    await page.evaluate(() => {
      const botoesSubmit = Array.from(document.querySelectorAll('button[type="submit"], button, input[type="submit"]'));
      const btnEntrar = botoesSubmit.find((el) => {
        const txt = ((el.innerText || el.value || '') + '').trim().toLowerCase();
        return txt.includes('entrar') || txt.includes('login') || txt.includes('acessar');
      });
      if (btnEntrar) btnEntrar.click();
    });

    await new Promise((r) => setTimeout(r, 3500));

    if (fonte.url && page.url() !== fonte.url) {
      await page.goto(fonte.url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 2500));
    }

    estado.tempoUltimaLeituraValida = Date.now();
    console.log(`[${fonte.nome}] Auto-login concluído. Retomando leitura...`);
    return true;
  } catch (errLogin) {
    console.warn(`[${fonte.nome}] Falha pontual no auto-login:`, errLogin.message);
    return false;
  }
}

async function extrairRegistrosTopo(frames) {
  for (const frame of frames) {
    try {
      const itens = await frame.evaluate((seletorContainer) => {
        const regexValor = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x?\b/i;
        const regexHora = /\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/;
        const todosValoresGlobal = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x?\b/gi;

        const candidatos = document.querySelectorAll(seletorContainer);
        const encontrados = [];

        for (let i = 0; i < candidatos.length; i++) {
          const el = candidatos[i];
          const texto = (el.innerText || '').trim();
          if (!texto || texto.length > 80 || !regexValor.test(texto)) continue;

          const matches = texto.match(todosValoresGlobal);
          if (!matches || matches.length !== 1) continue;

          const rect = el.getBoundingClientRect();
          if (
            rect.width < 28 ||
            rect.height < 22 ||
            rect.width > 340 ||
            rect.height > 240 ||
            rect.top < 80 ||
            rect.bottom < 0
          ) {
            continue;
          }

          const valorMatch = texto.match(regexValor);
          const horaMatch = texto.match(regexHora);

          encontrados.push({
            valorTexto: valorMatch ? valorMatch[0] : '',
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

        const unicos = [];
        for (let i = 0; i < encontrados.length; i++) {
          const cur = encontrados[i];
          const duplicadoVisual = unicos.some(
            (u) =>
              u.valorTexto === cur.valorTexto &&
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
      }, SELETORES_HTML.containerItens);

      if (Array.isArray(itens) && itens.length > 0) {
        return itens;
      }
    } catch (_) {}
  }

  return [];
}

// ====================== LOOP ISOLADO POR FONTE ======================
function criarEstadoMonitor() {
  const chavesSet = new Set();
  const chavesOrdem = [];

  return {
    baselineCapturado: false,
    chavesSet,
    registrarChave(chave) {
      if (chavesSet.has(chave)) return;
      chavesSet.add(chave);
      chavesOrdem.push(chave);
      if (chavesOrdem.length > 300) {
        const antiga = chavesOrdem.shift();
        chavesSet.delete(antiga);
      }
    },
    chaveCandidata: null,
    contadorEstabilidade: 0,
    ultimoValorEnviado: null,
    ultimoTimestampEnvio: 0,
    tempoUltimaAtividadeHumana: Date.now(),
    tempoUltimaLeituraValida: Date.now(),
    ultimoTentativaLoginMs: 0,
    lendoCiclo: false
  };
}

async function rodarCicloNavegador(fonte) {
  const estado = criarEstadoMonitor();

  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
    userDataDir: fonte.pastaSessao,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-blink-features=AutomationControlled',
      '--window-size=1280,800'
    ]
  });

  const page = await browser.newPage();
  await configurarPagina(page);

  console.log(`[${fonte.nome}] Acessando ${fonte.url}...`);
  await page.goto(fonte.url, { waitUntil: 'domcontentloaded', timeout: 60000 });

  await new Promise((r) => setTimeout(r, 2500));
  await tentarAutoLoginSeNecessario(page, fonte, estado);

  console.log(`[${fonte.nome}] Monitoramento ativo (modo somente leitura / sem interação de transação).`);
  let ultimoReloadMs = Date.now();

  try {
    while (true) {
      await new Promise((r) => setTimeout(r, INTERVALO_POLLING_MS));

      if (estado.lendoCiclo) continue;
      estado.lendoCiclo = true;

      try {
        if (!page || page.isClosed()) {
          throw new Error('Página fechada.');
        }

        const fezLogin = await tentarAutoLoginSeNecessario(page, fonte, estado);
        if (fezLogin) continue;

        const agora = Date.now();
        const tempoSemDado = agora - estado.tempoUltimaLeituraValida;
        const tempoDesdeReload = agora - ultimoReloadMs;

        if (tempoDesdeReload >= INTERVALO_RELOAD_MS || tempoSemDado >= TEMPO_MAX_SEM_DADO_MS) {
          const motivo = tempoSemDado >= TEMPO_MAX_SEM_DADO_MS
            ? '90s sem novos registros (possível travamento ou sessão expirada)'
            : 'reciclagem periódica de 60min';
          console.log(`[${fonte.nome}] Recarregando página (${motivo})...`);
          await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
          ultimoReloadMs = Date.now();
          estado.tempoUltimaLeituraValida = Date.now();
          estado.chaveCandidata = null;
          estado.contadorEstabilidade = 0;
          await new Promise((r) => setTimeout(r, 2000));
          await tentarAutoLoginSeNecessario(page, fonte, estado);
          continue;
        }

        // Mantém a aba ativa com movimento leve de cursor
        if (agora - estado.tempoUltimaAtividadeHumana > 60000) {
          page.mouse.move(Math.random() * 300 + 150, Math.random() * 250 + 150).catch(() => {});
          estado.tempoUltimaAtividadeHumana = agora;
        }

        const itensTopo = await extrairRegistrosTopo(page.frames());
        if (!itensTopo.length) continue;

        const registrosValidos = [];
        for (const item of itensTopo) {
          const valor = parseValorNumerico(item.valorTexto);
          if (isNaN(valor) || valor < 1.0 || valor >= 1000000.0) continue;
          const valorFormatado = Number(valor.toFixed(2));
          const horarioExtraido = normalizarHorario(item.horaTexto) || formatarHorarioAtual();
          const chave = `${fonte.id}|${valorFormatado.toFixed(2)}|${horarioExtraido}`;
          registrosValidos.push({
            mult: valorFormatado,
            time: horarioExtraido,
            chave
          });
        }

        if (!registrosValidos.length) continue;

        const topoAtual = registrosValidos[0];

        if (!estado.baselineCapturado) {
          if (topoAtual.chave === estado.chaveCandidata) {
            estado.contadorEstabilidade++;
          } else {
            estado.chaveCandidata = topoAtual.chave;
            estado.contadorEstabilidade = 1;
          }

          if (estado.contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
            estado.baselineCapturado = true;
            estado.tempoUltimaLeituraValida = Date.now();
            for (const r of registrosValidos) {
              estado.registrarChave(r.chave);
            }
            estado.chaveCandidata = null;
            estado.contadorEstabilidade = 0;
            console.log(`[${fonte.nome}] Baseline inicial capturado (${topoAtual.mult.toFixed(2)} às ${topoAtual.time}). Aguardando atualizações...`);
          }
          continue;
        }

        if (estado.chavesSet.has(topoAtual.chave)) {
          estado.chaveCandidata = null;
          estado.contadorEstabilidade = 0;
          continue;
        }

        if (topoAtual.chave === estado.chaveCandidata) {
          estado.contadorEstabilidade++;
        } else {
          estado.chaveCandidata = topoAtual.chave;
          estado.contadorEstabilidade = 1;
        }

        if (estado.contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
          estado.chaveCandidata = null;
          estado.contadorEstabilidade = 0;

          const pendentesParaEnviar = [];
          for (const r of registrosValidos) {
            if (!estado.chavesSet.has(r.chave)) {
              pendentesParaEnviar.push(r);
            } else {
              break;
            }
          }

          pendentesParaEnviar.reverse();

          const tsBase = Date.now();
          for (let idx = 0; idx < pendentesParaEnviar.length; idx++) {
            const item = pendentesParaEnviar[idx];
            const duplicataCurta =
              item.mult === estado.ultimoValorEnviado &&
              tsBase - estado.ultimoTimestampEnvio < JANELA_ANTI_DUPLICATA_MS;

            estado.registrarChave(item.chave);
            estado.tempoUltimaLeituraValida = Date.now();

            if (!duplicataCurta) {
              estado.ultimoValorEnviado = item.mult;
              estado.ultimoTimestampEnvio = tsBase + idx;
              enviarRegistro(fonte.id, item.mult, item.time, tsBase + idx);
            } else {
              console.log(`[${fonte.nome}] Leitura redundante ignorada: ${item.mult.toFixed(2)} (${item.time})`);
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
        estado.lendoCiclo = false;
      }
    }
  } finally {
    estado.lendoCiclo = false;
    await browser.close().catch(() => {});
  }
}

async function iniciarMonitorResiliente(fonte) {
  if (!fonte.url) {
    console.warn(`[${fonte.nome}] URL não configurada. Ignorando esta instância.`);
    return;
  }

  while (true) {
    try {
      await rodarCicloNavegador(fonte);
    } catch (erroGrave) {
      console.error(`[${fonte.nome}] Erro crítico no ciclo do navegador:`, erroGrave.message);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

// ====================== INICIALIZAÇÃO ======================
conectarWebSocket();
for (const fonte of FONTES_MONITORAMENTO) {
  iniciarMonitorResiliente(fonte);
}