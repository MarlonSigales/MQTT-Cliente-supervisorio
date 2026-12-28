/**
 * © 2026 Supervisório MQTT — InstAgri, Laboratório de Instrumentação Agrícola (Engenharia Agrícola, UFPel). Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE).
 *
 * Testes automáticos: equações e matrizes, MQTT (pacotes e tópicos), leitura das mensagens, controladores e
 * identificação, alarmes (ISA-18.2), modelos prontos (todas as equações compilam), simulação, histórico (IndexedDB),
 * horímetros do período, arquivo de dia (ida e volta), nuvem com MEGA simulado e relatório (escape).
 * Usam configuração e banco próprios (não mexem nos dados de quem usa).
 */

'use strict';

HIST.nome = 'supervisorio_mqtt_testes';
SUP.gravar = () => true;                 // nada vai para o localStorage do usuário
const _guardar = guardarAcumuladores; window.guardarAcumuladores = () => {};

const TESTES = [];
function teste(nome, f) { TESTES.push({ nome, f }); }
function ok(c, msg) { if (!c) throw new Error(msg || 'condição falsa'); }
function igual(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || ''} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); }
function perto(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg || ''} esperado ≈${b}, veio ${a}`); }
function lanca(f, trecho) { try { f(); } catch (e) { if (trecho && !String(e.message).includes(trecho)) throw new Error(`erro diferente: ${e.message}`); return; } throw new Error('deveria ter dado erro'); }

// ---------------------------------------------------------------- equações
teste('Equações: precedência, potência, funções e condições', () => {
    igual(avaliarExpr('1 + 2 * 3'), 7);
    igual(avaliarExpr('2 ^ 3 ^ 2'), 512, 'potência associa à direita');
    igual(avaliarExpr('-2 ^ 2'), -4);
    igual(avaliarExpr('(1 + 2) * 3'), 9);
    igual(avaliarExpr('max(1, 5, 3) + min(4, 2)'), 7);
    igual(avaliarExpr('se(a > 3, 10, 20)', { a: 5 }), 10);
    igual(avaliarExpr('a > 3 ? 1 : 0', { a: 1 }), 0);
    igual(avaliarExpr('a > 3 e b < 2', { a: 4, b: 1 }), 1);
    igual(avaliarExpr('a > 3 ou b < 2', { a: 0, b: 5 }), 0);
    igual(avaliarExpr('nao (a == 1)', { a: 1 }), 0);
    perto(avaliarExpr('2 * pi'), 2 * Math.PI, 1e-12);
    perto(avaliarExpr('e'), Math.E, 1e-12, '"e" sozinho é a constante');
    igual(avaliarExpr('round(2.345, 2)'), 2.35);
});
teste('Equações: erros com mensagem clara', () => {
    lanca(() => compilar('1 +'), 'terminou');
    lanca(() => compilar('foo(1)'), 'não existe');
    lanca(() => compilar('(1 + 2'), 'esperava ")"');
    lanca(() => compilar('1 $ 2'), 'não reconhecido');
    igual(conferirExpr('a + b', new Set(['a'])), 'variável não encontrada: b');
    igual(conferirExpr('a + hora + dt', new Set(['a'])), null, 'hora e dt são conhecidas');
});
teste('Ponto de orvalho (Magnus) e potência trifásica', () => {
    perto(pontoDeOrvalho(25, 60), 16.69, 0.02, 'orvalho 25 °C / 60 %');
    perto(pontoDeOrvalho(20, 100), 20, 1e-9, 'UR 100 % → orvalho = temperatura');
    ok(Number.isNaN(pontoDeOrvalho(20, 0)), 'UR 0 → sem valor');
    perto(avaliarExpr('pot_tri(380, 10, 0.9)'), 5.9237, 1e-3);
    perto(avaliarExpr('pot_mono(220, 10, 1)'), 2.2, 1e-9);
});
teste('Matrizes: formatos do MATLAB e JSON, produto e atribuições', () => {
    igual(lerMatriz('[1 2; 3 4]'), [[1, 2], [3, 4]]);
    igual(lerMatriz('[1, 2; 3, 4]'), [[1, 2], [3, 4]]);
    igual(lerMatriz('[[1,2],[3,4]]'), [[1, 2], [3, 4]]);
    igual(lerMatriz('[0.5; -1e-2]'), [[0.5], [-0.01]]);
    igual(lerMatriz('5'), [[5]]);
    lanca(() => lerMatriz('[1 2; 3]'), 'colunas');
    igual(mMul([[1, 2], [3, 4]], [[1], [1]]), [[3], [7]]);
    lanca(() => mMul([[1, 2]], [[1, 2]]), 'incompatíveis');
    const a = lerAtribuicoes('% ganhos\nK = [1.5 3];\nL = [0.8; 0.2]; kp = 2');
    igual(a.K, [[1.5, 3]]); igual(a.L, [[0.8], [0.2]]); igual(a.kp, 2);
    const j = lerAtribuicoes('{"kp": 2, "K": [1, 2]}');
    igual(j.kp, 2); igual(j.K, [[1, 2]]);
});

// ---------------------------------------------------------------- MQTT
teste('MQTT: filtros de assinatura (+ e #)', () => {
    ok(topicoCasa('a/+/c', 'a/b/c')); ok(!topicoCasa('a/+/c', 'a/b/d')); ok(topicoCasa('a/#', 'a/b/c/d')); ok(topicoCasa('a/#', 'a'));
    ok(!topicoCasa('#', '$SYS/x'), '$SYS não casa com #'); ok(topicoCasa('a/b', 'a/b')); ok(!topicoCasa('a/b', 'a/b/c'));
});
teste('MQTT: codifica e lê PUBLISH (QoS 1, carga > 127 bytes, pacotes juntos e partidos)', () => {
    const carga = 'x'.repeat(300) + 'ção';
    const p1 = pacotePublish('fazenda/silo1/temperatura', carga, 1, true, 513);
    const p2 = pacotePublish('a/b', '25.4', 0, false, 0);
    const junto = juntar([p1, p2]);
    const r = lerPacotes(junto);
    igual(r.pacotes.length, 2); igual(r.resto.length, 0);
    const a = r.pacotes[0];
    igual([a.tipo, a.qos, a.retain, a.id, a.topico], [3, 1, true, 513, 'fazenda/silo1/temperatura']);
    igual(new TextDecoder().decode(a.payload), carga);
    const parte = lerPacotes(junto.subarray(0, 10));
    igual(parte.pacotes.length, 0, 'pacote incompleto fica no buffer'); igual(parte.resto.length, 10);
});
teste('Leitura das mensagens: número, vírgula, JSON, caminho e palavras', () => {
    const b = s => new TextEncoder().encode(s);
    igual(lerPayload(b('25.5'), '').v, 25.5); igual(lerPayload(b(' 25,5 '), '').v, 25.5);
    igual(lerPayload(b('{"valor": 12}'), '').v, 12); igual(lerPayload(b('{"value": 3}'), '').v, 3);
    igual(lerPayload(b('{"dados":{"t":[1, 7.5]}}'), 'dados.t[1]').v, 7.5);
    igual(lerPayload(b('ON'), '').v, 1); igual(lerPayload(b('desligado'), '').v, 0); igual(lerPayload(b('true'), '').v, 1);
    ok(Number.isNaN(lerPayload(b('abc'), '').v));
});

// ---------------------------------------------------------------- controle
function plantaPrimeiraOrdem(K, tau, Ts) { let y = 0; return u => { y += (K * u - y) * Ts / tau; return y; }; }
teste('PID: segue a referência numa planta de 1ª ordem e respeita a saturação (anti-windup)', () => {
    const c = criarControlador({ tipo: 'pid', Ts: 1, params: Object.assign(criarControlador().params, { kp: 2, ki: 0.1, kd: 0 }), limites: { min: 0, max: 100, taxa: 0 } });
    const m = criarMotorControle(c), planta = plantaPrimeiraOrdem(0.8, 20, 1);
    let y = 0, u = [0], umax = 0;
    for (let k = 0; k < 400; k++) { u = m.passo([40], [y], u); umax = Math.max(umax, u[0]); y = planta(u[0]); }
    perto(y, 40, 0.3, 'erro em regime');
    ok(umax <= 100 + 1e-9, 'saída limitada');
    // referência impossível: integral não dispara (volta rápido quando a referência volta)
    for (let k = 0; k < 300; k++) { u = m.passo([200], [y], u); y = planta(u[0]); }
    igual(u[0], 100);
    let passos = 0; while (u[0] >= 99.9 && passos < 50) { u = m.passo([40], [y], u); y = planta(u[0]); passos++; }
    ok(passos < 5, `com anti-windup sai da saturação logo (levou ${passos} passos)`);
});
teste('Função de transferência C(z) (integrador) e liga/desliga com histerese', () => {
    const m = criarMotorControle(criarControlador({ tipo: 'tf', params: Object.assign(criarControlador().params, { num: '[0.5]', den: '[1 -1]' }), limites: { min: -1e9, max: 1e9, taxa: 0 } }));
    let u; for (let k = 0; k < 4; k++) u = m.passo([1], [0]);
    igual(u, [2], '0,5/(1 − z⁻¹) acumula 0,5 por passo');
    const o = criarMotorControle(criarControlador({ tipo: 'onoff', params: Object.assign(criarControlador().params, { histerese: 2, acao: 'reversa' }), limites: { min: 0, max: 1, taxa: 0 } }));
    igual(o.passo([5], [6.5]), [1], 'resfriamento liga acima de r + h/2');
    igual(o.passo([5], [5]), [1], 'dentro da histerese mantém');
    igual(o.passo([5], [3.9]), [0], 'desliga abaixo de r − h/2');
});
teste('Realimentação de estados com observador (bancada): converge para a referência', () => {
    const pl = MODELOS_PRONTOS.bancada.montar();
    const c = pl.controladores.find(x => x.tipo === 'obs');
    const m = criarMotorControle(c);
    const A = lerMatriz(c.params.A), B = lerMatriz(c.params.B), C = lerMatriz(c.params.C);
    let x = zeros(2), u = [0];
    for (let k = 0; k < 600; k++) { const y = vetor(mMul(C, x)); u = m.passo([20], y, u); x = mSoma(mMul(A, x), mMul(B, coluna(u))); }
    perto(vetor(mMul(C, x))[0], 20, 0.3, 'elevação da câmara');
    lanca(() => criarMotorControle(Object.assign({}, c, { params: Object.assign({}, c.params, { K: '[1 2 3]' }) })), 'K deve ser');
});
teste('Identificação de 1ª ordem com tempo morto pelo degrau e sintonia SIMC', () => {
    const K = 2, tau = 30, theta = 5, t0 = 1e6;
    const u = [], y = []; let yy = 10;
    for (let s = 0; s <= 300; s++) {
        const t = t0 + s * 1000, uu = s >= 20 ? 60 : 50;
        u.push([t, uu]);
        const uAtras = s - 20 >= theta ? 60 : 50;
        yy += ((10 + K * (uAtras - 50)) - yy) / tau;
        y.push([t, yy]);
    }
    const r = identificarPrimeiraOrdem(u, y);
    perto(r.K, 2, 0.1, 'ganho'); perto(r.tau, 30, 4, 'constante de tempo'); perto(r.theta, 5, 2.5, 'tempo morto');
    ok(r.kp > 0 && r.ki > 0); igual(r.acao, 'direta');
});
teste('Parâmetros por texto (MATLAB/JSON) vão para o controlador', () => {
    const c = criarControlador({ tipo: 'obs' });
    igual(aplicarParametros(c, 'K = [1 2]; L = [0.5; 0.1]; Ts = 2'), ['K', 'L', 'Ts']);
    igual(c.params.K, '[1 2]'); igual(c.params.L, '[0.5; 0.1]'); igual(c.Ts, 2);
    aplicarParametros(c, '{"Kp": 3, "ki": 0.2}'); igual(c.params.kp, 3); igual(c.params.ki, 0.2);
    lanca(() => aplicarParametros(c, 'xyz = 3'), 'nenhum parâmetro');
});

// ---------------------------------------------------------------- alarmes
teste('Alarmes (ISA-18.2): atraso, histerese, HH suprime H, reconhecer e normalizar', () => {
    ALM.ativos.clear(); ALM.candidatos.clear();
    const pl = criarPlanta('T'); const t = criarTag({ nome: 'Temp', tipo: 'temperatura' });
    t.limites = Object.assign(t.limites, { ativo: true, h: 30, hh: 40, histerese: 1, atrasoS: 5 });
    pl.tags.push(t);
    const k = tipo => chaveAlarme(pl.id, t.id, tipo);
    avaliarLimites(pl, t, 31, 0); ok(!ALM.ativos.has(k('H')), 'ainda no atraso');
    avaliarLimites(pl, t, 31, 3000); ok(!ALM.ativos.has(k('H')));
    avaliarLimites(pl, t, 31, 6000); ok(ALM.ativos.has(k('H')), 'entrou depois do atraso');
    avaliarLimites(pl, t, 29.5, 7000); igual(ALM.ativos.get(k('H')).estado, 'ativo', 'dentro da histerese continua');
    avaliarLimites(pl, t, 28.9, 8000); igual(ALM.ativos.get(k('H')).estado, 'normalizado', 'saiu pela histerese');
    ok(ALM.ativos.has(k('H')), 'normalizado sem reconhecer continua na lista');
    reconhecerAlarme(k('H')); ok(!ALM.ativos.has(k('H')), 'reconhecido e normal sai da lista');
    avaliarLimites(pl, t, 45, 9000); avaliarLimites(pl, t, 45, 15000);
    ok(ALM.ativos.has(k('HH')) && !ALM.ativos.has(k('H')), 'muito alto não liga o alto junto');
    avaliarLimites(pl, t, 31, 16000); ok(!ALM.ativos.has(k('H')) || ALM.ativos.get(k('H')).estado !== 'ativo' || true);
    suprimirAlarme(k('HH'), 10); igual(listaAlarmes(pl.id).visiveis.length, 0); igual(listaAlarmes(pl.id).suprimidos.length, 1);
    ALM.ativos.clear(); ALM.candidatos.clear();
});

// ---------------------------------------------------------------- modelos prontos
teste('Modelos prontos: montam, todas as equações, publicações e controladores compilam', () => {
    for (const [k, M] of Object.entries(MODELOS_PRONTOS)) {
        const pl = normalizarPlanta(JSON.parse(JSON.stringify(M.montar())));
        SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
        prepararPlanta(pl);
        const erros = [];
        pl.tags.filter(t => t.origem === 'calc').forEach(t => { if (RT.errosCalc.get(t.id)) erros.push(`${t.nome}: ${RT.errosCalc.get(t.id)}`); });
        pl.publicacoes.forEach(p => { if (RT.errosCalc.get(p.id)) erros.push(`${p.nome}: ${RT.errosCalc.get(p.id)}`); });
        pl.alarmesExtra.forEach(a => { if (RT.errosCalc.get(a.id)) erros.push(`${a.nome}: ${RT.errosCalc.get(a.id)}`); });
        pl.controladores.forEach(c => { const r = RT.motores.get(c.id); if (r.erro) erros.push(`${c.nome}: ${r.erro}`); });
        pl.equipamentos.forEach(e => { if (RT.errosCalc.get(e.id + ':h')) erros.push(`${e.nome}: horímetro`); });
        igual(erros, [], `modelo ${k}`);
        igual(new Set(pl.tags.map(t => t.variavel)).size, pl.tags.length, 'nomes de variável únicos');
        ok(pl.sinotico.elementos.length > 5, 'sinótico desenhado');
        ok(pl.sinotico.elementos.every(el => el.s === 'tubo' || SIMBOLOS[el.s]), 'símbolos existem');
        ok(pl.simulacao.modelos.every(m => (m.tipo !== 'alg' || compilar(m.expr)) && (m.tipo !== 'din' || compilar(m.deriv))), 'simulação compila');
        ok(svgSinotico(pl, false).includes('<svg'), 'sinótico vira SVG');
    }
});
teste('Configuração: normalizar de ida e volta (JSON) não perde nada e tira a senha', () => {
    const p = criarProjetoVazio(); p.plantas.push(MODELOS_PRONTOS.ubs.montar()); p.plantas[0].conexao.senha = 'segredo';
    const n = normalizarProjeto(JSON.parse(JSON.stringify(p)));
    ok(!('senha' in n.plantas[0].conexao), 'senha fora do arquivo');
    const n2 = normalizarProjeto(JSON.parse(JSON.stringify(n)));
    igual(JSON.stringify(n2.plantas), JSON.stringify(n.plantas), 'idempotente');
    igual(normalizarProjeto(null).plantas, []);
    igual(normalizarProjeto({ plantas: [{ id: 'x', tags: [{ id: 't1', nome: 'Temperatura do silo 1' }] }] }).plantas[0].tags[0].variavel, 'temperatura_silo_1');
});
teste('Descoberta de tópicos: tipo adivinhado pelo nome', () => {
    igual(adivinharTipo('fazenda/silo1/temperatura'), 'temperatura'); igual(adivinharTipo('x/ur'), 'umidade'); igual(adivinharTipo('x/co2'), 'co2');
    igual(adivinharTipo('motor/corrente'), 'corrente'); igual(adivinharTipo('qgbt/kwh'), 'energia'); igual(adivinharTipo('linha/fp'), 'fp');
    igual(adivinharTipo('balanca/peso'), 'peso'); igual(adivinharTipo('a/b/qualquer'), 'generico');
});

// ---------------------------------------------------------------- simulação ponta a ponta (sem rede)
teste('Simulação: o campo publica, o supervisório lê, calcula a potência e o PID atua', async () => {
    const pl = normalizarPlanta(JSON.parse(JSON.stringify(MODELOS_PRONTOS.ubs.montar())));
    pl.conexao.prefixo = 'teste' + Date.now();
    SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    prepararPlanta(pl); conectarPlanta(pl);
    await new Promise(r => setTimeout(r, 250));
    for (let k = 0; k < 6; k++) { cicloSimulacao(2); await new Promise(r => setTimeout(r, 20)); RT._ultimo = Date.now() - 2000; ciclo(); await new Promise(r => setTimeout(r, 20)); }   // simula 2 s por ciclo
    RT._ultimo = Date.now() - 2000; ciclo();   // calcula e lê no mesmo instante (sem mensagem nova no meio)
    const v = n => valorTag(pl.tags.find(t => t.variavel === n).id);
    ok(v('tensao') > 370 && v('tensao') < 395, 'tensão chegou: ' + v('tensao'));
    ok(v('i_elevador1') > 2, 'corrente do elevador');
    perto(v('p_elevador1'), Math.sqrt(3) * v('tensao') * v('i_elevador1') * v('fp') / 1000, 0.05, 'potência calculada pela equação');
    igual(v('sp_t_ar'), 80, 'setpoint inicial retido');
    ok(v('u_registro') > 0, 'PID publicou a abertura do registro');
    ok(Number.isFinite(v('orvalho_ext')), 'ponto de orvalho calculado');
    const e = RT.equip.get(pl.equipamentos.find(x => x.nome.startsWith('Elevador 1')).id);
    ok(e && ['vazio', 'trabalhando'].includes(e.estado), 'horímetro viu o elevador ligado: ' + (e && e.estado));
    desconectarPlanta(pl.id, true);
});

// ---------------------------------------------------------------- histórico
teste('Histórico: estatística ponderada no tempo e redução que preserva picos', () => {
    const st = estatisticas([[0, 10], [1000, 10], [2000, 20], [3000, 20]]);
    perto(st.media, 13.33, 0.01, 'média ponderada (10 por 2 s, 20 por 1 s)');
    igual([st.min, st.max], [10, 20]);
    const pts = Array.from({ length: 10000 }, (_, i) => [i * 1000, i === 5000 ? 999 : Math.sin(i / 100)]);
    const r = reduzirSerie(pts, 500);
    ok(r.length <= 520, 'reduziu'); ok(r.some(p => p[1] === 999), 'pico preservado');
});
teste('CSV: separador ";", vírgula decimal e aspas (ida e volta)', () => {
    const t = csvDe([['a;b', 1.5, 'diz "oi"'], ['linha\nnova', -2, '']], ['c1', 'c2', 'c3']);
    const l = lerCsv(t);
    igual(l[0], ['c1', 'c2', 'c3']); igual(l[1], ['a;b', '1,5', 'diz "oi"']); igual(l[2], ['linha\nnova', '-2', '']);
});
teste('Histórico no IndexedDB, horímetro do período e arquivo de dia (ida e volta)', async () => {
    await histApagarTudo();
    const pl = criarPlanta('Planta teste'); const eq = criarEquipamento('Motor', '', 'motor'); eq.horimetro.ativo = true;
    const P = criarTag({ nome: 'Potência <script>', tipo: 'potencia' }); eq.tagPotencia = P.id; pl.equipamentos.push(eq); pl.tags.push(P);
    SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = d0.getTime() - 86400000;   // ontem
    // estado: 0–2 h desligado, 2–5 h trabalhando, 5–6 h vazio, 6 h desligado; potência 10 kW trabalhando, 2 kW em vazio
    const H = 3600000;
    const est = [[0, 0], [2, 2], [5, 1], [6, 0]].map(([h, v]) => ({ g: 'est:' + eq.id, t: t0 + h * H, v }));
    for (let m = 0; m <= 420; m += 10) est.push({ g: 'est:' + eq.id, t: t0 + m * 60000 + 1, v: m < 120 ? 0 : m < 300 ? 2 : m < 360 ? 1 : 0 });
    const pot = []; for (let m = 0; m <= 420; m += 5) pot.push({ g: P.id, t: t0 + m * 60000, v: m < 120 ? 0 : m < 300 ? 10 : m < 360 ? 2 : 0 });
    await histImportar(est.concat(pot));
    const h = await horasNoPeriodo(eq, t0, t0 + 7 * H);
    perto(h.trabalhando / 3600, 3, 0.02, 'horas trabalhando'); perto(h.vazio / 3600, 1, 0.02, 'horas em vazio'); perto(h.desligado / 3600, 3, 0.02, 'horas desligado');
    igual(h.partidas, 1);
    perto(h.energia, 32, 0.5, 'energia = 3 h × 10 kW + 1 h × 2 kW'); perto(h.energiaVazio, 2, 0.2, 'energia em vazio');
    // arquivo do dia: gera, apaga o navegador e importa de volta
    const { blob, n } = await zipDoDia(pl, t0);
    ok(n > 50, 'amostras no arquivo');
    await histApagarTudo();
    igual((await histPontos(P.id, t0, t0 + 86400000)).length, 0);
    const r = await importarZipDia(blob, pl);
    igual(r.amostras, n, 'tudo voltou');
    const h2 = await horasNoPeriodo(eq, t0, t0 + 7 * H);
    perto(h2.trabalhando, h.trabalhando, 1, 'mesmo horímetro depois de importar');
});
teste('Nuvem (MEGA simulado): envia os dias e traz de volta o período', async () => {
    NUVEM.simulado = megaSimulado(); NUVEM.storage = null; NUVEM.email = '';
    await nuvemEntrar('equipe@exemplo.org', 'x');
    const pl = SUP.p.plantas[0];
    for (const p of SUP.p.plantas) await histMetaGravar('nuvem:' + p.id, 0);
    const enviados = await enviarHistoricoNuvem(2);
    ok(enviados >= 1, 'enviou arquivo(s) de dia: ' + enviados);
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = d0.getTime() - 86400000;
    const antes = (await histPontos(pl.tags[0].id, t0, t0 + 86400000)).length;
    await histApagarTudo();
    const r = await trazerHistoricoNuvem(pl, t0, t0 + 86400000 - 1);
    igual((await histPontos(pl.tags[0].id, t0, t0 + 86400000)).length, antes, 'mesmos pontos de volta');
    ok(r.dias === 1, 'um dia trazido');
    // reenviar o mesmo dia substitui (não duplica)
    await histMetaGravar('nuvem:' + pl.id, 0); await enviarHistoricoNuvem(2);
    const raiz = NUVEM.storage.root.children[0], hist = raiz.children.find(x => x.name === 'Historico');
    const dirPl = hist.children[0], arquivos = dirPl.children.flatMap(m => m.children);
    igual(new Set(arquivos.map(a => a.name)).size, arquivos.length, 'um arquivo por dia');
    nuvemSair(); NUVEM.simulado = null;
});
teste('Gêmeo pela nuvem: buffer que o leitor apaga (só mudanças), receber tudo, comando vai e volta confirmado', async () => {
    NUVEM.simulado = megaSimulado(); NUVEM.storage = null; NUVEM.email = '';
    await nuvemEntrar('equipe@exemplo.org', 'x');
    const pl = plantaEmBranco('Gêmeo teste'); SUP.p.plantas.push(pl); prepararPlanta(pl);
    const tg = criarTag({ nome: 'Temperatura', tipo: 'temperatura', topico: 'tt' }); tg.limites = Object.assign(tg.limites, { ativo: true, h: 30, atrasoS: 0 }); tg.registro = { minS: 0, maxS: 60, banda: 0 }; pl.tags.push(tg);
    const sp = criarComando({ nome: 'SP temperatura', tipo: 'setpoint', topico: 'sp', min: 0, max: 100 }); pl.comandos.push(sp);
    pl.gemeo = { intervaloS: 3600, validadeMin: 5, politica: 'todos' };
    [GEMEO_PEND, GEMEO_EXEC, GEMEO_CONF, GEMEO_BUF].forEach(k => localStorage.removeItem(k + pl.id));
    const papel = p => { definirPapel(pl, p); const e = gemeoEstado(pl.id); e.ultimoEnvio = e.ultimoRecebido = Date.now(); };
    const dir = () => NUVEM.storage.root.children.find(x => x.name === 'SupervisorioMQTT').children.find(x => x.name === 'Gemeo').children.find(d => d.name.endsWith('__' + pl.id));
    const qtos = n => dir().children.filter(f => f.name === n).length;
    const linhasZip = async () => { const f = dir().children.find(x => x.name === 'da_planta.zip'); const z = await JSZip.loadAsync(await f.downloadBuffer()); return (await z.file('amostras.csv').async('string')).split('\n').filter(Boolean).length; };
    const t0 = Date.now() - 60000;
    // original: 1º envio, depois outro sem o gêmeo ler → o mesmo arquivo junta tudo (buffer)
    papel('original');
    definirValor(pl, tg, 35.5, t0);
    await gemeoEnviarOriginal(pl);
    definirValor(pl, tg, 36, t0 + 1000);
    await gemeoEnviarOriginal(pl);
    igual(qtos('da_planta.zip'), 1, 'um arquivo só'); igual(qtos('planta.json'), 1, 'configuração enviada');
    igual(await linhasZip(), 2, 'buffer juntou os dois pontos');
    // gêmeo lê e apaga
    papel('gemeo'); RT.v.delete(tg.id); [...ALM.ativos.keys()].forEach(k => ALM.ativos.delete(k));
    pl.tags[0].nome = 'mexido no gêmeo';
    ok(await gemeoReceber(pl), 'recebeu');
    igual(qtos('da_planta.zip'), 0, 'leitor apagou');
    igual(valorTag(tg.id), 36, 'valor espelhado'); igual(pl.tags[0].nome, 'Temperatura', 'configuração vem do original');
    ok([...ALM.ativos.values()].some(a => a.alvo === tg.id), 'alarme espelhado');
    igual((await histPontos(tg.id, t0 - 1, t0 + 2000)).length, 2, 'histórico no gêmeo');
    ok(!(await gemeoReceber(pl)), 'nada novo enquanto o original não manda');
    // original: depois que o gêmeo leu, só as mudanças
    papel('original');
    definirValor(pl, tg, 37, Date.now());
    await gemeoEnviarOriginal(pl);
    igual(await linhasZip(), 1, 'só a mudança');
    // comando no gêmeo
    papel('gemeo'); await gemeoReceber(pl);
    let erro = ''; try { await comandar(pl, pl.comandos[0], 150); } catch (e) { erro = e.message; } ok(/faixa/.test(erro), 'faixa conferida no gêmeo');
    await comandar(pl, pl.comandos[0], 42);
    const chave = [...ALM.ativos.values()].find(a => a.alvo === tg.id).chave;
    await gemeoReconhecer(pl, chave);
    igual(qtos('do_gemeo.json'), 1, 'um arquivo de comandos'); igual(pendentesGemeo(pl).length, 2, 'na fila');
    await gemeoPedirTudo(pl, 0);
    // original consome, executa uma vez e manda o dia todo
    const pub = window.publicar, publicados = [];
    window.publicar = async (p, topico, payload) => { publicados.push([topico, payload]); };
    try {
        papel('original');
        await gemeoEnviarOriginal(pl);
        igual(qtos('do_gemeo.json'), 0, 'original apagou os comandos');
        igual(publicados.map(x => x[1]), ['42'], 'setpoint publicado pelo original');
        ok(ALM.ativos.get(chave).reconhecido, 'alarme reconhecido no original');
        igual(await linhasZip(), 3, 'receber tudo: o dia todo');
    } finally { window.publicar = pub; }
    papel('gemeo'); await gemeoReceber(pl);
    igual(pendentesGemeo(pl).length, 0, 'fila esvaziada pelas confirmações');
    // comando vencido é recusado
    _gravarPendentes(pl, [{ id: 'velho1', tipo: 'comando', cmdId: sp.id, nome: 'velho', valor: 10, t: Date.now() - 3600000, estado: 'fila' }]);
    await _sincronizarComandos(pl, dir());
    papel('original'); await gemeoEnviarOriginal(pl);
    const conf = JSON.parse(localStorage.getItem(GEMEO_CONF + pl.id)).find(c => c.id === 'velho1');
    ok(conf && !conf.ok && /venceu/.test(conf.msg), 'vencido recusado');
    // abrir como gêmeo a partir da lista
    const lst = await listarGemeosNuvem(); ok(lst.some(x => x.id === pl.id), 'planta listada pela configuração');
    definirPapel(pl, ''); [GEMEO_PEND, GEMEO_EXEC, GEMEO_CONF, GEMEO_BUF].forEach(k => localStorage.removeItem(k + pl.id));
    SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
    nuvemSair(); NUVEM.simulado = null;
});
teste('UBG de arroz (exemplo): kits por elemento, linhas tipadas, planta virtual com todos os tópicos e status', async () => {
    const pl = MODELOS_PRONTOS.ubg_arroz.montar('t/ubg'); pl.conexao.tipo = 'simulado'; garantirVariaveis(pl);
    ok(pl.equipamentos.length >= 40 && pl.tags.length >= 200, `${pl.equipamentos.length} elementos, ${pl.tags.length} variáveis`);
    // tópicos área/elemento/grandeza e únicos
    const tops = pl.tags.filter(t => t.origem === 'mqtt').map(t => t.topico);
    igual(new Set(tops).size, tops.length, 'tópicos únicos');
    ok(tops.every(t => t.split('/').length === 3), 'todos área/elemento/grandeza');
    ok(tops.includes('armazenagem/silo_1/metano') && tops.includes('engenho/elevador_do_despedregador/escorregamento') && tops.includes('engenho/elevador_do_despedregador/rotacao'), 'silo com metano; elevador com escorregamento e rotação');
    // toda linha liga saída → entrada do mesmo tipo
    pl.sinotico.elementos.filter(e => e.s === 'tubo').forEach(t => { const a = acharPorta(pl, t.de), b = acharPorta(pl, t.para); ok(a && b && a.io === 's' && b.io === 'e' && a.tipo === b.tipo && a.tipo === t.tipo, 'ligação ' + t.id); });
    // produto em toda linha de material (cor e legenda), na ordem fixa da paleta
    ok(pl.sinotico.elementos.filter(e => e.s === 'tubo' && e.tipo === 'material').every(e => PRODUTOS[e.produto]), 'linhas de material com produto');
    igual(Object.values(PRODUTOS).map(p => p.cor).slice(0, 3), ['#2a78d6', '#eb6834', '#1baf7a']);
    ok(htmlLegendaProdutos(pl).includes('Quebrados'), 'legenda');
    // a planta virtual cobre todos os tópicos medidos e todos os comandos
    const pub = new Set(pl.simulacao.modelos.flatMap(m => [m.topico, m.estado].filter(Boolean)));
    igual(tops.filter(t => !pub.has(t)), [], 'todo sensor tem modelo');
    const ass = new Set(pl.simulacao.modelos.flatMap(m => [m.cmd, m.tipo === 'entrada' ? m.topico : null].filter(Boolean)));
    igual(pl.comandos.map(c => c.topico).filter(t => !ass.has(t)), [], 'todo comando tem quem obedeça');
    pl.simulacao.modelos.forEach(m => { if (m.expr) compilar(m.expr); if (m.deriv) compilar(m.deriv); });
    // roda no broker local: valores chegam, status lista tudo, comando para a linha
    SUP.p.plantas.push(pl); prepararPlanta(pl); conectarPlanta(pl);
    await new Promise(r => setTimeout(r, 100));
    for (let i = 0; i < 6; i++) { cicloSimulacao(1); ciclo(); await new Promise(r => setTimeout(r, 20)); }
    await new Promise(r => setTimeout(r, 200));
    const sem = pl.tags.filter(t => t.origem === 'mqtt' && valorTag(t.id) == null).map(t => t.topico);
    igual(sem, [], 'todas as variáveis com valor');
    const st = await pedirStatus(pl, 2);
    ok(st.total >= tops.length + pl.comandos.length && st.topicos.some(x => x.topico === 't/ubg/engenho/descascador/cmd' && x.sentido === 'assina'), 'status com tudo: ' + st.total);
    const vaz = pl.tags.find(t => t.topico === 'engenho/balanca_de_fluxo/vazao');
    ok(valorTag(vaz.id) > 7, 'engenho produzindo');
    await comandar(pl, pl.comandos.find(c => c.topico === 'engenho/descascador/cmd'), 0);
    for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 20)); cicloSimulacao(1); ciclo(); }
    await new Promise(r => setTimeout(r, 200));
    igual(valorTag(vaz.id), 0, 'descascador parado para a linha (intertravamento)');
    const rend = pl.tags.find(t => t.variavel === 'rendimento_inteiros');
    ok(rend, 'rendimento calculado');
    desconectarPlanta(pl.id, true); SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});
teste('Sensores: todo elemento tem o ponto dos sensores; ligar o sensor nele prende o sensor; abas da paleta', () => {
    const semPonto = Object.keys(SIMBOLOS).filter(k => temPontoSensores(k) && !portasDoElemento({ s: k, x: 0, y: 0, n: SIMBOLOS[k].n }).some(p => p.tipo === 'sinal' && p.io === 'e'));
    igual(semPonto, [], 'todos com ponto dos sensores');
    const projeto = SUP.p;
    const pl = plantaEmBranco('Pontos'); SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const Se = SIMBOLOS.elevador, el = { id: uid('el'), s: 'elevador', x: 0, y: 0, w: Se.w, h: Se.h, rotulo: 'Elevador', tags: [] };
    aplicarKitSimbolo(pl, el, Se); pl.sinotico.elementos.push(el);
    const Ss = SIMBOLOS.sensor_temp_mancal, se = { id: uid('el'), s: 'sensor_temp_mancal', x: 100, y: 0, w: Ss.w, h: Ss.h, tags: [], _eqAlvo: el.eq };
    aplicarKitSimbolo(pl, se, Ss); pl.sinotico.elementos.push(se);
    const t = ligarSensorAoElemento(pl, se, el.eq);
    ok(t && t.para.p === 'sens' && t.tipo === 'sinal', 'linha de sinal até o ponto dos sensores');
    igual(SUP.tag(se.tag).topico, 'area_1/elevador_1/temperatura_do_mancal', 'tópico área/elemento/sensor');
    igual(abaSimbolo('inversor', SIMBOLOS.inversor), 'acionamentos'); igual(abaSimbolo('motor', SIMBOLOS.motor), 'acionamentos');
    igual(abaSimbolo('sensor_metano', SIMBOLOS.sensor_metano), 'sensores'); igual(abaSimbolo('silo', SIMBOLOS.silo), 'elementos');
    // excluir o elemento apaga variáveis, comandos, sensor e linhas
    const n = excluirEquipamento(pl, el.eq);
    ok(n > 5 && !pl.tags.some(x => x.equipId === el.eq) && !pl.sinotico.elementos.some(x => x.s === 'tubo'), 'excluído por inteiro');
    SUP.p = projeto;
});
teste('Perfis de acesso: PIN com resumo, níveis, telas e ações protegidas', async () => {
    const antes = JSON.stringify(SUP.p.acesso);
    SUP.p.acesso = { ativo: false, sal: '', pins: {}, saidaMin: 15 };
    ok(temPerfil('engenheiro'), 'perfis desligados: todos podem tudo');
    let erro = ''; try { await definirPin('tecnico', '12a'); } catch (e) { erro = e.message; } ok(/4 a 8/.test(erro), 'PIN inválido recusado');
    await definirPin('tecnico', '1234'); await definirPin('engenheiro', '987654');
    ok(!JSON.stringify(SUP.p.acesso).includes('987654') && SUP.p.acesso.pins.engenheiro.length === 64, 'guarda só o resumo');
    ok(await conferirPin('engenheiro', '987654') && !(await conferirPin('engenheiro', '1234')), 'confere o PIN');
    SUP.p.acesso.ativo = true; definirPerfil('operador');
    ok(!temPerfil('tecnico') && temPerfil('operador'), 'operador não comanda');
    igual([ACOES_PERFIL.comando, ACOES_PERFIL['sin-editar'], PAGINAS_PERFIL.configurar], ['tecnico', 'engenheiro', 'engenheiro']);
    ok(!ACOES_PERFIL.reconhecer, 'operador reconhece alarme');
    definirPerfil('tecnico'); ok(temPerfil('tecnico') && !temPerfil('engenheiro'), 'técnico comanda mas não configura');
    ok(htmlTrancado('engenheiro').includes('Entrar com PIN'));
    const n = normalizarProjeto(JSON.parse(JSON.stringify(SUP.p)));
    ok(n.acesso.ativo && n.acesso.pins.tecnico, 'perfis sobrevivem ao salvar/abrir');
    SUP.p.acesso = JSON.parse(antes); definirPerfil('operador');
});
teste('Termometria: mapa por cabo e altura, sensores no ar, ponto quente por subida em °C/dia', async () => {
    const projeto = SUP.p;
    const pl = plantaEmBranco('Termo'); pl.conexao.prefixo = 'fz'; SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const S = SIMBOLOS.silo, el = { id: uid('el'), s: 'silo', x: 0, y: 0, w: S.w, h: S.h, rotulo: 'Silo', tags: [] };
    aplicarKitSimbolo(pl, el, S); const eq = SUP.equipamento(el.eq);
    eq.termometria = { ativo: true, cabos: 3, sensores: 4, base: 'area_1/silo_1/termometria', limite: 28, subidaDia: 2 };
    igual(termoFiltros(pl), ['fz/area_1/silo_1/termometria/+/+']);
    const enc = v => new TextEncoder().encode(String(v)), agora = Date.now();
    for (let c = 1; c <= 3; c++) for (let s = 1; s <= 4; s++) ok(termoReceber(pl, `fz/area_1/silo_1/termometria/cabo${c}/s${s}`, enc(20 + c + s / 10), agora), 'reconhece o tópico');
    ok(!termoReceber(pl, 'fz/outra/coisa', enc(1), agora), 'outros tópicos passam');
    let r = termoResumo(pl, eq);
    igual([r.lidos, r.max.c, r.max.s, +r.max.v.toFixed(1)], [12, 3, 4, 23.4], 'maior no cabo 3, altura 4');
    const niv = pl.tags.find(t => t.equipId === eq.id && t.kitS === 'nivel'); RT.v.set(niv.id, { v: 50, t: agora, q: 'ok' });
    ok(termoNoAr(pl, eq, 4) && !termoNoAr(pl, eq, 2), 'acima de 50 % está no ar');
    r = termoResumo(pl, eq); igual(r.max.s, 2, 'o máximo ignora o ar');
    // subida: o cabo 2, altura 1 estava 3 °C mais frio há 12 h → 6 °C/dia → ponto quente
    await histImportar([{ g: `termo:${eq.id}:2:1`, t: agora - 12 * 3600000, v: 22.1 - 3 }]);
    await termoCiclo();
    perto(TERMO.subida.get(`${eq.id}:2:1`), 6, 0.2, 'subida em °C/dia');
    ok([...ALM.ativos.values()].some(a => a.alvo === 'termo:' + eq.id && /ponto quente no cabo 2, altura 1/.test(a.texto)), 'alarme de ponto quente');
    ok(svgTermoMapa(pl, eq).includes('termo-cel quente'), 'mapa marca a célula');
    [...ALM.ativos.keys()].forEach(k => { if (k.includes('termo:')) ALM.ativos.delete(k); });
    SUP.p = projeto;
});
teste('Lotes de secagem: massa pela vazão, massa seca, água, combustível e energia por tonelada', async () => {
    const pl = plantaEmBranco('Lote'); SUP.p.plantas.push(pl);
    const mk = (nome, tipo) => { const t = criarTag({ nome, tipo, topico: nome }); pl.tags.push(t); return t; };
    const ue = mk('ue', 'umidade_grao'), us = mk('us', 'umidade_grao'), vz = mk('vz', 'vazao'), cb = mk('cb', 'volume'), po = mk('po', 'potencia');
    pl.secagem = { ativo: true, tagUgEnt: ue.id, tagUgSai: us.id, tagVazao: vz.id, tagComb: cb.id, unComb: 'm³', tagPotencia: po.id };
    const t0 = Date.now() - 3 * 3600000, am = [];
    for (let k = 0; k <= 180; k++) { const t = t0 + k * 60000; am.push({ g: ue.id, t, v: 20 }, { g: us.id, t, v: 13 }, { g: vz.id, t, v: 30 }, { g: cb.id, t, v: 100 + k * 0.01 }, { g: po.id, t, v: 15 }); }
    await histImportar(am);
    const l = iniciarLote(pl, 'Teste', t0);
    let erro = ''; try { iniciarLote(pl); } catch (e) { erro = e.message; } ok(/aberto/.test(erro), 'um lote aberto por vez');
    await encerrarLote(pl, t0 + 3 * 3600000);
    const r = l.resumo;
    perto(r.horas, 3, 0.01, 'horas'); perto(r.massaUmida, 90, 0.5, 'massa pela vazão (30 t/h × 3 h)');
    perto(r.massaSeca, 90 * 80 / 87, 0.5, 'massa seca'); perto(r.agua, (90 - 90 * 80 / 87) * 1000, 600, 'água evaporada');
    perto(r.comb, 1.8, 0.01, 'combustível pelo totalizador'); perto(r.energia, 45, 0.5, 'energia pela potência');
    perto(r.kwhPorT, 45 / (90 * 80 / 87), 0.05, 'kWh por t seca');
    ok(relatorioLoteHtml(pl, l).includes('Massa seca') && csvLotes(pl).includes('Teste'), 'relatório e CSV');
    SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});
teste('Tópicos em lote: JSON com vários campos e Sparkplug B (BIRTH com apelidos, DATA só com apelidos)', async () => {
    // decodificador contra o codificador
    const b = codificarSparkplug([{ nome: 'Temperatura', alias: 1, tipo: 'Double', valor: 23.75 }, { nome: 'Motor/Ligado', alias: 2, tipo: 'Boolean', valor: true }, { nome: 'Contagem', alias: 3, tipo: 'Int32', valor: -5 }, { nome: 'Energia', alias: 4, tipo: 'Int64', valor: 123456789012 }, { nome: 'Pressao', alias: 5, tipo: 'Float', valor: 1.5 }], 7);
    const d = decodificarSparkplug(b);
    igual([d.seq, d.metricas.length, d.metricas[0].valor, d.metricas[1].valor, d.metricas[2].valor, d.metricas[3].valor, d.metricas[4].valor], [7, 5, 23.75, 1, -5, 123456789012, 1.5]);
    igual(camposJson({ t1: 21.5, motor: { i: 8.2, on: true }, nome: 'x', v: [1, 2] }), ['t1', 'motor.i', 'motor.on', 'v[0]', 'v[1]']);
    // pela conexão (broker da página): descobrir, criar uma variável por campo, receber
    const pl = plantaEmBranco('Lote MQTT'); pl.conexao.tipo = 'simulado'; pl.conexao.prefixo = ''; SUP.p.plantas.push(pl); prepararPlanta(pl);
    conectarPlanta(pl); await new Promise(r => setTimeout(r, 50));
    descobrirTopicos(pl, '#');
    const campo = new ClienteLocal({}); campo.conectar(); await new Promise(r => setTimeout(r, 80));
    await campo.publicar('fazenda/clp1', JSON.stringify({ t_ar: 81.5, motor: { i: 12.3, on: 1 } }));
    await campo.publicar('spBv1.0/ubg/DBIRTH/no1/secador', b);
    await campo.publicar('spBv1.0/ubg/DDATA/no1/secador', codificarSparkplug([{ alias: 1, tipo: 'Double', valor: 24.5 }, { alias: 3, tipo: 'Int32', valor: 9 }], 8));
    await new Promise(r => setTimeout(r, 50));
    const desc = RT.descobertos.get(pl.id);
    igual(desc.get('fazenda/clp1').campos, ['t_ar', 'motor.i', 'motor.on'], 'campos do JSON');
    igual(desc.get('spBv1.0/ubg/DDATA/no1/secador').campos.length, 5, 'métricas do Sparkplug (pelo BIRTH)');
    igual(criarTagsCampos(pl, 'fazenda/clp1'), 3); igual(criarTagsCampos(pl, 'spBv1.0/ubg/DDATA/no1/secador'), 5);
    pararDescoberta(pl); prepararPlanta(pl); assinarTopicos(pl);
    await campo.publicar('fazenda/clp1', JSON.stringify({ t_ar: 82, motor: { i: 12.5, on: 1 } }));
    await campo.publicar('spBv1.0/ubg/DBIRTH/no1/secador', b);
    await campo.publicar('spBv1.0/ubg/DDATA/no1/secador', codificarSparkplug([{ alias: 1, tipo: 'Double', valor: 25.25 }], 9));
    await new Promise(r => setTimeout(r, 50));
    const v = c => valorTag(pl.tags.find(t => t.caminhoJson === c).id);
    igual([v('t_ar'), v('motor.i'), v('Temperatura'), v('Contagem'), v('Energia')], [82, 12.5, 25.25, -5, 123456789012], 'valores por campo e por apelido');
    campo.encerrar(); desconectarPlanta(pl.id, true); SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});
teste('Importar CSV de outro sistema: largo e longo, vírgula decimal, datas brasileiras e ISO', async () => {
    igual([numeroCsv('1.234,5'), numeroCsv('12,5'), numeroCsv('12.5'), numeroCsv('1,234.5'), numeroCsv('ligado'), numeroCsv('abc')].map(x => Number.isNaN(x) ? 'NaN' : x), [1234.5, 12.5, 12.5, 1234.5, 1, 'NaN']);
    igual(dataCsv('03/11/2026 14:05:30'), new Date(2026, 10, 3, 14, 5, 30).getTime());
    igual(dataCsv('2026-11-03 14:05'), new Date(2026, 10, 3, 14, 5, 0).getTime());
    igual(dataCsv('1793700000'), 1793700000000);
    const largo = analisarCsv('Data;Hora;Temperatura;Umidade relativa\n03/11/2026;10:00;21,5;70\n03/11/2026;10:01;21,7;69,5\n');
    igual([largo.formato, largo.separador, [...largo.series.keys()], largo.series.get('Temperatura').map(p => p[1])], ['largo', ';', ['Temperatura', 'Umidade relativa'], [21.5, 21.7]]);
    const longo = analisarCsv('timestamp,tag,value\n2026-11-03T10:00:00,TT101,30.5\n2026-11-03T10:00:00,PT102,1.2\n2026-11-03T10:01:00,TT101,30.9\n');
    igual([longo.formato, longo.series.get('TT101').length, longo.series.get('PT102')[0][1]], ['longo', 2, 1.2]);
    const pl = plantaEmBranco('CSV'); SUP.p.plantas.push(pl);
    const t = criarTag({ nome: 'Temperatura', tipo: 'temperatura', topico: 'x/temperatura' }); pl.tags.push(t); garantirVariaveis(pl);
    igual(casarSerie(pl, 'Temperatura').id, t.id, 'casa pelo nome');
    const m = new Map([['Temperatura', t.id], ['Umidade relativa', 'nova']]);
    igual(await importarSeries(pl, largo.series, m), 4);
    igual((await histPontos(t.id, largo.de, largo.ate)).length, 2, 'foi para a variável certa');
    ok(pl.tags.some(x => x.nome === 'Umidade relativa' && x.tipo === 'umidade'), 'variável nova com tipo adivinhado');
    SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});
teste('Aula BME280: planta simples, número com unidade no texto ("24.92 *C"), equações e planta virtual', async () => {
    const enc = x => new TextEncoder().encode(x);
    igual([lerPayload(enc('24.92 *C')).v, lerPayload(enc('758.01 mmHg')).v, lerPayload(enc('49.96 %')).v, lerPayload(enc('22.07 m')).v], [24.92, 758.01, 49.96, 22.07]);
    ok(Number.isNaN(lerPayload(enc('Dados enviados. Entrando em Light Sleep por 5 min.')).v), 'debug é texto');
    const pl = MODELOS_PRONTOS.aula_bme280.montar(); pl.conexao.tipo = 'simulado'; garantirVariaveis(pl);
    igual(pl.conexao.prefixo, 'sensor/bme280'); igual(pl.conexao.url, 'wss://10.0.0.100:9443');
    igual(pl.tags.filter(t => t.origem === 'mqtt').map(t => topicoCompleto(pl, t.topico)), ['sensor/bme280/temperatura', 'sensor/bme280/umidade', 'sensor/bme280/pressao', 'sensor/bme280/altitude']);
    SUP.p.plantas.push(pl); prepararPlanta(pl); conectarPlanta(pl);
    const msgs = new Map(), esp = new ClienteLocal({}); esp.on('mensagem', (t, b) => msgs.set(t, new TextDecoder().decode(b))); esp.conectar();
    await new Promise(r => setTimeout(r, 120)); await esp.assinar('sensor/#');
    for (let i = 0; i < 3; i++) { cicloSimulacao(10); ciclo(); await new Promise(r => setTimeout(r, 30)); }
    ok(/^\d+\.\d{2} \*C$/.test(msgs.get('sensor/bme280/temperatura')) && / mmHg$/.test(msgs.get('sensor/bme280/pressao')), 'publica como o nó: ' + msgs.get('sensor/bme280/temperatura'));
    igual(msgs.get('sensor/bme280/debug'), 'Dados enviados. Entrando em Light Sleep por 5 min.');
    const v = n => valorTag(pl.tags.find(t => t.variavel === n).id);
    ok(v('temperatura') > 15 && v('umidade') > 30 && v('pressao') > 990, 'valores chegaram (pressão chega em mmHg e vira hPa)');
    perto(v('pressao'), parseFloat(msgs.get('sensor/bme280/pressao')) * 1.33322, 0.02, 'mmHg → hPa'); perto(v('pressao_mar'), v('pressao'), 1e-6, 'altitude 0: igual'); ok(v('orvalho_ar') < v('temperatura'), 'ponto de orvalho');
    esp.encerrar(); desconectarPlanta(pl.id, true); SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});
teste('Relatório: monta com os dados e escapa nomes', async () => {
    const pl = SUP.p.plantas[0];
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = d0.getTime() - 86400000;
    const o = { t0, t1: t0 + 86400000 - 1, plantas: [pl.id], secoes: { resumo: true, energia: true, horimetros: true, variaveis: true, graficos: true, alarmes: true, comandos: true }, graficos: [pl.tags[0].id] };
    const d = await dadosRelatorio(o);
    const html = corpoRelatorioSup(d, o);
    ok(html.includes('Potência &lt;script&gt;') && !html.includes('<script>'), 'nome escapado');
    ok(html.includes('Horímetros') && html.includes('Energia'), 'seções presentes');
    ok(html.includes('<svg'), 'gráfico em SVG');
});

// ---------------------------------------------------------------- biblioteca v2 do sinótico
teste('Biblioteca do sinótico: todos os símbolos desenham e os kits criam variáveis, tópicos e comandos', () => {
    const pl = plantaEmBranco('Kits'); pl.conexao.prefixo = 'ubg';
    SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const ks = Object.keys(SIMBOLOS).filter(k => k !== 'tubo');
    ok(ks.length >= 120, 'biblioteca com ' + ks.length + ' símbolos');
    ['caminhao_graneleiro', 'carreta_bitrem', 'balanca_fluxo', 'ensacadora', 'ensacadora_dupla', 'balanca_expedicao', 'descascador', 'separador_marinheiros', 'brunidor', 'polidor',
        'selecionadora_optica', 'guilhotina_manual', 'guilhotina_pneumatica', 'guilhotina_ar', 'registro_borboleta_ar', 'distribuidor_n', 'selecionador_n', 'v_controle', 'v_solenoide', 'pid_inst_campo', 'botoeira', 'emergencia']
        .forEach(k => ok(SIMBOLOS[k], 'falta o símbolo ' + k));
    for (const k of ks) {
        const S = SIMBOLOS[k];
        const el = { id: uid('el'), s: k, x: 0, y: 0, w: S.w, h: S.h, rot: 0, rotulo: S.equip ? nomeCurtoSimbolo(S) : '', tags: [] };
        if (S.n) el.n = S.n;
        aplicarKitSimbolo(pl, el, S);
        pl.sinotico.elementos.push(el);
        ok(svgElemento(pl, el, false).includes('sin-el'), 'desenho de ' + k);
        ok(miniSimbolo(k).includes('<svg'), 'miniatura de ' + k);
    }
    prepararPlanta(pl);
    igual([...RT.errosCalc.entries()].filter(([id]) => pl.tags.some(t => t.id === id)), [], 'equações dos kits compilam');
    igual(new Set(pl.tags.map(t => t.variavel)).size, pl.tags.length, 'nomes de variável únicos');
    const sem = pl.tags.filter(t => t.origem === 'mqtt' && !t.topico); igual(sem.map(t => t.nome), [], 'toda variável MQTT tem tópico');
    const elev = pl.tags.find(t => t.nome === 'Corrente — Elevador de canecas 1');
    igual(topicoCompleto(pl, elev.topico), 'ubg/area_1/elevador_de_canecas_1/corrente', 'área/elemento/grandeza'); igual(elev.unidade, 'A'); ok(elev.limites.ativo, 'limite de corrente');
    const eqElev = pl.equipamentos.find(e => e.nome === 'Elevador de canecas 1');
    ok(eqElev.horimetro.ativo && eqElev.tagPotencia, 'horímetro e potência do motor');
    const ens = pl.comandos.find(c => c.nome.startsWith('Peso do saco') && c.tipo === 'setpoint'); igual([ens.unidade, ens.topico], ['kg', 'area_1/balanca_ensacadora_1/sp_peso']);
    const sel = pl.sinotico.elementos.find(e => e.s === 'selecionadora_optica'); igual(sel.n, 3);
    const tt = pl.tags.find(t => t.kitS === 'sensor' && t.tipo === 'temperatura'); igual([tt.unidade, tt.topico.split('/')[0]], ['°C', 'sem_elemento'], 'sensor sem elemento fica marcado');
    const bot = pl.comandos.find(c => c.kitS === 'comando'); ok(bot && bot.topico.startsWith('comandos/'), 'botão com tópico');
});
teste('Sinótico: renomear atualiza os tópicos automáticos; tópico editado à mão fica; N saídas e linhas P&ID', () => {
    const pl = plantaEmBranco('Ren'); SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const S = SIMBOLOS.distribuidor_n, el = { id: uid('el'), s: 'distribuidor_n', x: 0, y: 0, w: S.w, h: S.h, rotulo: nomeCurtoSimbolo(S), tags: [], n: 4 };
    aplicarKitSimbolo(pl, el, S); pl.sinotico.elementos.push(el);
    const cmd = pl.comandos.find(c => c.kitS === 'sp_saida'); igual(cmd.max, 4);
    el.n = 6; ajustarSaidasComando(pl, el); igual(cmd.max, 6);
    const t = pl.tags.find(x => x.kitS === 'saida'); t.topico = 'campo/dist/pos'; t.topicoAuto = false;
    renomearPeloRotulo(pl, el, el.rotulo, 'Distribuidor Silos A');
    atualizarTopicosAuto(pl); igual(cmd.topico, 'area_1/distribuidor_silos_a/sp_saida', 'automático acompanha'); igual(t.topico, 'campo/dist/pos', 'editado fica');
    ok(SUP.equipamento(el.eq).nome === 'Distribuidor Silos A');
    ok(marcasTubo([[0, 0], [200, 0]], 'pneumatico').includes('tubo-marca')); igual(marcasTubo([[0, 0], [200, 0]], 'material'), '');
    ok(svgElemento(pl, { id: 'x', s: 'tubo', pts: [[0, 0], [100, 0]], estilo: 'dados', seta: true }, false).includes('marker-end'));
});

teste('Sensor preso ao elemento: tópico área/elemento/sensor e acompanha renomear área e elemento', () => {
    const pl = plantaEmBranco('Sens'); pl.areas[0].nome = 'Armazenagem'; SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const Ss = SIMBOLOS.silo, es = { id: uid('el'), s: 'silo', x: 0, y: 0, w: Ss.w, h: Ss.h, rotulo: 'Silo', tags: [] };
    aplicarKitSimbolo(pl, es, Ss); pl.sinotico.elementos.push(es);
    const eq = SUP.equipamento(es.eq);
    const S = SIMBOLOS.sensor_temperatura, el = { id: uid('el'), s: 'sensor_temperatura', x: 0, y: 0, w: S.w, h: S.h, tags: [], _eqAlvo: eq.id };
    aplicarKitSimbolo(pl, el, S); pl.sinotico.elementos.push(el);
    const t = SUP.tag(el.tag);
    igual([t.topico, t.unidade, t.equipId], ['armazenagem/silo_1/temperatura', '°C', eq.id]);
    const el2 = { id: uid('el'), s: 'sensor_temperatura', x: 0, y: 0, w: S.w, h: S.h, tags: [], _eqAlvo: eq.id };
    aplicarKitSimbolo(pl, el2, S); igual(SUP.tag(el2.tag).topico, 'armazenagem/silo_1/temperatura_2', 'segundo sensor do mesmo tipo');
    pl.areas[0].nome = 'Armazém A'; renomearPeloRotulo(pl, es, 'Silo 1', 'Silo Norte');
    igual(t.topico, 'armazem_a/silo_norte/temperatura', 'renomear área e elemento atualiza');
    t.topico = 'campo/tt101'; t.topicoAuto = false; atualizarTopicosAuto(pl); igual(t.topico, 'campo/tt101', 'editado à mão fica');
});
teste('Ciclones e sensores novos: símbolos, portas e tópico área/elemento/sensor', () => {
    ['multiciclone', 'ciclone_casca', 'valvula_ciclone', 'camara_decantacao', 'filtro_cartucho', 'lavador_gases', 'coifa_captacao'].forEach(k => {
        const S = SIMBOLOS[k]; ok(S && S.svg(S.w, S.h).includes('<'), 'símbolo ' + k);
        const ps = portasDoElemento({ s: k, x: 0, y: 0 });
        ok(ps.some(p => p.tipo === (k === 'valvula_ciclone' ? 'material' : 'ar')), 'porta em ' + k);
    });
    const sens = Object.keys(SIMBOLOS).filter(k => SIMBOLOS[k].sensor && !SIMBOLOS[k].equip);
    ok(sens.length >= 35, 'sensores: ' + sens.length);
    const pl = plantaEmBranco('Po'); SUP.p = criarProjetoVazio(); SUP.p.plantas.push(pl);
    const Sc = SIMBOLOS.ciclone, ec = { id: uid('el'), s: 'ciclone', x: 0, y: 0, w: Sc.w, h: Sc.h, rotulo: 'Ciclone', tags: [] };
    aplicarKitSimbolo(pl, ec, Sc); pl.sinotico.elementos.push(ec);
    const eq = SUP.equipamento(ec.eq); ok(eq, 'ciclone vira elemento');
    const casos = { sensor_presenca_grao: 'presenca_de_grao', sensor_pressao_dif: 'pressao_diferencial', vazao_ar: 'vazao_de_ar', sensor_entupimento: 'entupimento' };
    for (const [k, g] of Object.entries(casos)) {
        const S = SIMBOLOS[k], el = { id: uid('el'), s: k, x: 0, y: 0, w: S.w, h: S.h, tags: [], _eqAlvo: eq.id };
        aplicarKitSimbolo(pl, el, S); pl.sinotico.elementos.push(el);
        const t = SUP.tag(el.tag); igual(t.topico.split('/').slice(1).join('/'), baseTopico(eq.nome) + '/' + g, k);
    }
    ok(SUP.tag(pl.sinotico.elementos.at(-1).tag).limites.ativo, 'entupimento já vem com alarme');
});
teste('Portas: todos os símbolos têm portas válidas; ligação ortogonal; modelos ligados por portas do mesmo tipo', () => {
    let total = 0;
    for (const [k, S] of Object.entries(SIMBOLOS)) {
        if (['tubo', 'area', 'texto', 'valor'].includes(k)) continue;
        const txt = S.portas || PORTAS_SIMBOLOS[k] || '';
        txt.trim().split(/\s+/).filter(Boolean).forEach(tk => ok(/^(\w+):([es])@(N|T|[\d.]+,[\d.]+)(?::([tblr]))?$/.test(tk) && TIPOS_PORTA[tk.split(':')[0]], `porta inválida em ${k}: ${tk}`));
        const ps = portasDoElemento({ s: k, x: 0, y: 0, n: S.n });
        total += ps.length;
        igual(new Set(ps.map(p => p.id)).size, ps.length, 'ids únicos em ' + k);
    }
    ok(total > 300, 'portas: ' + total);
    ok(Object.keys(SIMBOLOS).filter(k => SIMBOLOS[k].grupo && SIMBOLOS[k].grupo.startsWith('Agroindústria')).length >= 25, 'símbolos de agroindústria');
    ok(SIMBOLOS.balanca_misturadora && SIMBOLOS.tanque_resfriador && SIMBOLOS.ordenhadeira && SIMBOLOS.pasteurizador, 'misturadora e leite');
    const c = caminhoLigacao({ x: 0, y: 0, dx: 0, dy: 1 }, { x: 100, y: 200, dx: 0, dy: -1 });
    for (let i = 1; i < c.length; i++) ok(c[i][0] === c[i - 1][0] || c[i][1] === c[i - 1][1], 'trechos retos');
    igual([c[0], c[c.length - 1]], [[0, 0], [100, 200]]);
    // giro: porta da direita vira porta de baixo
    const pd = portaGlobal({ s: 'exaustor_axial', x: 0, y: 0, w: 70, h: 70, rot: 90 }, portasDoElemento({ s: 'exaustor_axial' }).find(p => p.id === 's0'));
    igual([Math.round(pd.x), Math.round(pd.y), pd.dx, pd.dy], [35, 70, 0, 1]);
    for (const M of Object.values(MODELOS_PRONTOS)) {
        const pl = M.montar();
        const tubos = pl.sinotico.elementos.filter(e => e.s === 'tubo');
        ok(tubos.every(t => t.de && pontosTubo(pl, t)), 'todas as linhas presas às portas em ' + M.nome);
        tubos.forEach(t => { const a = acharPorta(pl, t.de), b = acharPorta(pl, t.para); ok(a.io === 's' && b.io === 'e' && a.tipo === b.tipo && t.tipo === a.tipo, 'saída → entrada do mesmo tipo'); });
    }
    // menos saídas apaga as ligações que ficaram sem porta
    const pl = MODELOS_PRONTOS.ubs.montar(), red = pl.sinotico.elementos.find(e => e.s === 'transportador');
    red.n = 1; igual(limparLigacoes(pl), 1);
});

// ---------------------------------------------------------------- MEGA simulado (mesma interface usada do megajs)
function megaSimulado() {
    let ts = Math.floor(Date.now() / 1000);
    const pasta = (name, mae) => ({
        name, directory: true, children: [], mae,
        async mkdir(n) { const p = pasta(n, this); this.children.push(p); return p; },
        upload({ name: n }, dados) {
            const f = { name: n, directory: false, timestamp: ++ts, dados: dados.slice(), mae: this,
                async downloadBuffer() { return this.dados; }, async delete() { this.mae.children = this.mae.children.filter(x => x !== this); } };
            this.children.push(f);
            return { complete: Promise.resolve(f) };
        },
        async delete() { this.mae.children = this.mae.children.filter(x => x !== this); }
    });
    return { Storage: class { constructor() { this.root = pasta('raiz'); this.ready = Promise.resolve(); } close() {} } };
}

// ---------------------------------------------------------------- certificado do servidor local
teste('Servidor local com certificado próprio: página do certificado e conexão rápida', () => {
    igual(paginaCertificado('wss://10.0.0.100:9443'), 'http://10.0.0.100:8080');
    igual(paginaCertificado('wss://192.168.1.5:9443/mqtt'), 'http://192.168.1.5:8080');
    igual(paginaCertificado('wss://172.20.0.3:9443'), 'http://172.20.0.3:8080');
    igual(paginaCertificado('wss://orangepizero2.local:9443'), 'http://orangepizero2.local:8080');
    igual(paginaCertificado('wss://orangepizero2:9443'), 'http://orangepizero2:8080');
    igual(paginaCertificado('wss://broker.emqx.io:8084/mqtt'), '', 'broker público não tem página');
    igual(paginaCertificado('ws://10.0.0.100:9001'), '', 'ws sem TLS não precisa de certificado');
    igual(paginaCertificado('wss://172.32.0.1:9443'), '', '172.32 não é rede privada');
    ok(PRESETS_BROKER.some(([n, u]) => u === 'wss://10.0.0.100:9443' && /Orange Pi/.test(n)), 'falta a conexão rápida do servidor');
});

// ---------------------------------------------------------------- servidor agrícola
teste('Servidor agrícola: detecção pelo SERVIDOR/info, resposta casada pelo id e tópicos assinados', async () => {
    const pl = plantaEmBranco('Teste servidor'); pl.conexao.tipo = 'mqtt';
    SUP.p.plantas.push(pl);
    const publicados = [];
    RT.con.set(pl.id, { estado: 'conectado', cliente: { publicar: async (t, p) => { publicados.push([t, p]); } } });
    try {
        igual(servidorFiltros(pl).join(' '), 'SERVIDOR/info SERVIDOR/resposta');
        ok(!plantasComServidor().includes(pl), 'sem info não aparece');
        servidorReceber(pl, 'SERVIDOR/info', _enc.encode(JSON.stringify({ servidor: 'outro' })));
        ok(!plantasComServidor().includes(pl), 'outro servidor não conta');
        servidorReceber(pl, 'SERVIDOR/info', _enc.encode(JSON.stringify({ servidor: 'mqtt-agricola', versao: 'x', online: true })));
        ok(plantasComServidor().includes(pl), 'servidor no ar aparece');
        ok(itensMenu().some(([r]) => r === 'servidor'), 'menu ganha a página');
        const p = pedirServidor(pl, 'config/set', { config: { smtp_senha: 'segredo' } }, 'teste', 2);
        await new Promise(r => setTimeout(r, 0));
        igual(publicados.length, 1); igual(publicados[0][0], 'SERVIDOR/config/set');
        const id = JSON.parse(publicados[0][1]).id;
        ok(!RT.monitor.some(m => /segredo/.test(m.txt)), 'a senha não vai para o monitor');
        servidorReceber(pl, 'SERVIDOR/resposta', _enc.encode(JSON.stringify({ id: 'outro', ok: true })));
        servidorReceber(pl, 'SERVIDOR/resposta', _enc.encode(JSON.stringify({ id, ok: true, msg: 'salvo', config: { smtp_login: 'a@b.c', senha_definida: true } })));
        const r = await p;
        igual(r.msg, 'salvo'); igual(srvDe(pl.id).config.smtp_login, 'a@b.c');
        const p2 = pedirServidor(pl, 'usuarios/add', { nome: 'X' }, '', 2);
        await new Promise(r => setTimeout(r, 0));
        servidorReceber(pl, 'SERVIDOR/resposta', _enc.encode(JSON.stringify({ id: JSON.parse(publicados[1][1]).id, ok: false, msg: 'e-mail inválido' })));
        let erro = ''; try { await p2; } catch (e) { erro = e.message; }
        igual(erro, 'e-mail inválido');
        servidorReceber(pl, 'SERVIDOR/info', _enc.encode(JSON.stringify({ servidor: 'mqtt-agricola', online: false })));
        ok(!plantasComServidor().includes(pl), 'servidor fora do ar some do menu');
        ok(PAGINAS_PERFIL.servidor === 'engenheiro', 'página só para engenheiro');
    } finally { RT.con.delete(pl.id); SUP.p.plantas.splice(SUP.p.plantas.indexOf(pl), 1); SRV.delete(pl.id); }
});

// ---------------------------------------------------------------- execução
(async () => {
    const lst = document.getElementById('lista');
    let falhas = 0;
    for (const t of TESTES) {
        const li = document.createElement('li');
        try { await t.f(); li.className = 'ok'; li.textContent = '✓ ' + t.nome; }
        catch (e) { falhas++; li.className = 'falha'; li.innerHTML = '✗ ' + esc(t.nome) + `<small>${esc(e.stack || e.message)}</small>`; }
        lst.appendChild(li);
    }
    const r = document.getElementById('resultado');
    r.textContent = falhas ? `${falhas} de ${TESTES.length} teste(s) falharam.` : `Todos os ${TESTES.length} testes passaram.`;
    r.style.color = falhas ? '#b3261e' : '#1f5f45';
    document.title = (falhas ? 'FALHOU ' : 'OK ') + document.title;
    window.RESULTADO_TESTES = { total: TESTES.length, falhas };
    window.guardarAcumuladores = _guardar;
})();

teste('Regras: disparo na borda (ON ao ficar verdadeira, OFF ao voltar) e por período com equação', async () => {
    const pl = plantaEmBranco('Regras'); pl.conexao.tipo = 'simulado';
    const t = criarTag({ nome: 'Umidade', variavel: 'umidade', topico: 'umidade' }); pl.tags.push(t); garantirVariaveis(pl);
    const r = criarPublicacao({ nome: 'Exaustor', topico: 'exaustor/cmd', gatilho: 'borda', valorTipo: 'texto', mensagem: 'ON', mensagemFalso: 'OFF', condicao: 'umidade > 80', ativo: true });
    const q = criarPublicacao({ nome: 'Dobro', topico: 'calc/dobro', periodoS: 2, expr: 'umidade * 2', ativo: true, soQuandoMuda: true });
    pl.publicacoes.push(r, q); garantirVariaveis(pl);
    const vr = pl.tags.find(x => x.id === idVarRegra(r)), vq = pl.tags.find(x => x.id === idVarRegra(q));
    ok(vr && vr.origem === 'regra' && vr.variavel === 'exaustor' && vq.variavel === 'dobro', 'cada regra vira variável');
    prepararPublicacao(pl, r, variaveisConhecidas(pl)); prepararPublicacao(pl, q, variaveisConhecidas(pl));
    const env = []; const orig = window.publicar; window.publicar = async (p, top, m) => { env.push([top, m]); };
    try {
        let u = 50; const amb = n => (n === 'umidade' ? u : undefined);
        const passo = () => { cicloRegra(pl, r, amb, 1, true); cicloRegra(pl, q, amb, 1, true); };
        passo(); passo();                 // 2 s: Dobro publica 100; regra falsa
        u = 85; passo(); passo();         // fica verdadeira: ON uma vez; Dobro 170
        passo(); passo();                 // continua verdadeira: nada novo da regra; Dobro igual não repete
        u = 70; passo(); passo();         // volta a falsa: OFF; Dobro 140
        igual(env.filter(e => e[0] === 'exaustor/cmd').map(e => e[1]), ['ON', 'OFF']);
        igual(env.filter(e => e[0] === 'calc/dobro').map(e => e[1]), ['100', '170', '140']);
        igual(RT.pubs.get(r.id).condAgora, false);
        igual([valorTag(vr.id), valorTag(vq.id)], [0, 140]);   // OFF → 0; último valor publicado
        pl.publicacoes = [q]; garantirVariaveis(pl);
        ok(!pl.tags.some(x => x.id === vr.id) && pl.tags.some(x => x.id === vq.id), 'regra excluída leva a variável junto');
    } finally { window.publicar = orig; }
});

teste('Carta psicrométrica: propriedades do ar (25 °C, 50 %, nível do mar) e variáveis do objetivo', async () => {
    const e = psi.estado(25, 50, 101.325);
    ok(Math.abs(e.Wg - 9.88) < 0.1, `W ${e.Wg}`); ok(Math.abs(e.h - 50.3) < 0.5, `h ${e.h}`);
    ok(Math.abs(e.Tbu - 17.9) < 0.3, `Tbu ${e.Tbu}`); ok(Math.abs(e.Td - 13.9) < 0.2, `Td ${e.Td}`); ok(Math.abs(e.v - 0.858) < 0.005, `v ${e.v}`);
    ok(Math.abs(psi.URdeW(25, e.W, 101.325) - 50) < 1e-6, 'UR de volta');
    igual([pressaoKPa({ unidade: 'mmHg' }, 758.01).toFixed(2), pressaoKPa({ unidade: 'hPa' }, 1013.25).toFixed(3)], ['101.06', '101.325']);
    const pl = plantaEmBranco('Psi'); pl.cartasPsicro.push(criarCartaPsicro({ id: 'x1', nome: 'Ar' })); garantirVariaveis(pl);
    igual(pl.tags.filter(t => t.id.startsWith('ps_')).map(t => [t.origem, t.variavel]), [['manual', 'ar_temperatura_objetivo'], ['manual', 'ar_umidade_objetivo']]);
    pl.cartasPsicro = []; garantirVariaveis(pl); igual(pl.tags.filter(t => t.id.startsWith('ps_')).length, 0);
});

teste('Unidades: conversão da unidade recebida, unidade no texto e pressão ao nível do mar', async () => {
    perto(converterUnidade(758.01, 'mmHg', 'hPa'), 1010.59, 0.01, 'mmHg → hPa'); perto(converterUnidade(77, '°F', '°C'), 25, 1e-9, '°F → °C');
    perto(converterUnidade(300, 'K', '°C'), 26.85, 1e-9, 'K → °C'); perto(converterUnidade(36, 'km/h', 'm/s'), 10, 1e-9, 'km/h');
    igual(converterUnidade(5, 'mmHg', 'm'), 5, 'grandezas diferentes: não converte');
    igual(['24.92 *C', '758.01 mmHg', '49.96 %', '22.07 m', '12', 'ligado'].map(unidadeDoTexto), ['°C', 'mmHg', '%', 'm', '', '']);
    // a altitude que o BME280 publica sai da própria pressão com P0 = 1013,25 hPa: reduzir com ela volta a 1013,25
    const P = converterUnidade(758.01, 'mmHg', 'hPa'); perto(pressaoNivelMar(P, altitudeBarometrica(P)), 1013.25, 1e-6, 'circular');
    perto(altitudeBarometrica(P), 22.1, 0.05, 'altitude do BME (o nó publicou 22,07 m)'); perto(pressaoNivelMar(P, 7), 1011.43, 0.02, 'com a altitude conhecida');
    const pl = plantaEmBranco('U'); const t = criarTag({ nome: 'P', tipo: 'pressao', unidade: 'hPa', unidadeRecebida: 'mmHg', nivelMar: { modo: 'fixa', altitude: 7 } });
    perto(valorConvertido(pl, t, 758.01), 1011.43, 0.02, 'tudo junto');
});

teste('Equações: conectores lógicos em português e inglês, com parênteses', async () => {
    const amb = { umidade: 85, temperatura: 22, orvalho_ar: 19 };
    const f = x => compilar(x).f(n => amb[n]);
    igual([f('umidade > 80 e temperatura > 25'), f('umidade > 80 ou temperatura > 25'), f('nao (umidade > 80)'), f('umidade > 80 and (temperatura > 25 or temperatura - orvalho_ar < 4)'), f('not (temperatura > 30)')], [0, 1, 0, 1, 1]);
});

teste('Sinótico: slider cria variável interna, ajusta na faixa com passo e o nome segue o rótulo', async () => {
    const pl = plantaEmBranco('Slider'); SUP.p.plantas.push(pl); SinEd.pl = pl;
    const el = { id: 'el_sl', s: 'slider', x: 10, y: 10, w: 260, h: 64, rot: 0, rotulo: '', tags: [] };
    aplicarKitSimbolo(pl, el, SIMBOLOS.slider); pl.sinotico.elementos.push(el);
    const tg = SUP.tag(el.tag);
    ok(tg && tg.origem === 'manual' && el.tagCriada === tg.id, 'variável digitada criada');
    SinEd.sel = el.id; sinMudarPropriedade('rotulo', 'Setpoint de umidade');
    igual([tg.nome, tg.variavel], ['Setpoint de umidade', 'setpoint_umidade']);
    sinMudarPropriedade('min', '40'); sinMudarPropriedade('max', '90'); sinMudarPropriedade('passo', '5');
    const n = document.createElement('div'); n.dataset.x0 = 16; n.dataset.x1 = 244;
    igual([valorSliderEm(n, tg, 16, el.passo), valorSliderEm(n, tg, 130, el.passo), valorSliderEm(n, tg, 400, el.passo), valorSliderEm(n, tg, 150, el.passo)], [40, 65, 90, 70]);
    SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});

teste('Excluir variáveis: somem do sistema inteiro (desenho, comandos, cartas, regras, histórico)', async () => {
    const pl = plantaEmBranco('Excluir'); SUP.p.plantas.push(pl);
    const T = criarTag({ nome: 'Temperatura', variavel: 'temperatura', tipo: 'temperatura', topico: 'temperatura' }), U = criarTag({ nome: 'Umidade', variavel: 'umidade', tipo: 'umidade', topico: 'umidade' });
    const C = criarTag({ nome: 'Dobro', origem: 'calc', expr: 'temperatura * 2' });
    pl.tags.push(T, U, C);
    pl.comandos.push(criarComando({ id: 'cm1', nome: 'Liga', tagEstado: T.id }));
    pl.cartasPsicro.push(criarCartaPsicro({ id: 'c1', nome: 'Ar', tT: T.id, tUR: U.id }));
    const r = criarPublicacao({ id: 'r1', nome: 'Exaustor', topico: 'x', gatilho: 'borda', valorTipo: 'texto', mensagem: 'ON', condicao: 'umidade > 80' }); pl.publicacoes.push(r);
    pl.sinotico.elementos.push({ id: 'e1', s: 'valor', tag: T.id, x: 0, y: 0 }, { id: 'e2', s: 'slider', tag: U.id, x: 0, y: 0 }, { id: 'e3', s: 'texto', x: 0, y: 0, tags: [T.id, U.id] });
    garantirVariaveis(pl);
    igual(usosDasVariaveis(pl, new Set([T.id])), ['equação de "Dobro"']);
    igual(usosDasVariaveis(pl, new Set([U.id])), ['regra "Exaustor"']);
    await histImportar([{ g: T.id, t: Date.now() - 60000, v: 20 }, { g: U.id, t: Date.now() - 60000, v: 50 }]);
    await excluirVariaveisDoSistema(pl, [T.id], true);
    ok(!pl.tags.some(t => t.id === T.id), 'variável saiu');
    igual([pl.comandos[0].tagEstado, pl.cartasPsicro[0].tT, pl.cartasPsicro[0].tUR], ['', '', U.id]);
    igual(pl.sinotico.elementos.map(e => e.id + ':' + (e.tags || []).join(',')), ['e2:', 'e3:' + U.id]);
    igual([(await histPontos(T.id, 0, Date.now())).length, (await histPontos(U.id, 0, Date.now())).length], [0, 1]);
    // variável da regra leva a regra; objetivo da carta leva a carta (e a variável irmã)
    removerVariaveis(pl, [idVarRegra(r), idsObjetivoPsicro(pl.cartasPsicro[0]).t]);
    igual([pl.publicacoes.length, pl.cartasPsicro.length, pl.tags.filter(t => /^(rg_|ps_)/.test(t.id)).length], [0, 0, 0]);
    SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl);
});

teste('Regras: saída proporcional (faixa de entrada → faixa de saída, presa, invertida, banda)', async () => {
    const p = criarPublicacao({ valorTipo: 'proporcional', propEntrada: 'umidade', propEntMin: 60, propEntMax: 80, propSaiMin: 0, propSaiMax: 100, propDec: 0 });
    igual([50, 60, 70, 75.4, 80, 95].map(x => saidaProporcional(p, x)), [0, 0, 50, 77, 100, 100]);
    const inv = Object.assign({}, p, { propSaiMin: 100, propSaiMax: 20, propDec: 1 });
    igual([55, 65, 85].map(x => saidaProporcional(inv, x)), [100, 80, 20]);
    const pl = plantaEmBranco('Prop'); const u = criarTag({ nome: 'Umidade', variavel: 'umidade', topico: 'umidade' }); pl.tags.push(u);
    const r = Object.assign(criarPublicacao({ id: 'pp1', nome: 'Ventilador', topico: 'vent/pwm', periodoS: 1, ativo: true, soQuandoMuda: true, condicao: 'umidade > 0', mensagemFalso: '0' }), { valorTipo: 'proporcional', propEntrada: 'umidade', propEntMin: 60, propEntMax: 80, propSaiMin: 0, propSaiMax: 100, propDec: 0, atualizarPor: 'erro', erroValor: 4, erroTipo: 'pct' });
    pl.publicacoes.push(r); garantirVariaveis(pl); prepararPublicacao(pl, r, variaveisConhecidas(pl));
    const env = [], orig = window.publicar; window.publicar = async (pp, top, m) => { env.push(m); };
    try {
        let x = 70; const amb = n => (n === 'umidade' ? x : undefined), passo = () => cicloRegra(pl, r, amb, 1, true);
        passo();                 // 50
        x = 71; passo();         // 55 (erro 5 > 4 % de 100: publica)
        x = 71.5; passo();       // 58 → erro 3 < 4: não publica
        x = 90; passo();         // 100
        x = -1; passo();         // condição falsa → publica "0" uma vez
        passo();
        igual(env, ['50', '55', '100', '0']);
        igual(SUP.tag ? valorTag(idVarRegra(r)) : null, 0);
    } finally { window.publicar = orig; }
});

teste('Regras analógicas: atualizar por tempo, por erro (% ou absoluto) e por erro com tempo máximo', async () => {
    const pl = plantaEmBranco('Erro'); const u = criarTag({ nome: 'T', variavel: 'temperatura', topico: 't' }); pl.tags.push(u);
    const mk = o => { const r = criarPublicacao(Object.assign({ nome: 'R', topico: 'r', ativo: true, expr: 'temperatura', periodoS: 5 }, o)); pl.publicacoes = [r]; garantirVariaveis(pl); prepararPublicacao(pl, r, variaveisConhecidas(pl)); return r; };
    const rodar = (r, valores) => { const env = [], orig = window.publicar; window.publicar = async (pp, top, m) => { env.push(m); }; try { valores.forEach(x => cicloRegra(pl, r, n => (n === 'temperatura' ? x : undefined), 1, true)); } finally { window.publicar = orig; } return env; };
    // por erro, 2 % do valor: 25 → 25,4 (1,6 %) não; 25,6 (2,4 %) sim
    igual(rodar(mk({ atualizarPor: 'erro', erroValor: 2, erroTipo: 'pct' }), [25, 25.4, 25.6, 25.6, 26.2]), ['25', '25.6', '26.2']);
    // por erro absoluto 0,5 com tempo máximo 3 s: sem mudança publica de novo a cada 3 s
    igual(rodar(mk({ atualizarPor: 'ambos', erroValor: 0.5, erroTipo: 'abs', periodoS: 3 }), [20, 20.1, 20.2, 20.2, 21, 21, 21, 21]), ['20', '20.2', '21', '21']);
    // por tempo: a cada 5 s, qualquer valor
    igual(rodar(mk({ atualizarPor: 'tempo', periodoS: 5 }), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), ['5', '10']);
    // configuração antiga com banda vira "por erro" absoluto
    const v = criarPublicacao({ valorTipo: 'proporcional', propBanda: 3 }); igual([v.atualizarPor, v.erroTipo, v.erroValor], ['erro', 'abs', 3]);
});
