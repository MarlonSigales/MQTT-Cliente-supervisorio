/**
 * © 2026 Supervisório MQTT — InstAgri, Laboratório de Instrumentação Agrícola (Engenharia Agrícola, UFPel). Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE).
 *
 * MODELO DE DADOS: projeto → plantas → áreas → equipamentos → variáveis (tópicos), comandos, publicações por equação,
 * controladores e sinótico. Toda leitura/gravação da configuração passa pelo objeto SUP. Os valores em tempo real ficam
 * em RT (runtime.js) e o histórico no IndexedDB (historico.js); aqui é só a configuração.
 * Mudou a estrutura: subir SUP_VERSAO e completar normalizarProjeto.
 */

'use strict';

const SUP_VERSAO = 1;
const SUP_FORMATO = 'supervisorio-mqtt';
const SUP_CHAVE = 'sup_projeto_v1';
const SUP_CHAVE_SENHAS = 'sup_senhas_v1';

// ---------------------------------------------------------------- utilidades
function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const escAttr = esc;
function uid(pre = 'id') { return pre + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
function lista(x) { return Array.isArray(x) ? x : []; }
function num(x, padrao = null) { const n = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : Number(x); return Number.isFinite(n) ? n : padrao; }
function texto(x, padrao = '') { return x == null ? padrao : String(x); }
function clonar(o) { return JSON.parse(JSON.stringify(o)); }
function nomeSeguro(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sem-nome';
}
/** Nome de variável para as equações: "Temperatura do silo 1" → temperatura_silo_1 */
function nomeVariavel(s) {
    const pare = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'o', 'a', 'em', 'no', 'na']);
    let v = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(p => p && !pare.has(p)).join('_');
    if (!v) v = 'var';
    if (/^[0-9]/.test(v)) v = 'v_' + v;
    return v.slice(0, 40);
}
function variavelUnica(base, usadas) {
    let v = nomeVariavel(base), i = 2;
    const raiz = v;
    while (usadas.has(v) || NOMES_RESERVADOS.has(v)) v = raiz + '_' + (i++);
    usadas.add(v);
    return v;
}
const NOMES_RESERVADOS = new Set(['pi', 'e', 't', 'dt', 'hora', 'dia', 'se', 'if', 'true', 'false', 'verdadeiro', 'falso']);

function formatarNumero(v, dec = 1) {
    if (v == null || !Number.isFinite(v)) return '—';
    return v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
function formatarDuracao(seg) {
    seg = Math.max(0, Math.round(seg || 0));
    const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60);
    if (h >= 1) return `${h.toLocaleString('pt-BR')} h ${String(m).padStart(2, '0')} min`;
    if (m >= 1) return `${m} min ${String(seg % 60).padStart(2, '0')} s`;
    return `${seg} s`;
}
function dataHora(t) { return t ? new Date(t).toLocaleString('pt-BR') : '—'; }
function horaCurta(t) { return t ? new Date(t).toLocaleTimeString('pt-BR') : '—'; }
function diaISO(t) { const d = new Date(t); const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }

// ---------------------------------------------------------------- tipos de variável (ícones em icones.js)
/**
 * Cada tipo define unidade, casas decimais, faixa típica (para a barra analógica, ISA-101) e palavras que o identificam
 * no nome do tópico (usado pela descoberta de tópicos para pré-preencher).
 */
const TIPOS_VAR = {
    temperatura: { nome: 'Temperatura', un: '°C', dec: 1, faixa: [0, 60], palavras: ['temp', 'temperatura', 'tmp', 't_'] },
    umidade: { nome: 'Umidade relativa', un: '%', dec: 1, faixa: [0, 100], palavras: ['umid', 'ur', 'rh', 'hum'] },
    umidade_grao: { nome: 'Umidade do grão', un: '% b.u.', dec: 1, faixa: [10, 30], palavras: ['umidade_grao', 'ug', 'moisture'] },
    orvalho: { nome: 'Ponto de orvalho', un: '°C', dec: 1, faixa: [-10, 40], palavras: ['orvalho', 'dew', 'td'] },
    co2: { nome: 'CO₂', un: 'ppm', dec: 0, faixa: [300, 5000], palavras: ['co2', 'carbono'] },
    pressao: { nome: 'Pressão', un: 'kPa', dec: 2, faixa: [0, 200], palavras: ['press', 'pressao', 'bar', 'kpa', 'pa_'] },
    peso: { nome: 'Peso', un: 'kg', dec: 1, faixa: [0, 1000], palavras: ['peso', 'massa', 'kg', 'weight', 'balanca', 'load'] },
    volume: { nome: 'Volume', un: 'm³', dec: 2, faixa: [0, 100], palavras: ['volume', 'vol', 'm3'] },
    nivel: { nome: 'Nível', un: '%', dec: 1, faixa: [0, 100], palavras: ['nivel', 'level'] },
    vazao: { nome: 'Vazão', un: 't/h', dec: 1, faixa: [0, 100], palavras: ['vazao', 'flow', 'fluxo'] },
    velocidade: { nome: 'Velocidade', un: 'm/s', dec: 2, faixa: [0, 10], palavras: ['vel', 'speed', 'velocidade'] },
    rotacao: { nome: 'Rotação', un: 'rpm', dec: 0, faixa: [0, 1800], palavras: ['rpm', 'rotacao', 'rot'] },
    aceleracao: { nome: 'Aceleração', un: 'm/s²', dec: 2, faixa: [0, 20], palavras: ['acel', 'accel', 'vib', 'g_'] },
    potencia: { nome: 'Potência', un: 'kW', dec: 2, faixa: [0, 50], palavras: ['pot', 'power', 'kw', 'watt'] },
    energia: { nome: 'Energia', un: 'kWh', dec: 1, faixa: [0, 1000], palavras: ['energia', 'kwh', 'energy'] },
    corrente: { nome: 'Corrente', un: 'A', dec: 1, faixa: [0, 50], palavras: ['corr', 'current', 'amp', 'i_', 'ia', 'ib', 'ic'] },
    tensao: { nome: 'Tensão', un: 'V', dec: 0, faixa: [0, 440], palavras: ['tens', 'volt', 'v_', 'va', 'vb', 'vc'] },
    fp: { nome: 'Fator de potência', un: '', dec: 2, faixa: [0, 1], palavras: ['fp', 'pf', 'cosphi', 'fator'] },
    frequencia: { nome: 'Frequência', un: 'Hz', dec: 1, faixa: [55, 65], palavras: ['freq', 'hz'] },
    estado: { nome: 'Estado (liga/desliga)', un: '', dec: 0, faixa: [0, 1], palavras: ['estado', 'status', 'state', 'liga', 'on'] },
    percentual: { nome: 'Abertura / saída (%)', un: '%', dec: 1, faixa: [0, 100], palavras: ['abertura', 'saida', 'valv', 'duty', 'pwm'] },
    equacao: { nome: 'Equação do usuário', un: '', dec: 2, faixa: [0, 100], palavras: [] },
    generico: { nome: 'Outro', un: '', dec: 2, faixa: [0, 100], palavras: [] }
};

/** Adivinha o tipo pelo nome do tópico (só sugestão; a pessoa troca na lista). */
function adivinharTipo(topico) {
    const t = String(topico || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const ultimo = t.split('/').pop();
    const ordem = ['orvalho', 'umidade_grao', 'co2', 'energia', 'potencia', 'fp', 'frequencia', 'corrente', 'tensao', 'temperatura', 'umidade',
        'pressao', 'peso', 'volume', 'nivel', 'vazao', 'rotacao', 'aceleracao', 'velocidade', 'percentual', 'estado'];
    for (const alvo of [ultimo, t]) {
        for (const k of ordem) {
            if (TIPOS_VAR[k].palavras.some(p => (p.length <= 2 ? new RegExp('(^|[^a-z])' + p + '($|[^a-z])').test(alvo) : alvo.includes(p)))) return k;
        }
    }
    return 'generico';
}

// ---------------------------------------------------------------- criação
const ORIGENS = {
    mqtt: 'Recebida por MQTT',
    calc: 'Calculada (equação)',
    integral: 'Integral de outra variável (energia)',
    controle: 'Saída de controlador',
    regra: 'Publicada por regra (Controle)',
    manual: 'Digitada (constante/parâmetro)'
};

/** UNIDADES: grupos com fator para a unidade-base (temperatura é afim). A variável pode chegar numa unidade
 *  (unidadeRecebida) e ser mostrada/gravada em outra (unidade); a conversão vem depois de escala e somar. */
const UNIDADES = {
    pressao: { base: 'kPa', u: { Pa: 0.001, hPa: 0.1, mbar: 0.1, kPa: 1, MPa: 1000, bar: 100, mmHg: 0.133322368, inHg: 3.38638816, psi: 6.89475729, atm: 101.325, mca: 9.80665 } },
    temperatura: { base: '°C', u: { '°C': [1, 0], '°F': [5 / 9, -32 * 5 / 9], K: [1, -273.15] } },
    comprimento: { base: 'm', u: { mm: 0.001, cm: 0.01, m: 1, km: 1000, ft: 0.3048, in: 0.0254 } },
    velocidade: { base: 'm/s', u: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, nó: 0.514444 } },
    massa: { base: 'kg', u: { g: 0.001, kg: 1, t: 1000, lb: 0.45359237, sc: 60 } },
    vazao: { base: 'm³/h', u: { 'm³/h': 1, 'm³/min': 60, 'm³/s': 3600, 'L/min': 0.06, 'L/s': 3.6, 'L/h': 0.001 } },
    potencia: { base: 'kW', u: { W: 0.001, kW: 1, MW: 1000, cv: 0.73549875, hp: 0.745699872 } },
    energia: { base: 'kWh', u: { Wh: 0.001, kWh: 1, MWh: 1000, kJ: 1 / 3600, MJ: 1 / 3.6 } }
};
const APELIDOS_UNIDADE = { '*c': '°C', 'ºc': '°C', 'c': '°C', 'degc': '°C', 'celsius': '°C', '*f': '°F', 'ºf': '°F', 'f': '°F', 'k': 'K', 'kelvin': 'K',
    'mmhg': 'mmHg', 'torr': 'mmHg', 'hpa': 'hPa', 'mbar': 'mbar', 'mb': 'mbar', 'kpa': 'kPa', 'pa': 'Pa', 'mpa': 'MPa', 'bar': 'bar', 'psi': 'psi', 'atm': 'atm', 'inhg': 'inHg', 'mca': 'mca',
    'm': 'm', 'cm': 'cm', 'mm': 'mm', 'km': 'km', 'ft': 'ft', 'pes': 'ft', 'kmh': 'km/h', 'km/h': 'km/h', 'm/s': 'm/s', 'ms': 'm/s', 'mph': 'mph',
    'g': 'g', 'kg': 'kg', 't': 't', 'lb': 'lb', 'w': 'W', 'kw': 'kW', 'mw': 'MW', 'cv': 'cv', 'hp': 'hp', 'wh': 'Wh', 'kwh': 'kWh', 'mwh': 'MWh', 'kj': 'kJ', 'mj': 'MJ',
    'm3/h': 'm³/h', 'm³/h': 'm³/h', 'l/min': 'L/min', 'l/s': 'L/s', 'l/h': 'L/h' };
/** Nome padrão da unidade ("*C" → "°C", "hpa" → "hPa"); desconhecida volta como veio. */
function unidadePadrao(u) {
    const s = String(u || '').trim(); if (!s) return '';
    for (const G of Object.values(UNIDADES)) if (s in G.u) return s;
    return APELIDOS_UNIDADE[s.toLowerCase().replace(/\s+/g, '')] || s;
}
function grupoDaUnidade(u) { u = unidadePadrao(u); return Object.keys(UNIDADES).find(k => u in UNIDADES[k].u) || null; }
/** Converte v de uma unidade para outra do mesmo grupo; sem conversão possível devolve v. */
function converterUnidade(v, de, para) {
    de = unidadePadrao(de); para = unidadePadrao(para);
    if (!Number.isFinite(v) || !de || !para || de === para) return v;
    const g = grupoDaUnidade(de); if (!g || grupoDaUnidade(para) !== g) return v;
    const U = UNIDADES[g].u, a = U[de], b = U[para];
    if (Array.isArray(a)) { const base = v * a[0] + a[1]; return (base - b[1]) / b[0]; }
    return v * a / b;
}
/** Unidade escrita depois do número na mensagem ("24.92 *C" → "°C"), se for conhecida. */
function unidadeDoTexto(txt) {
    const m = /^\s*[-+]?(\d+[.,]?\d*|[.,]\d+)([eE][-+]?\d+)?\s*([^\s\d].*?)\s*$/.exec(String(txt || ''));
    if (!m) return '';
    const u = unidadePadrao(m[3]); return m[3] === '%' ? '%' : grupoDaUnidade(u) ? u : '';
}
/** Pressão reduzida ao nível do mar (atmosfera padrão, a mesma conta do BME280): P / (1 − h/44330)^5,255. Vale para qualquer unidade. */
function pressaoNivelMar(P, h) { return P / Math.pow(1 - h / 44330, 5.255); }
/** Altitude barométrica (m) com a pressão de referência ao nível do mar P0 (mesma unidade de P). */
function altitudeBarometrica(P, P0 = 1013.25) { return 44330 * (1 - Math.pow(P / P0, 1 / 5.255)); }

function criarProjetoVazio() {
    return {
        formato: SUP_FORMATO, versao: SUP_VERSAO,
        nome: 'Supervisório', criadoEm: new Date().toISOString(), alteradoEm: new Date().toISOString(),
        plantas: [],
        opcoes: {
            tarifa: 0.85,              // R$/kWh para os relatórios
            somAlarme: true,
            notificacao: false,
            retencaoDias: 90,          // histórico guardado no navegador
            nuvemHistorico: true,      // enviar o histórico para o MEGA quando a nuvem estiver ligada
            nuvemIntervaloMin: 30,
            graficosSalvos: []
        },
        relatorio: { empresa: '', responsavel: '', observacoes: '' },
        acesso: { ativo: false, sal: '', pins: {}, saidaMin: 15 }      // perfis (acesso.js)
    };
}

function criarPlanta(nome = 'Nova planta') {
    return {
        id: uid('pl'), nome, descricao: '', cor: '#409580',
        conexao: {
            tipo: 'mqtt',                                   // mqtt | simulado
            url: 'wss://broker.emqx.io:8084/mqtt',
            usuario: '', clientId: '', prefixo: '', keepalive: 30, qos: 0,
            lembrarSenha: true,
            lwt: true                                      // avisa o broker quando o supervisório cai (Last Will)
        },
        areas: [], equipamentos: [], tags: [], comandos: [], publicacoes: [], controladores: [], alarmesExtra: [], cartasPsicro: [],
        sinotico: { largura: 1600, altura: 900, grade: 10, elementos: [] },
        simulacao: null
    };
}

function criarArea(nome = 'Área') { return { id: uid('ar'), nome }; }
function criarEquipamento(nome = 'Equipamento', areaId = '', simbolo = 'motor') {
    return {
        id: uid('eq'), nome, areaId, simbolo, descricao: '',
        horimetro: { ativo: false, fonte: 'tag', tagId: '', limLigado: 0.5, limTrabalho: null, exprLigado: '', exprTrabalho: '' },
        tagPotencia: ''                                    // para a energia por estado (trabalhando / em vazio)
    };
}
function criarTag(p = {}) {
    const tipo = TIPOS_VAR[p.tipo] ? p.tipo : 'generico';
    const T = TIPOS_VAR[tipo];
    return {
        id: p.id || uid('tg'),
        nome: p.nome || T.nome,
        variavel: p.variavel || '',
        tipo, unidade: p.unidade != null ? p.unidade : T.un, dec: p.dec != null ? p.dec : T.dec,
        origem: ORIGENS[p.origem] ? p.origem : 'mqtt',
        topico: p.topico || '', caminhoJson: p.caminhoJson || '',
        escala: p.escala != null ? p.escala : 1, deslocamento: p.deslocamento != null ? p.deslocamento : 0,
        unidadeRecebida: p.unidadeRecebida || '',          // vazio = chega na mesma unidade mostrada
        // só pressão: reduzir ao nível do mar pela altitude do local (fixa em metros ou de outra variável)
        nivelMar: Object.assign({ modo: '', altitude: 0, tagAltitude: '' }, p.nivelMar || {}),
        expr: p.expr || '', fonteIntegral: p.fonteIntegral || '', fatorIntegral: p.fatorIntegral != null ? p.fatorIntegral : 1 / 3600,
        valorManual: p.valorManual != null ? p.valorManual : 0,
        equipId: p.equipId || '', areaId: p.areaId || '',
        faixa: p.faixa || T.faixa.slice(),
        limites: Object.assign({ ativo: false, ll: null, l: null, h: null, hh: null, histerese: 0, atrasoS: 5, semDadosS: 120,
            prioridadeExtremos: 2, prioridadeAvisos: 3 }, p.limites || {}),
        registro: Object.assign({ banda: 0, minS: 1, maxS: 60 }, p.registro || {}),
        ctl: p.ctl || null,
        topicoAuto: !!p.topicoAuto, kitS: p.kitS || ''     // tópico gerado pelo símbolo (acompanha o nome até ser editado)
    };
}
function criarComando(p = {}) {
    return Object.assign({
        id: uid('cm'), nome: 'Comando', tipo: 'chave',             // chave | setpoint | botao
        topico: '', payloadLiga: '1', payloadDesliga: '0', retain: true, qos: 1,
        tagEstado: '', min: 0, max: 100, passo: 1, unidade: '', confirmar: true, equipId: '', ultimo: null
    }, p);
}
function criarPublicacao(p = {}) {
    if (p.atualizarPor == null && num(p.propBanda, 0) > 0) p = Object.assign({}, p, { atualizarPor: 'erro', erroValor: num(p.propBanda, 0), erroTipo: 'abs' });
    return Object.assign({ id: uid('pb'), nome: 'Publicação', topico: '', expr: '', periodoS: 10, ativo: false, retain: false, qos: 0,
        formato: 'numero', soQuandoMuda: false, condicao: '',
        gatilho: 'periodo',     // periodo: a cada período enquanto a condição vale | borda: uma vez quando a condição fica verdadeira
        valorTipo: 'equacao',   // equacao: publica o resultado da equação | texto: publica a mensagem fixa
        mensagem: '',           // mensagem fixa (valorTipo texto), ex.: ON, 1, {"cmd":"liga"}
        mensagemFalso: '',
        // saída proporcional (valorTipo "proporcional"): entrada (variável ou equação) na faixa entMin…entMax vira
        // saída saiMin…saiMax em linha reta, presa nos extremos; banda = variação mínima para publicar de novo
        propEntrada: '', propEntMin: 0, propEntMax: 100, propSaiMin: 0, propSaiMax: 100, propDec: 1, propBanda: 0,
        // saídas analógicas (equação ou proporcional): atualizar por tempo, por erro ou por erro com tempo máximo
        atualizarPor: 'tempo', erroValor: 2, erroTipo: 'pct' }, p);   // a variável da regra tem id "rg_" + id da regra (criada em garantirVariaveis)   // (borda) mensagem publicada quando a condição volta a ser falsa; vazio = nada
}
/** Carta psicrométrica: variáveis de temperatura de bulbo seco, umidade relativa e (opcional) pressão; o ponto
 *  objetivo são duas variáveis digitadas (ids fixos ps_<id>_t e ps_<id>_ur), criadas em garantirVariaveis. */
function criarCartaPsicro(p = {}) {
    return Object.assign({ id: uid('ps'), nome: 'Ar', tT: '', tUR: '', tP: '', pressaoKPa: 101.325, tMin: 0, tMax: 45, wMax: 30 }, p);
}
function idsObjetivoPsicro(c) { return { t: `ps_${c.id}_t`, ur: `ps_${c.id}_ur` }; }

function criarControlador(p = {}) {
    return Object.assign({
        id: uid('ct'), nome: 'Controlador', tipo: 'pid',               // pid | tf | ss | obs | onoff
        Ts: 1, ativo: false, modo: 'auto', saidaManual: 0,
        entradas: [],                 // ids das variáveis medidas (y)
        referencias: ['0'],           // equações das referências (r) — número, variável ou equação
        saidas: [{ topico: '', tagId: '' }],
        limites: { min: 0, max: 100, taxa: 0 },
        params: { kp: 1, ki: 0.1, kd: 0, N: 10, num: '[0.1]', den: '[1 -0.9]', A: '', B: '', C: '', D: '', K: '', L: '', Nr: '',
            Ac: '', Bc: '', Cc: '', Dc: '', histerese: 1, acao: 'direta' },
        topicoParametros: '',        // os ganhos podem chegar por MQTT (JSON) — carregados a partir dos dados
        habilitarSe: ''              // condição de intertravamento (equação); vazio = sempre
    }, p);
}

// ---------------------------------------------------------------- normalização (aceita arquivo antigo ou incompleto)
function normalizarProjeto(d) {
    const p = criarProjetoVazio();
    if (!d || typeof d !== 'object') return p;
    p.nome = texto(d.nome, p.nome) || 'Supervisório';
    p.criadoEm = texto(d.criadoEm, p.criadoEm);
    p.alteradoEm = texto(d.alteradoEm, p.alteradoEm);
    Object.assign(p.opcoes, typeof d.opcoes === 'object' && d.opcoes ? d.opcoes : {});
    p.opcoes.graficosSalvos = lista(p.opcoes.graficosSalvos);
    Object.assign(p.relatorio, typeof d.relatorio === 'object' && d.relatorio ? d.relatorio : {});
    p.plantas = lista(d.plantas).map(normalizarPlanta);
    if (d.acesso && typeof d.acesso === 'object') p.acesso = Object.assign(p.acesso, d.acesso);
    return p;
}

function normalizarPlanta(d) {
    const pl = criarPlanta(texto(d && d.nome, 'Planta'));
    if (!d || typeof d !== 'object') return pl;
    pl.id = texto(d.id) || pl.id;
    pl.descricao = texto(d.descricao); pl.cor = texto(d.cor, pl.cor) || pl.cor;
    Object.assign(pl.conexao, typeof d.conexao === 'object' && d.conexao ? d.conexao : {});
    delete pl.conexao.senha;                                   // senha nunca fica no arquivo do projeto
    pl.areas = lista(d.areas).filter(a => a && a.id).map(a => ({ id: texto(a.id), nome: texto(a.nome, 'Área') }));
    pl.equipamentos = lista(d.equipamentos).filter(e => e && e.id).map(e => {
        const n = criarEquipamento(texto(e.nome, 'Equipamento'), texto(e.areaId), texto(e.simbolo, 'motor'));
        n.id = e.id; n.descricao = texto(e.descricao); n.tagPotencia = texto(e.tagPotencia);
        Object.assign(n.horimetro, e.horimetro || {});
        if (e.termometria && typeof e.termometria === 'object') n.termometria = e.termometria;
        return n;
    });
    const usadas = new Set();
    pl.tags = lista(d.tags).filter(t => t && t.id).map(t => {
        const n = criarTag(t);
        n.variavel = variavelUnica(t.variavel || t.nome, usadas);
        return n;
    });
    pl.comandos = lista(d.comandos).filter(c => c && c.id).map(c => criarComando(c));
    pl.publicacoes = lista(d.publicacoes).filter(c => c && c.id).map(c => criarPublicacao(c));
    pl.cartasPsicro = lista(d.cartasPsicro).filter(c => c && c.id).map(c => criarCartaPsicro(c));
    pl.controladores = lista(d.controladores).filter(c => c && c.id).map(c => {
        const n = criarControlador(c);
        n.params = Object.assign(criarControlador().params, c.params || {});
        n.limites = Object.assign(criarControlador().limites, c.limites || {});
        n.entradas = lista(c.entradas); n.referencias = lista(c.referencias).map(String); n.saidas = lista(c.saidas).map(s => ({ topico: texto(s && s.topico), tagId: texto(s && s.tagId) }));
        if (!n.referencias.length) n.referencias = ['0'];
        if (!n.saidas.length) n.saidas = [{ topico: '', tagId: '' }];
        return n;
    });
    pl.alarmesExtra = lista(d.alarmesExtra).filter(a => a && a.id).map(a => Object.assign({ id: a.id, nome: 'Alarme', expr: '', prioridade: 3, atrasoS: 5, ativo: true }, a));
    const s = d.sinotico || {};
    pl.sinotico = { largura: num(s.largura, 1600), altura: num(s.altura, 900), grade: num(s.grade, 10), elementos: lista(s.elementos).filter(e => e && e.id && e.s) };
    pl.simulacao = d.simulacao && typeof d.simulacao === 'object' ? d.simulacao : null;
    ['gemeo', 'secagem'].forEach(k => { if (d[k] && typeof d[k] === 'object') pl[k] = d[k]; });
    pl.lotes = lista(d.lotes);
    return pl;
}

// ---------------------------------------------------------------- o objeto SUP (configuração atual)
const SUP = {
    p: criarProjetoVazio(),
    ouvintes: [],
    _t: null,
    planta(id) { return this.p.plantas.find(x => x.id === id) || null; },
    tag(id) { for (const pl of this.p.plantas) { const t = pl.tags.find(x => x.id === id); if (t) return t; } return null; },
    plantaDaTag(id) { return this.p.plantas.find(pl => pl.tags.some(x => x.id === id)) || null; },
    equipamento(id) { for (const pl of this.p.plantas) { const e = pl.equipamentos.find(x => x.id === id); if (e) return e; } return null; },
    area(pl, id) { return pl.areas.find(a => a.id === id) || null; },
    todasTags() { return this.p.plantas.flatMap(pl => pl.tags.map(t => ({ pl, t }))); },
    /** Mudou a configuração: grava (com atraso) e avisa o runtime para recompilar equações e assinaturas. */
    alterado(oQue = 'config') {
        this.p.alteradoEm = new Date().toISOString();
        clearTimeout(this._t);
        this._t = setTimeout(() => this.gravar(), 400);
        this.ouvintes.forEach(f => { try { f(oQue); } catch (e) { console.error(e); } });
    },
    ouvir(f) { this.ouvintes.push(f); },
    gravar() {
        try { localStorage.setItem(SUP_CHAVE, JSON.stringify(this.p)); return true; }
        catch (e) { console.warn('Não consegui guardar a configuração no navegador', e); return false; }
    },
    carregar() {
        try { const s = localStorage.getItem(SUP_CHAVE); if (s) this.p = normalizarProjeto(JSON.parse(s)); }
        catch (e) { this.p = criarProjetoVazio(); }
        return this.p;
    },
    substituir(novo) { this.p = normalizarProjeto(novo); this.gravar(); this.ouvintes.forEach(f => { try { f('tudo'); } catch (e) { console.error(e); } }); }
};

// senhas dos brokers: só neste navegador, nunca no arquivo nem na nuvem
const Senhas = {
    ler() { try { return JSON.parse(localStorage.getItem(SUP_CHAVE_SENHAS) || '{}'); } catch (e) { return {}; } },
    de(plId) { return this.ler()[plId] || ''; },
    guardar(plId, s) { const m = this.ler(); if (s) m[plId] = s; else delete m[plId]; try { localStorage.setItem(SUP_CHAVE_SENHAS, JSON.stringify(m)); } catch (e) { /* ok */ } }
};

/** Garante que toda variável tenha nome de variável único na planta (para as equações). */
/** Cada regra de publicação vira uma variável (origem "regra"): o valor publicado entra no histórico,
 *  nos gráficos, alarmes e equações. Id fixo (rg_ + id da regra) para o histórico não se perder. */
function idVarRegra(pb) { return 'rg_' + pb.id; }
/** Erro permitido (na unidade da saída) para publicar de novo: % da faixa de saída (proporcional),
 *  % do último valor publicado (equação) ou valor absoluto. */
function limiteErroRegra(pb, ultimo) {
    const e = Math.abs(num(pb.erroValor, 0));
    if (pb.erroTipo === 'abs') return e;
    if (pb.valorTipo === 'proporcional') return e / 100 * Math.abs(num(pb.propSaiMax, 100) - num(pb.propSaiMin, 0));
    return e / 100 * Math.abs(Number.isFinite(ultimo) ? ultimo : 0);
}
/** Saída proporcional: reta de (entMin, saiMin) a (entMax, saiMax), presa entre saiMin e saiMax, arredondada. */
function saidaProporcional(pb, x) {
    const e0 = num(pb.propEntMin, 0), e1 = num(pb.propEntMax, 100), s0 = num(pb.propSaiMin, 0), s1 = num(pb.propSaiMax, 100);
    if (!Number.isFinite(x) || e1 === e0) return NaN;
    let v = s0 + (x - e0) / (e1 - e0) * (s1 - s0);
    v = Math.min(Math.max(s0, s1), Math.max(Math.min(s0, s1), v));
    const d = Math.max(0, Math.min(6, Math.round(num(pb.propDec, 1))));
    return +v.toFixed(d);
}
function garantirVariaveisDeRegras(pl) {
    const ids = new Set((pl.publicacoes || []).map(idVarRegra));
    pl.tags = pl.tags.filter(t => t.origem !== 'regra' || ids.has(t.id));     // regra excluída: some a variável dela
    (pl.publicacoes || []).forEach(pb => {
        let t = pl.tags.find(x => x.id === idVarRegra(pb));
        if (!t) { t = criarTag({ id: idVarRegra(pb), nome: pb.nome, origem: 'regra', tipo: pb.valorTipo === 'texto' ? 'estado' : 'generico', topico: pb.topico }); pl.tags.push(t); }
        // regra renomeada: o nome nas equações acompanha, se ninguém usa o nome antigo
        if (t.nome !== pb.nome && t.variavel && !usosDasVariaveis(pl, new Set([t.id])).length) t.variavel = '';
        t.nome = pb.nome; t.topico = pb.topico;
        if (pb.valorTipo === 'texto') t.tipo = 'estado'; else if (t.tipo === 'estado') t.tipo = 'generico';
    });
}
/** Onde as variáveis aparecem em equações, condições e alarmes (para avisar antes de excluir). */
function usosDasVariaveis(pl, ids) {
    const nomes = pl.tags.filter(t => ids.has(t.id)).map(t => t.variavel).filter(Boolean);
    if (!nomes.length) return [];
    const re = new RegExp('\\b(' + nomes.join('|') + ')\\b'), out = [];
    pl.tags.forEach(t => { if (!ids.has(t.id) && t.origem === 'calc' && re.test(t.expr || '')) out.push(`equação de "${t.nome}"`); });
    pl.publicacoes.forEach(r => { if (!ids.has(idVarRegra(r)) && (re.test(r.condicao || '') || re.test(r.valorTipo === 'texto' ? '' : r.expr || ''))) out.push(`regra "${r.nome}"`); });
    pl.alarmesExtra.forEach(a => { if (re.test(a.expr || '')) out.push(`alarme "${a.nome}"`); });
    pl.equipamentos.forEach(e => { const h = e.horimetro || {}; if (re.test((h.exprLigado || '') + ' ' + (h.exprTrabalho || ''))) out.push(`horímetro de "${e.nome}"`); });
    return out;
}
/** Tira variáveis do sistema e limpa toda referência a elas: desenho (indicadores, sliders e sensores
 *  delas somem), comandos, controladores, cartas, horímetros e campos tag*. A variável de uma regra leva a
 *  regra junto; a do objetivo de uma carta psicrométrica leva a carta. Devolve os ids removidos. */
function removerVariaveis(pl, idsLista) {
    const ids = new Set(idsLista);
    pl.publicacoes = pl.publicacoes.filter(r => !ids.has(idVarRegra(r)));
    pl.cartasPsicro = (pl.cartasPsicro || []).filter(c => { const o = idsObjetivoPsicro(c); return !ids.has(o.t) && !ids.has(o.ur); });
    const antes = new Set(pl.tags.map(t => t.id));
    pl.tags = pl.tags.filter(t => !ids.has(t.id));
    garantirVariaveis(pl);                                   // some a variável irmã da regra/carta removida
    pl.tags.forEach(t => antes.delete(t.id)); antes.forEach(id => ids.add(id));
    pl.sinotico.elementos = pl.sinotico.elementos.filter(x => !(x.tag && ids.has(x.tag) && x.s !== 'tubo' && !(typeof SIMBOLOS !== 'undefined' && SIMBOLOS[x.s] && SIMBOLOS[x.s].equip)));
    const limpar = o => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) { o.forEach(limpar); return; }
        for (const k of Object.keys(o)) {
            const v = o[k];
            if (typeof v === 'string' && (k === 'tag' || /^tag[A-Z]/.test(k)) && ids.has(v)) o[k] = '';
            else if (Array.isArray(v) && (k === 'tags' || k === 'entradas') && v.every(x => typeof x === 'string')) o[k] = v.filter(x => !ids.has(x));
            else if (v && typeof v === 'object') limpar(v);
        }
    };
    ['comandos', 'controladores', 'equipamentos', 'cartasPsicro', 'sinotico'].forEach(k => limpar(pl[k]));
    (pl.cartasPsicro || []).forEach(c => ['tT', 'tUR', 'tP'].forEach(k => { if (ids.has(c[k])) c[k] = ''; }));
    if (typeof limparLigacoes === 'function') limparLigacoes(pl);
    return [...ids];
}

function garantirVariaveisPsicro(pl) {
    const ids = new Set(); (pl.cartasPsicro || []).forEach(c => { const o = idsObjetivoPsicro(c); ids.add(o.t); ids.add(o.ur); });
    pl.tags = pl.tags.filter(t => !/^ps_.+_(t|ur)$/.test(t.id) || ids.has(t.id));   // carta excluída: somem as variáveis do objetivo
    (pl.cartasPsicro || []).forEach(c => {
        const o = idsObjetivoPsicro(c);
        let a = pl.tags.find(x => x.id === o.t), b = pl.tags.find(x => x.id === o.ur);
        if (!a) { a = criarTag({ id: o.t, nome: `${c.nome} — temperatura objetivo`, tipo: 'temperatura', origem: 'manual', valorManual: 25 }); pl.tags.push(a); }
        if (!b) { b = criarTag({ id: o.ur, nome: `${c.nome} — umidade objetivo`, tipo: 'umidade', origem: 'manual', valorManual: 60 }); pl.tags.push(b); }
        a.nome = `${c.nome} — temperatura objetivo`; b.nome = `${c.nome} — umidade objetivo`;
    });
}
function garantirVariaveis(pl) {
    if (pl.publicacoes) garantirVariaveisDeRegras(pl);
    if (pl.cartasPsicro) garantirVariaveisPsicro(pl);
    const usadas = new Set();
    pl.tags.forEach(t => { t.variavel = variavelUnica(t.variavel || t.nome, usadas); });
}

/** Tópico completo: prefixo da planta + tópico da variável (o tópico pode começar com "/" para ignorar o prefixo). */
function topicoCompleto(pl, topico) {
    const t = String(topico || '').trim();
    if (!t) return '';
    if (t.startsWith('/')) return t.slice(1);
    const pre = String(pl.conexao.prefixo || '').trim().replace(/\/+$/, '');
    return pre ? pre + '/' + t : t;
}
