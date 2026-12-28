/**
 * © 2026 Supervisório MQTT — InstAgri, Laboratório de Instrumentação Agrícola (Engenharia Agrícola, UFPel). Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE).
 *
 * CARTA PSICROMÉTRICA (canvas, sem biblioteca)
 *  - eixo x: temperatura de bulbo seco (°C); eixo y: razão de mistura W (g de vapor / kg de ar seco);
 *  - curvas de umidade relativa (10 a 100 %), linhas de entalpia (kJ/kg) e de bulbo úmido;
 *  - ponto atual (variáveis de temperatura e UR da planta, pressão opcional);
 *  - ponto objetivo = duas variáveis digitadas da planta (temperatura e UR objetivo): marcado com clique na carta
 *    ou digitado; entram em equações, regras e alarmes como qualquer variável;
 *  - rastro do histórico (última hora, 12 h, dia, semana, mês, ano ou um dia escolhido), colorido pelo tempo
 *    com a escala "plasma" (escuro = mais antigo, amarelo = mais recente).
 * Equações (ASHRAE Fundamentals, cap. 1, com pressão de saturação pela fórmula de Magnus — a mesma de orvalho()):
 *   pws = 0,6112·exp(17,62·T/(243,12+T)) kPa · pv = UR·pws · W = 0,621945·pv/(P−pv)
 *   h = 1,006·T + W·(2501 + 1,86·T) kJ/kg · v = 0,287042·(T+273,15)·(1+1,607858·W)/P m³/kg
 *   bulbo úmido: W = ((2501 − 2,326·Tu)·Ws(Tu) − 1,006·(T − Tu)) / (2501 + 1,86·T − 4,186·Tu), resolvida por bissecção.
 */

'use strict';

const PSI = { pl: null, carta: null, periodo: 'dia', dia: '', marcar: false, rastro: [], carregadoEm: 0, hover: null };

// ---------------------------------------------------------------- psicrometria
const psi = {
    pws: T => 0.6112 * Math.exp(17.62 * T / (243.12 + T)),                       // kPa
    W: (T, UR, P = 101.325) => { const pv = UR / 100 * psi.pws(T); return 0.621945 * pv / (P - pv); },   // kg/kg
    URdeW: (T, W, P = 101.325) => { const pv = W * P / (0.621945 + W); return 100 * pv / psi.pws(T); },
    h: (T, W) => 1.006 * T + W * (2501 + 1.86 * T),                                 // kJ/kg ar seco
    v: (T, W, P = 101.325) => 0.287042 * (T + 273.15) * (1 + 1.607858 * W) / P,     // m³/kg ar seco
    Td: (T, UR) => { const g = Math.log(Math.max(UR, 0.01) / 100) + 17.62 * T / (243.12 + T); return 243.12 * g / (17.62 - g); },
    Wdeh: (T, h) => (h - 1.006 * T) / (2501 + 1.86 * T),
    Wbu: (T, Tu, P = 101.325) => { const Ws = psi.W(Tu, 100, P); return ((2501 - 2.326 * Tu) * Ws - 1.006 * (T - Tu)) / (2501 + 1.86 * T - 4.186 * Tu); },
    Tbu: (T, UR, P = 101.325) => {
        const W = psi.W(T, UR, P); let a = psi.Td(T, UR) - 1, b = T;
        for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (psi.Wbu(T, m, P) > W) b = m; else a = m; }
        return (a + b) / 2;
    },
    estado(T, UR, P = 101.325) {
        if (!Number.isFinite(T) || !Number.isFinite(UR)) return null;
        UR = Math.min(100, Math.max(0, UR));
        const W = psi.W(T, UR, P);
        return { T, UR, P, W, Wg: W * 1000, h: psi.h(T, W), v: psi.v(T, W, P), Td: psi.Td(T, UR), Tbu: psi.Tbu(T, UR, P) };
    }
};
/** Pressão em kPa a partir de uma variável (unidade escrita no cadastro). */
function pressaoKPa(tag, v) {
    if (!Number.isFinite(v)) return null;
    const u = String((tag && tag.unidade) || '').toLowerCase().replace(/\s/g, '');
    if (u === 'kpa') return v; if (u === 'pa') return v / 1000; if (u === 'mmhg') return v * 0.133322; if (u === 'bar') return v * 100; if (u === 'mbar' || u === 'hpa') return v / 10; if (u === 'psi') return v * 6.89476; if (u === 'atm') return v * 101.325;
    return v > 500 ? v / 10 : v > 50 ? v : null;   // sem unidade: 1013 → hPa; 101 → kPa
}

// paleta "plasma" (matplotlib), 9 pontos interpolados
const PLASMA = [[13, 8, 135], [84, 2, 163], [139, 10, 165], [185, 50, 137], [219, 92, 104], [244, 136, 73], [254, 188, 43], [240, 249, 33]];
function corPlasma(f, a = 1) {
    f = Math.min(1, Math.max(0, f)) * (PLASMA.length - 1);
    const i = Math.min(PLASMA.length - 2, Math.floor(f)), k = f - i, A = PLASMA[i], B = PLASMA[i + 1];
    return `rgba(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)},${a})`;
}

const PERIODOS_PSI = [['hora', 'Última hora', 3600e3], ['meio', 'Últimas 12 h', 12 * 3600e3], ['dia', 'Último dia', 86400e3], ['semana', 'Última semana', 7 * 86400e3], ['mes', 'Último mês', 30 * 86400e3], ['ano', 'Último ano', 365 * 86400e3], ['data', 'Dia específico', 0]];
function janelaPsi() {
    if (PSI.periodo === 'data') {
        const d = PSI.dia || diaISO(Date.now()); const [a, m, dd] = d.split('-').map(Number);
        const t0 = new Date(a, m - 1, dd).getTime(); return [t0, t0 + 86400e3];
    }
    const p = PERIODOS_PSI.find(x => x[0] === PSI.periodo) || PERIODOS_PSI[2];
    return [Date.now() - p[2], Date.now()];
}

// ---------------------------------------------------------------- dados da carta
function cartaAtual(pl) { return pl.cartasPsicro.find(c => c.id === PSI.carta) || pl.cartasPsicro[0] || null; }
function pressaoCarta(pl, c) {
    if (c.tP) { const t = pl.tags.find(x => x.id === c.tP); const p = pressaoKPa(t, valorTag(c.tP)); if (p) return p; }
    return num(c.pressaoKPa, 101.325) || 101.325;
}
function estadoAtualPsi(pl, c) { return psi.estado(valorTag(c.tT), valorTag(c.tUR), pressaoCarta(pl, c)); }
function estadoObjetivoPsi(pl, c) { const o = idsObjetivoPsicro(c); return psi.estado(valorTag(o.t), valorTag(o.ur), pressaoCarta(pl, c)); }

async function carregarRastroPsi(pl, c) {
    PSI.rastro = []; PSI.carregadoEm = Date.now();
    if (!c || !c.tT || !c.tUR) return;
    const [t0, t1] = janelaPsi();
    const [pt, pu] = await Promise.all([histPontos(c.tT, t0, t1), histPontos(c.tUR, t0, t1)]);
    const P = pressaoCarta(pl, c), out = [];
    let j = 0;
    for (const [t, T] of pt) {       // UR = última leitura até o instante da temperatura (até 15 min antes)
        while (j + 1 < pu.length && pu[j + 1][0] <= t) j++;
        if (!pu.length || pu[j][0] > t || t - pu[j][0] > 900e3) continue;
        out.push([t, T, pu[j][1]]);
    }
    const passo = Math.max(1, Math.ceil(out.length / 2500));    // no máximo ~2500 pontos desenhados
    PSI.rastro = out.filter((x, i) => i % passo === 0 || i === out.length - 1).map(([t, T, UR]) => ({ t, T, UR, Wg: psi.W(T, Math.min(100, UR), P) * 1000 }));
    PSI.janela = [t0, t1];
}

// ---------------------------------------------------------------- desenho
function desenharCartaPsi(cv, pl, c) {
    const dpr = window.devicePixelRatio || 1, W = Math.max(320, cv.clientWidth), H = W < 600 ? Math.max(300, Math.round(W * 0.85)) : Math.min(620, Math.round(W * 0.56));
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px'; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.body);
    const cTexto = css.getPropertyValue('--texto').trim() || '#1d2b2b', cSuave = css.getPropertyValue('--suave').trim() || '#5f6f6d', cGrade = '#e3eae8', cFundo = '#ffffff';
    ctx.fillStyle = cFundo; ctx.fillRect(0, 0, W, H);
    const P = pressaoCarta(pl, c), atual = estadoAtualPsi(pl, c), obj = estadoObjetivoPsi(pl, c);
    // faixa: a configurada, alargada para caber os pontos
    let tMin = num(c.tMin, 0), tMax = num(c.tMax, 45), wMax = num(c.wMax, 30);
    [...PSI.rastro, atual, obj].forEach(e => { if (!e) return; tMin = Math.min(tMin, Math.floor(e.T / 5) * 5); tMax = Math.max(tMax, Math.ceil(e.T / 5) * 5); wMax = Math.max(wMax, Math.ceil(e.Wg / 5) * 5); });
    const ml = 46, mr = W < 520 ? 44 : 54, mt = 14, mb = 40;
    const X = T => ml + (T - tMin) / (tMax - tMin) * (W - ml - mr), Y = w => H - mb - w / wMax * (H - mt - mb);
    const Tde = x => tMin + (x - ml) / (W - ml - mr) * (tMax - tMin), Wde = y => (H - mb - y) / (H - mt - mb) * wMax;
    PSI.geo = { X, Y, Tde, Wde, ml, mr, mt, mb, W, H, tMin, tMax, wMax, P };
    const recorte = () => {   // só a região abaixo da saturação
        ctx.beginPath(); ctx.moveTo(X(tMin), Y(0));
        for (let T = tMin; T <= tMax + 1e-9; T += 0.25) ctx.lineTo(X(T), Y(Math.min(wMax, psi.W(T, 100, P) * 1000)));
        ctx.lineTo(X(tMax), Y(0)); ctx.closePath();
    };
    ctx.font = '11px "Segoe UI", Roboto, Arial, sans-serif';
    // grade
    ctx.strokeStyle = cGrade; ctx.lineWidth = 1; ctx.fillStyle = cSuave;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let T = Math.ceil(tMin / 5) * 5; T <= tMax; T += 5) { const x = Math.round(X(T)) + 0.5; ctx.beginPath(); ctx.moveTo(x, Y(0)); ctx.lineTo(x, mt); ctx.stroke(); ctx.fillText(String(T), x, H - mb + 5); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const pw = wMax > 40 ? 10 : 5;
    for (let w = 0; w <= wMax + 1e-9; w += pw) { const y = Math.round(Y(w)) + 0.5; ctx.beginPath(); ctx.moveTo(ml, y); ctx.lineTo(W - mr, y); ctx.stroke(); ctx.fillText(String(w), W - mr + 5, y); }
    ctx.fillStyle = cSuave; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText('Temperatura de bulbo seco (°C)', ml + (W - ml - mr) / 2, H - 2);
    ctx.save(); ctx.translate(W - 8, mt + (H - mt - mb) / 2); ctx.rotate(Math.PI / 2); ctx.fillText('W (g/kg ar seco)', 0, 0); ctx.restore();
    // entalpia (tracejado) e bulbo úmido, só dentro da região
    ctx.save(); recorte(); ctx.clip();
    ctx.setLineDash([2, 4]); ctx.strokeStyle = '#b9c7c4';
    const hMin = Math.floor(psi.h(tMin, 0) / 10) * 10, hMax = Math.ceil(psi.h(tMax, wMax / 1000) / 10) * 10;
    for (let h = hMin; h <= hMax; h += 10) { ctx.beginPath(); ctx.moveTo(X(tMin), Y(psi.Wdeh(tMin, h) * 1000)); ctx.lineTo(X(tMax), Y(psi.Wdeh(tMax, h) * 1000)); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.restore();
    // rótulos de entalpia sobre a saturação
    ctx.fillStyle = '#8fa29e'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    for (let h = Math.ceil(hMin / 20) * 20; h <= hMax; h += 20) {
        let a = tMin, b = tMax;   // T onde a linha de entalpia cruza a saturação
        for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (psi.h(m, psi.W(m, 100, P)) > h) b = m; else a = m; }
        const w = psi.W(a, 100, P) * 1000; if (a > tMin + 0.5 && a < tMax - 0.5 && w < wMax) ctx.fillText(`${h}`, X(a) - 3, Y(w) - 2);
    }
    // curvas de UR
    const passoRot = W < 600 ? 20 : 10;
    for (let ur = 10; ur <= 100; ur += 10) {
        ctx.beginPath(); let pri = true, ult = null;
        for (let T = tMin; T <= tMax + 1e-9; T += 0.25) { const w = psi.W(T, ur, P) * 1000; if (w > wMax) break; const x = X(T), y = Y(w); if (pri) { ctx.moveTo(x, y); pri = false; } else ctx.lineTo(x, y); ult = [x, y, T]; }
        ctx.strokeStyle = ur === 100 ? cTexto : '#9fb3ae'; ctx.lineWidth = ur === 100 ? 2 : 1; ctx.stroke();
        if (ult && ur < 100 && ur % passoRot === 0) { ctx.fillStyle = '#7d918d'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(`${ur}%`, Math.min(ult[0] + 2, W - mr - 22), ult[1] - 1); }
    }
    // rastro colorido pelo tempo
    const R = PSI.rastro;
    if (R.length > 1) {
        const [t0, t1] = PSI.janela || [R[0].t, R[R.length - 1].t], dt = Math.max(1, t1 - t0);
        ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (let i = 1; i < R.length; i++) {
            if (R[i].t - R[i - 1].t > Math.max(1800e3, (t1 - t0) / 50)) continue;      // buraco no histórico: não liga
            ctx.strokeStyle = corPlasma((R[i].t - t0) / dt, 0.85); ctx.beginPath(); ctx.moveTo(X(R[i - 1].T), Y(R[i - 1].Wg)); ctx.lineTo(X(R[i].T), Y(R[i].Wg)); ctx.stroke();
        }
        if (R.length < 400) R.forEach(p => { ctx.fillStyle = corPlasma((p.t - t0) / dt, 0.9); ctx.beginPath(); ctx.arc(X(p.T), Y(p.Wg), 2, 0, 7); ctx.fill(); });
    }
    // objetivo e atual
    if (atual && obj) { ctx.setLineDash([6, 5]); ctx.strokeStyle = cTexto; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(atual.T), Y(atual.Wg)); ctx.lineTo(X(obj.T), Y(obj.Wg)); ctx.stroke(); ctx.setLineDash([]); }
    if (obj) {
        const x = X(obj.T), y = Y(obj.Wg);
        ctx.strokeStyle = '#1f6fd1'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 14, y); ctx.moveTo(x, y - 14); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 14); ctx.stroke();
        ctx.fillStyle = '#1f6fd1'; ctx.font = '600 12px "Segoe UI", Roboto, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('objetivo', x + 12, y - 8);
    }
    if (atual) {
        const x = X(atual.T), y = Y(atual.Wg);
        ctx.fillStyle = '#c2410c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#c2410c'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
        ctx.fillStyle = '#c2410c'; ctx.font = '600 12px "Segoe UI", Roboto, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('agora', x + 13, y + 6);
    }
    // ponto do rastro sob o cursor
    if (PSI.hover) { const p = PSI.hover; ctx.fillStyle = cTexto; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(p.T), Y(p.Wg), 5, 0, 7); ctx.fill(); ctx.stroke(); }
    // borda
    ctx.strokeStyle = cSuave; ctx.lineWidth = 1; ctx.strokeRect(ml + 0.5, mt + 0.5, W - ml - mr, H - mt - mb);
}

// ---------------------------------------------------------------- tela
function tabelaEstadosPsi(a, o) {
    const linha = (rot, f, un, dec) => `<tr><th>${rot}</th><td class="col-num">${a ? formatarNumero(f(a), dec) : '—'}</td><td class="col-num">${o ? formatarNumero(f(o), dec) : '—'}</td><td class="col-num">${a && o ? (f(o) - f(a) >= 0 ? '+' : '') + formatarNumero(f(o) - f(a), dec) : '—'}</td><td>${un}</td></tr>`;
    return `<table class="tabela status-tabela psi-tabela"><thead><tr><th></th><th class="col-num">Agora</th><th class="col-num">Objetivo</th><th class="col-num">Diferença</th><th></th></tr></thead><tbody>
        ${linha('Temperatura (bulbo seco)', e => e.T, '°C', 1)}${linha('Umidade relativa', e => e.UR, '%', 1)}${linha('Bulbo úmido', e => e.Tbu, '°C', 1)}
        ${linha('Ponto de orvalho', e => e.Td, '°C', 1)}${linha('Razão de mistura', e => e.Wg, 'g/kg', 2)}${linha('Entalpia', e => e.h, 'kJ/kg', 1)}${linha('Volume específico', e => e.v, 'm³/kg', 3)}</tbody></table>
        <p class="nota">Diferença de entalpia × vazão mássica de ar = potência para levar o ar do ponto atual ao objetivo (positiva: aquecer/umidificar; negativa: resfriar/desumidificar).</p>`;
}
PAGINAS.psicrometria = {
    titulo: 'Carta psicrométrica',
    render(id) {
        const pls = SUP.p.plantas;
        if (!pls.length) return `<div class="container">${vazio('Crie uma planta primeiro. <a href="#/inicio">Início</a>')}</div>`;
        const pl = SUP.planta(id) || SUP.planta(PSI.pl) || pls[0]; PSI.pl = pl.id;
        const c = cartaAtual(pl); if (c) PSI.carta = c.id;
        const topo = `<select id="psi-planta" aria-label="Planta">${pls.map(p => `<option value="${p.id}"${p === pl ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>${chipConexao(pl)}`;
        if (!c) return `<div class="container">${cabecalho(`${icone('umidade')} Carta psicrométrica`, 'Estado do ar (temperatura e umidade) sobre a carta, com o ponto objetivo e o rastro do histórico.', topo)}
            <section class="card">${vazio(`Nenhuma carta nesta planta. <button type="button" class="btn btn-primary btn-sm" data-acao="psi-add" data-pl="${pl.id}">${icone('mais')} Criar carta</button>`)}</section></div>`;
        const o = idsObjetivoPsicro(c), vo = [valorTag(o.t), valorTag(o.ur)];
        const filtroT = t => t.tipo === 'temperatura' && !t.id.startsWith('ps_'), filtroU = t => t.tipo === 'umidade' && !t.id.startsWith('ps_');
        return `<div class="container">${cabecalho(`${icone('umidade')} Carta psicrométrica`, 'Estado do ar sobre a carta, com o ponto objetivo (variáveis da planta) e o rastro do histórico colorido pelo tempo.', topo)}
            <div class="abas" role="tablist">${pl.cartasPsicro.map(x => `<button type="button" role="tab" class="aba${x === c ? ' ativa' : ''}" data-acao="psi-carta" data-id="${x.id}">${esc(x.nome)}</button>`).join('')}
                <button type="button" class="aba" data-acao="psi-add" data-pl="${pl.id}">${icone('mais')} Carta</button></div>
            <section class="card">
                <div class="barra-filtro psi-barra">
                    <label>Rastro <select id="psi-periodo">${PERIODOS_PSI.map(([k, n]) => `<option value="${k}"${PSI.periodo === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
                    ${PSI.periodo === 'data' ? `<label>Dia <input type="date" id="psi-dia" value="${escAttr(PSI.dia || diaISO(Date.now()))}"></label>` : ''}
                    <button type="button" class="btn ${PSI.marcar ? 'btn-primary' : 'btn-secondary'} btn-sm" data-acao="psi-marcar">${icone('ajustar')} ${PSI.marcar ? 'Clique na carta para marcar o objetivo' : 'Marcar objetivo na carta'}</button>
                    <span class="nota" id="psi-info"></span>
                </div>
                <div class="psi-area"><canvas id="psi-cv" aria-label="Carta psicrométrica"></canvas><div class="grafico-dica" id="psi-dica" hidden></div></div>
                <div class="psi-legenda"><span>mais antigo</span><span class="psi-escala"></span><span>mais recente</span><span class="nota" id="psi-janela"></span><span class="nota" id="psi-pressao"></span>
                    <span class="psi-marca psi-marca-atual"></span> agora <span class="psi-marca psi-marca-obj"></span> objetivo</div>
            </section>
            <div class="grade-2">
            <section class="card"><h2>Estado do ar</h2><div id="psi-estados">${tabelaEstadosPsi(estadoAtualPsi(pl, c), estadoObjetivoPsi(pl, c))}</div></section>
            <section class="card"><h2>Configuração</h2>
                <div class="grade-campos">
                    <label>Nome da carta <input type="text" data-ref="psi:${c.id}.nome" value="${escAttr(c.nome)}" data-rerender></label>
                    <label>Temperatura (bulbo seco) <select data-ref="psi:${c.id}.tT" data-rerender>${optsTags(pl, c.tT, filtroT, '— escolha —')}</select></label>
                    <label>Umidade relativa <select data-ref="psi:${c.id}.tUR" data-rerender>${optsTags(pl, c.tUR, filtroU, '— escolha —')}</select></label>
                    <label>Pressão (opcional) <select data-ref="psi:${c.id}.tP" data-rerender>${optsTags(pl, c.tP, t => t.tipo === 'pressao', `fixa: ${formatarNumero(num(c.pressaoKPa, 101.325), 3)} kPa`)}</select></label>
                    ${c.tP ? '' : `<label>Pressão fixa (kPa) <input type="number" step="any" data-ref="psi:${c.id}.pressaoKPa" value="${c.pressaoKPa}" data-rerender><small>nível do mar: 101,325</small></label>`}
                    <label>Temperatura objetivo (°C) <input type="number" step="0.1" data-ref="tag:${o.t}.valorManual" value="${vo[0] ?? ''}" data-rerender><small>variável <code>${esc((pl.tags.find(x => x.id === o.t) || {}).variavel || '')}</code></small></label>
                    <label>Umidade objetivo (%) <input type="number" step="0.5" min="0" max="100" data-ref="tag:${o.ur}.valorManual" value="${vo[1] ?? ''}" data-rerender><small>variável <code>${esc((pl.tags.find(x => x.id === o.ur) || {}).variavel || '')}</code></small></label>
                    <label>Faixa de temperatura (°C) <span class="psi-faixa"><input type="number" step="1" data-ref="psi:${c.id}.tMin" value="${c.tMin}" data-rerender aria-label="mínima"> a <input type="number" step="1" data-ref="psi:${c.id}.tMax" value="${c.tMax}" data-rerender aria-label="máxima"></span></label>
                    <label>W máximo (g/kg) <input type="number" step="1" data-ref="psi:${c.id}.wMax" value="${c.wMax}" data-rerender></label>
                </div>
                <p class="nota">O objetivo são duas variáveis digitadas da planta: aparecem na planta e podem ser usadas em equações, alarmes e regras (ex.: ligar o aquecedor quando a temperatura estiver abaixo do objetivo).</p>
                <div class="botoes"><button type="button" class="btn btn-danger btn-sm" data-acao="psi-del" data-pl="${pl.id}" data-id="${c.id}">${icone('lixo')} Excluir carta</button></div>
            </section></div></div>`;
    },
    montar(raiz) {
        const pl = SUP.planta(PSI.pl); const sel = $('#psi-planta', raiz);
        if (sel) sel.addEventListener('change', e => { location.hash = '#/psicrometria/' + e.target.value; });
        const c = pl && cartaAtual(pl); if (!c) return null;
        const cv = $('#psi-cv', raiz), dica = $('#psi-dica', raiz);
        const per = $('#psi-periodo', raiz); per.addEventListener('change', () => { PSI.periodo = per.value; renderPagina(true); });
        const dia = $('#psi-dia', raiz); if (dia) dia.addEventListener('change', () => { PSI.dia = dia.value; recarregar(); });
        const esc0 = $('.psi-escala', raiz); if (esc0) esc0.style.background = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(f => corPlasma(f)).join(', ')})`;
        const desenhar = () => desenharCartaPsi(cv, pl, c);
        const infoJanela = () => {
            const j = $('#psi-janela', raiz); if (!j) return;
            const [t0, t1] = janelaPsi();
            const pp = $('#psi-pressao', raiz); if (pp) pp.textContent = `· P = ${formatarNumero(pressaoCarta(pl, c), 2)} kPa · tracejado: entalpia (kJ/kg)`;
            j.textContent = `${dataHora(t0)} a ${dataHora(t1)} · ${PSI.rastro.length} ponto(s)${!c.tT || !c.tUR ? ' · escolha as variáveis de temperatura e umidade' : PSI.rastro.length ? '' : ' · sem histórico neste período'}`;
        };
        const recarregar = async () => { await carregarRastroPsi(pl, c); infoJanela(); desenhar(); };
        cv.addEventListener('pointermove', e => {
            const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = PSI.geo; if (!g) return;
            const T = g.Tde(x), Wg = g.Wde(y);
            let perto = null, dmin = 144;
            for (const p of PSI.rastro) { const d = (g.X(p.T) - x) ** 2 + (g.Y(p.Wg) - y) ** 2; if (d < dmin) { dmin = d; perto = p; } }
            PSI.hover = perto; desenhar();
            const UR = psi.URdeW(T, Wg / 1000, g.P);
            const lin = [];
            if (perto) lin.push(`<div class="grafico-dica-t">${dataHora(perto.t)}</div><div><b>${formatarNumero(perto.T, 1)} °C</b> · <b>${formatarNumero(perto.UR, 1)} %</b> · ${formatarNumero(perto.Wg, 2)} g/kg</div>`);
            if ((!perto || PSI.marcar) && x > g.ml && x < g.W - g.mr && y > g.mt && y < g.H - g.mb && UR <= 100.5) lin.push(`<div${perto ? ' style="margin-top:.3rem;opacity:.75"' : ''}>${PSI.marcar ? '<b>clique para marcar o objetivo</b><br>' : ''}cursor: ${formatarNumero(T, 1)} °C · ${formatarNumero(Math.max(0, UR), 1)} % · ${formatarNumero(Wg, 2)} g/kg · h ${formatarNumero(psi.h(T, Wg / 1000), 1)} kJ/kg</div>`);
            dica.hidden = !lin.length; dica.innerHTML = lin.join('');
            if (lin.length) { const lw = dica.offsetWidth; dica.style.left = Math.max(4, Math.min(x + 14 + lw > g.W ? x - lw - 14 : x + 14, g.W - lw - 4)) + 'px'; dica.style.top = Math.max(4, Math.min(y - 10, g.H - dica.offsetHeight - 4)) + 'px'; }
        });
        cv.addEventListener('pointerleave', () => { PSI.hover = null; dica.hidden = true; desenhar(); });
        cv.addEventListener('click', async e => {
            if (!PSI.marcar) return;
            if (typeof exigirPerfil === 'function' && !(await exigirPerfil('tecnico', 'marcar o objetivo'))) return;
            const r = cv.getBoundingClientRect(), g = PSI.geo, T = g.Tde(e.clientX - r.left), Wg = g.Wde(e.clientY - r.top);
            const UR = psi.URdeW(T, Wg / 1000, g.P);
            if (!(UR > 0 && UR <= 100.5)) { avisar('Fora da carta: o objetivo precisa ficar abaixo da curva de saturação (100 %).', 'erro'); return; }
            const o = idsObjetivoPsicro(c), a = SUP.tag(o.t), b = SUP.tag(o.ur);
            a.valorManual = Math.round(T * 10) / 10; b.valorManual = Math.round(Math.min(100, UR) * 2) / 2;
            definirValor(pl, a, a.valorManual); definirValor(pl, b, b.valorManual);
            logar('config', `${c.nome}: objetivo marcado na carta psicrométrica (${formatarNumero(a.valorManual, 1)} °C, ${formatarNumero(b.valorManual, 1)} %)`, pl.nome);
            PSI.marcar = false; SUP.alterado('tag'); renderPagina(true);
        });
        const ro = new ResizeObserver(desenhar); ro.observe(cv.parentElement);
        recarregar();
        const tmr = setInterval(() => { if (Date.now() - PSI.carregadoEm > (PSI.periodo === 'hora' || PSI.periodo === 'meio' ? 30e3 : 120e3) && PSI.periodo !== 'data') recarregar(); }, 10e3);
        PSI._desenhar = desenhar;
        return () => { ro.disconnect(); clearInterval(tmr); PSI._desenhar = null; };
    },
    atualizar(sujos, forcar) {
        const pl = SUP.planta(PSI.pl), c = pl && cartaAtual(pl); if (!c) return;
        const o = idsObjetivoPsicro(c);
        if (!forcar && ![c.tT, c.tUR, c.tP, o.t, o.ur].some(id => id && sujos.has(id))) return;
        if (PSI._desenhar) PSI._desenhar();
        const est = $('#psi-estados'); if (est) est.innerHTML = tabelaEstadosPsi(estadoAtualPsi(pl, c), estadoObjetivoPsi(pl, c));
        const inf = $('#psi-info'); const a = estadoAtualPsi(pl, c);
        if (inf) inf.textContent = a ? `agora: ${formatarNumero(a.T, 1)} °C · ${formatarNumero(a.UR, 1)} % · ${formatarNumero(a.Wg, 2)} g/kg` : 'sem leitura atual';
    }
};

Object.assign(ACOES, {
    'psi-add': async b => {
        const pl = SUP.planta(b.dataset.pl);
        const nome = await confirmar('Nova carta psicrométrica', 'Dê um nome (ex.: ar da sala, ar de entrada do secador).', { botao: 'Criar', campo: { rotulo: 'Nome', valor: pl.cartasPsicro.length ? `Ar ${pl.cartasPsicro.length + 1}` : 'Ar ambiente' } });
        if (!nome) return;
        const T = pl.tags.find(t => t.tipo === 'temperatura' && t.origem === 'mqtt'), U = pl.tags.find(t => t.tipo === 'umidade' && t.origem === 'mqtt'), P = pl.tags.find(t => t.tipo === 'pressao' && t.origem === 'mqtt');
        const c = criarCartaPsicro({ nome: nome.trim() || 'Ar', tT: T ? T.id : '', tUR: U ? U.id : '', tP: P ? P.id : '' });
        pl.cartasPsicro.push(c); PSI.carta = c.id; garantirVariaveis(pl); prepararPlanta(pl); SUP.alterado('psi'); renderPagina(true);
    },
    'psi-carta': b => { PSI.carta = b.dataset.id; renderPagina(true); },
    'psi-marcar': () => { PSI.marcar = !PSI.marcar; renderPagina(true); },
    'psi-del': async b => {
        const pl = SUP.planta(b.dataset.pl);
        if (!(await confirmar('Excluir carta?', 'As duas variáveis do objetivo também saem da planta.', { botao: 'Excluir', perigo: true }))) return;
        pl.cartasPsicro = pl.cartasPsicro.filter(x => x.id !== b.dataset.id); garantirVariaveis(pl); prepararPlanta(pl); SUP.alterado('psi'); renderPagina(true);
    }
});
