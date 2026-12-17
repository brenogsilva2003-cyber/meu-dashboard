const express = require('express');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { WebSocketServer } = require('ws');
const { analisarHistorico } = require('./analyzer');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const CAMINHO_PERSISTENCIA = path.join(__dirname, 'historico_velas.json');
const LIMITE_HISTORICO = 2000;

const FAIXAS_PADRAO = {
  f10_50: null,
  f50_100: null,
  f100_999: null,
  f1000: null
};

// Evita cache em rotas dinâmicas e estáticas durante desenvolvimento/tempo real
app.use((req, res, next) => {
  if (req.url.endsWith('.js') || req.url.endsWith('.html') || req.url === '/') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  }
  next();
});

app.use(express.static('.'));

function atualizarFaixasAltas(faixasAtuais, item) {
  const proximas = { ...FAIXAS_PADRAO, ...(faixasAtuais || {}) };
  if (!item || typeof item.mult !== 'number' || Number.isNaN(item.mult)) {
    return proximas;
  }

  const registro = {
    mult: item.mult,
    time: item.time || '',
    timestamp: item.timestamp || Date.now(),
    seq: typeof item.seq === 'number' ? item.seq : null
  };

  if (item.mult >= 1000) {
    proximas.f1000 = registro;
  } else if (item.mult >= 100) {
    proximas.f100_999 = registro;
  } else if (item.mult >= 50) {
    proximas.f50_100 = registro;
  } else if (item.mult >= 10) {
    proximas.f10_50 = registro;
  }

  return proximas;
}

function carregarPersistencia() {
  try {
    if (fs.existsSync(CAMINHO_PERSISTENCIA)) {
      const bruto = fs.readFileSync(CAMINHO_PERSISTENCIA, 'utf8');
      const parsed = JSON.parse(bruto);
      const historico = Array.isArray(parsed.historico) ? parsed.historico.slice(0, LIMITE_HISTORICO) : [];
      const seq = typeof parsed.sequenciaRodada === 'number' ? parsed.sequenciaRodada : historico.length;

      let faixas = { ...FAIXAS_PADRAO, ...(parsed.ultimasFaixasAltas || {}) };
      for (let i = historico.length - 1; i >= 0; i--) {
        faixas = atualizarFaixasAltas(faixas, historico[i]);
      }

      return { historico, sequenciaRodada: seq, ultimasFaixasAltas: faixas };
    }
  } catch (e) {
    console.warn('[Servidor] Não foi possível carregar persistência anterior:', e.message);
  }

  return {
    historico: [],
    sequenciaRodada: 0,
    ultimasFaixasAltas: { ...FAIXAS_PADRAO }
  };
}

let ultimoSalvarDiscoMs = 0;
function salvarPersistencia(forcar = false) {
  const agora = Date.now();
  if (!forcar && agora - ultimoSalvarDiscoMs < 2000) return;
  ultimoSalvarDiscoMs = agora;
  try {
    fs.writeFileSync(
      CAMINHO_PERSISTENCIA,
      JSON.stringify({
        historico: historicoServidor.slice(0, LIMITE_HISTORICO),
        sequenciaRodada,
        ultimasFaixasAltas
      }),
      'utf8'
    );
  } catch (e) {
    console.warn('[Servidor] Erro ao salvar persistência:', e.message);
  }
}

const estadoInicial = carregarPersistencia();
let historicoServidor = estadoInicial.historico;
let sequenciaRodada = estadoInicial.sequenciaRodada;
let ultimasFaixasAltas = estadoInicial.ultimasFaixasAltas;

function broadcastJSON(payload) {
  const raw = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(raw);
    }
  });
}

app.get('/limpar', (req, res) => {
  historicoServidor = [];
  sequenciaRodada = 0;
  ultimasFaixasAltas = { ...FAIXAS_PADRAO };
  salvarPersistencia(true);
  console.log('[Servidor] Histórico limpo manualmente via rota /limpar.');

  broadcastJSON({
    tipo: 'HISTORICO_INICIAL',
    dados: [],
    sequenciaRodada,
    ultimasFaixasAltas,
    analise: analisarHistorico([])
  });

  res.send('Histórico limpo com sucesso! Pode voltar para o dashboard.');
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  console.log('[Servidor] Cliente conectado.');

  const analiseAtual = historicoServidor.length >= 25
    ? analisarHistorico(historicoServidor)
    : null;

  ws.send(JSON.stringify({
    tipo: 'HISTORICO_INICIAL',
    dados: historicoServidor,
    sequenciaRodada,
    ultimasFaixasAltas,
    analise: analiseAtual
  }));

  ws.on('message', (message) => {
    try {
      const texto = message.toString();
      const data = JSON.parse(texto);

      if (data.tipo === 'PING' || data.tipo === 'HISTORICO_INICIAL') return;

      const multNum = Number(data.mult);
      if (Number.isNaN(multNum) || multNum <= 0) return;

      sequenciaRodada += 1;
      const agora = Date.now();
      const horaFormatada = data.time || new Date(agora).toTimeString().split(' ')[0];

      const pacote = {
        ...data,
        id: data.id || `r-${sequenciaRodada}-${agora}`,
        seq: sequenciaRodada,
        mult: multNum,
        time: horaFormatada,
        timestamp: data.timestamp || agora
      };

      ultimasFaixasAltas = atualizarFaixasAltas(ultimasFaixasAltas, pacote);

      historicoServidor.unshift(pacote);
      if (historicoServidor.length > LIMITE_HISTORICO) {
        historicoServidor.pop();
      }

      salvarPersistencia();

      const analise = analisarHistorico(historicoServidor);

      console.log(`[Servidor] #${sequenciaRodada} Transmitindo rodada ${pacote.mult.toFixed(2)}x (${pacote.time}) | Ação: ${analise.acao}`);

      broadcastJSON({
        tipo: 'NOVA_RODADA',
        dados: pacote,
        sequenciaRodada,
        ultimasFaixasAltas,
        analise: analise
      });

      const gerouSinal = analise && (
        analise.acao === 'ENTRADA' ||
        analise.status === 'ENTRADA' ||
        (typeof analise.sinal === 'string' && analise.sinal.toUpperCase().includes('OPORTUNIDADE')) ||
        (typeof analise.mensagem === 'string' && analise.mensagem.toUpperCase().includes('OPORTUNIDADE'))
      );

      if (gerouSinal) {
        console.log('[Servidor] Oportunidade Tática detectada! Enviando comando DISPARAR_ENTRADA...');
        broadcastJSON({
          comando: 'DISPARAR_ENTRADA',
          alvo: analise.alvo,
          confianca: analise.confianca
        });
      }
    } catch (e) {
      console.error('Erro ao processar/retransmitir pacote:', e);
    }
  });
});

// Heartbeat a cada 15s para manter conexões WebSocket vivas e saudáveis
const intervaloHeartbeat = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  });
}, 15000);

wss.on('close', () => {
  clearInterval(intervaloHeartbeat);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
