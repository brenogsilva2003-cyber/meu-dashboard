/**
 * Motor Avançado de Análise Tática e Preditiva - Mentalidade de Trader (Aviator/Spribe)
 * Versão Orgânica Evolutiva + Limitação de Negativas & Positivas + Memória Circunstancial [C]/[T]
 */

const fs = require('fs');
const path = require('path');

const CAMINHO_ESTADO = path.join(__dirname, 'estado_aprendizado.json');

const ESTADO_PADRAO = {
  desempenhoTeorias: {
    cicloLimpoAposExaustao: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    respiroControladoPosAzuis: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    fluxoHarmonicoTatico: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    gatilhoRosaEstrutural: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    surfeTetoDinamico: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    entradaCautelosaTatica: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    limitacaoNegativaTatica: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 },
    filtroLimitacaoPositiva: { acertos: 5, erros: 2, superacoes: 0, peso: 1.0 }
  },
  desempenhoModalidades: {
    cautelosa: {
      acertos: 4,
      erros: 2,
      superacoes: 0,
      errosSeguidos: 0,
      acertosSeguidos: 0,
      fatorAlvo: 1.0
    },
    tatica: {
      acertos: 5,
      erros: 2,
      superacoes: 0,
      errosSeguidos: 0,
      acertosSeguidos: 0,
      fatorAlvo: 1.0
    }
  },
  memoriaSituacoes: {},
  memoriaCircunstancias: {},
  episodiosMemoria: [],
  historicoResultadosSinais: [],
  indiceCeticismo: 1.0,
  errosConsecutivos: 0,
  acertosConsecutivos: 0,
  esperasConsecutivas: 0,
  assinaturasErros: [],
  parametrosAdaptativos: {
    sensibilidadeQuebra150: 1.0,
    pesoMemoriaLonga: 1.0,
    fatorAlvoRoxaGlobal: 1.0,
    fatorAlvoRosaGlobal: 1.0,
    limiarEntradaCautelosa: 46
  },
  estatisticasAlvo: {
    avaliacoes: 0,
    bateuAlvo: 0,
    superouAlvo: 0,
    abaixoAlvo: 0,
    ultimoStatusAlvo: 'SEM_DADOS',
    ultimoDetalheAlvo: 'Aguardando primeira avaliação pós-entrada.'
  }
};

function carregarEstado() {
  try {
    if (fs.existsSync(CAMINHO_ESTADO)) {
      const bruto = fs.readFileSync(CAMINHO_ESTADO, 'utf8');
      const parsed = JSON.parse(bruto);
      return {
        desempenhoTeorias: {
          ...ESTADO_PADRAO.desempenhoTeorias,
          ...(parsed.desempenhoTeorias || {})
        },
        desempenhoModalidades: {
          cautelosa: {
            ...ESTADO_PADRAO.desempenhoModalidades.cautelosa,
            ...(parsed.desempenhoModalidades?.cautelosa || {})
          },
          tatica: {
            ...ESTADO_PADRAO.desempenhoModalidades.tatica,
            ...(parsed.desempenhoModalidades?.tatica || {})
          }
        },
        memoriaSituacoes:
          parsed.memoriaSituacoes && typeof parsed.memoriaSituacoes === 'object'
            ? parsed.memoriaSituacoes
            : {},
        memoriaCircunstancias:
          parsed.memoriaCircunstancias && typeof parsed.memoriaCircunstancias === 'object'
            ? parsed.memoriaCircunstancias
            : {},
        episodiosMemoria: Array.isArray(parsed.episodiosMemoria)
          ? parsed.episodiosMemoria.slice(-300)
          : [],
        historicoResultadosSinais: Array.isArray(parsed.historicoResultadosSinais)
          ? parsed.historicoResultadosSinais.slice(-60)
          : [],
        indiceCeticismo: typeof parsed.indiceCeticismo === 'number' ? parsed.indiceCeticismo : 1.0,
        errosConsecutivos: typeof parsed.errosConsecutivos === 'number' ? parsed.errosConsecutivos : 0,
        acertosConsecutivos: typeof parsed.acertosConsecutivos === 'number' ? parsed.acertosConsecutivos : 0,
        esperasConsecutivas: typeof parsed.esperasConsecutivas === 'number' ? parsed.esperasConsecutivas : 0,
        assinaturasErros: Array.isArray(parsed.assinaturasErros) ? parsed.assinaturasErros.slice(-90) : [],
        parametrosAdaptativos: {
          ...ESTADO_PADRAO.parametrosAdaptativos,
          ...(parsed.parametrosAdaptativos || {})
        },
        estatisticasAlvo: {
          ...ESTADO_PADRAO.estatisticasAlvo,
          ...(parsed.estatisticasAlvo || {})
        }
      };
    }
  } catch (_) {}

  return JSON.parse(JSON.stringify(ESTADO_PADRAO));
}

function podarMapaPorRecencia(mapa, limite = 200) {
  const entradas = Object.entries(mapa || {});
  if (entradas.length <= limite) return mapa || {};
  entradas.sort((a, b) => (b[1]?.ultimaAtualizacao || 0) - (a[1]?.ultimaAtualizacao || 0));
  const podado = {};
  for (const [chave, dados] of entradas.slice(0, limite)) {
    podado[chave] = dados;
  }
  return podado;
}

let ultimoSalvoMs = 0;
function salvarEstado(estado, forcar = false) {
  const agora = Date.now();
  if (!forcar && agora - ultimoSalvoMs < 3500) return;
  ultimoSalvoMs = agora;
  try {
    const payload = {
      ...estado,
      memoriaSituacoes: podarMapaPorRecencia(estado.memoriaSituacoes, 200),
      memoriaCircunstancias: podarMapaPorRecencia(estado.memoriaCircunstancias, 120),
      episodiosMemoria: Array.isArray(estado.episodiosMemoria)
        ? estado.episodiosMemoria.slice(-300)
        : [],
      historicoResultadosSinais: Array.isArray(estado.historicoResultadosSinais)
        ? estado.historicoResultadosSinais.slice(-60)
        : []
    };
    fs.writeFileSync(CAMINHO_ESTADO, JSON.stringify(payload, null, 2), 'utf8');
  } catch (_) {}
}

let estadoAprendizado = carregarEstado();
let desempenhoTeorias = estadoAprendizado.desempenhoTeorias;
let desempenhoModalidades = estadoAprendizado.desempenhoModalidades;
let memoriaSituacoes = estadoAprendizado.memoriaSituacoes;
let memoriaCircunstancias = estadoAprendizado.memoriaCircunstancias;
let episodiosMemoria = estadoAprendizado.episodiosMemoria;
let historicoResultadosSinais = estadoAprendizado.historicoResultadosSinais;
let ultimosSinaisEmitidos = [];
let ultimoContextoEntrada = null;
let ultimaSituacaoAvaliada = null;
let indiceCeticismo = estadoAprendizado.indiceCeticismo;
let historicoReflexoes = [];
let errosConsecutivos = estadoAprendizado.errosConsecutivos;
let acertosConsecutivos = estadoAprendizado.acertosConsecutivos;
let esperasConsecutivas = estadoAprendizado.esperasConsecutivas;
let assinaturasErros = estadoAprendizado.assinaturasErros;
let parametrosAdaptativos = estadoAprendizado.parametrosAdaptativos;
let estatisticasAlvo = estadoAprendizado.estatisticasAlvo;

// Guarda objeto: { statusFeedback, tipoRecomendacao, rotuloRecomendacao, alvoRecomendado, superouAlvo, detalhesSinal }
let mapaFeedbackVelas = {};
let ultimaChaveAnalisada = null;
let entradaPendenteAvaliacao = null;

// ====================== HELPERS DE CLASSIFICAÇÃO, MODALIDADES & ESTATÍSTICA ======================

function chaveDaVela(item) {
  if (!item) return '';
  if (item.id) return String(item.id);
  return `${Number(item.mult).toFixed(2)}|${item.time || ''}|${item.timestamp || ''}`;
}

function normalizarHistorico(historyData) {
  if (!Array.isArray(historyData)) return [];
  return historyData
    .slice(0, 500)
    .map((item) => {
      if (typeof item === 'number') {
        return Number.isFinite(item) && item > 0 ? { mult: item } : null;
      }
      if (!item || typeof item !== 'object') return null;
      const mult = Number(item.mult);
      if (!Number.isFinite(mult) || mult <= 0) return null;
      return {
        ...item,
        mult,
        time: typeof item.time === 'string' ? item.time : '',
        timestamp: typeof item.timestamp === 'number' ? item.timestamp : null
      };
    })
    .filter(Boolean);
}

function classificarVela(mult) {
  if (mult < 2.0) return 'azul';
  if (mult >= 10.0) return 'alta';
  return 'roxa';
}

function classificarDetalhado(mult) {
  if (mult < 1.5) return 'queda_forte';
  if (mult < 2.0) return 'azul_leve';
  if (mult >= 10.0) return 'rosa';
  return 'roxa';
}

function vetorizarSequencia(historyData, tamanho = 8) {
  return historyData.slice(0, tamanho).map(v => classificarVela(v.mult));
}

function calcularSimilaridade(vetorA, vetorB) {
  if (!vetorA.length || !vetorB.length || vetorA.length !== vetorB.length) return 0;
  let iguais = 0;
  for (let i = 0; i < vetorA.length; i++) {
    if (vetorA[i] === vetorB[i]) iguais++;
  }
  return iguais / vetorA.length;
}

function media(valores) {
  if (!valores.length) return 0;
  return valores.reduce((acc, n) => acc + n, 0) / valores.length;
}

function clamp(valor, min, max) {
  return Math.max(min, Math.min(max, valor));
}

function extrairAlvoNumerico(textoAlvo, isRosa = false) {
  if (!textoAlvo || textoAlvo === 'N/A') return isRosa ? 10.0 : 2.0;
  const match = String(textoAlvo).match(/(\d+(?:[.,]\d+)?)x/i);
  if (match) {
    const val = parseFloat(match[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 1.2) return val;
  }
  return isRosa ? 10.0 : 2.0;
}

function chaveModalidade(tipoRecomendacao) {
  return tipoRecomendacao === 'CAUTELOSA' ? 'cautelosa' : 'tatica';
}

function atualizarModalidade(tipoRecomendacao, acertou, superouAlvo) {
  const chave = chaveModalidade(tipoRecomendacao);
  const mod = desempenhoModalidades[chave];
  if (!mod) return null;

  if (acertou) {
    mod.acertos = (mod.acertos || 0) + 1;
    mod.acertosSeguidos = (mod.acertosSeguidos || 0) + 1;
    mod.errosSeguidos = 0;
    if (superouAlvo) {
      mod.superacoes = (mod.superacoes || 0) + 1;
      mod.fatorAlvo = clamp((mod.fatorAlvo || 1.0) * 1.03, 0.78, 1.32);
    } else {
      mod.fatorAlvo = clamp((mod.fatorAlvo || 1.0) * 1.01, 0.78, 1.32);
    }
  } else {
    mod.erros = (mod.erros || 0) + 1;
    mod.errosSeguidos = (mod.errosSeguidos || 0) + 1;
    mod.acertosSeguidos = 0;
    mod.fatorAlvo = clamp((mod.fatorAlvo || 1.0) * 0.94, 0.78, 1.32);
  }

  return { chave, ...mod };
}

function registrarResultadoSinalRecente(registro) {
  historicoResultadosSinais.push({
    ...registro,
    ts: Date.now()
  });
  if (historicoResultadosSinais.length > 60) {
    historicoResultadosSinais = historicoResultadosSinais.slice(-60);
  }
}

// ====================== MEMÓRIA CIRCUNSTANCIAL (ENTRADA VS RECUO COM PENSO CRÍTICO) ======================

function montarChaveCircunstancia(tipoRecomendacao, simulacao, limitacaoNeg, limitacaoPos, tendencia18) {
  const selo = tipoRecomendacao === 'CAUTELOSA' ? 'C' : 'T';
  const cen = simulacao?.cenarioProvavel || 'CONTINUIDADE';
  const limFlag = limitacaoNeg?.atingiuLimiteParaEntrada
    ? 'LIM_NEG'
    : limitacaoPos?.falsoPagamentoProvavel
      ? 'FALSO_POS'
      : limitacaoPos?.atingiuLimitePositivo
        ? 'TETO_POS'
        : 'NORMAL';
  const tend = tendencia18 || 'estavel';
  return `${selo}|${cen}|${limFlag}|${tend}`;
}

function registrarCircunstanciaSinal(chaveCircunstancia, acertou, superouAlvo, metaCircunstancia = {}) {
  if (!chaveCircunstancia) return;
  if (!memoriaCircunstancias[chaveCircunstancia]) {
    memoriaCircunstancias[chaveCircunstancia] = {
      acertos: 0,
      erros: 0,
      superacoes: 0,
      pesoOrganico: 1.0,
      descricao: metaCircunstancia.descricao || chaveCircunstancia,
      ultimaAtualizacao: Date.now()
    };
  }
  const reg = memoriaCircunstancias[chaveCircunstancia];
  reg.ultimaAtualizacao = Date.now();
  if (metaCircunstancia.descricao) reg.descricao = metaCircunstancia.descricao;

  if (acertou) {
    reg.acertos = (reg.acertos || 0) + 1;
    reg.pesoOrganico = clamp((reg.pesoOrganico || 1.0) * (superouAlvo ? 1.05 : 1.025), 0.70, 1.35);
  } else {
    reg.erros = (reg.erros || 0) + 1;
    reg.pesoOrganico = clamp((reg.pesoOrganico || 1.0) * 0.93, 0.70, 1.35);
  }
}

function avaliarCircunstanciaAtual(tipoRecomendacao, simulacao, limitacaoNeg, limitacaoPos, tendencia18) {
  const chave = montarChaveCircunstancia(tipoRecomendacao, simulacao, limitacaoNeg, limitacaoPos, tendencia18);
  const reg = memoriaCircunstancias[chave];
  const total = reg ? (reg.acertos || 0) + (reg.erros || 0) : 0;

  if (!reg || total < 2) {
    return {
      chave,
      amostras: total,
      taxaAcerto: null,
      ajusteScore: 0,
      compensacaoRecuar: false,
      resumo: `Circunstância [${chave}]: amostra em formação (${total} reg.)`
    };
  }

  const taxaAcerto = reg.acertos / total;
  const peso = clamp(reg.pesoOrganico || 1.0, 0.70, 1.35);

  // Avaliação crítica equilibrada: favorece entrada quando há consistência real e incentiva recuar quando erro supera acerto
  let ajusteScore = Math.round((taxaAcerto - 0.50) * 20 * peso);
  ajusteScore = clamp(ajusteScore, -10, 10);

  const compensacaoRecuar = total >= 3 && taxaAcerto < 0.42 && reg.erros > reg.acertos;

  return {
    chave,
    amostras: total,
    taxaAcerto,
    ajusteScore,
    compensacaoRecuar,
    resumo: `Circunstância [${chave}]: ${reg.acertos}A/${reg.erros}E (${Math.round(taxaAcerto * 100)}%) -> ${compensacaoRecuar ? 'compensa recuar/aguardar' : ajusteScore >= 0 ? 'compensa avaliar entrada' : 'cautela extra'}`
  };
}

// ====================== LIMITAÇÃO DE NEGATIVAS & LIMITAÇÃO DE POSITIVAS (FALSO PAGAMENTO) ======================

function analisarLimitacaoNegativas(historyData) {
  const janela = historyData.slice(0, Math.min(45, historyData.length));
  const blocosNegativos = [];
  let atual = 0;

  for (let i = 0; i < janela.length; i++) {
    if (janela[i].mult < 2.0) {
      atual++;
    } else if (atual > 0) {
      blocosNegativos.push({ tamanho: atual, indiceFim: i - 1 });
      atual = 0;
    }
  }
  if (atual > 0) {
    blocosNegativos.push({ tamanho: atual, indiceFim: janela.length - 1 });
  }

  const blocosFechados = blocosNegativos.filter(b => b.indiceFim > 0 || historyData[0]?.mult >= 2.0);
  const tamanhosFechados = blocosFechados.map(b => b.tamanho).filter(t => t <= 4);

  let limiteEstimado = 2;
  if (tamanhosFechados.length >= 2) {
    const freq = {};
    for (const t of tamanhosFechados) {
      freq[t] = (freq[t] || 0) + 1;
    }
    let melhorTam = 2;
    let melhorCont = -1;
    for (const [tamStr, cont] of Object.entries(freq)) {
      const tam = Number(tamStr);
      if (cont > melhorCont || (cont === melhorCont && tam <= 2)) {
        melhorCont = cont;
        melhorTam = tam;
      }
    }
    limiteEstimado = clamp(melhorTam, 1, 3);
  }

  const casasNegativasAtuais = (() => {
    let c = 0;
    for (const v of historyData) {
      if (v.mult < 2.0) c++;
      else break;
    }
    return c;
  })();

  let empatiasReacaoHistorica = 0;
  let totalTentativasLimite = 0;
  for (let i = 2; i < Math.min(historyData.length - 1, 42); i++) {
    let run = 0;
    for (let j = i; j < historyData.length; j++) {
      if (historyData[j].mult < 2.0) run++;
      else break;
    }
    if (run >= limiteEstimado && run <= limiteEstimado + 1) {
      totalTentativasLimite++;
      if (historyData[i - 1].mult >= 2.0) {
        empatiasReacaoHistorica++;
      }
    }
  }

  const taxaReacaoLimite = totalTentativasLimite >= 2
    ? empatiasReacaoHistorica / totalTentativasLimite
    : 0.55;

  const atingiuLimiteParaEntrada =
    casasNegativasAtuais >= limiteEstimado &&
    casasNegativasAtuais <= limiteEstimado + 1 &&
    taxaReacaoLimite >= 0.42;

  const extrapolouLimiteComForca = casasNegativasAtuais >= limiteEstimado + 2;

  let ajusteScoreLimitacao = 0;
  if (atingiuLimiteParaEntrada) {
    ajusteScoreLimitacao = Math.round(6 + (taxaReacaoLimite - 0.45) * 14);
  } else if (extrapolouLimiteComForca) {
    ajusteScoreLimitacao = -7;
  }

  const resumo = `Limitação (-): teto ~${limiteEstimado} neg. | atual: ${casasNegativasAtuais} neg. (${
    atingiuLimiteParaEntrada
      ? `ponto de reação / próx. casa tática (${Math.round(taxaReacaoLimite * 100)}% histórico)`
      : extrapolouLimiteComForca
        ? 'limite rompido / aguardando respiro'
        : 'dentro da faixa normal'
  })`;

  return {
    limiteEstimado,
    casasNegativasAtuais,
    atingiuLimiteParaEntrada,
    extrapolouLimiteComForca,
    taxaReacaoLimite,
    ajusteScoreLimitacao: clamp(ajusteScoreLimitacao, -9, 13),
    resumo
  };
}

function analisarLimitacaoPositivas(historyData) {
  const janela = historyData.slice(0, Math.min(45, historyData.length));
  const blocosPositivos = [];
  let atual = 0;

  for (let i = 0; i < janela.length; i++) {
    if (janela[i].mult >= 2.0) {
      atual++;
    } else if (atual > 0) {
      blocosPositivos.push({ tamanho: atual, indiceFim: i - 1 });
      atual = 0;
    }
  }
  if (atual > 0) {
    blocosPositivos.push({ tamanho: atual, indiceFim: janela.length - 1 });
  }

  const blocosFechados = blocosPositivos.filter(b => b.indiceFim > 0 || historyData[0]?.mult < 2.0);
  const tamanhosFechados = blocosFechados.map(b => b.tamanho).filter(t => t >= 1 && t <= 6);

  let limitePositivoEstimado = 3;
  if (tamanhosFechados.length >= 2) {
    const freq = {};
    for (const t of tamanhosFechados) {
      freq[t] = (freq[t] || 0) + 1;
    }
    let melhorTam = 3;
    let melhorCont = -1;
    for (const [tamStr, cont] of Object.entries(freq)) {
      const tam = Number(tamStr);
      if (cont > melhorCont || (cont === melhorCont && tam < melhorTam)) {
        melhorCont = cont;
        melhorTam = tam;
      }
    }
    limitePositivoEstimado = clamp(melhorTam, 1, 5);
  }

  const casasPositivasAtuais = (() => {
    let c = 0;
    for (const v of historyData) {
      if (v.mult >= 2.0) c++;
      else break;
    }
    return c;
  })();

  let quebrasAposLimitePos = 0;
  let totalOcorrenciasLimitePos = 0;
  for (let i = 1; i < Math.min(historyData.length - 1, 42); i++) {
    let run = 0;
    for (let j = i; j < historyData.length; j++) {
      if (historyData[j].mult >= 2.0) run++;
      else break;
    }
    if (run >= limitePositivoEstimado) {
      totalOcorrenciasLimitePos++;
      if (historyData[i - 1].mult < 2.0) {
        quebrasAposLimitePos++;
      }
    }
  }

  const taxaQuebraPosLimite = totalOcorrenciasLimitePos >= 2
    ? quebrasAposLimitePos / totalOcorrenciasLimitePos
    : 0.52;

  const ultimas3 = historyData.slice(0, 3);
  const soRoxasCurtasOuIsoladas =
    casasPositivasAtuais >= 1 &&
    ultimas3.some(v => v.mult >= 2.0 && v.mult < 2.55) &&
    !ultimas3.some(v => v.mult >= 10.0);

  const atingiuLimitePositivo =
    casasPositivasAtuais >= limitePositivoEstimado &&
    (taxaQuebraPosLimite >= 0.45 || soRoxasCurtasOuIsoladas);

  const falsoPagamentoProvavel =
    atingiuLimitePositivo &&
    (casasPositivasAtuais > limitePositivoEstimado || soRoxasCurtasOuIsoladas || taxaQuebraPosLimite >= 0.58);

  let ajusteScorePositivo = 0;
  if (falsoPagamentoProvavel) {
    ajusteScorePositivo = -11;
  } else if (atingiuLimitePositivo) {
    ajusteScorePositivo = -6;
  }

  const resumo = `Limitação (+): teto ~${limitePositivoEstimado} pos. | atual: ${casasPositivasAtuais} pos. (${
    falsoPagamentoProvavel
      ? `possível falso pagamento / aguardar quebra (${Math.round(taxaQuebraPosLimite * 100)}% quebra)`
      : atingiuLimitePositivo
        ? 'limite positivo alcançado — atenção à exaustão'
        : 'fluxo positivo dentro do limite'
  })`;

  return {
    limitePositivoEstimado,
    casasPositivasAtuais,
    atingiuLimitePositivo,
    falsoPagamentoProvavel,
    taxaQuebraPosLimite,
    ajusteScorePositivo: clamp(ajusteScorePositivo, -13, 0),
    resumo
  };
}

function avaliarFadigaERitmoRecente(stats, janela18, assinaturaAtual, limitacaoNeg, limitacaoPos) {
  const ultimasEntradas = historicoResultadosSinais
    .filter(r => r.tipoAcao === 'ENTRADA')
    .slice(-10);

  const errosRecentes10 = ultimasEntradas.filter(r => !r.acertou).length;
  const acertosRecentes10 = ultimasEntradas.filter(r => r.acertou).length;
  const taxaRecente10 = ultimasEntradas.length >= 3 ? acertosRecentes10 / ultimasEntradas.length : 0.55;

  const errosMesmaAssinaturaRecentes = historicoResultadosSinais
    .slice(-18)
    .filter(r => r.tipoAcao === 'ENTRADA' && !r.acertou && r.assinatura === assinaturaAtual)
    .length;

  let penalidadeFadiga = 0;
  let exigirConfirmacaoForte = false;
  const alertas = [];

  if (errosConsecutivos >= 2) {
    const basePen = Math.min(13, (errosConsecutivos - 1) * 5);
    const alivioPorLimitacao = limitacaoNeg?.atingiuLimiteParaEntrada ? 3 : 0;
    const extraSeq = Math.max(2, basePen - alivioPorLimitacao);
    penalidadeFadiga += extraSeq;
    exigirConfirmacaoForte = true;
    alertas.push(`${errosConsecutivos} erros seguidos (-${extraSeq} pts)`);
  }

  if (ultimasEntradas.length >= 4 && taxaRecente10 < 0.42) {
    const penTaxa = Math.round((0.42 - taxaRecente10) * 24);
    penalidadeFadiga += penTaxa;
    exigirConfirmacaoForte = true;
    alertas.push(`ritmo recente ${acertosRecentes10}/${ultimasEntradas.length} (-${penTaxa} pts)`);
  }

  if (errosMesmaAssinaturaRecentes >= 2 && !limitacaoNeg?.atingiuLimiteParaEntrada) {
    const penCtx = errosMesmaAssinaturaRecentes * 4;
    penalidadeFadiga += penCtx;
    exigirConfirmacaoForte = true;
    alertas.push(`fadiga no contexto (${errosMesmaAssinaturaRecentes} falhas; -${penCtx} pts)`);
  }

  if (errosRecentes10 >= 4 && stats.azuisSeguidas >= 3 && !limitacaoNeg?.atingiuLimiteParaEntrada) {
    penalidadeFadiga += 5;
    exigirConfirmacaoForte = true;
    alertas.push('pressão azul persistente (-5 pts)');
  }

  if (limitacaoPos?.falsoPagamentoProvavel) {
    penalidadeFadiga += 5;
    exigirConfirmacaoForte = true;
    alertas.push('limite positivo sugere falso pagamento (-5 pts)');
  }

  const ritmoCurtoSaudavel =
    !limitacaoPos?.falsoPagamentoProvavel &&
    ((stats.azuisSeguidas <= 2 &&
      janela18.densAzuis18 <= 0.52 &&
      janela18.mediaRoxa18 >= 2.65 &&
      janela18.tendencia18 !== 'pressionada') ||
      Boolean(limitacaoNeg?.atingiuLimiteParaEntrada && janela18.mediaRoxa18 >= 2.50));

  let bonusRecuperacao = 0;
  if (acertosConsecutivos >= 1 && taxaRecente10 >= 0.55 && !limitacaoPos?.falsoPagamentoProvavel) {
    bonusRecuperacao = acertosConsecutivos >= 2 ? 6 : 3;
  }

  const ajusteLiquido = clamp(bonusRecuperacao - penalidadeFadiga, -26, 9);

  return {
    errosRecentes10,
    acertosRecentes10,
    taxaRecente10,
    errosMesmaAssinaturaRecentes,
    penalidadeFadiga,
    bonusRecuperacao,
    ajusteLiquido,
    exigirConfirmacaoForte,
    ritmoCurtoSaudavel,
    resumo: alertas.length
      ? `Fadiga: ${alertas.join(' | ')}`
      : `Ritmo saudável (${acertosRecentes10}/${Math.max(1, ultimasEntradas.length)} recentes)`
  };
}

function avaliarInteligenciaModalidades() {
  const c = desempenhoModalidades.cautelosa || ESTADO_PADRAO.desempenhoModalidades.cautelosa;
  const t = desempenhoModalidades.tatica || ESTADO_PADRAO.desempenhoModalidades.tatica;

  const totalC = (c.acertos || 0) + (c.erros || 0);
  const totalT = (t.acertos || 0) + (t.erros || 0);

  const wrC = totalC > 0 ? c.acertos / totalC : 0.55;
  const wrT = totalT > 0 ? t.acertos / totalT : 0.55;

  let ajusteScoreCautelosa = 0;
  let ajusteScoreTatica = 0;
  let forcarModoCauteloso = false;
  let penalizarCautelosa = false;

  if (totalT >= 3) {
    if (wrT >= 0.65 && (t.errosSeguidos || 0) === 0) {
      ajusteScoreTatica += 5;
    } else if (wrT < 0.42 || (t.errosSeguidos || 0) >= 3) {
      ajusteScoreTatica -= 5;
      if ((t.errosSeguidos || 0) >= 3 && wrC > wrT + 0.08) {
        forcarModoCauteloso = true;
      }
    }
  }

  if (totalC >= 3) {
    if (wrC >= 0.65 && (c.errosSeguidos || 0) === 0) {
      ajusteScoreCautelosa += 4;
    } else if (wrC < 0.42 || (c.errosSeguidos || 0) >= 3) {
      ajusteScoreCautelosa -= 5;
      penalizarCautelosa = true;
    }
  }

  const melhorModalidade =
    Math.abs(wrC - wrT) < 0.03
      ? 'EQUILIBRADO'
      : wrC > wrT
        ? 'CAUTELOSA'
        : 'TATICA';

  const resumo = `Selos [C]: ${Math.round(wrC * 100)}% (${c.acertos}A/${c.erros}E, alvo x${(c.fatorAlvo || 1).toFixed(2)}) | [T]: ${Math.round(wrT * 100)}% (${t.acertos}A/${t.erros}E, alvo x${(t.fatorAlvo || 1).toFixed(2)})`;

  return {
    wrC,
    wrT,
    totalC,
    totalT,
    melhorModalidade,
    detalhes: {
      cautelosa: { ...c, winRatePct: Number((wrC * 100).toFixed(1)), total: totalC },
      tatica: { ...t, winRatePct: Number((wrT * 100).toFixed(1)), total: totalT }
    },
    fatorAlvoCautelosa: clamp(c.fatorAlvo || 1.0, 0.78, 1.32),
    fatorAlvoTatica: clamp(t.fatorAlvo || 1.0, 0.78, 1.32),
    ajusteScoreCautelosa: clamp(ajusteScoreCautelosa, -8, 8),
    ajusteScoreTatica: clamp(ajusteScoreTatica, -8, 8),
    forcarModoCauteloso,
    penalizarCautelosa,
    resumo
  };
}

function gerarAssinaturaContexto(stats, tetos, buscarRosa) {
  const bAzuis18 = Math.round(stats.densAzuis18 * 10);
  const bRoxa18 = Math.round(clamp(stats.mediaRoxa18, 2, 8));
  const bTeto = Math.round(tetos.mediaRoxa25);
  const regime = stats.faseExaustao ? 'EXAUST' : stats.faseRespiro ? 'RESPIRO' : 'FLUXO';
  return `${buscarRosa ? 'ROSA' : 'ROXA'}|${regime}|az18:${bAzuis18}|rx18:${bRoxa18}|teto:${bTeto}`;
}

function garantirRegistroSituacao(assinatura) {
  if (!memoriaSituacoes[assinatura]) {
    memoriaSituacoes[assinatura] = {
      acertos: 0,
      erros: 0,
      superacoes: 0,
      falhasAlvo: 0,
      esperasUteis: 0,
      fatorAlvo: 1.0,
      ultimaAtualizacao: Date.now()
    };
  }
  if (typeof memoriaSituacoes[assinatura].fatorAlvo !== 'number') {
    memoriaSituacoes[assinatura].fatorAlvo = 1.0;
  }
  return memoriaSituacoes[assinatura];
}

function registrarResultadoSituacao(assinatura, tipo, acertou, superouAlvo = false, falhouAlvo = false) {
  if (!assinatura) return;
  const sit = garantirRegistroSituacao(assinatura);
  sit.ultimaAtualizacao = Date.now();

  if (tipo === 'ENTRADA') {
    if (acertou) {
      sit.acertos++;
      if (superouAlvo) {
        sit.superacoes = (sit.superacoes || 0) + 1;
        sit.fatorAlvo = clamp(sit.fatorAlvo * 1.04, 0.78, 1.35);
      } else {
        sit.fatorAlvo = clamp(sit.fatorAlvo * 1.015, 0.78, 1.35);
      }
    } else {
      sit.erros++;
      if (falhouAlvo) {
        sit.falhasAlvo = (sit.falhasAlvo || 0) + 1;
        sit.fatorAlvo = clamp(sit.fatorAlvo * 0.92, 0.78, 1.35);
      }
    }
  } else if (tipo === 'ESPERA' && acertou) {
    sit.esperasUteis = (sit.esperasUteis || 0) + 1;
  }
}

function registrarEpisodioOrganico(snapshotContexto, multResultado, alvoUsado, acertou, superou, tipoRecomendacao = 'OPORTUNIDADE_ROXA') {
  if (!snapshotContexto) return;
  episodiosMemoria.push({
    assinatura: snapshotContexto.assinatura || '',
    regime: snapshotContexto.regime || 'FLUXO',
    tipoRecomendacao,
    azuis10: Number((snapshotContexto.densAzuis10 ?? 0.5).toFixed(2)),
    mediaRoxa18: Number((snapshotContexto.mediaRoxa18 ?? 2.8).toFixed(2)),
    volatilidade: Number((snapshotContexto.volatilidadeCurta ?? 0.5).toFixed(2)),
    multApos: Number(multResultado.toFixed(2)),
    alvoUsado: Number((alvoUsado || 2.0).toFixed(2)),
    acertou: Boolean(acertou),
    superou: Boolean(superou),
    ts: Date.now()
  });
  if (episodiosMemoria.length > 300) {
    episodiosMemoria = episodiosMemoria.slice(-300);
  }
}

function consultarMemoriaEpisodica(stats, assinaturaAtual) {
  if (!episodiosMemoria.length) {
    return {
      amostras: 0,
      taxaAcertoEpisodios: null,
      mediaMultApos: null,
      ajusteScore: 0,
      resumo: 'sem episódios prévios'
    };
  }

  const recentes = episodiosMemoria.slice(-200);
  let somaPeso = 0;
  let somaAcerto = 0;
  let somaMult = 0;

  for (const ep of recentes) {
    const diffAzul = Math.abs((ep.azuis10 ?? 0.5) - stats.densAzuis10);
    const diffRoxa = Math.abs((ep.mediaRoxa18 ?? 2.8) - stats.mediaRoxa18) / 3.0;
    const mesmoRegime = ep.regime === (stats.faseExaustao ? 'EXAUST' : stats.faseRespiro ? 'RESPIRO' : 'FLUXO') ? 0.25 : 0;
    const mesmaAssinatura = ep.assinatura && ep.assinatura === assinaturaAtual ? 0.35 : 0;

    const similaridade = clamp(1.0 - (diffAzul * 1.1 + diffRoxa * 0.7) + mesmoRegime + mesmaAssinatura, 0, 1);
    if (similaridade >= 0.50) {
      somaPeso += similaridade;
      somaAcerto += (ep.acertou ? 1 : 0) * similaridade;
      somaMult += (ep.multApos || 1.5) * similaridade;
    }
  }

  if (somaPeso < 1.2) {
    return {
      amostras: 0,
      taxaAcertoEpisodios: null,
      mediaMultApos: null,
      ajusteScore: 0,
      resumo: 'poucos episódios parecidos'
    };
  }

  const taxaAcertoEpisodios = somaAcerto / somaPeso;
  const mediaMultApos = somaMult / somaPeso;
  let ajusteScore = 0;

  if (taxaAcertoEpisodios >= 0.65 && mediaMultApos >= 1.95) {
    ajusteScore = 7;
  } else if (taxaAcertoEpisodios <= 0.35 || mediaMultApos < 1.60) {
    ajusteScore = -7;
  } else {
    ajusteScore = Math.round((taxaAcertoEpisodios - 0.5) * 10);
  }

  return {
    amostras: Math.round(somaPeso * 2),
    taxaAcertoEpisodios,
    mediaMultApos,
    ajusteScore: clamp(ajusteScore, -9, 9),
    resumo: `${Math.round(taxaAcertoEpisodios * 100)}% acerto em cenários afins (média pós: ${mediaMultApos.toFixed(2)}x)`
  };
}

function avaliarSituacaoAtual(assinaturaAtual, limitacaoNeg) {
  const sit = memoriaSituacoes[assinaturaAtual];
  if (!sit) {
    return {
      ajusteScore: 0,
      forcarEspera: false,
      ocorrenciasErro: 0,
      taxaSituacao: null,
      fatorAlvoSituacao: 1.0,
      resumo: null
    };
  }

  const totalEntradas = (sit.acertos || 0) + (sit.erros || 0);
  const taxaSituacao = totalEntradas >= 2 ? sit.acertos / totalEntradas : null;

  let ajusteScore = 0;
  let forcarEspera = false;

  if (totalEntradas >= 2 && taxaSituacao !== null) {
    if (taxaSituacao >= 0.65) {
      ajusteScore += 7;
    } else if (taxaSituacao <= 0.32) {
      ajusteScore -= limitacaoNeg?.atingiuLimiteParaEntrada ? 4 : 8;
    }
  }

  if ((sit.esperasUteis || 0) >= 4 && totalEntradas < 4) {
    ajusteScore -= 3;
  }

  const ocorrenciasErro = sit.erros || 0;
  if (
    ocorrenciasErro >= 5 &&
    (taxaSituacao === null || taxaSituacao < 0.35) &&
    !limitacaoNeg?.atingiuLimiteParaEntrada
  ) {
    forcarEspera = true;
  }

  const resumo = totalEntradas >= 2
    ? `situação ${assinaturaAtual}: ${sit.acertos}A/${sit.erros}E (${Math.round(taxaSituacao * 100)}%, alvo x${(sit.fatorAlvo || 1).toFixed(2)})`
    : null;

  return {
    ajusteScore: clamp(ajusteScore, -12, 10),
    forcarEspera,
    ocorrenciasErro,
    taxaSituacao,
    fatorAlvoSituacao: clamp(sit.fatorAlvo || 1.0, 0.78, 1.35),
    resumo
  };
}

function calcularTaxaAcertoGlobal() {
  let totalAcertos = 0;
  let totalErros = 0;
  Object.values(desempenhoTeorias).forEach((t) => {
    totalAcertos += Number(t?.acertos || 0);
    totalErros += Number(t?.erros || 0);
  });
  const total = totalAcertos + totalErros;
  if (total <= 0) return '0.0%';
  return `${((totalAcertos / total) * 100).toFixed(1)}%`;
}

function anexarFeedbackAoHistorico(historyData) {
  return historyData.map((item) => {
    const chave = chaveDaVela(item);
    const meta = mapaFeedbackVelas[chave];
    if (meta) {
      return {
        ...item,
        statusFeedback: meta.statusFeedback,
        tipoRecomendacao: meta.tipoRecomendacao,
        rotuloRecomendacao: meta.rotuloRecomendacao,
        alvoRecomendado: meta.alvoRecomendado,
        superouAlvo: meta.superouAlvo,
        detalhesSinal: meta.detalhesSinal || ''
      };
    }
    return item.statusFeedback ? { ...item, statusFeedback: item.statusFeedback } : item;
  });
}

function resumirRecomendacoesNoHistorico() {
  const resumo = {
    cautelosa: { acertos: 0, erros: 0 },
    oportunidadeRoxa: { acertos: 0, erros: 0 },
    preConfirmadaRoxa: { acertos: 0, erros: 0 },
    rosa: { acertos: 0, erros: 0 }
  };

  Object.values(mapaFeedbackVelas).forEach((m) => {
    if (!m || !m.tipoRecomendacao) return;
    const isAcerto = m.statusFeedback === 'acerto';
    if (m.tipoRecomendacao === 'CAUTELOSA') {
      resumo.cautelosa[isAcerto ? 'acertos' : 'erros']++;
    } else if (m.tipoRecomendacao === 'OPORTUNIDADE_ROXA') {
      resumo.oportunidadeRoxa[isAcerto ? 'acertos' : 'erros']++;
    } else if (m.tipoRecomendacao === 'PRE_CONFIRMADA_ROXA') {
      resumo.preConfirmadaRoxa[isAcerto ? 'acertos' : 'erros']++;
    } else if (m.tipoRecomendacao === 'ROSA') {
      resumo.rosa[isAcerto ? 'acertos' : 'erros']++;
    }
  });

  return resumo;
}

function podarMapaFeedback(historyData) {
  const chavesValidas = new Set(historyData.map(chaveDaVela));
  const novoMapa = {};
  Object.keys(mapaFeedbackVelas).forEach((k) => {
    if (chavesValidas.has(k)) novoMapa[k] = mapaFeedbackVelas[k];
  });
  mapaFeedbackVelas = novoMapa;
}

function formatarRetornoServidor(payload, historyData, teoriaUsada, relatorioTatico) {
  podarMapaFeedback(historyData);
  const resumoRecomendacoesHistorico = resumirRecomendacoesNoHistorico();
  return {
    ...payload,
    confianca: `${clamp(Math.round(Number(payload.confianca) || 0), 0, 99)}%`,
    taxaAcerto: calcularTaxaAcertoGlobal(),
    teoriaUsada,
    totalRodadas: historyData.length,
    reflexoesRecentes: historicoReflexoes.slice(-4),
    relatorioTatico: {
      ...relatorioTatico,
      resumoRecomendacoesHistorico
    },
    legenda: relatorioTatico?.legenda || payload.motivo,
    historicoComFeedback: anexarFeedbackAoHistorico(historyData)
  };
}

// ====================== SENSO CRÍTICO (CURTO VS LONGO PRAZO) & SIMULAÇÃO ======================

function avaliarSentidoCritico(stats, janela18, memoriaLonga, padrao, episodica, tetos, limitacaoNeg, limitacaoPos) {
  const maturidade = clamp(memoriaLonga.totalVelas / 160, 0.25, 1.0);
  const pesoLongo = clamp((0.35 + maturidade * 0.45) * parametrosAdaptativos.pesoMemoriaLonga, 0.25, 0.85);
  const pesoCurto = clamp(1.0 - pesoLongo * 0.55, 0.35, 0.80);

  let scoreCurto = 0;
  if (janela18.tendencia18 === 'melhorando' && !limitacaoPos?.falsoPagamentoProvavel) scoreCurto += 6;
  else if (janela18.tendencia18 === 'pressionada') scoreCurto -= limitacaoNeg?.atingiuLimiteParaEntrada ? 3 : 6;

  if (janela18.mediaRoxa18 >= 2.85 && janela18.densAzuis18 <= 0.48) scoreCurto += 6;
  else if (janela18.densAzuis18 >= 0.64 || stats.azuisSeguidas >= 3) scoreCurto -= 6;

  if (limitacaoNeg?.atingiuLimiteParaEntrada) scoreCurto += 5;
  if (limitacaoPos?.falsoPagamentoProvavel) scoreCurto -= 7;
  if (stats.faseRespiro && !limitacaoPos?.falsoPagamentoProvavel) scoreCurto += 4;
  if (stats.faseExaustao) scoreCurto -= 8;

  let scoreLongo = 0;
  if (memoriaLonga.taxaGlobal2x >= 0.50 && memoriaLonga.mediaGlobalRoxa >= 2.75) scoreLongo += 6;
  else if (memoriaLonga.taxaGlobal2x < 0.38 || memoriaLonga.mediaGlobalRoxa < 2.35) scoreLongo -= 6;

  if (memoriaLonga.correspondencias >= 2 && memoriaLonga.taxa2xHistorica !== null) {
    scoreLongo += Math.round((memoriaLonga.taxa2xHistorica - 0.5) * 16);
  }
  if (episodica.ajusteScore !== 0) {
    scoreLongo += Math.round(episodica.ajusteScore * 0.75);
  }

  const divergencia = Math.abs(scoreCurto - scoreLongo);
  let horizonteDominante = 'EQUILIBRADO';
  if (scoreCurto - scoreLongo >= 5) horizonteDominante = 'CURTO_PRAZO';
  else if (scoreLongo - scoreCurto >= 5) horizonteDominante = 'LONGO_PRAZO';
  else if (divergencia >= 9) horizonteDominante = 'CONFLITO_HORIZONTES';

  let ajusteCritico = clamp(
    Math.round(scoreCurto * pesoCurto + scoreLongo * pesoLongo),
    -14,
    14
  );

  let alertaCritico = null;
  if (limitacaoPos?.falsoPagamentoProvavel) {
    ajusteCritico -= 3;
    alertaCritico = 'sequência positiva próxima ao limite — risco de falso pagamento';
  } else if (scoreCurto >= 6 && scoreLongo <= -4) {
    ajusteCritico -= 3;
    alertaCritico = 'curto prazo aquecido em mesa historicamente travada — exigindo alvo mais curto';
  } else if (tetos.trolagemRosaAtiva && scoreCurto > 0) {
    ajusteCritico -= 2;
    alertaCritico = 'resistência na faixa 8x–9.99x limita projeção';
  } else if (horizonteDominante === 'EQUILIBRADO' && (scoreCurto + scoreLongo) >= 6) {
    ajusteCritico += 2;
    alertaCritico = 'curto e longo prazo alinhados a favor do fluxo';
  }

  return {
    horizonteDominante,
    pesoCurto: Number(pesoCurto.toFixed(2)),
    pesoLongo: Number(pesoLongo.toFixed(2)),
    scoreCurto,
    scoreLongo,
    divergencia,
    ajusteCritico: clamp(ajusteCritico, -15, 15),
    alertaCritico,
    resumo: `Crítico (${horizonteDominante} | curto ${scoreCurto >= 0 ? '+' : ''}${scoreCurto} vs longo ${scoreLongo >= 0 ? '+' : ''}${scoreLongo})`
  };
}

function simularCenariosFuturos(historyData, stats, janela18, armadilha, tetos, padrao, situacao, sentidoCritico, limitacaoNeg, limitacaoPos) {
  const v0 = historyData[0]?.mult ?? 0;

  let probContinuidade = 47;
  let probRetracaoFalsa = 27;
  let probQuebra = 26;

  if (v0 >= 2.0 && v0 < 10.0) {
    probContinuidade += limitacaoPos?.falsoPagamentoProvavel ? -6 : 9;
    probRetracaoFalsa += limitacaoPos?.falsoPagamentoProvavel ? 14 : 0;
    probQuebra -= limitacaoPos?.falsoPagamentoProvavel ? 2 : 5;
  } else if (v0 < 1.40) {
    if (limitacaoNeg?.atingiuLimiteParaEntrada) {
      probContinuidade += 8;
      probQuebra -= 6;
    } else {
      probQuebra += 8;
      probContinuidade -= 6;
    }
  }

  if (limitacaoNeg?.atingiuLimiteParaEntrada) {
    probContinuidade += 9;
    probQuebra -= 7;
  }

  if (limitacaoPos?.atingiuLimitePositivo) {
    probRetracaoFalsa += limitacaoPos.falsoPagamentoProvavel ? 16 : 8;
    probContinuidade -= limitacaoPos.falsoPagamentoProvavel ? 14 : 7;
  }

  if (janela18.tendencia18 === 'melhorando' && !limitacaoPos?.falsoPagamentoProvavel) {
    probContinuidade += 8;
    probQuebra -= 6;
  } else if (janela18.tendencia18 === 'pressionada') {
    probQuebra += 7;
    probContinuidade -= 6;
  }

  if (armadilha.armadilhaDetectada || tetos.trolagemRosaAtiva) {
    probRetracaoFalsa += 13;
    probQuebra += 5;
    probContinuidade -= 13;
  }

  if (stats.faseExaustao || stats.azuisSeguidas >= 4) {
    probQuebra += 13;
    probContinuidade -= 10;
  } else if (stats.faseRespiro && !limitacaoPos?.falsoPagamentoProvavel) {
    probContinuidade += 8;
    probQuebra -= 6;
  }

  if (padrao.amostras >= 3 && padrao.taxaPagou2x !== null) {
    const deltaEmpirico = (padrao.taxaPagou2x - 0.5) * 20;
    probContinuidade += deltaEmpirico;
    probQuebra -= deltaEmpirico * 0.7;
  }

  if (situacao.taxaSituacao !== null) {
    const deltaSit = (situacao.taxaSituacao - 0.5) * 18;
    probContinuidade += deltaSit;
    probQuebra -= deltaSit * 0.6;
  }

  probContinuidade += sentidoCritico.ajusteCritico * 0.8;
  probQuebra -= sentidoCritico.ajusteCritico * 0.5;

  probContinuidade = Math.max(8, probContinuidade);
  probRetracaoFalsa = Math.max(8, probRetracaoFalsa);
  probQuebra = Math.max(8, probQuebra);

  const soma = probContinuidade + probRetracaoFalsa + probQuebra;
  const pCont = Math.round((probContinuidade / soma) * 100);
  const pRet = Math.round((probRetracaoFalsa / soma) * 100);
  const pQuebra = Math.max(0, 100 - pCont - pRet);

  let cenarioProvavel = 'CONTINUIDADE';
  let ajusteSimulacao = 0;
  let fatorAlvoSimulacao = 1.0;

  if (pQuebra >= pCont && pQuebra >= pRet) {
    cenarioProvavel = 'QUEBRA';
    ajusteSimulacao = -7;
    fatorAlvoSimulacao = 0.89;
  } else if (pRet >= pCont) {
    cenarioProvavel = 'RETRAÇÃO_FALSO_PAGAMENTO';
    ajusteSimulacao = -7;
    fatorAlvoSimulacao = 0.88;
  } else {
    cenarioProvavel = 'CONTINUIDADE';
    ajusteSimulacao = pCont >= 56 ? 7 : 4;
    fatorAlvoSimulacao = pCont >= 62 ? 1.05 : 1.0;
  }

  const resumo = `Cenário mais provável: ${cenarioProvavel} (continuidade ${pCont}% | retração/falso ${pRet}% | quebra ${pQuebra}%)`;

  return {
    cenarioProvavel,
    probabilidades: {
      continuidade: pCont,
      retracaoFalsoPagamento: pRet,
      quebra: pQuebra
    },
    ajusteSimulacao: clamp(ajusteSimulacao, -9, 9),
    fatorAlvoSimulacao: clamp(fatorAlvoSimulacao, 0.86, 1.08),
    resumo
  };
}

// ====================== PRÉ-CONFIRMAÇÃO & ENTRADA CAUTELOSA ======================

function avaliarPreConfirmacao(historyData, stats, janela18, padrao, memoriaLonga, situacao, limitacaoNeg, limitacaoPos) {
  const v0 = historyData[0]?.mult ?? 0;
  const v1 = historyData[1]?.mult ?? 0;
  const v2 = historyData[2]?.mult ?? 0;

  let pontosPre = 0;
  const indicios = [];

  if (v0 >= 2.0 && v0 < 12.0 && v1 >= 1.5 && !limitacaoPos?.falsoPagamentoProvavel) {
    pontosPre += 5;
    indicios.push('reação consistente >= 2.00x');
  } else if (v0 < 1.5 && v1 >= 2.0 && v2 >= 2.0 && stats.azuisSeguidas <= 1) {
    pontosPre += 4;
    indicios.push('queda isolada após base roxa');
  }

  if (limitacaoNeg?.atingiuLimiteParaEntrada) {
    pontosPre += 5;
    indicios.push(`limite negativo (${limitacaoNeg.limiteEstimado}) atingido para reação`);
  }

  if (limitacaoPos?.falsoPagamentoProvavel) {
    pontosPre -= 6;
    indicios.push(`limite positivo (${limitacaoPos.limitePositivoEstimado}) sugere falso pagamento`);
  }

  if (janela18.mediaRoxa18 >= 2.80 && janela18.densAzuis18 <= 0.50 && !limitacaoPos?.falsoPagamentoProvavel) {
    pontosPre += 5;
    indicios.push('18v com roxas saudáveis e pressão azul contida');
  }

  if (padrao.amostras >= 3 && padrao.taxaPagou2x !== null && padrao.taxaPagou2x >= 0.58) {
    pontosPre += 4;
    indicios.push(`padrão similar em ${(padrao.taxaPagou2x * 100).toFixed(0)}% em 2x+`);
  }

  if (memoriaLonga.correspondencias >= 2 && memoriaLonga.taxa2xHistorica !== null && memoriaLonga.taxa2xHistorica >= 0.58) {
    pontosPre += 3;
    indicios.push('memória longa favorável');
  }

  if (situacao.taxaSituacao !== null && situacao.taxaSituacao >= 0.62) {
    pontosPre += 3;
    indicios.push('histórico favorável nessa situação');
  }

  if (stats.azuisSeguidas >= 3 && !limitacaoNeg?.atingiuLimiteParaEntrada) {
    pontosPre -= 6;
    indicios.push('perda de tração curta');
  }

  const ajuste = clamp(pontosPre, -8, 13);
  const preConfirmada = ajuste >= 7 && indicios.length >= 2 && !limitacaoPos?.falsoPagamentoProvavel;

  return {
    preConfirmada,
    ajuste,
    resumo: indicios.length ? indicios.join(' | ') : 'leitura neutra'
  };
}

// ====================== JANELA DE 18 VELAS & HISTÓRICO COMPLETO ======================

function analisarJanela18(historyData) {
  const janela18 = historyData.slice(0, Math.min(18, historyData.length));
  const azuis18 = janela18.filter(v => v.mult < 2.0);
  const roxas18 = janela18.filter(v => v.mult >= 2.0 && v.mult < 10.0);

  const mediaAzul18 = azuis18.length ? media(azuis18.map(v => v.mult)) : 1.35;
  const mediaRoxa18 = roxas18.length ? media(roxas18.map(v => v.mult)) : 2.80;
  const densAzuis18 = azuis18.length / (janela18.length || 1);
  const quebrasAbaixo150_18 = janela18.filter(v => v.mult < 1.5).length;

  const metade = Math.floor(janela18.length / 2);
  const recentes = janela18.slice(0, metade);
  const anteriores = janela18.slice(metade, metade * 2);

  const taxa2xRecentes = recentes.length
    ? recentes.filter(v => v.mult >= 2.0).length / recentes.length
    : 0.5;
  const taxa2xAnteriores = anteriores.length
    ? anteriores.filter(v => v.mult >= 2.0).length / anteriores.length
    : 0.5;

  const deltaTendencia = taxa2xRecentes - taxa2xAnteriores;
  let tendencia18 = 'estavel';
  if (deltaTendencia >= 0.15) tendencia18 = 'melhorando';
  else if (deltaTendencia <= -0.22) tendencia18 = 'pressionada';

  let riscoQuebra150 = 0;
  if (quebrasAbaixo150_18 >= Math.ceil(janela18.length * 0.46)) riscoQuebra150 += 8;
  if (mediaAzul18 < 1.22) riscoQuebra150 += 6;
  if (mediaRoxa18 < 2.30 && roxas18.length >= 3) riscoQuebra150 += 5;
  if (tendencia18 === 'melhorando' && mediaRoxa18 >= 2.70) riscoQuebra150 -= 5;

  riscoQuebra150 = clamp(
    Math.round(riscoQuebra150 * parametrosAdaptativos.sensibilidadeQuebra150),
    0,
    20
  );

  return {
    tamanho: janela18.length,
    mediaAzul18,
    mediaRoxa18,
    densAzuis18,
    quebrasAbaixo150_18,
    tendencia18,
    riscoQuebra150
  };
}

function analisarHistoricoCompleto(historyData, janela18) {
  const totalVelas = historyData.length;
  const capacidadeMaturidade = clamp(totalVelas / 120, 0.25, 1.0);

  const todasAzuis = historyData.filter(v => v.mult < 2.0);
  const todasRoxas = historyData.filter(v => v.mult >= 2.0 && v.mult < 10.0);
  const todasRosas = historyData.filter(v => v.mult >= 10.0);

  const mediaGlobalAzul = todasAzuis.length ? media(todasAzuis.map(v => v.mult)) : 1.35;
  const mediaGlobalRoxa = todasRoxas.length ? media(todasRoxas.map(v => v.mult)) : 2.85;
  const taxaGlobal2x = totalVelas > 0
    ? historyData.filter(v => v.mult >= 2.0).length / totalVelas
    : 0.5;

  const tamPadrao = 6;
  let correspondencias = 0;
  let somaDistancia = 0;
  let pagou2xApos = 0;
  let quebrouAbaixo150Apos = 0;
  let pagouRosaPerto = 0;

  if (totalVelas >= tamPadrao + 12) {
    const atual = historyData.slice(0, tamPadrao).map(v => String(classificarDetalhado(v.mult) || 'roxa'));
    const limiteVarredura = Math.min(totalVelas - 1, 380);

    for (let i = tamPadrao; i < limiteVarredura; i++) {
      const candidato = historyData.slice(i, i + tamPadrao).map(v => String(classificarDetalhado(v.mult) || 'roxa'));
      let pontos = 0;

      for (let k = 0; k < tamPadrao; k++) {
        const a = String(atual[k] || '');
        const b = String(candidato[k] || '');
        if (a === b) {
          pontos += 1;
        } else if (
          (a.startsWith('azul') && b.startsWith('azul')) ||
          (a === 'roxa' && b === 'rosa') ||
          (a === 'rosa' && b === 'roxa')
        ) {
          pontos += 0.5;
        }
      }

      const similaridade = pontos / tamPadrao;
      if (similaridade >= 0.75) {
        const velaSeguinte = historyData[i - 1]?.mult;
        if (typeof velaSeguinte === 'number' && Number.isFinite(velaSeguinte)) {
          correspondencias++;
          somaDistancia += i;
          if (velaSeguinte >= 2.0) pagou2xApos++;
          if (velaSeguinte < 1.5) quebrouAbaixo150Apos++;
          const vizinhanca = historyData.slice(Math.max(0, i - 2), Math.min(totalVelas, i + 2));
          if (vizinhanca.some(v => v.mult >= 10.0)) pagouRosaPerto++;
        }
      }
    }
  }

  const distanciaMediaHistorica = correspondencias > 0 ? Math.round(somaDistancia / correspondencias) : 0;
  const taxa2xHistorica = correspondencias >= 2 ? pagou2xApos / correspondencias : null;
  const taxaQuebra150Historica = correspondencias >= 2 ? quebrouAbaixo150Apos / correspondencias : null;
  const taxaRosaHistorica = correspondencias >= 2 ? pagouRosaPerto / correspondencias : null;

  let ajusteHistoricoGlobal = 0;
  let ajusteLongoPrazo = 0;

  if (correspondencias >= 2 && taxa2xHistorica !== null) {
    if (taxa2xHistorica >= 0.62 && (taxaQuebra150Historica ?? 0) <= 0.30) {
      ajusteLongoPrazo += 8;
    } else if ((taxaQuebra150Historica ?? 0) >= 0.58 || taxa2xHistorica <= 0.32) {
      ajusteLongoPrazo -= 7;
    }
  }

  if (janela18.mediaRoxa18 >= mediaGlobalRoxa * 0.94 && janela18.mediaAzul18 >= mediaGlobalAzul * 0.94) {
    ajusteHistoricoGlobal += 4;
  }

  const pesoEfetivo = clamp(
    capacidadeMaturidade * parametrosAdaptativos.pesoMemoriaLonga,
    0.25,
    1.35
  );

  const impactoScoreTotal = clamp(
    Math.round((ajusteLongoPrazo + ajusteHistoricoGlobal) * pesoEfetivo),
    -13,
    14
  );

  return {
    totalVelas,
    capacidadeMaturidade,
    mediaGlobalAzul,
    mediaGlobalRoxa,
    taxaGlobal2x,
    totalRosasBase: todasRosas.length,
    correspondencias,
    distanciaMediaHistorica,
    taxa2xHistorica,
    taxaQuebra150Historica,
    taxaRosaHistorica,
    impactoScoreTotal
  };
}

// ====================== CAMADA 1: TETO, TROLAGEM, CICLOS & ARMADILHAS ======================

function analisarTetosETrolagem(historyData) {
  const janela25 = historyData.slice(0, Math.min(25, historyData.length));
  const janela60 = historyData.slice(0, Math.min(60, historyData.length));

  const roxas25 = janela25.filter(v => v.mult >= 2.0 && v.mult < 10.0).map(v => v.mult);
  const roxas60 = janela60.filter(v => v.mult >= 2.0 && v.mult < 10.0).map(v => v.mult);
  const rosas60 = janela60.filter(v => v.mult >= 10.0).map(v => v.mult);

  const maiorRoxa25 = roxas25.length ? Math.max(...roxas25) : 2.5;
  const mediaRoxa25 = roxas25.length ? media(roxas25) : 2.6;
  const mediaRoxa60 = roxas60.length ? media(roxas60) : mediaRoxa25;

  const qtdRosas60 = rosas60.length;
  const maiorRosa60 = rosas60.length ? Math.max(...rosas60) : null;
  const mediaRosa60 = rosas60.length ? media(rosas60) : null;

  const quaseRosas15 = historyData.slice(0, 15).filter(v => v.mult >= 8.0 && v.mult < 10.0).length;
  const quaseRosas30 = historyData.slice(0, 30).filter(v => v.mult >= 8.0 && v.mult < 10.0).length;
  const ultimaQuaseRosa = historyData.slice(0, 3).some(v => v.mult >= 8.0 && v.mult < 10.0);

  const v0 = historyData[0]?.mult ?? 0;
  const trolagemRosaAtiva = (ultimaQuaseRosa && v0 < 2.0) || quaseRosas15 >= 3 || quaseRosas30 >= 4;

  return {
    maiorRoxa25,
    mediaRoxa25,
    mediaRoxa60,
    qtdRosas60,
    maiorRosa60,
    mediaRosa60,
    quaseRosas15,
    quaseRosas30,
    ultimaQuaseRosa,
    trolagemRosaAtiva
  };
}

function detectarArmadilhasEFalsosPagamentos(historyData, tetos, janela18, limitacaoNeg, limitacaoPos) {
  const v0 = historyData[0]?.mult ?? 0;
  const v1 = historyData[1]?.mult ?? 0;
  const v2 = historyData[2]?.mult ?? 0;
  const v3 = historyData[3]?.mult ?? 0;

  const janela12 = historyData.slice(0, 12);
  const roxasCurtasRecentes = janela12.filter(v => v.mult >= 2.0 && v.mult < 2.5).length;
  const velasSub125Recentes = janela12.filter(v => v.mult < 1.25).length;
  const roxasNaJanela12 = janela12.filter(v => v.mult >= 2.0).length;

  const baseSaudavel = janela18.mediaRoxa18 >= 2.80 && janela18.tendencia18 !== 'pressionada';

  const motivos = [];
  let severidade = 0;

  if (v0 < 2.0 && v1 >= 2.0 && v1 < 2.8 && v2 < 2.0 && !baseSaudavel && !limitacaoNeg?.atingiuLimiteParaEntrada) {
    severidade += 34;
    motivos.push(`falso pagamento em ${v1.toFixed(2)}x seguido de quebra em ${v0.toFixed(2)}x`);
  }

  if (v0 < 2.0 && v1 >= 2.0 && v1 < 2.4 && v2 < 2.0 && v3 < 2.0 && !limitacaoNeg?.atingiuLimiteParaEntrada) {
    severidade += 28;
    motivos.push('isca de roxa fraca em sequência baixa');
  }

  if (limitacaoPos?.falsoPagamentoProvavel) {
    severidade += 32;
    motivos.push(`sequência positiva (${limitacaoPos.casasPositivasAtuais}) atingiu/passou limite (${limitacaoPos.limitePositivoEstimado}) com indício de falso pagamento`);
  }

  if ((v1 >= 10.0 || v2 >= 10.0) && v0 < 2.0 && roxasNaJanela12 <= 2) {
    severidade += 34;
    motivos.push('rosa isolada sem base de roxas na mesa');
  }

  if (tetos.trolagemRosaAtiva && v0 < 2.5) {
    severidade += 24;
    motivos.push(`trolagem na faixa 8x–9.99x (${tetos.quaseRosas15} em 15 rodadas)`);
  }

  if (roxasCurtasRecentes >= 5 && velasSub125Recentes >= 5) {
    severidade += 28;
    motivos.push('mesa picotada com roxas curtas e quedas < 1.25x');
  }

  severidade = Math.min(100, severidade);
  return {
    armadilhaDetectada: severidade >= 50,
    severidade,
    motivos
  };
}

function calcularEstatisticasBasicas(historyData, janela18, limitacaoNeg) {
  const janela10 = historyData.slice(0, 10);
  const janela20 = historyData.slice(0, 20);
  const janela50 = historyData.slice(0, Math.min(50, historyData.length));

  const azuis20 = janela20.filter(v => v.mult < 2.0);
  const mediaAzul20 = azuis20.length ? media(azuis20.map(v => v.mult)) : 1.35;
  const proporcao2xMais50 = janela50.filter(v => v.mult >= 2.0).length / (janela50.length || 1);

  const densAzuis10 = janela10.filter(v => v.mult < 2.0).length / (janela10.length || 1);
  const densAzuis20 = azuis20.length / (janela20.length || 1);
  const densAzuis50 = janela50.filter(v => v.mult < 2.0).length / (janela50.length || 1);

  const quebrasSecas10 = janela10.filter(v => v.mult <= 1.15).length;
  const roxasMediasAltas20 = janela20.filter(v => v.mult >= 3.0 && v.mult < 10.0).length;
  const rosas20 = janela20.filter(v => v.mult >= 10.0).length;

  let azuisSeguidas = 0;
  for (const item of historyData) {
    if (item.mult < 2.0) azuisSeguidas++;
    else break;
  }

  const ultimas8 = historyData.slice(0, 8);
  let alternancias = 0;
  for (let i = 0; i < ultimas8.length - 1; i++) {
    const a = classificarVela(ultimas8[i].mult);
    const b = classificarVela(ultimas8[i + 1].mult);
    if (a !== b) alternancias++;
  }
  const volatilidadeCurta = alternancias / Math.max(1, ultimas8.length - 1);

  const indicesAltos = [];
  historyData.forEach((v, idx) => {
    if (v.mult >= 10.0) indicesAltos.push(idx);
  });

  let intervaloMedioPicos = null;
  if (indicesAltos.length >= 2) {
    let soma = 0;
    for (let i = 0; i < indicesAltos.length - 1; i++) {
      soma += (indicesAltos[i + 1] - indicesAltos[i]);
    }
    intervaloMedioPicos = soma / (indicesAltos.length - 1);
  }

  const rodadasDesdeUltimoPico = historyData.findIndex(v => v.mult >= 10.0);
  const desdeUltimoPico = rodadasDesdeUltimoPico === -1 ? historyData.length : rodadasDesdeUltimoPico;

  const mesaSaudavel =
    (mediaAzul20 >= 1.30 && proporcao2xMais50 >= 0.40) ||
    (janela18.mediaRoxa18 >= 2.75 && janela18.tendencia18 !== 'pressionada');

  const alivioLimite = limitacaoNeg?.atingiuLimiteParaEntrada ? 0.08 : 0;
  const limiteDensAzuis10 = (mesaSaudavel ? 0.78 : 0.68) + alivioLimite;
  const limiteVolatilidade = (mesaSaudavel ? 0.92 : 0.86) + alivioLimite;

  const faseExaustao =
    (densAzuis10 >= 0.80 && quebrasSecas10 >= 3 && !limitacaoNeg?.atingiuLimiteParaEntrada) ||
    (azuisSeguidas >= 5) ||
    (densAzuis20 >= 0.78 && roxasMediasAltas20 <= 1 && !mesaSaudavel);

  const faseRespiro =
    !faseExaustao &&
    densAzuis10 <= 0.54 &&
    roxasMediasAltas20 >= 3 &&
    volatilidadeCurta <= 0.82;

  const ambientePoluido =
    densAzuis10 >= limiteDensAzuis10 ||
    azuisSeguidas >= 4 ||
    quebrasSecas10 >= 4 ||
    volatilidadeCurta >= limiteVolatilidade;

  return {
    densAzuis10,
    densAzuis20,
    densAzuis50,
    densAzuis18: janela18.densAzuis18,
    mediaAzul20,
    mediaRoxa18: janela18.mediaRoxa18,
    proporcao2xMais50,
    mesaSaudavel,
    quebrasSecas10,
    roxasMediasAltas20,
    rosas20,
    azuisSeguidas,
    volatilidadeCurta,
    intervaloMedioPicos,
    desdeUltimoPico,
    faseExaustao,
    faseRespiro,
    ambientePoluido
  };
}

// ====================== CAMADA 2: MEMÓRIA DE PADRÕES SEMELHANTES ======================

function buscarPadroesSemelhantes(historyData, tamanhoJanela = 8, minimoSimilaridade = 0.75) {
  if (historyData.length < tamanhoJanela + 20) {
    return {
      amostras: 0,
      taxaPagou2x: null,
      taxaQuebrou: null,
      taxaRosa10x: null,
      confiancaEmpirica: 0
    };
  }

  const vetorAtual = vetorizarSequencia(historyData, tamanhoJanela);
  let amostrasUteis = 0;
  let pagou2x = 0;
  let quebrou = 0;
  let pagouRosa = 0;

  const limiteBusca = Math.min(historyData.length - tamanhoJanela - 1, 280);

  for (let i = tamanhoJanela; i < limiteBusca; i++) {
    const fatiaPassada = historyData.slice(i, i + tamanhoJanela);
    const vetorPassado = fatiaPassada.map(v => classificarVela(v.mult));
    const sim = calcularSimilaridade(vetorAtual, vetorPassado);

    if (sim >= minimoSimilaridade) {
      const indexApos = i - 1;
      if (indexApos >= 0 && historyData[indexApos]) {
        amostrasUteis++;
        const velaApos = historyData[indexApos].mult;
        if (velaApos >= 2.0) pagou2x++;
        else quebrou++;

        const janelaPos = historyData.slice(Math.max(0, i - 3), i + 1);
        if (janelaPos.some(v => v.mult >= 10.0)) pagouRosa++;
      }
    }
  }

  if (amostrasUteis < 3) {
    return {
      amostras: amostrasUteis,
      taxaPagou2x: null,
      taxaQuebrou: null,
      taxaRosa10x: null,
      confiancaEmpirica: 0
    };
  }

  const taxaPagou2x = pagou2x / amostrasUteis;
  const taxaQuebrou = quebrou / amostrasUteis;
  const taxaRosa10x = pagouRosa / amostrasUteis;
  const confiancaEmpirica = Math.min(0.95, (amostrasUteis / 15) * Math.abs(taxaPagou2x - 0.5) * 2);

  return {
    amostras: amostrasUteis,
    taxaPagou2x,
    taxaQuebrou,
    taxaRosa10x,
    confiancaEmpirica
  };
}

// ====================== CAMADA 3: ALVO ADAPTATIVO, ROSA vs ROXA & TEORIAS ======================

function obterWinRateTeoria(nomeTeoria) {
  const t = desempenhoTeorias[nomeTeoria];
  if (!t) return 0.5;
  const total = t.acertos + t.erros;
  if (total < 4) return 0.55;
  return t.acertos / total;
}

function avaliarEstrategiaRosaVsRoxa(
  stats,
  padrao,
  armadilha,
  tetos,
  memoriaLonga,
  situacao,
  simulacao,
  inteligenciaModalidades,
  limitacaoNeg,
  limitacaoPos,
  modoCauteloso = false
) {
  const bloqueioEstruturalRosa =
    stats.ambientePoluido ||
    stats.faseExaustao ||
    armadilha.armadilhaDetectada ||
    tetos.trolagemRosaAtiva ||
    limitacaoPos?.falsoPagamentoProvavel ||
    inteligenciaModalidades.forcarModoCauteloso;

  let scoreRosa = 0;
  const sinaisRosa = [];

  const alvoMedia = stats.intervaloMedioPicos ? Math.round(stats.intervaloMedioPicos) : 22;
  const inicioJanela = Math.max(18, Math.min(24, alvoMedia - 3));
  const fimJanela = Math.max(30, alvoMedia + 12);

  if (!bloqueioEstruturalRosa && stats.desdeUltimoPico >= inicioJanela) {
    if (stats.desdeUltimoPico <= fimJanela) {
      scoreRosa += 32;
      sinaisRosa.push(`janela madura (${stats.desdeUltimoPico} velas sem 10x+)`);
    } else if (stats.desdeUltimoPico <= fimJanela + 14) {
      scoreRosa += 24;
      sinaisRosa.push(`janela esticada (${stats.desdeUltimoPico} velas sem 10x+)`);
    }

    if (limitacaoNeg?.atingiuLimiteParaEntrada) {
      scoreRosa += 14;
      sinaisRosa.push(`pós-limite negativo (${limitacaoNeg.limiteEstimado})`);
    }

    if (stats.faseRespiro) {
      scoreRosa += 20;
      sinaisRosa.push('respiro da mesa');
    }

    if (stats.roxasMediasAltas20 >= 3 && stats.densAzuis10 <= 0.48) {
      scoreRosa += 18;
      sinaisRosa.push('base de roxas ativa');
    }

    if (
      (padrao.amostras >= 5 && padrao.taxaRosa10x !== null && padrao.taxaRosa10x >= 0.40) ||
      (memoriaLonga.correspondencias >= 3 && memoriaLonga.taxaRosaHistorica !== null && memoriaLonga.taxaRosaHistorica >= 0.35)
    ) {
      scoreRosa += 16;
      sinaisRosa.push('histórico favorável a rosa');
    }
  }

  const buscarRosa = !bloqueioEstruturalRosa && scoreRosa >= 68 && sinaisRosa.length >= 2;

  const baseRoxa =
    (tetos.mediaRoxa25 * 0.42) +
    (stats.mediaRoxa18 * 0.38) +
    (memoriaLonga.mediaGlobalRoxa * 0.20);

  const fatorModalidadeRoxa = modoCauteloso
    ? (inteligenciaModalidades.fatorAlvoCautelosa || 1.0)
    : (inteligenciaModalidades.fatorAlvoTatica || 1.0);

  const multiplicadorAjusteRoxa = clamp(
    (parametrosAdaptativos.fatorAlvoRoxaGlobal || 1.0) *
      (situacao.fatorAlvoSituacao || 1.0) *
      (simulacao.fatorAlvoSimulacao || 1.0) *
      fatorModalidadeRoxa,
    0.78,
    1.35
  );

  const reducaoCautela = modoCauteloso ? 0.90 : 1.0;

  const tetoRoxaCalibrado = clamp(
    Number((baseRoxa * 1.10 * multiplicadorAjusteRoxa * reducaoCautela).toFixed(2)),
    1.80,
    6.50
  );

  const pisoRoxaCalibrado = clamp(
    Number(Math.min(tetoRoxaCalibrado - 0.30, baseRoxa * 0.82 * multiplicadorAjusteRoxa * reducaoCautela).toFixed(2)),
    1.58,
    Math.max(1.75, tetoRoxaCalibrado - 0.20)
  );

  const alvoPrincipalRoxa = modoCauteloso
    ? Math.max(1.72, Number(pisoRoxaCalibrado.toFixed(2)))
    : Math.max(1.88, Number(((pisoRoxaCalibrado + tetoRoxaCalibrado) / 2).toFixed(2)));

  const fatorRosa = clamp(
    (parametrosAdaptativos.fatorAlvoRosaGlobal || 1.0) *
      (situacao.fatorAlvoSituacao || 1.0) *
      (simulacao.fatorAlvoSimulacao || 1.0) *
      (inteligenciaModalidades.fatorAlvoTatica || 1.0),
    0.80,
    1.35
  );

  let alvoRosa = '10.00x ~ 15.00x (parcial 3.00x)';
  let alvoPrincipalRosa = Number((10.0 * fatorRosa).toFixed(2));
  if (tetos.qtdRosas60 >= 3 && tetos.mediaRosa60 && tetos.mediaRosa60 >= 28 && tetos.maiorRoxa25 >= 5.0) {
    alvoRosa = '15.00x+ (parcial 4.00x~5.00x)';
    alvoPrincipalRosa = Number((15.0 * fatorRosa).toFixed(2));
  }

  return {
    buscarRosa,
    scoreRosa: Math.max(0, Math.min(82, scoreRosa)),
    motivoRosa: sinaisRosa.join(' + '),
    alvoRosa,
    alvoPrincipalRosa,
    alvoRoxa: `${pisoRoxaCalibrado.toFixed(2)}x ~ ${tetoRoxaCalibrado.toFixed(2)}x`,
    alvoPrincipalRoxa
  };
}

function escolherMelhorTeoria(stats, padrao, estrategiaRosa, janela18, limitacaoNeg, limitacaoPos, modoCauteloso = false) {
  const candidatos = [];

  if (limitacaoPos?.falsoPagamentoProvavel) {
    candidatos.push({ nome: 'filtroLimitacaoPositiva', pesoBase: 1.24 });
  }
  if (estrategiaRosa.buscarRosa) {
    candidatos.push({ nome: 'gatilhoRosaEstrutural', pesoBase: 1.25 });
  }
  if (limitacaoNeg?.atingiuLimiteParaEntrada) {
    candidatos.push({ nome: 'limitacaoNegativaTatica', pesoBase: 1.22 });
  }
  if (modoCauteloso) {
    candidatos.push({ nome: 'entradaCautelosaTatica', pesoBase: 1.16 });
  }
  if (stats.faseRespiro && stats.azuisSeguidas >= 1 && stats.azuisSeguidas <= 3) {
    candidatos.push({ nome: 'respiroControladoPosAzuis', pesoBase: 1.15 });
  }
  if (stats.densAzuis20 >= 0.50 && stats.densAzuis10 < 0.50 && !stats.faseExaustao) {
    candidatos.push({ nome: 'cicloLimpoAposExaustao', pesoBase: 1.18 });
  }
  if ((stats.volatilidadeCurta < 0.62 && stats.densAzuis10 < 0.54) || janela18.tendencia18 === 'melhorando') {
    candidatos.push({ nome: 'fluxoHarmonicoTatico', pesoBase: 1.14 });
  }
  if (!stats.ambientePoluido && !stats.faseExaustao) {
    candidatos.push({ nome: 'surfeTetoDinamico', pesoBase: 1.08 });
  }

  if (candidatos.length === 0) {
    const teorias = Object.keys(desempenhoTeorias);
    let melhor = teorias[0];
    let melhorWR = obterWinRateTeoria(melhor);
    for (const t of teorias) {
      const wr = obterWinRateTeoria(t);
      if (wr > melhorWR) {
        melhorWR = wr;
        melhor = t;
      }
    }
    const pesoAprendido = desempenhoTeorias[melhor]?.peso ?? 1.0;
    return { nome: melhor, winRate: melhorWR, bonus: clamp(pesoAprendido, 0.72, 1.35) };
  }

  let escolhido = candidatos[0];
  let melhorScore = obterWinRateTeoria(escolhido.nome) * escolhido.pesoBase * (desempenhoTeorias[escolhido.nome]?.peso ?? 1.0);

  for (const c of candidatos) {
    const pesoAprendido = desempenhoTeorias[c.nome]?.peso ?? 1.0;
    const score = obterWinRateTeoria(c.nome) * c.pesoBase * pesoAprendido;
    if (score > melhorScore) {
      melhorScore = score;
      escolhido = c;
    }
  }

  const wr = obterWinRateTeoria(escolhido.nome);
  const pesoAprendido = desempenhoTeorias[escolhido.nome]?.peso ?? 1.0;
  let bonus = pesoAprendido;
  if (wr >= 0.68) bonus *= 1.08;
  else if (wr >= 0.56) bonus *= 1.03;
  else if (wr < 0.42) bonus *= 0.88;

  return { nome: escolhido.nome, winRate: wr, bonus: clamp(bonus, 0.72, 1.35) };
}

// ====================== FUNÇÃO PRINCIPAL ======================

function analisarHistorico(rawHistory) {
  const historyData = normalizarHistorico(rawHistory);

  if (historyData.length < 25) {
    const inteligenciaInicial = avaliarInteligenciaModalidades();
    const relatorioInicial = {
      statusUltimaAvaliacao: 'COLETA_INICIAL',
      ajusteAlvo: 'Aguardando 25 rodadas para calibrar alvos, cenários e memória situacional.',
      horizonteCurto: 'Sem base suficiente (< 25 velas).',
      horizonteLongo: `Amostra atual: ${historyData.length}/25 rodadas.`,
      simulacao: 'Aguardando massa inicial para simular cenários.',
      inteligenciaModalidades: inteligenciaInicial,
      legenda: 'Modo calibração inicial: coletando histórico para formar memória de curto e longo prazo e simular cenários.'
    };
    const jsonEsperaInicial = {
      acao: 'ESPERA',
      sinal: 'Mapeando o fluxo, tetos e respiração inicial da mesa...',
      motivo: 'Aguardando massa crítica de dados (mínimo de 25 rodadas) para leitura segura de ciclos e padrões.',
      alvo: 'N/A',
      confianca: '0',
      reflexao: 'Aguardando contexto estrutural para iniciar autocrítica e avaliação de risco.',
      nivel_ceticismo: 'alto'
    };
    return formatarRetornoServidor(jsonEsperaInicial, historyData, 'nenhuma', relatorioInicial);
  }

  const ultimaVela = historyData[0];
  const chaveAtual = chaveDaVela(ultimaVela);
  const novaVelaChegou = chaveAtual !== ultimaChaveAnalisada;

  const deuBomUltimaRodada = ultimaVela.mult >= 2.0;
  const caiuAbaixo150 = ultimaVela.mult < 1.5;

  let reflexaoAtual = 'Analisando fluxo natural, limitação de negativas/positivas, janela de 18v e cenários...';
  let statusUltimaAvaliacao = estatisticasAlvo.ultimoStatusAlvo || 'NEUTRO';
  let ajusteAlvoTexto = estatisticasAlvo.ultimoDetalheAlvo || 'Sem ajuste recente de alvo.';

  if (novaVelaChegou && entradaPendenteAvaliacao) {
    const pendente = entradaPendenteAvaliacao;
    const alvoRef = pendente.alvoNumerico || 2.0;
    const bateuAlvo = ultimaVela.mult >= alvoRef;
    const superouComFolga = ultimaVela.mult >= alvoRef * 1.35;

    const resultadoFeedback = bateuAlvo ? 'acerto' : 'erro';
    mapaFeedbackVelas[chaveAtual] = {
      statusFeedback: resultadoFeedback,
      tipoRecomendacao: pendente.tipoRecomendacao || 'OPORTUNIDADE_ROXA',
      rotuloRecomendacao: pendente.rotuloRecomendacao || 'Oportunidade tática em roxa',
      alvoRecomendado: `${alvoRef.toFixed(2)}x`,
      superouAlvo: superouComFolga,
      detalhesSinal: pendente.detalhesSinal || ''
    };
    entradaPendenteAvaliacao = null;

    if (pendente.chaveCircunstancia) {
      registrarCircunstanciaSinal(pendente.chaveCircunstancia, bateuAlvo, superouComFolga, {
        descricao: pendente.resumoCircunstancia || pendente.chaveCircunstancia
      });
    }

    atualizarModalidade(pendente.tipoRecomendacao, bateuAlvo, superouComFolga);
    estatisticasAlvo.avaliacoes = (estatisticasAlvo.avaliacoes || 0) + 1;

    const siglaSelo = pendente.tipoRecomendacao === 'CAUTELOSA' ? '[C]' : '[T]';

    if (bateuAlvo && superouComFolga) {
      estatisticasAlvo.superouAlvo = (estatisticasAlvo.superouAlvo || 0) + 1;
      estatisticasAlvo.bateuAlvo = (estatisticasAlvo.bateuAlvo || 0) + 1;
      statusUltimaAvaliacao = 'SUPEROU_ALVO';

      if (pendente.eraRosa) {
        parametrosAdaptativos.fatorAlvoRosaGlobal = clamp(
          (parametrosAdaptativos.fatorAlvoRosaGlobal || 1.0) * 1.035,
          0.80,
          1.35
        );
      } else {
        parametrosAdaptativos.fatorAlvoRoxaGlobal = clamp(
          (parametrosAdaptativos.fatorAlvoRoxaGlobal || 1.0) * 1.025,
          0.78,
          1.35
        );
      }
      ajusteAlvoTexto = `${siglaSelo} Saiu ${ultimaVela.mult.toFixed(2)}x e superou o alvo de ${alvoRef.toFixed(2)}x (elevando calibração do selo e alvo).`;
    } else if (bateuAlvo) {
      estatisticasAlvo.bateuAlvo = (estatisticasAlvo.bateuAlvo || 0) + 1;
      statusUltimaAvaliacao = 'BATEU_ALVO';
      ajusteAlvoTexto = `${siglaSelo} Saiu ${ultimaVela.mult.toFixed(2)}x e cumpriu o alvo de ${alvoRef.toFixed(2)}x (calibração consolidada).`;
    } else {
      estatisticasAlvo.abaixoAlvo = (estatisticasAlvo.abaixoAlvo || 0) + 1;
      statusUltimaAvaliacao = deuBomUltimaRodada ? 'FICOU_ABAIXO_DO_ALVO' : 'FALHOU_ALVO';

      if (pendente.eraRosa) {
        parametrosAdaptativos.fatorAlvoRosaGlobal = clamp(
          (parametrosAdaptativos.fatorAlvoRosaGlobal || 1.0) * 0.95,
          0.80,
          1.35
        );
      } else {
        parametrosAdaptativos.fatorAlvoRoxaGlobal = clamp(
          (parametrosAdaptativos.fatorAlvoRoxaGlobal || 1.0) * 0.94,
          0.78,
          1.35
        );
      }
      ajusteAlvoTexto = deuBomUltimaRodada
        ? `${siglaSelo} Pagou ${ultimaVela.mult.toFixed(2)}x mas ficou abaixo do alvo ${alvoRef.toFixed(2)}x (ajustando alvo do selo).`
        : `${siglaSelo} Quebrou em ${ultimaVela.mult.toFixed(2)}x antes do alvo ${alvoRef.toFixed(2)}x (reduzindo alvo do selo).`;
    }

    estatisticasAlvo.ultimoStatusAlvo = statusUltimaAvaliacao;
    estatisticasAlvo.ultimoDetalheAlvo = ajusteAlvoTexto;
  }

  if (novaVelaChegou && ultimosSinaisEmitidos.length > 0) {
    ultimaChaveAnalisada = chaveAtual;
    const ultimoSinal = ultimosSinaisEmitidos[ultimosSinaisEmitidos.length - 1];

    if (ultimoSinal.tipoAcao === 'ENTRADA') {
      esperasConsecutivas = 0;
      const alvoSinal = ultimoSinal.alvoNumerico || 2.0;
      const bateuAlvoSinal = ultimaVela.mult >= alvoSinal;
      const superouAlvoSinal = ultimaVela.mult >= alvoSinal * 1.35;
      const siglaSinal = ultimoSinal.tipoRecomendacao === 'CAUTELOSA' ? '[C]' : '[T]';

      registrarResultadoSinalRecente({
        tipoAcao: 'ENTRADA',
        tipoRecomendacao: ultimoSinal.tipoRecomendacao,
        assinatura: ultimoSinal.snapshotContexto?.assinatura || ultimoContextoEntrada || '',
        acertou: Boolean(bateuAlvoSinal),
        mult: ultimaVela.mult
      });

      if (ultimoSinal.snapshotContexto) {
        registrarEpisodioOrganico(
          ultimoSinal.snapshotContexto,
          ultimaVela.mult,
          alvoSinal,
          bateuAlvoSinal,
          superouAlvoSinal,
          ultimoSinal.tipoRecomendacao
        );
      }

      if (bateuAlvoSinal) {
        acertosConsecutivos++;
        errosConsecutivos = 0;
        if (desempenhoTeorias[ultimoSinal.teoriaUsada]) {
          desempenhoTeorias[ultimoSinal.teoriaUsada].acertos++;
          if (superouAlvoSinal) {
            desempenhoTeorias[ultimoSinal.teoriaUsada].superacoes =
              (desempenhoTeorias[ultimoSinal.teoriaUsada].superacoes || 0) + 1;
          }
          desempenhoTeorias[ultimoSinal.teoriaUsada].peso = clamp(
            (desempenhoTeorias[ultimoSinal.teoriaUsada].peso ?? 1.0) * (superouAlvoSinal ? 1.05 : 1.035),
            0.72,
            1.35
          );
        }
        if (ultimoContextoEntrada) {
          registrarResultadoSituacao(
            ultimoContextoEntrada,
            'ENTRADA',
            true,
            superouAlvoSinal,
            false
          );
        }
        parametrosAdaptativos.sensibilidadeQuebra150 = clamp(
          parametrosAdaptativos.sensibilidadeQuebra150 * 0.985,
          0.78,
          1.35
        );
        reflexaoAtual = `Autocrítica Positiva ${siglaSinal}: ${ultimaVela.mult.toFixed(2)}x atingiu alvo ${alvoSinal.toFixed(2)}x [${acertosConsecutivos} acerto(s)].`;
      } else {
        errosConsecutivos++;
        acertosConsecutivos = 0;
        if (desempenhoTeorias[ultimoSinal.teoriaUsada]) {
          desempenhoTeorias[ultimoSinal.teoriaUsada].erros++;
          desempenhoTeorias[ultimoSinal.teoriaUsada].peso = clamp(
            (desempenhoTeorias[ultimoSinal.teoriaUsada].peso ?? 1.0) * (errosConsecutivos >= 2 ? 0.91 : 0.95),
            0.72,
            1.35
          );
        }
        if (caiuAbaixo150) {
          parametrosAdaptativos.sensibilidadeQuebra150 = clamp(
            parametrosAdaptativos.sensibilidadeQuebra150 * 1.04,
            0.78,
            1.35
          );
        }
        if (ultimoContextoEntrada) {
          assinaturasErros.push(ultimoContextoEntrada);
          if (assinaturasErros.length > 90) assinaturasErros.shift();
          registrarResultadoSituacao(ultimoContextoEntrada, 'ENTRADA', false, false, true);
        }
        reflexaoAtual = `Autocrítica de Erro ${siglaSinal}: Saiu ${ultimaVela.mult.toFixed(2)}x vs alvo ${alvoSinal.toFixed(2)}x [${errosConsecutivos} erro(s) seguido(s)].`;
      }
    } else {
      esperasConsecutivas++;
      const esperaDefendeuBem = !deuBomUltimaRodada || caiuAbaixo150;
      registrarResultadoSinalRecente({
        tipoAcao: 'ESPERA',
        tipoRecomendacao: 'ESPERA',
        assinatura: ultimoSinal.snapshotContexto?.assinatura || ultimaSituacaoAvaliada || '',
        acertou: esperaDefendeuBem,
        mult: ultimaVela.mult
      });

      if (ultimaSituacaoAvaliada) {
        registrarResultadoSituacao(ultimaSituacaoAvaliada, 'ESPERA', esperaDefendeuBem, false, false);
      }
      if (deuBomUltimaRodada && esperasConsecutivas >= 2) {
        indiceCeticismo = Math.max(0.84, indiceCeticismo - 0.045);
        parametrosAdaptativos.limiarEntradaCautelosa = clamp(
          (parametrosAdaptativos.limiarEntradaCautelosa || 46) - 1,
          42,
          54
        );
      }
      statusUltimaAvaliacao = deuBomUltimaRodada ? 'ESPERA_COM_ALTA' : 'ESPERA_PROTEGEU';
      ajusteAlvoTexto = deuBomUltimaRodada
        ? `Espera observou ${ultimaVela.mult.toFixed(2)}x (destravando abertura para oportunidades).`
        : `Espera protegeu em ${ultimaVela.mult.toFixed(2)}x.`;

      reflexaoAtual = deuBomUltimaRodada
        ? `Reflexão Tática: Espera seguida de ${ultimaVela.mult.toFixed(2)}x (ajustando seletividade).`
        : `Reflexão Tática: Defesa mantida em ${ultimaVela.mult.toFixed(2)}x.`;
    }

    historicoReflexoes.push({ rodada: historyData.length, texto: reflexaoAtual });
    if (historicoReflexoes.length > 12) historicoReflexoes.shift();

    if (deuBomUltimaRodada) {
      if (ultimaVela.mult >= 10.0) {
        indiceCeticismo = Math.min(1.24, indiceCeticismo + 0.015);
      } else {
        const alivio = acertosConsecutivos >= 2 ? 0.05 : 0.03;
        indiceCeticismo = Math.max(0.84, indiceCeticismo - alivio);
      }
    } else {
      const penalidadeErro = errosConsecutivos >= 2 ? 0.075 : 0.04;
      indiceCeticismo = Math.min(1.30, indiceCeticismo + penalidadeErro);
    }

    salvarEstado({
      desempenhoTeorias,
      desempenhoModalidades,
      memoriaSituacoes,
      memoriaCircunstancias,
      episodiosMemoria,
      historicoResultadosSinais,
      indiceCeticismo,
      errosConsecutivos,
      acertosConsecutivos,
      esperasConsecutivas,
      assinaturasErros,
      parametrosAdaptativos,
      estatisticasAlvo
    });
  }

  const limitacaoNeg = analisarLimitacaoNegativas(historyData);
  const limitacaoPos = analisarLimitacaoPositivas(historyData);
  const janela18 = analisarJanela18(historyData);
  const memoriaLonga = analisarHistoricoCompleto(historyData, janela18);
  const stats = calcularEstatisticasBasicas(historyData, janela18, limitacaoNeg);
  const tetos = analisarTetosETrolagem(historyData);
  const armadilha = detectarArmadilhasEFalsosPagamentos(historyData, tetos, janela18, limitacaoNeg, limitacaoPos);
  const padrao = buscarPadroesSemelhantes(historyData, 8, 0.75);
  const assinaturaPrevia = gerarAssinaturaContexto(stats, tetos, false);
  const situacaoPrevia = avaliarSituacaoAtual(assinaturaPrevia, limitacaoNeg);
  const episodica = consultarMemoriaEpisodica(stats, assinaturaPrevia);
  const inteligenciaModalidades = avaliarInteligenciaModalidades();

  const sentidoCritico = avaliarSentidoCritico(
    stats,
    janela18,
    memoriaLonga,
    padrao,
    episodica,
    tetos,
    limitacaoNeg,
    limitacaoPos
  );

  const simulacao = simularCenariosFuturos(
    historyData,
    stats,
    janela18,
    armadilha,
    tetos,
    padrao,
    situacaoPrevia,
    sentidoCritico,
    limitacaoNeg,
    limitacaoPos
  );

  const fadigaRitmo = avaliarFadigaERitmoRecente(stats, janela18, assinaturaPrevia, limitacaoNeg, limitacaoPos);

  const confluenciaCautelosa =
    !armadilha.armadilhaDetectada &&
    !stats.faseExaustao &&
    !limitacaoPos.falsoPagamentoProvavel &&
    simulacao.cenarioProvavel !== 'QUEBRA' &&
    (stats.azuisSeguidas <= 2 || limitacaoNeg.atingiuLimiteParaEntrada) &&
    janela18.mediaRoxa18 >= 2.50 &&
    janela18.densAzuis18 <= 0.58;

  const estrategiaRosa = avaliarEstrategiaRosaVsRoxa(
    stats,
    padrao,
    armadilha,
    tetos,
    memoriaLonga,
    situacaoPrevia,
    simulacao,
    inteligenciaModalidades,
    limitacaoNeg,
    limitacaoPos,
    confluenciaCautelosa
  );

  const assinaturaAtual = gerarAssinaturaContexto(stats, tetos, estrategiaRosa.buscarRosa);
  const situacao = avaliarSituacaoAtual(assinaturaAtual, limitacaoNeg);
  const teoriaEscolhida = escolherMelhorTeoria(stats, padrao, estrategiaRosa, janela18, limitacaoNeg, limitacaoPos, confluenciaCautelosa);
  const preConfirmacao = avaliarPreConfirmacao(historyData, stats, janela18, padrao, memoriaLonga, situacao, limitacaoNeg, limitacaoPos);

  const circCandidataTatica = avaliarCircunstanciaAtual('OPORTUNIDADE_ROXA', simulacao, limitacaoNeg, limitacaoPos, janela18.tendencia18);
  const circCandidataCautelosa = avaliarCircunstanciaAtual('CAUTELOSA', simulacao, limitacaoNeg, limitacaoPos, janela18.tendencia18);

  let acaoDecidida = 'ENTRADA';
  let tipoRecomendacao = estrategiaRosa.buscarRosa ? 'ROSA' : 'OPORTUNIDADE_ROXA';
  let rotuloRecomendacao = estrategiaRosa.buscarRosa ? 'Oportunidade tática em ROSA' : 'Oportunidade tática em roxa';
  let teoriaUtilizada = teoriaEscolhida.nome;
  let sinalTexto = `Oportunidade tática em roxa (18v roxa média: ${janela18.mediaRoxa18.toFixed(2)}x | azul média: ${janela18.mediaAzul18.toFixed(2)}x).`;
  let motivoTexto = `Janela de 18v em tendência ${janela18.tendencia18} (azuis: ${(janela18.densAzuis18 * 100).toFixed(0)}%; <1.50x: ${janela18.quebrasAbaixo150_18}/${janela18.tamanho}). Base: ${memoriaLonga.totalVelas} velas.`;
  let alvoTexto = estrategiaRosa.alvoRoxa;
  let alvoNumericoAtual = estrategiaRosa.alvoPrincipalRoxa;
  let confiancaNumerica = 72;
  let nivelCeticismoStr = 'moderado';
  let circunstanciaAtiva = circCandidataTatica;

  if (estrategiaRosa.buscarRosa) {
    teoriaUtilizada = 'gatilhoRosaEstrutural';
    alvoTexto = estrategiaRosa.alvoRosa;
    alvoNumericoAtual = estrategiaRosa.alvoPrincipalRosa;
    sinalTexto = `Oportunidade tática para ROSA (${estrategiaRosa.motivoRosa || 'janela estrutural'}).`;
    confiancaNumerica = 76;
  }

  if (armadilha.armadilhaDetectada) {
    acaoDecidida = 'ESPERA';
    tipoRecomendacao = 'ESPERA';
    rotuloRecomendacao = 'Espera';
    teoriaUtilizada = 'nenhuma';
    sinalTexto = 'Armadilha ou falso pagamento detectado — aguardando estabilização.';
    motivoTexto = `Alerta: ${armadilha.motivos.join('; ')}. Preservando banca até estabilização.`;
    alvoTexto = 'N/A';
    alvoNumericoAtual = null;
    confiancaNumerica = Math.max(24, 44 - Math.round(armadilha.severidade * 0.16));
    nivelCeticismoStr = 'alto';
  } else if (limitacaoPos.falsoPagamentoProvavel) {
    acaoDecidida = 'ESPERA';
    tipoRecomendacao = 'ESPERA';
    rotuloRecomendacao = 'Espera';
    teoriaUtilizada = 'filtroLimitacaoPositiva';
    sinalTexto = 'Limite de entregas positivas atingido — provável falso pagamento, melhor aguardar.';
    motivoTexto = `${limitacaoPos.resumo}. Evitando insistir em sequência positiva esticada.`;
    alvoTexto = 'N/A';
    alvoNumericoAtual = null;
    confiancaNumerica = 35;
    nivelCeticismoStr = 'alto';
  } else if (stats.faseExaustao || stats.ambientePoluido) {
    acaoDecidida = 'ESPERA';
    tipoRecomendacao = 'ESPERA';
    rotuloRecomendacao = 'Espera';
    teoriaUtilizada = 'nenhuma';
    sinalTexto = stats.faseExaustao
      ? 'Ciclo de exaustão na mesa — aguardando respiro real.'
      : 'Mesa poluída / alta pressão de velas baixas ou volatilidade.';
    motivoTexto = stats.faseExaustao
      ? `Exaustão detectada (${stats.azuisSeguidas} azuis seguidas; ${(stats.densAzuis10 * 100).toFixed(0)}% azuis nas últimas 10).`
      : `Mesa poluída (${(stats.densAzuis10 * 100).toFixed(0)}% azuis nas últimas 10; ${stats.quebrasSecas10}/10 quebras secas).`;
    alvoTexto = 'N/A';
    alvoNumericoAtual = null;
    confiancaNumerica = 32;
    nivelCeticismoStr = 'alto';
  } else if (situacao.forcarEspera) {
    acaoDecidida = 'ESPERA';
    tipoRecomendacao = 'ESPERA';
    rotuloRecomendacao = 'Espera';
    teoriaUtilizada = 'nenhuma';
    sinalTexto = 'Contexto com histórico recorrente de falha — priorizando espera.';
    motivoTexto = `Aprendizado situacional (${situacao.resumo || assinaturaAtual}) recomenda cautela.`;
    alvoTexto = 'N/A';
    alvoNumericoAtual = null;
    confiancaNumerica = 36;
    nivelCeticismoStr = 'alto';
  } else {
    let scoreBase = estrategiaRosa.buscarRosa ? 65 : 60;

    if (stats.azuisSeguidas === 0 && !limitacaoPos.atingiuLimitePositivo) scoreBase += 8;
    else if (stats.azuisSeguidas === 1) scoreBase += 5;
    if (janela18.densAzuis18 < 0.45) scoreBase += 8;
    if (janela18.mediaRoxa18 >= 2.80) scoreBase += 7;
    if (janela18.tendencia18 === 'melhorando' && !limitacaoPos.atingiuLimitePositivo) scoreBase += 8;
    if (stats.faseRespiro && !limitacaoPos.atingiuLimitePositivo) scoreBase += 9;
    if (stats.mesaSaudavel) scoreBase += 5;
    if (ultimaVela.mult >= 2.0 && ultimaVela.mult < 8.0 && !limitacaoPos.atingiuLimitePositivo) scoreBase += 5;

    if (limitacaoNeg.ajusteScoreLimitacao !== 0) {
      scoreBase += limitacaoNeg.ajusteScoreLimitacao;
      motivoTexto += ` ${limitacaoNeg.resumo} (${limitacaoNeg.ajusteScoreLimitacao > 0 ? '+' : ''}${limitacaoNeg.ajusteScoreLimitacao} pts).`;
    }

    if (limitacaoPos.ajusteScorePositivo !== 0) {
      scoreBase += limitacaoPos.ajusteScorePositivo;
      motivoTexto += ` ${limitacaoPos.resumo} (${limitacaoPos.ajusteScorePositivo} pts).`;
    }

    if (estrategiaRosa.buscarRosa) {
      scoreBase += inteligenciaModalidades.ajusteScoreTatica;
    } else if (inteligenciaModalidades.forcarModoCauteloso) {
      scoreBase += inteligenciaModalidades.ajusteScoreCautelosa;
    } else {
      scoreBase += inteligenciaModalidades.ajusteScoreTatica;
    }

    if (fadigaRitmo.ajusteLiquido !== 0) {
      scoreBase += fadigaRitmo.ajusteLiquido;
      motivoTexto += ` ${fadigaRitmo.resumo}.`;
    }

    if (situacao.ajusteScore !== 0) {
      scoreBase += situacao.ajusteScore;
      if (situacao.resumo) {
        motivoTexto += ` [${situacao.resumo}: ${situacao.ajusteScore > 0 ? '+' : ''}${situacao.ajusteScore} pts].`;
      }
    }

    if (episodica.ajusteScore !== 0) {
      scoreBase += episodica.ajusteScore;
      motivoTexto += ` Memória episódica (${episodica.resumo}; ${episodica.ajusteScore > 0 ? '+' : ''}${episodica.ajusteScore} pts).`;
    }

    scoreBase += sentidoCritico.ajusteCritico;
    motivoTexto += ` ${sentidoCritico.resumo} (${sentidoCritico.ajusteCritico > 0 ? '+' : ''}${sentidoCritico.ajusteCritico} pts).`;

    scoreBase += simulacao.ajusteSimulacao;
    motivoTexto += ` ${simulacao.resumo} (${simulacao.ajusteSimulacao > 0 ? '+' : ''}${simulacao.ajusteSimulacao} pts).`;

    scoreBase += preConfirmacao.ajuste;
    if (preConfirmacao.preConfirmada) {
      motivoTexto += ` Pré-confirmado (${preConfirmacao.resumo}; ${preConfirmacao.ajuste > 0 ? '+' : ''}${preConfirmacao.ajuste} pts).`;
    } else if (preConfirmacao.ajuste !== 0) {
      motivoTexto += ` Pré-leitura (${preConfirmacao.resumo}; ${preConfirmacao.ajuste > 0 ? '+' : ''}${preConfirmacao.ajuste} pts).`;
    }

    if (janela18.riscoQuebra150 > 0) {
      scoreBase -= janela18.riscoQuebra150;
      motivoTexto += ` Risco <1.50x na janela de 18v (-${janela18.riscoQuebra150} pts).`;
    }

    if (ultimaVela.mult >= 35.0) {
      scoreBase -= 5;
      motivoTexto += ` Pós-pico alto (${ultimaVela.mult.toFixed(2)}x) com atenção moderada.`;
    }

    if (memoriaLonga.impactoScoreTotal !== 0) {
      scoreBase += memoriaLonga.impactoScoreTotal;
      if (memoriaLonga.correspondencias >= 2 && memoriaLonga.taxa2xHistorica !== null) {
        motivoTexto += ` Memória longa (${memoriaLonga.correspondencias} padrões; 2x: ${(memoriaLonga.taxa2xHistorica * 100).toFixed(0)}%; ${memoriaLonga.impactoScoreTotal > 0 ? '+' : ''}${memoriaLonga.impactoScoreTotal} pts).`;
      } else {
        motivoTexto += ` Ajuste histórico global (${memoriaLonga.impactoScoreTotal > 0 ? '+' : ''}${memoriaLonga.impactoScoreTotal} pts).`;
      }
    }

    if (padrao.amostras >= 3 && padrao.taxaPagou2x !== null) {
      const ajustePadrao = Math.round((padrao.taxaPagou2x - 0.5) * 18);
      scoreBase += ajustePadrao;
    }

    if (circCandidataTatica.ajusteScore !== 0 && !estrategiaRosa.buscarRosa) {
      scoreBase += circCandidataTatica.ajusteScore;
      motivoTexto += ` ${circCandidataTatica.resumo} (${circCandidataTatica.ajusteScore > 0 ? '+' : ''}${circCandidataTatica.ajusteScore} pts).`;
    }

    scoreBase = scoreBase * teoriaEscolhida.bonus / clamp(indiceCeticismo, 0.84, 1.30);
    confiancaNumerica = clamp(Math.round(scoreBase), 24, 96);

    const limiarCautela = clamp(
      (parametrosAdaptativos.limiarEntradaCautelosa || 46) +
        (inteligenciaModalidades.penalizarCautelosa ? 3 : 0) +
        (fadigaRitmo.exigirConfirmacaoForte && !limitacaoNeg.atingiuLimiteParaEntrada ? 3 : 0),
      42,
      58
    );

    const bloqueioPorFadigaSemRitmo =
      fadigaRitmo.exigirConfirmacaoForte &&
      !fadigaRitmo.ritmoCurtoSaudavel &&
      !limitacaoNeg.atingiuLimiteParaEntrada &&
      confiancaNumerica < 62;

    const exigeCautelaPorModalidade =
      !estrategiaRosa.buscarRosa &&
      inteligenciaModalidades.forcarModoCauteloso &&
      !inteligenciaModalidades.penalizarCautelosa;

    const recuoCompensaMaisQueTatica =
      !estrategiaRosa.buscarRosa &&
      circCandidataTatica.compensacaoRecuar &&
      (!circCandidataCautelosa.compensacaoRecuar || (circCandidataCautelosa.taxaAcerto ?? 0) > (circCandidataTatica.taxaAcerto ?? 0));

    if (confiancaNumerica < limiarCautela || bloqueioPorFadigaSemRitmo) {
      acaoDecidida = 'ESPERA';
      tipoRecomendacao = 'ESPERA';
      rotuloRecomendacao = 'Espera';
      teoriaUtilizada = 'nenhuma';
      sinalTexto = bloqueioPorFadigaSemRitmo
        ? 'Sequência de falhas ou limite de positivas — aguardando confirmação limpa.'
        : 'Confluência insuficiente no momento — aguardando confirmação.';
      alvoTexto = 'N/A';
      alvoNumericoAtual = null;
      nivelCeticismoStr = 'alto';
    } else if (
      confiancaNumerica < 63 ||
      simulacao.cenarioProvavel !== 'CONTINUIDADE' ||
      limitacaoPos.atingiuLimitePositivo ||
      exigeCautelaPorModalidade ||
      recuoCompensaMaisQueTatica ||
      (fadigaRitmo.exigirConfirmacaoForte && !limitacaoNeg.atingiuLimiteParaEntrada)
    ) {
      nivelCeticismoStr = 'moderado';
      tipoRecomendacao = 'CAUTELOSA';
      rotuloRecomendacao = 'Entrada cautelosa';
      circunstanciaAtiva = circCandidataCautelosa;

      if (circCandidataCautelosa.ajusteScore !== 0) {
        confiancaNumerica = clamp(confiancaNumerica + Math.round(circCandidataCautelosa.ajusteScore * 0.5), 24, 96);
      }

      const alvoCurto = Math.max(
        1.72,
        Number((alvoNumericoAtual * 0.90 * (inteligenciaModalidades.fatorAlvoCautelosa || 1.0)).toFixed(2))
      );
      alvoNumericoAtual = alvoCurto;
      if (!estrategiaRosa.buscarRosa) {
        alvoTexto = `${alvoCurto.toFixed(2)}x (alvo cauteloso / proteção de banca)`;
      }
      const sufixoSelo = exigeCautelaPorModalidade
        ? ' | selo [T] em ajuste, priorizando [C]'
        : recuoCompensaMaisQueTatica
          ? ' | histórico circunstancial favorece cautela [C] vs [T]'
          : '';
      sinalTexto = `Entrada cautelosa (${estrategiaRosa.buscarRosa ? 'ROSA' : 'ROXA'}) — ${simulacao.resumo}${sufixoSelo}.`;
    } else {
      nivelCeticismoStr = 'baixo';
      circunstanciaAtiva = circCandidataTatica;
      if (limitacaoNeg.atingiuLimiteParaEntrada && !estrategiaRosa.buscarRosa) {
        tipoRecomendacao = 'PRE_CONFIRMADA_ROXA';
        rotuloRecomendacao = 'Entrada pré-confirmada em ROXA';
        sinalTexto = `Entrada pré-confirmada em ROXA (${limitacaoNeg.resumo}).`;
      } else if (preConfirmacao.preConfirmada && !estrategiaRosa.buscarRosa) {
        tipoRecomendacao = 'PRE_CONFIRMADA_ROXA';
        rotuloRecomendacao = 'Entrada pré-confirmada em ROXA';
        sinalTexto = `Entrada pré-confirmada em ROXA (${preConfirmacao.resumo}).`;
      } else if (!estrategiaRosa.buscarRosa) {
        tipoRecomendacao = 'OPORTUNIDADE_ROXA';
        rotuloRecomendacao = 'Oportunidade tática em roxa';
      }
    }
  }

  const detalhesSinalFormatado = acaoDecidida === 'ENTRADA'
    ? `${sinalTexto} | ${circunstanciaAtiva?.resumo || ''}`
    : '';

  const snapshotAtual = {
    assinatura: assinaturaAtual,
    regime: stats.faseExaustao ? 'EXAUST' : stats.faseRespiro ? 'RESPIRO' : 'FLUXO',
    densAzuis10: stats.densAzuis10,
    mediaRoxa18: janela18.mediaRoxa18,
    volatilidadeCurta: stats.volatilidadeCurta
  };

  if (novaVelaChegou) {
    ultimaSituacaoAvaliada = assinaturaAtual;
    if (acaoDecidida === 'ENTRADA') {
      ultimoContextoEntrada = assinaturaAtual;
      entradaPendenteAvaliacao = {
        teoriaUsada: teoriaUtilizada,
        alvo: alvoTexto,
        alvoNumerico: alvoNumericoAtual || extrairAlvoNumerico(alvoTexto, estrategiaRosa.buscarRosa),
        eraRosa: Boolean(estrategiaRosa.buscarRosa),
        tipoRecomendacao,
        rotuloRecomendacao,
        chaveCircunstancia: circunstanciaAtiva?.chave || null,
        resumoCircunstancia: circunstanciaAtiva?.resumo || '',
        detalhesSinal: detalhesSinalFormatado
      };
    } else {
      ultimoContextoEntrada = null;
      entradaPendenteAvaliacao = null;
    }

    ultimosSinaisEmitidos.push({
      tipoAcao: acaoDecidida,
      tipoRecomendacao,
      teoriaUsada: teoriaUtilizada,
      alvoNumerico: alvoNumericoAtual,
      snapshotContexto: snapshotAtual,
      timestamp: Date.now()
    });
    if (ultimosSinaisEmitidos.length > 50) {
      ultimosSinaisEmitidos.shift();
    }
  }

  const horizonteCurto = `18v: média roxa ${janela18.mediaRoxa18.toFixed(2)}x, média azul ${janela18.mediaAzul18.toFixed(2)}x, azuis ${(janela18.densAzuis18 * 100).toFixed(0)}%, tendência ${janela18.tendencia18} (peso ${sentidoCritico.pesoCurto}).`;
  const horizonteLongo = `Histórico (${memoriaLonga.totalVelas} velas, peso ${sentidoCritico.pesoLongo}): 2x global ${(memoriaLonga.taxaGlobal2x * 100).toFixed(0)}%, roxa média ${memoriaLonga.mediaGlobalRoxa.toFixed(2)}x | Alvos: ${estatisticasAlvo.avaliacoes} (${estatisticasAlvo.bateuAlvo} batidos, ${estatisticasAlvo.superouAlvo} superados).`;
  const legenda = `${statusUltimaAvaliacao} | ${ajusteAlvoTexto} | ${limitacaoNeg.resumo} | ${limitacaoPos.resumo} | ${fadigaRitmo.resumo} | ${inteligenciaModalidades.resumo} | ${simulacao.resumo} | ${circunstanciaAtiva?.resumo || ''} | Curto: ${horizonteCurto} | Longo: ${horizonteLongo}`;

  const relatorioTatico = {
    statusUltimaAvaliacao,
    ajusteAlvo: ajusteAlvoTexto,
    horizonteCurto,
    horizonteLongo,
    limitacao: limitacaoNeg,
    limitacaoNegativa: limitacaoNeg,
    limitacaoPositiva: limitacaoPos,
    sentidoCritico,
    simulacao,
    fadigaRitmo,
    inteligenciaModalidades,
    circunstanciaAtiva,
    tipoRecomendacao,
    rotuloRecomendacao,
    detalhesSinal: detalhesSinalFormatado,
    fatoresAlvo: {
      fatorRoxaGlobal: Number((parametrosAdaptativos.fatorAlvoRoxaGlobal || 1.0).toFixed(2)),
      fatorRosaGlobal: Number((parametrosAdaptativos.fatorAlvoRosaGlobal || 1.0).toFixed(2)),
      fatorCautelosa: Number((inteligenciaModalidades.fatorAlvoCautelosa || 1.0).toFixed(2)),
      fatorTatica: Number((inteligenciaModalidades.fatorAlvoTatica || 1.0).toFixed(2)),
      fatorSituacaoAtual: Number((situacao.fatorAlvoSituacao || 1.0).toFixed(2)),
      fatorSimulacao: Number((simulacao.fatorAlvoSimulacao || 1.0).toFixed(2)),
      alvoNumericoSugerido: alvoNumericoAtual
    },
    legenda
  };

  return formatarRetornoServidor(
    {
      acao: acaoDecidida,
      sinal: sinalTexto,
      motivo: motivoTexto,
      alvo: alvoTexto,
      confianca: String(confiancaNumerica),
      reflexao: reflexaoAtual,
      nivel_ceticismo: nivelCeticismoStr
    },
    historyData,
    teoriaUtilizada,
    relatorioTatico
  );
}

module.exports = {
  analisarHistorico
};
