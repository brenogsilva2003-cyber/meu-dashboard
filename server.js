const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const { analisarHistorico } = require('./analyzer');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Evita cache em rotas dinâmicas e estáticas durante desenvolvimento/tempo real
app.use((req, res, next) => {
  if (req.url.endsWith('.js') || req.url.endsWith('.html') || req.url === '/') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  }
  next();
});

app.use(express.static('.'));

// Estado isolado por origem (fonte_1, fonte_2, etc.)
let historicosPorOrigem = {
  fonte_1: [],
  fonte_2: []
};

let sequenciaPorOrigem = {
  fonte_1: 0,
  fonte_2: 0
};

function garantirOrigem(origemRaw) {
  const origem = typeof origemRaw === 'string' && origemRaw.trim()
    ? origemRaw.trim()
    : 'fonte_1';

  if (!historicosPorOrigem[origem]) {
    historicosPorOrigem[origem] = [];
  }
  if (typeof sequenciaPorOrigem[origem] !== 'number') {
    sequenciaPorOrigem[origem] = 0;
  }
  return origem;
}

function broadcastJSON(payload) {
  const raw = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(raw);
    }
  });
}

// Rota /limpar aceita ?origem=fonte_1 ou ?origem=fonte_2; sem parâmetro, limpa todas
app.get('/limpar', (req, res) => {
  const origemAlvo = req.query.origem ? String(req.query.origem).trim() : null;

  if (origemAlvo && historicosPorOrigem[origemAlvo]) {
    historicosPorOrigem[origemAlvo] = [];
    sequenciaPorOrigem[origemAlvo] = 0;
    console.log(`[Servidor] Histórico de ${origemAlvo} limpo manualmente via rota /limpar.`);
  } else {
    Object.keys(historicosPorOrigem).forEach((chave) => {
      historicosPorOrigem[chave] = [];
      sequenciaPorOrigem[chave] = 0;
    });
    console.log('[Servidor] Todos os históricos foram limpos manualmente via rota /limpar.');
  }

  broadcastJSON({
    tipo: 'HISTORICO_INICIAL',
    origem: origemAlvo || 'todas',
    dados: historicosPorOrigem.fonte_1,
    analise: analisarHistorico(historicosPorOrigem.fonte_1),
    porOrigem: {
      fonte_1: {
        dados: historicosPorOrigem.fonte_1,
        analise: analisarHistorico(historicosPorOrigem.fonte_1)
      },
      fonte_2: {
        dados: historicosPorOrigem.fonte_2,
        analise: analisarHistorico(historicosPorOrigem.fonte_2)
      }
    }
  });

  res.send(`Histórico (${origemAlvo || 'todas as fontes'}) limpo com sucesso! Pode voltar para o dashboard.`);
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  console.log('[Servidor] Cliente conectado.');

  const analiseFonte1 = historicosPorOrigem.fonte_1.length >= 25
    ? analisarHistorico(historicosPorOrigem.fonte_1)
    : null;

  const analiseFonte2 = historicosPorOrigem.fonte_2.length >= 25
    ? analisarHistorico(historicosPorOrigem.fonte_2)
    : null;

  ws.send(JSON.stringify({
    tipo: 'HISTORICO_INICIAL',
    origem: 'fonte_1',
    // Retrocompatibilidade com o painel atual (exibe fonte_1 por padrão)
    dados: historicosPorOrigem.fonte_1,
    analise: analiseFonte1,
    // Payload separado para o painel ler ambas as fontes independentemente
    porOrigem: {
      fonte_1: {
        dados: historicosPorOrigem.fonte_1,
        analise: analiseFonte1
      },
      fonte_2: {
        dados: historicosPorOrigem.fonte_2,
        analise: analiseFonte2
      }
    }
  }));

  ws.on('message', (message) => {
    try {
      const texto = message.toString();
      const data = JSON.parse(texto);

      if (data.tipo === 'PING' || data.tipo === 'HISTORICO_INICIAL') return;

      const multNum = Number(data.mult);
      if (Number.isNaN(multNum) || multNum <= 0) return;

      const origem = garantirOrigem(data.origem);
      sequenciaPorOrigem[origem] += 1;
      const seqAtual = sequenciaPorOrigem[origem];

      const agora = Date.now();
      const horaFormatada = data.time || new Date(agora).toTimeString().split(' ')[0];

      const pacote = {
        ...data,
        origem,
        id: data.id || `${origem}-r-${seqAtual}-${agora}`,
        seq: seqAtual,
        mult: multNum,
        time: horaFormatada,
        timestamp: data.timestamp || agora
      };

      const listaAtual = historicosPorOrigem[origem];
      listaAtual.unshift(pacote);
      if (listaAtual.length > 500) {
        listaAtual.pop();
      }

      const analise = analisarHistorico(listaAtual);

      console.log(`[Servidor][${origem}] #${seqAtual} Transmitindo ${pacote.mult.toFixed(2)}x (${pacote.time}) | Status: ${analise.acao}`);

      broadcastJSON({
        tipo: 'NOVA_RODADA',
        origem,
        dados: pacote,
        analise
      });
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