/**
 * © 2026 Supervisório MQTT — InstAgri, Laboratório de Instrumentação Agrícola (Engenharia Agrícola, UFPel). Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE).
 *
 * MONTADOR DE EQUAÇÕES: ao clicar num campo de equação ou condição (qualquer campo com data-expr-pl), aparece
 * logo abaixo a lista das variáveis da planta (com o valor atual) e os operadores — comparar, lógicos, matemáticos
 * e funções. Um clique insere no ponto do cursor. O campo é salvo ao sair dele, como se tivesse sido digitado.
 */

'use strict';

const MONT = { el: null, painel: null, filtro: '' };

const OPS_MONTADOR = [
    ['Comparar', [['>', ' > '], ['<', ' < '], ['≥', ' >= '], ['≤', ' <= '], ['=', ' == '], ['≠', ' != '], ['entre', 'entre(, , )', 'entre(x, mín, máx): 1 se mín ≤ x ≤ máx']]],
    ['Lógica', [['E', ' e ', 'as duas condições'], ['OU', ' ou ', 'qualquer uma das condições'], ['NÃO', 'nao ()', 'nao (condição): inverte a condição'], ['(', '('], [')', ')'], ['se', 'se(, , )', 'se(condição, valor se sim, valor se não)']]],
    ['Matemática', [['+', ' + '], ['−', ' - '], ['×', ' * '], ['÷', ' / '], ['^', ' ^ ', 'potência'], ['%', ' % ', 'resto da divisão'], ['abs', 'abs()'], ['mín', 'min(, )'], ['máx', 'max(, )'], ['média', 'media(, )'], ['√', 'sqrt()'], ['arred.', 'round()']]],
    ['Ar e energia', [['orvalho', 'orvalho(, )', 'orvalho(T, UR): ponto de orvalho em °C'], ['entalpia', 'entalpia(, )', 'entalpia(T, UR) em kJ/kg'], ['nível do mar', 'nivel_mar(, )', 'nivel_mar(P, altitude em m)'], ['pot. trif.', 'pot_tri(, , )', 'pot_tri(V, I, FP) em kW'], ['hora', 'hora', 'hora do dia, 0 a 23']]]
];

function painelMontadorHtml(pl, el) {
    const f = MONT.filtro.trim().toLowerCase();
    const tags = pl.tags.filter(t => t.variavel && (!f || t.variavel.toLowerCase().includes(f) || t.nome.toLowerCase().includes(f)));
    const chip = t => {
        const v = valorTag(t.id), T = TIPOS_VAR[t.tipo] || {};
        return `<button type="button" class="mt-var" data-ins="${escAttr(t.variavel)}" title="${escAttr(t.nome)}${t.unidade ? ' (' + t.unidade + ')' : ''}">${icone(t.tipo)}<code>${esc(t.variavel)}</code><small>${Number.isFinite(v) ? formatarNumero(v, t.dec ?? T.dec ?? 2) + (t.unidade ? ' ' + esc(t.unidade) : '') : '—'}</small></button>`;
    };
    return `<div class="mt-topo"><b>Variáveis da planta</b> <small>clique para inserir no cursor</small>
            ${pl.tags.length > 12 ? `<input type="search" class="mt-filtro" placeholder="filtrar variáveis" value="${escAttr(MONT.filtro)}" aria-label="Filtrar variáveis">` : ''}</div>
        <div class="mt-vars">${tags.map(chip).join('') || '<small class="nota">nenhuma variável</small>'}</div>
        <div class="mt-ops">${OPS_MONTADOR.map(([g, ops]) => `<div class="mt-grupo"><small>${g}</small>${ops.map(([r, ins, dica]) => `<button type="button" class="mt-op" data-ins="${escAttr(ins)}"${dica ? ` title="${escAttr(dica)}"` : ''}>${esc(r)}</button>`).join('')}</div>`).join('')}</div>
        <small class="nota">Exemplo: <code>umidade &gt; 80 e (temperatura &gt; 25 ou temperatura &lt; 10)</code> · <code>(temperatura - orvalho_ar) * 2</code></small>`;
}
function abrirMontador(el) {
    const pl = SUP.planta(el.dataset.exprPl); if (!pl) return;
    if (MONT.el === el && MONT.painel && MONT.painel.isConnected) return;
    fecharMontador();
    const p = document.createElement('div'); p.className = 'montador-expr'; p.innerHTML = painelMontadorHtml(pl, el);
    const ancora = el.closest('label, .campo, td') || el;
    ancora.insertAdjacentElement('afterend', p);
    MONT.el = el; MONT.painel = p; MONT.porBotao = false;
}
function fecharMontador() {
    const el = MONT.el;
    if (MONT.painel) MONT.painel.remove();
    MONT.el = null; MONT.painel = null;
    // texto mudado por clique nos botões: salva como se tivesse sido digitado
    if (el && el.isConnected && MONT.porBotao) el.dispatchEvent(new Event('change', { bubbles: true }));
}
function inserirNoCampo(el, txt) {
    const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a, antes = el.value.slice(0, a);
    let ins = txt;
    if (/^\s/.test(ins) && /\s$/.test(antes)) ins = ins.trimStart();                  // sem espaço duplo
    if (/^[A-Za-z_(]/.test(ins) && /[A-Za-z0-9_)]$/.test(antes)) ins = ' ' + ins;       // variável logo após outra
    el.value = antes + ins + el.value.slice(b); MONT.porBotao = true;
    // função: cursor dentro dos parênteses
    const pos = ins.includes('(') ? antes.length + ins.indexOf('(') + 1 : antes.length + ins.length;
    el.focus(); el.setSelectionRange(pos, pos);
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

document.addEventListener('focusin', e => {
    const el = e.target.closest && e.target.closest('input[data-expr-pl], textarea[data-expr-pl]');
    if (el) { abrirMontador(el); return; }
    if (MONT.painel && MONT.painel.contains(e.target)) return;      // caixa de filtro do próprio painel
    if (MONT.el) fecharMontador();
});
document.addEventListener('mousedown', e => {
    if (!MONT.painel) return;
    const b = e.target.closest('.montador-expr [data-ins]');
    if (b) { e.preventDefault(); inserirNoCampo(MONT.el, b.dataset.ins); return; }
    if (MONT.painel.contains(e.target) || e.target === MONT.el) return;
    setTimeout(() => { if (MONT.el && document.activeElement !== MONT.el && !(MONT.painel && MONT.painel.contains(document.activeElement))) fecharMontador(); }, 0);
});
document.addEventListener('input', e => {
    if (!e.target.classList || !e.target.classList.contains('mt-filtro') || !MONT.painel) return;
    MONT.filtro = e.target.value;
    const pl = SUP.planta(MONT.el.dataset.exprPl), q = MONT.painel.querySelector('.mt-vars');
    const tmp = document.createElement('div'); tmp.innerHTML = painelMontadorHtml(pl, MONT.el);
    q.replaceWith(tmp.querySelector('.mt-vars'));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && MONT.painel) { const el = MONT.el; fecharMontador(); if (el) el.blur(); } });

// ---------------------------------------------------------------- montar condição por partes (regras)
/** Linha "variável · operador · valor ou variável · E/OU · Adicionar" que escreve a condição. */
function montarCondicaoHtml(pl, id) {
    const vars = pl.tags.filter(t => t.variavel);
    const ops = [['>', 'maior que'], ['>=', 'maior ou igual a'], ['<', 'menor que'], ['<=', 'menor ou igual a'], ['==', 'igual a'], ['!=', 'diferente de']];
    return `<div class="montar-cond" data-mc="${id}"><b>Montar a condição</b>
        <select class="mc-a" aria-label="Variável">${vars.map(t => `<option value="${escAttr(t.variavel)}">${esc(t.nome)} (${esc(t.variavel)})</option>`).join('')}</select>
        <select class="mc-op" aria-label="Comparação">${ops.map(([o, n]) => `<option value="${o}">${n}</option>`).join('')}</select>
        <input type="text" class="mc-b" list="mc-dl-${id}" placeholder="número ou variável" aria-label="Valor ou variável" spellcheck="false">
        <datalist id="mc-dl-${id}">${vars.map(t => `<option value="${escAttr(t.variavel)}">${esc(t.nome)}</option>`).join('')}</datalist>
        <select class="mc-con" aria-label="Ligação com o que já existe"><option value="e">E (as duas)</option><option value="ou">OU (qualquer uma)</option></select>
        <button type="button" class="btn btn-secondary btn-sm" data-acao="mc-add" data-pl="${pl.id}" data-id="${id}">${icone('mais')} Adicionar à condição</button></div>`;
}
ACOES['mc-add'] = b => {
    const pl = SUP.planta(b.dataset.pl), p = pl.publicacoes.find(x => x.id === b.dataset.id), box = b.closest('.montar-cond');
    const a = box.querySelector('.mc-a').value, op = box.querySelector('.mc-op').value, v = box.querySelector('.mc-b').value.trim().replace(',', '.'), con = box.querySelector('.mc-con').value;
    if (!a) throw new Error('escolha a variável');
    if (!v) throw new Error('digite o valor (número) ou o nome de outra variável');
    const parte = `${a} ${op} ${v}`, atual = String(p.condicao || '').trim();
    // mistura de E com OU: o que já existia fica entre parênteses para não mudar o sentido
    const outro = con === 'e' ? /\s(ou|\|\|)\s/i : /\s(e|&&)\s/i;
    p.condicao = !atual ? parte : `${outro.test(atual) ? `(${atual})` : atual} ${con} ${parte}`;
    const er = conferirExpr(p.condicao, variaveisConhecidas(pl));
    if (er) avisar('Atenção: ' + er, 'erro');
    SUP.alterado('pub'); renderPagina(true);
};
