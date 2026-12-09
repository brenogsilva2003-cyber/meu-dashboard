// bot.js - Monitoramento de fonte única via Puppeteer + WebSocket
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const WebSocket = require('ws');
const path = require('path');

// ====================== CONFIGURAÇÃO (PREENCHA COM SEUS DADOS) ======================
const URL_ALVO = process.env.MONITOR_URL || 'https://pingol.io/game?gameId=6819432&isDemo=false&gameType=SLOT'  ;
const RENDER_WS_URL = process.env.DASHBOARD_WS_URL || 'https://meu-dashboard-0lly.onrender.com';

const CREDENCIAIS = {
  email: process.env.MONITOR_EMAIL || 'gsilva.breno12@gmail.com',
  senha: process.env.MONITOR_SENHA || 'Breno2003.'
};

// Seletores opcionais (ajuste se precisar restringir a área do valor final)
const SELETORES_HTML = {
  inputEmail: 'input[type="email"], input[name*="email" i], input[name*="user" i], input[name*="login" i]',
  inputSenha: 'input[type="password"]',
  containerItens: 'div, span, button, li, a'
};

// Parâmetros de leitura e resiliência
const INTERVALO_POLLING_MS = 500;
const LIMIAR_ESTABILIDADE = 2;
const JANELA_ANTI_DUPLICATA_MS = 10000;
const INTERVALO_RELOAD_MS = 60 * 60 * 1000; // Recicla a página a cada 60 min
const TEMPO_MAX_SEM_DADO_MS = 90000;      // Recarrega se ficar 90s sem novos valores finais
const COOLDOWN_LOGIN_MS = 20000;

let ws = null;
let pingInterval = null;
let reconectarTimer = null;
const filaOffline = [];

let baselineCapturado = false;
const chavesEnviadasSet = new Set();
const chavesEnviadasOrdem = [];

let chaveCandidata = null;
let contadorEstabilidade = 0;

let ultimoValorEnviado = null;
let ultimoTimestampEnvio = 0;
let tempoUltimaAtividadeHumana = Date.now();
let tempoUltimaLeituraValida = Date.now();
let ultimoTentativaLoginMs = 0;
let lendoCiclo = false;
let executandoLogin = false;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function registrarChaveEnviada(chave) {
  if (chavesEnviadasSet.has(chave)) return;
  chavesEnviadasSet.add(chave);
  chavesEnviadasOrdem.push(chave);
  if (chavesEnviadasOrdem.length > 300) {
    const antiga = chavesEnviadasOrdem.shift();
    chavesEnviadasSet.delete(antiga);
  }
}

function parseValorFinal(textoBruto) {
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

// ====================== WEBSOCKET + FILA OFFLINE ======================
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

function enviarValorFinal(mult, horario, timestamp = Date.now()) {
  const payload = {
    mult: Number(mult),
    time: horario,
    timestamp
  };

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    console.log(`[Bot] Valor final enviado: ${payload.mult.toFixed(2)}x às ${payload.time}`);
  } else {
    filaOffline.push(payload);
    if (filaOffline.length > 50) {
      filaOffline.shift();
    }
    console.log(`[Bot] WebSocket em reconexão — valor enfileirado (${filaOffline.length}): ${payload.mult.toFixed(2)}x às ${payload.time}`);
  }
}

// ====================== AUTOMAÇÃO DO NAVEGADOR ======================
async function configurarPagina(page) {
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(60000);

  // Monitora erros de rede na própria página para diagnóstico claro
  page.on('requestfailed', (req) => {
    const falha = req.failure()?.errorText || '';
    if (!falha.includes('ERR_ABORTED')) {
      console.warn(`[Rede] Falha ao carregar ${req.url().slice(0, 90)} (${falha})`);
    }
  });
}

async function navegarComSeguranca(page, url) {
  try {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
  } catch (_) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  }
}

async function tentarAutoLoginSeNecessario(page) {
  if (!CREDENCIAIS.email || !CREDENCIAIS.senha || executandoLogin) return false;

  const agora = Date.now();
  if (agora - ultimoTentativaLoginMs < COOLDOWN_LOGIN_MS) {
    return false;
  }

  executandoLogin = true;
  try {
    let estadoAuth = null;
    try {
      estadoAuth = await page.evaluate((seletores) => {
        const urlAtual = (window.location.href || '').toLowerCase();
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
    } catch (errEval) {
      if (errEval.message && errEval.message.includes('Execution context was destroyed')) {
        await sleep(1500);
        return true;
      }
      throw errEval;
    }

    if (!estadoAuth || !estadoAuth.precisaLogin) {
      return false;
    }

    ultimoTentativaLoginMs = agora;
    console.log('[Bot] Tela de login detectada. Executando auto-login...');

    if (!estadoAuth.temSenha) {
      await page.evaluate(() => {
        const alvos = Array.from(document.querySelectorAll('a, button'));
        const gatilho = alvos.find((el) => {
          const t = (el.innerText || '').trim().toLowerCase();
          return t === 'entrar' || t === 'login' || t === 'fazer login' || t === 'acessar';
        });
        if (gatilho) gatilho.click();
      }).catch(() => {});
      await sleep(1500);
    }

    const campoEmail = await page.$(SELETORES_HTML.inputEmail).catch(() => null);
    const campoSenha = await page.$(SELETORES_HTML.inputSenha).catch(() => null);

    if (campoEmail) {
      await campoEmail.click({ clickCount: 3 }).catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await campoEmail.type(CREDENCIAIS.email, { delay: 45 }).catch(() => {});
    }

    if (campoSenha) {
      await campoSenha.click({ clickCount: 3 }).catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await campoSenha.type(CREDENCIAIS.senha, { delay: 45 }).catch(() => {});
    }

    const navegacaoPromessa = page
      .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 12000 })
      .catch(() => null);

    const clicouBotao = await page.evaluate(() => {
      const botoesSubmit = Array.from(document.querySelectorAll('button[type="submit"], button, input[type="submit"]'));
      const btnEntrar = botoesSubmit.find((el) => {
        const txt = ((el.innerText || el.value || '') + '').trim().toLowerCase();
        return txt.includes('entrar') || txt.includes('login') || txt.includes('acessar');
      });
      if (btnEntrar) {
        btnEntrar.click();
        return true;
      }
      return false;
    }).catch(() => false);

    if (!clicouBotao && campoSenha) {
      await page.keyboard.press('Enter').catch(() => {});
    }

    await navegacaoPromessa;
    await sleep(4000);

    // Verifica se apareceu erro de rede na tela após login
    const temErroRede = await page.evaluate(() => {
      const txt = (document.body?.innerText || '').toLowerCase();
      return txt.includes('network erro') || txt.includes('network error') || txt.includes('erro de rede');
    }).catch(() => false);

    if (temErroRede) {
      console.warn('[Bot] Página exibiu erro de rede após login. Aguardando estabilização antes de prosseguir...');
      await sleep(5000);
    }

    const urlAtualAposLogin = page.url();
    if (URL_ALVO && urlAtualAposLogin && !urlAtualAposLogin.startsWith(URL_ALVO.split('?')[0])) {
      await navegarComSeguranca(page, URL_ALVO);
      await sleep(2500);
    }

    tempoUltimaLeituraValida = Date.now();
    console.log('[Bot] Auto-login finalizado. Retomando leitura...');
    return true;
  } catch (errLogin) {
    if (errLogin.message && errLogin.message.includes('Execution context was destroyed')) {
      console.log('[Bot] Contexto trocou durante navegação de login; aguardando estabilização...');
      await sleep(1500);
      return true;
    }
    console.warn('[Bot] Falha pontual no auto-login:', errLogin.message);
    return false;
  } finally {
    executandoLogin = false;
  }
}

// Extrai os valores finais mais recentes (foco no valor encerrado)
async function extrairValoresFinaisTopo(frames) {
  for (const frame of frames) {
    try {
      const itens = await frame.evaluate((seletorContainer) => {
        const regexValor = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x\b/i;
        const regexHora = /\b([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/;
        const todosValoresGlobal = /\b\d{1,6}(?:[.,]\d{3})*(?:[.,]\d{1,2})?x\b/gi;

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
            rect.width < 24 ||
            rect.height < 18 ||
            rect.width > 340 ||
            rect.height > 240 ||
            rect.top < 60 ||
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

async function rodarMonitoramento() {
  if (!URL_ALVO) {
    console.warn('[Bot] URL_ALVO não preenchida. Defina a URL no topo do bot.js antes de rodar.');
    await sleep(10000);
    return;
  }

  const caminhoSessao = path.join(__dirname, 'sessao_monitor_unico');

  baselineCapturado = false;
  chavesEnviadasSet.clear();
  chavesEnviadasOrdem.length = 0;
  chaveCandidata = null;
  contadorEstabilidade = 0;
  lendoCiclo = false;
  executandoLogin = false;
  tempoUltimaLeituraValida = Date.now();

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

  console.log(`[Bot] Acessando ${URL_ALVO}...`);
  await navegarComSeguranca(page, URL_ALVO);

  await sleep(2500);
  await tentarAutoLoginSeNecessario(page);

  console.log('[Bot] Monitoramento ativo (instância única — captura de valor final).');
  let ultimoReloadMs = Date.now();

  try {
    while (true) {
      await sleep(INTERVALO_POLLING_MS);

      if (lendoCiclo || executandoLogin) continue;
      lendoCiclo = true;

      try {
        if (!page || page.isClosed()) {
          throw new Error('A página do navegador foi fechada.');
        }

        const fezLogin = await tentarAutoLoginSeNecessario(page);
        if (fezLogin) continue;

        const agora = Date.now();
        const tempoSemDado = agora - tempoUltimaLeituraValida;
        const tempoDesdeReload = agora - ultimoReloadMs;

        if (tempoDesdeReload >= INTERVALO_RELOAD_MS || tempoSemDado >= TEMPO_MAX_SEM_DADO_MS) {
          const motivo = tempoSemDado >= TEMPO_MAX_SEM_DADO_MS
            ? '90s sem novos valores finais (possível desconexão ou travamento)'
            : 'reciclagem periódica de 60min';
          console.log(`[Bot] Recarregando página (${motivo})...`);
          await navegarComSeguranca(page, URL_ALVO);
          ultimoReloadMs = Date.now();
          tempoUltimaLeituraValida = Date.now();
          chaveCandidata = null;
          contadorEstabilidade = 0;
          await sleep(2000);
          await tentarAutoLoginSeNecessario(page);
          continue;
        }

        if (agora - tempoUltimaAtividadeHumana > 120000) {
          page.mouse.move(Math.random() * 300 + 150, Math.random() * 250 + 150).catch(() => {});
          tempoUltimaAtividadeHumana = agora;
        }

        const itensTopo = await extrairValoresFinaisTopo(page.frames());
        if (!itensTopo.length) continue;

        const valoresValidos = [];
        for (const item of itensTopo) {
          const valor = parseValorFinal(item.valorTexto);
          if (isNaN(valor) || valor < 1.0 || valor >= 1000000.0) continue;
          const multFormatado = Number(valor.toFixed(2));
          const horarioExtraido = normalizarHorario(item.horaTexto) || formatarHorarioAtual();
          const chave = `${multFormatado.toFixed(2)}|${horarioExtraido}`;
          valoresValidos.push({
            mult: multFormatado,
            time: horarioExtraido,
            chave
          });
        }

        if (!valoresValidos.length) continue;

        const topoAtual = valoresValidos[0];

        if (!baselineCapturado) {
          if (topoAtual.chave === chaveCandidata) {
            contadorEstabilidade++;
          } else {
            chaveCandidata = topoAtual.chave;
            contadorEstabilidade = 1;
          }

          if (contadorEstabilidade >= LIMIAR_ESTABILIDADE) {
            baselineCapturado = true;
            tempoUltimaLeituraValida = Date.now();
            for (const v of valoresValidos) {
              registrarChaveEnviada(v.chave);
            }
            chaveCandidata = null;
            contadorEstabilidade = 0;
            console.log(`[Bot] Baseline inicial capturado (${topoAtual.mult.toFixed(2)}x às ${topoAtual.time}). Aguardando próximo valor final...`);
          }
          continue;
        }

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

          const pendentesParaEnviar = [];
          for (const v of valoresValidos) {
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
              item.mult === ultimoValorEnviado &&
              tsBase - ultimoTimestampEnvio < JANELA_ANTI_DUPLICATA_MS;

            registrarChaveEnviada(item.chave);
            tempoUltimaLeituraValida = Date.now();

            if (!duplicataCurta) {
              ultimoValorEnviado = item.mult;
              ultimoTimestampEnvio = tsBase + idx;
              enviarValorFinal(item.mult, item.time, tsBase + idx);
            } else {
              console.log(`[Bot] Leitura redundante ignorada: ${item.mult.toFixed(2)}x (${item.time})`);
            }
          }
        }
      } catch (erroCiclo) {
        if (erroCiclo.message && erroCiclo.message.includes('Execution context was destroyed')) {
          await sleep(1000);
          continue;
        }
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
    executandoLogin = false;
    await browser.close().catch(() => {});
  }
}

async function iniciarBotResiliente() {
  while (true) {
    try {
      await rodarMonitoramento();
    } catch (erroGrave) {
      console.error('[Bot] Erro crítico no ciclo do navegador:', erroGrave.message);
      await sleep(4000);
    }
  }
}

conectarWebSocket();
iniciarBotResiliente();