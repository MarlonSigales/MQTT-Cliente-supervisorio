/**
 * © 2026 Supervisório MQTT — InstAgri, Laboratório de Instrumentação Agrícola (Engenharia Agrícola, UFPel). Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE).
 *
 * CONFIGURAR: planta, conexão com o broker, áreas, equipamentos (com horímetro), variáveis (tópicos, equações,
 * integrais, alarmes, faixa e gravação) e alarmes por equação. E a página da NUVEM DA EQUIPE (configuração e histórico).
 * Tudo salva sozinho ao sair do campo (não há botão "salvar").
 */

'use strict';

const PRESETS_BROKER = [
    ['Servidor MQTT agrícola (Orange Pi) — wss 9443', 'wss://10.0.0.100:9443'],
    ['EMQX público — wss 8084', 'wss://broker.emqx.io:8084/mqtt'],
    ['HiveMQ público — wss 8884', 'wss://broker.hivemq.com:8884/mqtt'],
    ['EMQX na rede local — ws 8083', 'ws://192.168.0.10:8083/mqtt'],
    ['Mosquitto na rede local — ws 9001', 'ws://192.168.0.10:9001'],
    ['Broker de teste deste projeto — ws 8090', 'ws://localhost:8090/mqtt']
];
const CFG = { abertos: new Set() };

function optsTags(pl, sel, filtro = () => true, vazioTxt = '—') {
    return `<option value="">${vazioTxt}</option>` + pl.tags.filter(filtro).map(t => `<option value="${t.id}"${t.id === sel ? ' selected' : ''}>${esc(t.nome)}${t.unidade ? ' (' + esc(t.unidade) + ')' : ''}</option>`).join('');
}
function optsEquip(pl, sel) { return '<option value="">— sem equipamento —</option>' + pl.equipamentos.map(e => `<option value="${e.id}"${e.id === sel ? ' selected' : ''}>${esc(e.nome)}</option>`).join(''); }
function optsArea(pl, sel) { return '<option value="">— sem área —</option>' + pl.areas.map(a => `<option value="${a.id}"${a.id === sel ? ' selected' : ''}>${esc(a.nome)}</option>`).join(''); }

PAGINAS.configurar = {
    titulo: 'Configurar',
    render(id) {
        const pls = SUP.p.plantas;
        if (!pls.length) return `<div class="container">${cabecalho(`${icone('configurar')} Configurar`)}${htmlComecar()}</div>`;
        const pl = SUP.planta(id) || pls[0];
        const c = pl.conexao, publico = /emqx\.io|hivemq\.com|mosquitto\.org/i.test(c.url);
        const ehHttps = location.protocol === 'https:';
        const cert = c.tipo === 'mqtt' ? paginaCertificado(c.url) : '';
        return `<div class="container">${cabecalho(`${icone('configurar')} Configurar`, 'Tudo é salvo sozinho neste navegador ao sair de cada campo. Para levar a outro computador: "Baixar arquivo" ou Nuvem da equipe.',
            `<select id="cfg-planta" aria-label="Planta">${pls.map(p => `<option value="${p.id}"${p === pl ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
             <button type="button" class="btn btn-secondary btn-sm" data-acao="planta-branco">${icone('mais')} Nova planta</button>`)}
            <nav class="ancoras">${[['geral', 'Planta'], ['conexao', 'Conexão'], ['areas', 'Áreas'], ['equipamentos', 'Equipamentos e horímetros'], ['variaveis', 'Variáveis'], ['alarmes-eq', 'Alarmes por equação'], ['acesso', 'Acesso'], ['arquivo', 'Arquivo']].map(([a, n]) => `<a href="#/configurar/${pl.id}" data-acao="ir-ancora" data-a="${a}">${n}</a>`).join('')}</nav>

            <section class="card" id="geral"><h2>Planta</h2><div class="grade-campos">
                <label>Nome <input type="text" data-ref="pl:${pl.id}.nome" value="${escAttr(pl.nome)}" data-rerender></label>
                <label>Cor <input type="color" data-ref="pl:${pl.id}.cor" value="${escAttr(pl.cor)}"></label>
                <label class="largo">Descrição <input type="text" data-ref="pl:${pl.id}.descricao" value="${escAttr(pl.descricao)}" placeholder="ex.: Unidade de Capão do Leão — safra 2026/27"></label>
                <label class="largo">Nome do supervisório (aparece no topo e nos relatórios) <input type="text" data-ref="proj.nome" value="${escAttr(SUP.p.nome)}"></label></div></section>

            <section class="card" id="conexao"><div class="card-topo"><h2>Conexão</h2>${chipConexao(pl)}<div class="botoes">${botaoConexao(pl)}</div></div>
                <div class="seg" role="group" aria-label="Tipo de conexão">
                    <button type="button" class="seg-btn${c.tipo === 'mqtt' ? ' ativo' : ''}" data-acao="cfg-tipo" data-pl="${pl.id}" data-tipo="mqtt">Broker MQTT</button>
                    <button type="button" class="seg-btn${c.tipo === 'simulado' ? ' ativo' : ''}" data-acao="cfg-tipo" data-pl="${pl.id}" data-tipo="simulado"${pl.simulacao ? '' : ' disabled title="Só os modelos prontos trazem simulação"'}>Simulação (sem broker)</button></div>
                ${c.tipo === 'simulado' ? `<p class="nota">A simulação publica nos mesmos tópicos que o campo publicaria e responde aos comandos e aos controladores. Para usar o equipamento real, escolha "Broker MQTT", preencha o endereço e conecte.</p>` : ''}
                <div class="grade-campos">
                    <label class="largo">Endereço WebSocket do broker <input type="text" data-ref="pl:${pl.id}.conexao.url" value="${escAttr(c.url)}" placeholder="wss://servidor:8084/mqtt" spellcheck="false">
                        <small>O navegador só fala MQTT por WebSocket. EMQX: 8083 (ws) e 8084 (wss), caminho /mqtt. Mosquitto: a porta do <code>listener … protocol websockets</code>.${ehHttps ? ' Esta página está em https: use <b>wss://</b>.' : ''}</small></label>
                    <div class="largo chips"><span class="chips-rotulo">Prontos:</span>${PRESETS_BROKER.map(([n, u]) => `<button type="button" class="chip" data-acao="cfg-preset" data-pl="${pl.id}" data-url="${escAttr(u)}">${esc(n)}</button>`).join('')}</div>
                    ${cert ? `<p class="largo aviso-inline aviso-cert">${estadoConexao(pl.id) === 'erro' ? '<b>Sem conexão?</b> ' : ''}Servidor local com certificado próprio: instale o certificado dele uma vez em cada computador ou celular (a página explica como) e reabra o navegador. Sem ele, o navegador recusa a conexão segura. Trocou de placa? Remova antes o certificado antigo (a página também explica).
                        <a class="btn btn-secondary btn-sm" href="${escAttr(cert)}" target="_blank" rel="noopener">⬇ Baixar o certificado do servidor</a></p>` : ''}
                    ${publico ? `<p class="largo aviso-inline">Broker público: qualquer pessoa na internet pode ler e publicar nestes tópicos. Use só para testes; para comandar equipamento real use um broker com usuário e senha (e TLS).</p>` : ''}
                    <label>Usuário <input type="text" data-ref="pl:${pl.id}.conexao.usuario" value="${escAttr(c.usuario)}" autocomplete="off"></label>
                    <label>Senha <input type="password" id="cfg-senha" value="${escAttr(Senhas.de(pl.id))}" autocomplete="new-password" placeholder="fica só neste navegador"></label>
                    <label>Prefixo dos tópicos <input type="text" data-ref="pl:${pl.id}.conexao.prefixo" value="${escAttr(c.prefixo)}" placeholder="ex.: fazenda/ubs" spellcheck="false"><small>É colocado na frente do tópico de cada variável. Tópico começando com "/" ignora o prefixo.</small></label>
                    <label>QoS das assinaturas <select data-ref="pl:${pl.id}.conexao.qos" data-tipo="num"><option value="0"${+c.qos === 0 ? ' selected' : ''}>0 — no máximo uma vez</option><option value="1"${+c.qos === 1 ? ' selected' : ''}>1 — pelo menos uma vez</option><option value="2"${+c.qos === 2 ? ' selected' : ''}>2 — exatamente uma vez</option></select></label>
                    <label>Versão do MQTT <select data-ref="pl:${pl.id}.conexao.versao" data-tipo="num"><option value="4"${+c.versao !== 5 ? ' selected' : ''}>3.1.1 (compatível com todos)</option><option value="5"${+c.versao === 5 ? ' selected' : ''}>5.0 (motivos de recusa claros)</option></select></label>
                    <label>Keepalive (s) <input type="number" min="5" max="600" data-ref="pl:${pl.id}.conexao.keepalive" value="${c.keepalive}"></label>
                    <label>Início do identificador <input type="text" data-ref="pl:${pl.id}.conexao.clientId" value="${escAttr(c.clientId)}" placeholder="supervisorio"><small>Um final aleatório é acrescentado (duas abas não se derrubam).</small></label>
                    <label class="campo-inline largo"><input type="checkbox" data-ref="pl:${pl.id}.conexao.lwt"${c.lwt ? ' checked' : ''}> Avisar o campo quando o supervisório cair (Last Will em <code>${esc((c.prefixo ? c.prefixo.replace(/\/+$/, '') + '/' : '') + 'supervisorio/status')}</code> = offline)</label>
                    ${pl.simulacao && c.tipo === 'mqtt' ? `<label class="campo-inline largo"><input type="checkbox" data-ref="pl:${pl.id}.conexao.campoVirtual"${c.campoVirtual ? ' checked' : ''}> Rodar a <b>planta virtual</b> neste navegador: ao conectar, um segundo cliente publica no broker como se fosse o campo (sensores, retornos e resposta de status)</label>` : ''}
                </div><p class="nota">Mudou a conexão? Clique em Desconectar e Conectar de novo.</p>
                <div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="pedir-status" data-pl="${pl.id}">${icone('zoom')} Pedir status (todos os tópicos)</button><button type="button" class="btn btn-danger btn-sm" data-acao="limpar-conexao" data-pl="${pl.id}">${icone('lixo')} Apagar conexão</button></div>
                <p class="nota">Publica em <code>${esc(topicoCompleto(pl, 'status/get'))}</code> e mostra o que o campo responder em <code>${esc(topicoCompleto(pl, 'status'))}</code>.</p></section>

            <section class="card" id="areas"><div class="card-topo"><h2>Áreas</h2><button type="button" class="btn btn-secondary btn-sm" data-acao="cfg-area-add" data-pl="${pl.id}">${icone('mais')} Área</button></div>
                <ul class="lista-editavel">${pl.areas.map(a => `<li><input type="text" data-ref="area:${a.id}.nome" value="${escAttr(a.nome)}" aria-label="Nome da área"><button type="button" class="btn-icone" data-acao="cfg-area-del" data-pl="${pl.id}" data-id="${a.id}" title="Excluir">${icone('lixo')}</button></li>`).join('') || '<li class="nota">Sem áreas.</li>'}</ul></section>

            <section class="card" id="equipamentos"><div class="card-topo"><h2>Equipamentos e horímetros</h2><button type="button" class="btn btn-secondary btn-sm" data-acao="cfg-eq-add" data-pl="${pl.id}">${icone('mais')} Equipamento</button></div>
                <p class="nota">O horímetro conta o tempo <b>desligado</b> (abaixo do limite de ligado), <b>em vazio</b> (entre os limites) e <b>trabalhando</b> (acima do limite de trabalho), pela corrente, potência, estado ou por equações. Sem limite de trabalho, ligado conta como trabalhando.</p>
                ${pl.equipamentos.map(eq => htmlEquip(pl, eq)).join('') || '<p class="nota">Nenhum equipamento. Eles também são criados ao desenhar o sinótico.</p>'}</section>

            <section class="card" id="variaveis"><div class="card-topo"><h2>Variáveis (${pl.tags.length})</h2><a class="btn btn-secondary btn-sm" href="#/logs" data-acao="cfg-descobrir" data-pl="${pl.id}">${icone('zoom')} Descobrir tópicos</a></div>
                <div class="chips"><span class="chips-rotulo">Adicionar:</span>${['temperatura', 'umidade', 'orvalho', 'co2', 'pressao', 'peso', 'volume', 'nivel', 'velocidade', 'aceleracao', 'corrente', 'tensao', 'fp', 'potencia', 'energia', 'estado', 'equacao', 'generico'].map(k => `<button type="button" class="chip chip-ico" data-acao="cfg-tag-add" data-pl="${pl.id}" data-tipo="${k}">${icone(k)} ${esc(TIPOS_VAR[k].nome)}</button>`).join('')}</div>
                <details class="dicas"><summary>Equações: o que dá para usar</summary><div><p>Use o <b>nome de variável</b> de cada uma (aparece em cinza abaixo do nome). Ex.: <code>pot_tri(tensao, i_elevador1, fp)</code>, <code>orvalho(t_ext, ur_ext)</code>, <code>se(t_grao_s1 - t_ext &gt;= 3 e ur_ext &lt; 75, 1, 0)</code>. Variável de outra planta: <code>nome_da_planta.variavel</code>.</p><ul>${AJUDA_FUNCOES.map(([f, d]) => `<li><code>${esc(f)}</code> — ${esc(d)}</li>`).join('')}</ul><p>Operadores: + − * / ^ %, comparações &lt; &lt;= &gt; &gt;= == !=, e/ou/nao (&amp;&amp; || !), <code>cond ? a : b</code>. Constantes: pi, e; <code>hora</code> (0–23), <code>dt</code> (passo em s).</p></div></details>
                <div class="lista-vars">${pl.tags.map(t => htmlVariavel(pl, t)).join('') || '<p class="nota">Nenhuma variável. Use os botões acima ou "Descobrir tópicos".</p>'}</div></section>

            <section class="card" id="alarmes-eq"><div class="card-topo"><h2>Alarmes por equação</h2><button type="button" class="btn btn-secondary btn-sm" data-acao="cfg-ax-add" data-pl="${pl.id}">${icone('mais')} Alarme</button></div>
                <p class="nota">Alarma quando a equação dá verdadeiro (diferente de zero) por mais tempo que o atraso. Ex.: <code>est_silo1_ventilador == 1 e t_grao_s1 &lt; orvalho_ext</code>.</p>
                ${pl.alarmesExtra.map(a => `<div class="linha-ax"><input type="checkbox" data-ref="ax:${a.id}.ativo"${a.ativo ? ' checked' : ''} aria-label="Ativo">
                    <label>Mensagem <input type="text" data-ref="ax:${a.id}.nome" value="${escAttr(a.nome)}"></label>
                    <label class="campo">Condição <input type="text" data-ref="ax:${a.id}.expr" data-expr-pl="${pl.id}" value="${escAttr(a.expr)}" spellcheck="false"><small class="expr-conf"></small></label>
                    <label>Prioridade <select data-ref="ax:${a.id}.prioridade" data-tipo="num">${[1, 2, 3, 4].map(p => `<option value="${p}"${+a.prioridade === p ? ' selected' : ''}>${PRIORIDADES[p].nome}</option>`).join('')}</select></label>
                    <label>Atraso (s) <input type="number" min="0" data-ref="ax:${a.id}.atrasoS" value="${a.atrasoS}"></label>
                    <button type="button" class="btn-icone" data-acao="cfg-ax-del" data-pl="${pl.id}" data-id="${a.id}" title="Excluir">${icone('lixo')}</button></div>`).join('') || '<p class="nota">Nenhum.</p>'}</section>

            ${htmlAcessoConfig()}
            <section class="card" id="arquivo"><h2>Arquivo</h2><div class="botoes">
                <button type="button" class="btn btn-secondary btn-sm" data-acao="baixar-arquivo">${icone('baixar')} Baixar arquivo (todas as plantas)</button>
                <button type="button" class="btn btn-secondary btn-sm" data-acao="abrir-arquivo">📂 Abrir arquivo</button>
                <button type="button" class="btn btn-secondary btn-sm" data-acao="cfg-duplicar" data-pl="${pl.id}">⧉ Duplicar esta planta</button>
                <button type="button" class="btn btn-danger btn-sm" data-acao="cfg-excluir" data-pl="${pl.id}">${icone('lixo')} Excluir esta planta</button></div>
                <p class="nota">Excluir a planta não apaga o histórico dela (no navegador e na nuvem).</p></section></div>`;
    },
    montar(raiz) {
        $('#cfg-planta', raiz).addEventListener('change', e => { location.hash = '#/configurar/' + e.target.value; });
        const s = $('#cfg-senha', raiz);
        if (s) s.addEventListener('change', () => { Senhas.guardar(SUP.planta($('#cfg-planta').value).id, s.value); avisar('Senha guardada só neste navegador. Reconecte para usar.'); });
        raiz.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.abre) { if (d.open) CFG.abertos.add(d.dataset.abre); else CFG.abertos.delete(d.dataset.abre); } }, true);
        const ancora = sessionStorage.getItem('sup_ancora'); if (ancora) { sessionStorage.removeItem('sup_ancora'); setTimeout(() => { const a = document.getElementById(ancora); if (a) a.scrollIntoView(); }, 50); }
    },
    atualizar(sujos, forcar) {
        $$('[data-agora]').forEach(n => { const inf = infoTag(n.dataset.agora), t = SUP.tag(n.dataset.agora); if (t) n.textContent = inf && inf.v != null ? `agora: ${formatarNumero(inf.v, t.dec)} ${t.unidade}` : 'sem valor ainda'; });
        $$('[data-chipcon]').forEach(ch => { const pl = SUP.planta(ch.dataset.chipcon); if (pl && forcar) ch.outerHTML = chipConexao(pl); });
    }
};

function htmlTermoConfig(pl, eq) {
    const t = eq.termometria || {};
    return `<label class="campo-inline largo"><input type="checkbox" data-ref="eq:${eq.id}.termometria.ativo"${t.ativo ? ' checked' : ''} data-depois="termo-config" data-pl="${pl.id}" data-eq="${eq.id}" data-rerender> Termometria por cabos (mapa de calor e ponto quente)</label>
        ${t.ativo ? `<label>Cabos <input type="number" min="1" max="30" data-ref="eq:${eq.id}.termometria.cabos" value="${t.cabos}"></label>
        <label>Sensores por cabo <input type="number" min="1" max="30" data-ref="eq:${eq.id}.termometria.sensores" value="${t.sensores}"></label>
        <label>Tópico base <input type="text" data-ref="eq:${eq.id}.termometria.base" value="${escAttr(t.base || '')}" spellcheck="false"><small>os sensores publicam em <code>${esc(topicoCompleto(pl, t.base || '…'))}/cabo1/s1</code> (s1 embaixo)</small></label>
        <label>Limite (°C) <input type="number" step="0.5" data-ref="eq:${eq.id}.termometria.limite" value="${t.limite}"></label>
        <label>Ponto quente: subida acima de (°C/dia) <input type="number" step="0.1" data-ref="eq:${eq.id}.termometria.subidaDia" value="${t.subidaDia}"></label>
        <p class="largo nota"><a href="#/termometria/${eq.id}">Ver o mapa da termometria</a></p>` : ''}`;
}
function htmlEquip(pl, eq) {
    const h = eq.horimetro;
    const fonte = SUP.tag(h.tagId);
    return `<details class="linha-equip" data-abre="${eq.id}"${CFG.abertos.has(eq.id) ? ' open' : ''}><summary><b>${esc(eq.nome)}</b> <small>${esc((pl.areas.find(a => a.id === eq.areaId) || {}).nome || 'sem área')} · ${esc((SIMBOLOS[eq.simbolo] || {}).nome || eq.simbolo)}${h.ativo ? ' · horímetro ligado' : ''}</small></summary>
        <div class="grade-campos">
            <label>Nome <input type="text" data-ref="eq:${eq.id}.nome" value="${escAttr(eq.nome)}"></label>
            <label>Área <select data-ref="eq:${eq.id}.areaId">${optsArea(pl, eq.areaId)}</select></label>
            <label>Símbolo <select data-ref="eq:${eq.id}.simbolo">${Object.entries(SIMBOLOS).filter(([, S]) => S.equip).map(([k, S]) => `<option value="${k}"${k === eq.simbolo ? ' selected' : ''}>${esc(S.nome)}</option>`).join('')}</select></label>
            <label>Potência deste equipamento <select data-ref="eq:${eq.id}.tagPotencia">${optsTags(pl, eq.tagPotencia, t => t.tipo === 'potencia', '— (sem energia por estado)')}</select></label>
            ${['silo', 'armazem', 'silo_pulmao'].includes(eq.simbolo) || eq.termometria ? htmlTermoConfig(pl, eq) : ''}
            <label class="campo-inline largo"><input type="checkbox" data-ref="eq:${eq.id}.horimetro.ativo"${h.ativo ? ' checked' : ''} data-rerender> Horímetro ligado</label>
            ${h.ativo ? `<label>Indica o funcionamento por <select data-ref="eq:${eq.id}.horimetro.fonte" data-rerender><option value="tag"${h.fonte === 'tag' ? ' selected' : ''}>uma variável e limites</option><option value="expr"${h.fonte === 'expr' ? ' selected' : ''}>equações</option></select></label>
            ${h.fonte === 'tag' ? `<label>Variável <select data-ref="eq:${eq.id}.horimetro.tagId">${optsTags(pl, h.tagId, t => ['corrente', 'potencia', 'estado', 'rotacao', 'velocidade', 'vazao', 'percentual', 'generico'].includes(t.tipo) || t.equipId === eq.id)}</select></label>
                <label>Ligado a partir de ${fonte ? `(${esc(fonte.unidade)})` : ''} <input type="number" step="any" data-ref="eq:${eq.id}.horimetro.limLigado" value="${h.limLigado ?? ''}"></label>
                <label>Trabalhando a partir de <input type="number" step="any" data-ref="eq:${eq.id}.horimetro.limTrabalho" value="${h.limTrabalho ?? ''}" placeholder="vazio = ligado já é trabalhando"></label>`
            : `<label class="campo">Ligado quando <input type="text" data-ref="eq:${eq.id}.horimetro.exprLigado" data-expr-pl="${pl.id}" value="${escAttr(h.exprLigado)}" placeholder="ex.: est_elevador1 == 1"><small class="expr-conf"></small></label>
                <label class="campo">Trabalhando quando <input type="text" data-ref="eq:${eq.id}.horimetro.exprTrabalho" data-expr-pl="${pl.id}" value="${escAttr(h.exprTrabalho)}" placeholder="ex.: i_elevador1 > 6"><small class="expr-conf"></small></label>`}` : ''}
        </div><div class="botoes"><button type="button" class="btn btn-danger btn-sm" data-acao="cfg-eq-del" data-pl="${pl.id}" data-id="${eq.id}">${icone('lixo')} Excluir equipamento</button></div></details>`;
}

/** Unidade mostrada, unidade em que chega e (pressão) redução ao nível do mar. */
function camposUnidade(pl, t) {
    const g = grupoDaUnidade(t.unidade) || grupoDaUnidade(t.unidadeRecebida);
    const lista = g ? Object.keys(UNIDADES[g].u) : [];
    const dl = `<datalist id="un-${t.id}">${Object.values(UNIDADES).flatMap(G => Object.keys(G.u)).map(u => `<option value="${escAttr(u)}">`).join('')}<option value="%"></datalist>`;
    let h = `<label>Unidade mostrada <input type="text" list="un-${t.id}" data-ref="tag:${t.id}.unidade" value="${escAttr(t.unidade)}" data-rerender spellcheck="false">${dl}<small>gráficos, alarmes e equações usam esta</small></label>`;
    if (t.origem === 'mqtt' || t.origem === 'calc') {
        const ex = t.unidadeRecebida && grupoDaUnidade(t.unidadeRecebida) === grupoDaUnidade(t.unidade) && t.unidadeRecebida !== t.unidade
            ? (x => `ex.: ${formatarNumero(x, 2)} ${esc(t.unidadeRecebida)} = ${formatarNumero(converterUnidade(x, t.unidadeRecebida, t.unidade), 2)} ${esc(t.unidade)}`)(t.unidadeRecebida === 'mmHg' ? 758 : t.unidadeRecebida === '°F' ? 77 : 1)
            : t.unidadeRecebida && grupoDaUnidade(t.unidadeRecebida) !== grupoDaUnidade(t.unidade) ? '<span class="falta">unidades de grandezas diferentes: sem conversão</span>' : 'sem conversão';
        h += `<label>${t.origem === 'calc' ? 'A equação dá o valor em' : 'Chega (no tópico) em'} <select data-ref="tag:${t.id}.unidadeRecebida" data-rerender><option value="">a mesma unidade mostrada</option>${(lista.length ? lista : Object.values(UNIDADES).flatMap(G => Object.keys(G.u))).map(u => `<option${u === t.unidadeRecebida ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select><small>${ex}</small></label>`;
    }
    if (t.tipo === 'pressao' && t.origem !== 'regra') {
        const nm = t.nivelMar || {};
        h += `<label>Pressão <select data-ref="tag:${t.id}.nivelMar.modo" data-rerender><option value=""${!nm.modo ? ' selected' : ''}>absoluta, como medida no local</option><option value="fixa"${nm.modo === 'fixa' ? ' selected' : ''}>reduzida ao nível do mar (altitude do local em m)</option><option value="tag"${nm.modo === 'tag' ? ' selected' : ''}>reduzida ao nível do mar (altitude de outra variável)</option></select><small>P₀ = P / (1 − h/44330)^5,255, a mesma atmosfera padrão do BME280</small></label>`;
        if (nm.modo === 'fixa') h += `<label>Altitude do local (m) <input type="number" step="any" data-ref="tag:${t.id}.nivelMar.altitude" value="${nm.altitude ?? 0}" data-rerender><small>do GPS, mapa topográfico ou marco geodésico</small></label>`;
        if (nm.modo === 'tag') h += `<label>Altitude vem de <select data-ref="tag:${t.id}.nivelMar.tagAltitude" data-rerender>${optsTags(pl, nm.tagAltitude, x => x.id !== t.id && grupoDaUnidade(x.unidade) === 'comprimento', '— escolha —')}</select><small>não use a altitude calculada pelo próprio sensor a partir desta pressão: o resultado seria sempre 1013,25 hPa</small></label>`;
    }
    return h;
}
function htmlVariavel(pl, t) {
    const L = t.limites, R = t.registro, aberto = CFG.abertos.has(t.id);
    const campoOrigem = t.origem === 'mqtt'
        ? `<label class="campo">Tópico <input type="text" data-ref="tag:${t.id}.topico" value="${escAttr(t.topico)}" spellcheck="false" placeholder="ex.: silo1/temperatura"><small>${esc(topicoCompleto(pl, t.topico) || '—')}</small></label>`
        : t.origem === 'calc'
            ? `<label class="campo">Equação <input type="text" data-ref="tag:${t.id}.expr" data-expr-pl="${pl.id}" value="${escAttr(t.expr)}" spellcheck="false" placeholder="ex.: pot_tri(tensao, corrente, fp)"><small class="expr-conf"></small></label>`
            : t.origem === 'integral'
                ? `<label class="campo">Integral de <select data-ref="tag:${t.id}.fonteIntegral">${optsTags(pl, t.fonteIntegral, x => x.id !== t.id)}</select><small>Energia (kWh) = ∫ potência (kW) dt ÷ 3600 s/h. Fator: <input type="number" step="any" class="mini" data-ref="tag:${t.id}.fatorIntegral" value="${t.fatorIntegral}" aria-label="Fator"> por segundo.</small></label>`
                : t.origem === 'manual'
                    ? `<label class="campo">Valor <input type="number" step="any" data-ref="tag:${t.id}.valorManual" value="${t.valorManual}"></label>`
                    : t.origem === 'regra'
                    ? `<label class="campo">Publicada pela regra <small>${esc(topicoCompleto(pl, t.topico))} · edite em <a href="#/controle/${pl.id}">Controle → Regras</a></small></label>`
                    : `<label class="campo">Saída de controlador <small>${esc((pl.controladores.find(c => c.saidas.some(s => s.tagId === t.id)) || {}).nome || 'ligue em Controle → saída do controlador')}</small></label>`;
    return `<details class="linha-var" data-abre="${t.id}"${aberto ? ' open' : ''}>
        <summary><span class="lv-ico">${icone(t.tipo)}</span><span class="lv-nome"><b>${esc(t.nome)}</b><small><code>${esc(t.variavel)}</code> · ${esc(ORIGENS[t.origem])}${t.origem === 'mqtt' && t.topico ? ' · ' + esc(topicoCompleto(pl, t.topico)) : ''}${t.origem === 'calc' ? ' · ' + esc(t.expr) : ''}</small></span><small class="lv-agora" data-agora="${t.id}"></small>${L.ativo ? '<span class="selo selo-al">alarme</span>' : ''}${RT.errosCalc.has(t.id) ? `<span class="selo selo-erro" title="${escAttr(RT.errosCalc.get(t.id))}">erro</span>` : ''}</summary>
        <div class="grade-campos">
            <label>Nome <input type="text" data-ref="tag:${t.id}.nome" value="${escAttr(t.nome)}"></label>
            <label>Nome nas equações <input type="text" data-ref="tag:${t.id}.variavel" value="${escAttr(t.variavel)}" spellcheck="false" data-depois="cfg-var-ajustar"></label>
            <label>Tipo <select data-ref="tag:${t.id}.tipo" data-depois="cfg-tipo-mudou">${Object.entries(TIPOS_VAR).map(([k, T]) => `<option value="${k}"${k === t.tipo ? ' selected' : ''}>${esc(T.nome)}</option>`).join('')}</select></label>
            <label>Origem <select data-ref="tag:${t.id}.origem" data-rerender>${Object.entries(ORIGENS).map(([k, n]) => `<option value="${k}"${k === t.origem ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
            ${campoOrigem}
            <label>Equipamento <select data-ref="tag:${t.id}.equipId" data-depois="cfg-equip-area">${optsEquip(pl, t.equipId)}</select></label>
            ${t.equipId ? '' : `<label>Área <select data-ref="tag:${t.id}.areaId">${optsArea(pl, t.areaId)}</select></label>`}
            ${camposUnidade(pl, t)}
            <label>Casas decimais <input type="number" min="0" max="6" data-ref="tag:${t.id}.dec" value="${t.dec}"></label>
            ${t.origem === 'mqtt' ? `<label>Campo do JSON <input type="text" data-ref="tag:${t.id}.caminhoJson" value="${escAttr(t.caminhoJson)}" placeholder="vazio = número puro" spellcheck="false"><small>ex.: dados.temp ou leituras[0].valor</small></label>` : ''}
            ${t.origem === 'mqtt' || t.origem === 'calc' ? `<label>Escala × <input type="number" step="any" data-ref="tag:${t.id}.escala" value="${t.escala}"></label><label>Somar <input type="number" step="any" data-ref="tag:${t.id}.deslocamento" value="${t.deslocamento}"><small>valor = bruto × escala + somar</small></label>` : ''}
        </div>
        <h4>Faixa e alarme</h4>
        <div class="grade-campos grade-estreita">
            <label>Faixa de ${'<input type="number" step="any" data-tipo="num" data-ref="tag:' + t.id + '.faixa.0" value="' + t.faixa[0] + '">'}</label>
            <label>até <input type="number" step="any" data-ref="tag:${t.id}.faixa.1" value="${t.faixa[1]}"></label>
            <label class="campo-inline"><input type="checkbox" data-ref="tag:${t.id}.limites.ativo"${L.ativo ? ' checked' : ''}> Alarme ligado</label>
            <label>LL (muito baixo) <input type="number" step="any" data-ref="tag:${t.id}.limites.ll" value="${L.ll ?? ''}"></label>
            <label>L (baixo) <input type="number" step="any" data-ref="tag:${t.id}.limites.l" value="${L.l ?? ''}"></label>
            <label>H (alto) <input type="number" step="any" data-ref="tag:${t.id}.limites.h" value="${L.h ?? ''}"></label>
            <label>HH (muito alto) <input type="number" step="any" data-ref="tag:${t.id}.limites.hh" value="${L.hh ?? ''}"></label>
            <label>Histerese <input type="number" step="any" min="0" data-ref="tag:${t.id}.limites.histerese" value="${L.histerese}"></label>
            <label>Atraso (s) <input type="number" min="0" data-ref="tag:${t.id}.limites.atrasoS" value="${L.atrasoS}"></label>
            ${t.origem === 'mqtt' ? `<label>Sem dados após (s) <input type="number" min="0" data-ref="tag:${t.id}.limites.semDadosS" value="${L.semDadosS}"><small>0 = não avisa</small></label>` : ''}
            <label>Prioridade LL/HH <select data-ref="tag:${t.id}.limites.prioridadeExtremos" data-tipo="num">${[1, 2, 3, 4].map(p => `<option value="${p}"${+L.prioridadeExtremos === p ? ' selected' : ''}>${PRIORIDADES[p].nome}</option>`).join('')}</select></label>
            <label>Prioridade L/H <select data-ref="tag:${t.id}.limites.prioridadeAvisos" data-tipo="num">${[1, 2, 3, 4].map(p => `<option value="${p}"${+L.prioridadeAvisos === p ? ' selected' : ''}>${PRIORIDADES[p].nome}</option>`).join('')}</select></label>
        </div>
        <h4>Gravação no histórico</h4>
        <div class="grade-campos grade-estreita">
            <label>Banda morta <input type="number" step="any" min="0" data-ref="tag:${t.id}.registro.banda" value="${R.banda}"><small>só grava se mudar mais que isto</small></label>
            <label>Intervalo mínimo (s) <input type="number" min="0" data-ref="tag:${t.id}.registro.minS" value="${R.minS}"></label>
            <label>Intervalo máximo (s) <input type="number" min="1" data-ref="tag:${t.id}.registro.maxS" value="${R.maxS}"><small>grava pelo menos a cada</small></label>
        </div>
        <div class="botoes"><a class="btn btn-secondary btn-sm" href="#/graficos/${t.id}">${icone('graficos')} Gráfico</a><button type="button" class="btn btn-secondary btn-sm" data-acao="cfg-tag-dup" data-pl="${pl.id}" data-id="${t.id}">⧉ Duplicar</button><button type="button" class="btn btn-danger btn-sm" data-acao="cfg-tag-del" data-pl="${pl.id}" data-id="${t.id}">${icone('lixo')} Excluir</button></div>
    </details>`;
}

/** Nova variável já pré-preenchida pelo tipo (equações de orvalho, potência e energia escolhem as variáveis que existem). */
function novaVariavel(pl, tipo) {
    const acha = tp => pl.tags.find(x => x.tipo === tp);
    const p = { tipo, nome: TIPOS_VAR[tipo].nome };
    if (tipo === 'orvalho') {
        const T = acha('temperatura'), U = acha('umidade');
        Object.assign(p, { origem: 'calc', expr: `orvalho(${T ? T.variavel : 'temperatura'}, ${U ? U.variavel : 'umidade'})` });
    } else if (tipo === 'potencia') {
        const V = acha('tensao'), I = acha('corrente'), F = acha('fp');
        Object.assign(p, { origem: 'calc', expr: `pot_tri(${V ? V.variavel : 'tensao'}, ${I ? I.variavel : 'corrente'}, ${F ? F.variavel : 'fp'})` });
    } else if (tipo === 'energia') {
        const P = acha('potencia');
        Object.assign(p, { origem: 'integral', fonteIntegral: P ? P.id : '' });
    } else if (tipo === 'equacao') Object.assign(p, { origem: 'calc', expr: '' });
    const t = criarTag(p);
    pl.tags.push(t); garantirVariaveis(pl);
    CFG.abertos.add(t.id);
    return t;
}

Object.assign(ACOES, {
    'ir-ancora': b => { const a = document.getElementById(b.dataset.a); if (a) a.scrollIntoView({ behavior: 'smooth' }); },
    'cfg-tipo': b => { const pl = SUP.planta(b.dataset.pl); const era = estadoConexao(pl.id) !== 'desconectado'; pl.conexao.tipo = b.dataset.tipo; SUP.alterado('pl'); if (era) conectarPlanta(pl); renderPagina(true); },
    'cfg-preset': b => { const pl = SUP.planta(b.dataset.pl); pl.conexao.url = b.dataset.url; pl.conexao.tipo = 'mqtt'; SUP.alterado('pl'); renderPagina(true); },
    'cfg-area-add': b => { const pl = SUP.planta(b.dataset.pl); pl.areas.push(criarArea('Área ' + (pl.areas.length + 1))); SUP.alterado('area'); renderPagina(true); },
    'cfg-area-del': async b => {
        const pl = SUP.planta(b.dataset.pl), a = pl.areas.find(x => x.id === b.dataset.id);
        if (!(await confirmar(`Excluir a área "${a.nome}"?`, 'Os equipamentos e variáveis dela ficam "sem área" (não são apagados).', { botao: 'Excluir', perigo: true }))) return;
        pl.areas = pl.areas.filter(x => x !== a); pl.equipamentos.forEach(e => { if (e.areaId === a.id) e.areaId = ''; }); pl.tags.forEach(t => { if (t.areaId === a.id) t.areaId = ''; });
        SUP.alterado('area'); renderPagina(true);
    },
    'cfg-eq-add': b => { const pl = SUP.planta(b.dataset.pl); const eq = criarEquipamento('Equipamento ' + (pl.equipamentos.length + 1), pl.areas[0] ? pl.areas[0].id : '', 'motor'); pl.equipamentos.push(eq); CFG.abertos.add(eq.id); SUP.alterado('eq'); renderPagina(true); },
    'cfg-eq-del': async b => {
        const pl = SUP.planta(b.dataset.pl), eq = pl.equipamentos.find(x => x.id === b.dataset.id);
        if (!(await confirmar(`Excluir "${eq.nome}"?`, 'As variáveis e comandos dele continuam (ficam sem equipamento); o símbolo no sinótico perde a ligação.', { botao: 'Excluir', perigo: true }))) return;
        pl.equipamentos = pl.equipamentos.filter(x => x !== eq);
        pl.tags.forEach(t => { if (t.equipId === eq.id) { t.equipId = ''; t.areaId = eq.areaId; } }); pl.comandos.forEach(c => { if (c.equipId === eq.id) c.equipId = ''; });
        pl.sinotico.elementos.forEach(el => { if (el.eq === eq.id) el.eq = ''; });
        SUP.alterado('eq'); renderPagina(true);
    },
    'cfg-tag-add': b => { const pl = SUP.planta(b.dataset.pl); const t = novaVariavel(pl, b.dataset.tipo); SUP.alterado('tag'); renderPagina(true); setTimeout(() => { const d = $(`[data-abre="${t.id}"]`); if (d) { d.scrollIntoView({ block: 'center' }); const i = d.querySelector('input[type=text]'); if (i) i.focus(); } }, 60); },
    'cfg-tag-dup': b => { const pl = SUP.planta(b.dataset.pl), t = pl.tags.find(x => x.id === b.dataset.id); const c = clonar(t); c.id = uid('tg'); c.nome += ' (cópia)'; c.variavel = ''; pl.tags.splice(pl.tags.indexOf(t) + 1, 0, criarTag(c)); garantirVariaveis(pl); SUP.alterado('tag'); renderPagina(true); },
    'cfg-tag-del': async b => {
        const pl = SUP.planta(b.dataset.pl), t = pl.tags.find(x => x.id === b.dataset.id);
        const feito = await perguntarExcluirVariaveis(pl, [t.id], `Excluir "${t.nome}"?`);
        if (feito) { renderPagina(true); avisar(`"${t.nome}" excluída do sistema.`, 'ok'); }
    },
    'cfg-ax-add': b => { const pl = SUP.planta(b.dataset.pl); pl.alarmesExtra.push({ id: uid('ax'), nome: 'Novo alarme', expr: '', prioridade: 3, atrasoS: 10, ativo: true }); SUP.alterado('ax'); renderPagina(true); },
    'cfg-ax-del': b => { const pl = SUP.planta(b.dataset.pl); pl.alarmesExtra = pl.alarmesExtra.filter(x => x.id !== b.dataset.id); SUP.alterado('ax'); renderPagina(true); },
    'cfg-tipo-mudou': el => {
        const t = SUP.tag(el.dataset.ref.split(':')[1].split('.')[0]), T = TIPOS_VAR[t.tipo];
        t.unidade = T.un; t.dec = T.dec; t.faixa = T.faixa.slice(); SUP.alterado('tag'); renderPagina(true);
    },
    'cfg-var-ajustar': el => { const t = SUP.tag(el.dataset.ref.split(':')[1].split('.')[0]); const pl = SUP.plantaDaTag(t.id); t.variavel = nomeVariavel(t.variavel); garantirVariaveis(pl); SUP.alterado('tag'); renderPagina(true); },
    'cfg-equip-area': el => { const t = SUP.tag(el.dataset.ref.split(':')[1].split('.')[0]); const eq = SUP.equipamento(t.equipId); if (eq) t.areaId = eq.areaId; SUP.alterado('tag'); renderPagina(true); },
    'cfg-descobrir': b => { LOGS.aba = 'descobrir'; const pl = SUP.planta(b.dataset.pl); if (estadoConexao(pl.id) === 'desconectado') conectarPlanta(pl); descobrirTopicos(pl); location.hash = '#/logs'; },
    'cfg-duplicar': b => {
        const pl = SUP.planta(b.dataset.pl);
        const txt = JSON.stringify(pl); const ids = new Map();
        const novo = JSON.parse(txt.replace(/"((?:pl|ar|eq|tg|cm|pb|ct|ax|el)_[a-z0-9]+)"/g, (m, id) => { if (!ids.has(id)) ids.set(id, uid(id.split('_')[0])); return `"${ids.get(id)}"`; }));
        novo.nome += ' (cópia)';
        SUP.p.plantas.push(normalizarPlanta(novo)); SUP.alterado('pl'); location.hash = '#/configurar/' + SUP.p.plantas[SUP.p.plantas.length - 1].id;
    },
    'cfg-excluir': async b => {
        const pl = SUP.planta(b.dataset.pl);
        if (!pl) return;
        if (!(await confirmar(`Excluir "${esc(pl.nome)}"?`, `Apaga a planta deste navegador: ${pl.equipamentos.length} elemento(s), ${pl.tags.length} variável(is), ${pl.comandos.length} comando(s) e o sinótico. O histórico já gravado e o que está na nuvem continuam.`, { botao: 'Excluir planta', perigo: true }))) return;
        desconectarPlanta(pl.id, true);
        if (typeof pararSimulacao === 'function') pararSimulacao(pl.id);
        if (typeof definirPapel === 'function' && gemeoPapel(pl)) definirPapel(pl, '');
        [...ALM.ativos.keys()].forEach(k => { if (ALM.ativos.get(k).plId === pl.id) ALM.ativos.delete(k); });
        SUP.p.plantas = SUP.p.plantas.filter(x => x !== pl); SUP.alterado('pl'); SUP.gravar();
        if (location.hash === '#/inicio' || location.hash === '' || location.hash === '#/') renderPagina(true); else location.hash = '#/inicio';
        avisar(`"${pl.nome}" excluída.`);
    }
});

// ---------------------------------------------------------------- nuvem da equipe
PAGINAS.nuvem = {
    titulo: 'Nuvem da equipe',
    render() {
        const on = nuvemConectada(), em = NUVEM.email || emailLembrado(), op = SUP.p.opcoes;
        const hoje = diaISO(Date.now()), semana = diaISO(Date.now() - 7 * 86400000);
        return `<div class="container">${cabecalho(`${icone('nuvem')} Nuvem da equipe (MEGA)`, 'Guarda a configuração (com versões) e os dados passados (um arquivo por planta e por dia) na conta MEGA da equipe, protegida por senha; nada fica público.')}
            <section class="card cartao-nuvem"><div class="card-topo"><h2>Conta</h2><span class="contador">${on ? `conectado: ${esc(NUVEM.email)}` : em ? `conta: ${esc(em)} (desconectada)` : 'não conectada'}</span></div>
                <p class="nota">A mesma conta da nuvem do Sistema de Projeto Conceitual pode ser usada; as pastas ficam separadas (SupervisorioMQTT/…). ${htmlPorQueMega()}</p>
                <div class="botoes">${on ? '<button type="button" class="btn btn-secondary btn-sm" data-acao="nuvem-sair">Sair da nuvem</button>' : '<button type="button" class="btn btn-primary btn-sm" data-acao="nuvem-entrar">Entrar na nuvem</button>'}</div></section>
            ${htmlGemeo()}
            <section class="card"><h2>Dados passados (histórico)</h2>
                <label class="campo-inline"><input type="checkbox" data-ref="op.nuvemHistorico"${op.nuvemHistorico ? ' checked' : ''}> Enviar o histórico automaticamente quando a nuvem estiver conectada</label>
                <div class="grade-campos grade-estreita">
                    <label>A cada (min) <input type="number" min="5" max="1440" data-ref="op.nuvemIntervaloMin" value="${op.nuvemIntervaloMin}"></label>
                    <label>Guardar no navegador por (dias) <input type="number" min="1" max="3650" data-ref="op.retencaoDias" value="${op.retencaoDias}"><small>o que for mais velho sai do navegador (continua na nuvem)</small></label></div>
                ${Object.keys(NUVEM.tamanhos || {}).length ? `<p class="nota">Tamanho na nuvem (estimativa pelo último arquivo de dia, projetado para o dia inteiro): ${SUP.p.plantas.filter(p => (NUVEM.tamanhos || {})[p.id]).map(p => { const x = NUVEM.tamanhos[p.id], dia = x.bytes / x.fracao; return `<b>${esc(p.nome)}</b> ≈ ${(dia / 1024).toFixed(0)} kB/dia, ${(dia * 30 / 1048576).toFixed(1)} MB/mês, ${(dia * 365 / 1073741824).toFixed(2)} GB/ano`; }).join(' · ')}. Subir arquivos não gasta a cota de transferência do MEGA; baixar (gráficos, relatórios, gêmeo) gasta.</p>` : ''}
                <p class="nota">Último envio: ${NUVEM.ultimoEnvio ? dataHora(NUVEM.ultimoEnvio) : 'nenhum nesta sessão'}${NUVEM.ultimoErro ? ` · <span class="falta">erro: ${esc(NUVEM.ultimoErro)}</span>` : ''}. O envio só acontece com esta página aberta, ou com o <b>agente de borda</b> rodando 24 h num computador da unidade (<code>node agente/agente.js</code>, ver agente/LEIAME.md).</p>
                <div class="botoes"><button type="button" class="btn btn-primary btn-sm" data-acao="nuvem-enviar-hist">${icone('nuvem')} Enviar agora</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-acao="nuvem-enviar-7">Reenviar os últimos 7 dias</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-acao="hist-importar-zip">📂 Importar arquivo de dia (.zip)</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-acao="importar-csv" title="CSV de planilha, registrador ou outro sistema: uma coluna por variável ou variável e valor por linha">📥 Importar CSV de outro sistema</button></div>
                <p class="nota">O CSV vai para a planta escolhida em "Trazer da nuvem" abaixo. Formatos: <code>data e hora; var1; var2…</code> ou <code>data e hora; variável; valor</code>.</p>
                <h3>Trazer da nuvem para este navegador</h3>
                <div class="grade-campos grade-estreita"><label>Planta <select id="nv-pl">${SUP.p.plantas.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label>
                    <label>De <input type="date" id="nv-de" value="${semana}"></label><label>Até <input type="date" id="nv-ate" value="${hoje}"></label></div>
                <div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="nuvem-trazer">${icone('baixar')} Trazer o período</button></div>
                <p class="nota">Gráficos e relatórios também oferecem buscar na nuvem quando o período não está no navegador.</p></section>
            <section class="card"><h2>Configuração</h2><p class="nota">Cada salvamento vira uma versão datada (a senha dos brokers não vai).</p>
                <div class="botoes"><button type="button" class="btn btn-primary btn-sm" data-acao="nuvem-salvar-config">${icone('nuvem')} Salvar a configuração na nuvem</button><button type="button" class="btn btn-secondary btn-sm" data-acao="nuvem-listar-config">Abrir configuração da nuvem</button></div>
                <div id="nv-lista"></div></section>
            <section class="card"><h2>Histórico neste navegador</h2><p class="nota">Fica no IndexedDB do navegador (não some ao fechar). Apagar não mexe na nuvem.</p>
                <div class="botoes"><button type="button" class="btn btn-danger btn-sm" data-acao="hist-apagar">${icone('lixo')} Apagar o histórico deste navegador</button></div></section></div>`;
    }
};
/** Janela com a lista de tópicos que o campo respondeu ao pedido de status. */
function mostrarStatus(pl, d) {
    const conf = new Set(pl.tags.map(t => topicoCompleto(pl, t.topico)).concat(pl.comandos.map(c => topicoCompleto(pl, c.topico))));
    const ts = lista(d.topicos);
    const fundo = document.createElement('div');
    fundo.className = 'janela-fundo';
    fundo.innerHTML = `<div class="janela janela-larga" role="dialog" aria-label="Status do campo"><h2>${icone('zoom')} Status: ${ts.length} tópicos</h2>
        <p class="nota">${esc(d.planta || pl.nome)} · resposta de ${esc(d.geradoEm ? new Date(d.geradoEm).toLocaleString('pt-BR') : '—')}. <b>publica</b> = o campo manda; <b>assina</b> = o campo recebe (comandos).</p>
        <input type="search" class="status-busca" placeholder="Filtrar tópico ou nome" aria-label="Filtrar">
        <div class="tabela-rolar"><table class="tabela status-tabela"><thead><tr><th>Tópico</th><th>Sentido</th><th>Nome</th><th>Unid.</th><th>Último valor</th><th>Aqui</th></tr></thead><tbody>
        ${ts.map(x => `<tr data-busca="${escAttr((x.topico + ' ' + (x.nome || '')).toLowerCase())}"><td><code>${esc(x.topico)}</code></td><td>${esc(x.sentido || '')}</td><td>${esc(x.nome || '')}${x.elemento ? `<small> · ${esc(x.elemento)}</small>` : ''}</td><td>${esc(x.unidade || '')}</td><td>${esc(x.valor != null ? String(x.valor).slice(0, 40) : '')}</td><td>${conf.has(x.topico) ? '✓' : /^status/.test(x.tipo || '') ? '' : '<span class="falta" title="Não está configurado neste supervisório">—</span>'}</td></tr>`).join('')}</tbody></table></div>
        <div class="janela-rodape"><button type="button" class="btn btn-secondary" data-s="copiar">Copiar JSON</button><button type="button" class="btn btn-primary" data-s="fechar">Fechar</button></div></div>`;
    document.body.appendChild(fundo);
    const fechar = () => fundo.remove();
    fundo.addEventListener('click', e => {
        if (e.target === fundo || e.target.closest('[data-s=fechar]')) fechar();
        if (e.target.closest('[data-s=copiar]')) { try { navigator.clipboard.writeText(JSON.stringify(d, null, 1)); avisar('JSON copiado.'); } catch (er) { avisar('Não consegui copiar.', 'erro'); } }
    });
    fundo.querySelector('.status-busca').addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); fundo.querySelectorAll('tbody tr').forEach(tr => { tr.hidden = q && !tr.dataset.busca.includes(q); }); });
    fundo.querySelector('[data-s=fechar]').focus();
}
function htmlGemeo() {
    const kb = b => b ? (b < 1048576 ? (b / 1024).toFixed(0) + ' kB' : (b / 1048576).toFixed(1) + ' MB') : '—';
    const linhas = SUP.p.plantas.map(pl => {
        const papel = gemeoPapel(pl), op = gemeoOpcoes(pl), e = gemeoEstado(pl.id);
        const hoje = e.arquivosDia ? ` · hoje: ${e.arquivosDia} arquivo(s), ${kb(e.bytesDia)}` : '';
        const pend = papel === 'gemeo' ? pendentesGemeo(pl).filter(c => c.tipo !== 'tudo') : [];
        const st = papel === 'original' ? `Último envio: ${dataHora(e.ultimoEnvio)} · último arquivo ${kb(e.bytes)}${hoje}`
            : papel === 'gemeo' ? `Dados de: ${e.dadosDe ? dataHora(e.dadosDe) : '—'} · último arquivo ${kb(e.bytes)}${hoje} · ${pend.length} comando(s) aguardando o original` : 'Desligado';
        return `<div class="gemeo-linha"><div class="gemeo-topo"><b>${esc(pl.nome)}</b>
            <div class="seg" role="group" aria-label="Papel deste navegador">${[['', 'Nenhum'], ['original', 'Original (envia)'], ['gemeo', 'Gêmeo (recebe)']].map(([v, n]) => `<button type="button" class="seg-btn${papel === v ? ' ativo' : ''}" data-acao="gemeo-papel" data-pl="${pl.id}" data-papel="${v}">${n}</button>`).join('')}</div></div>
            <div class="grade-campos grade-estreita">
                <label>A cada (s) <input type="number" min="30" max="3600" step="10" data-ref="pl:${pl.id}.gemeo.intervaloS" value="${op.intervaloS}"${papel === 'gemeo' ? ' disabled title="Definido no original"' : ''}></label>
                <label>Comandos do gêmeo <select data-ref="pl:${pl.id}.gemeo.politica"${papel === 'gemeo' ? ' disabled' : ''}>${[['todos', 'aceitar todos'], ['setpoints', 'só setpoints'], ['nenhum', 'não aceitar (só ver)']].map(([v, n]) => `<option value="${v}"${op.politica === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
                <label>Validade do comando (min) <input type="number" min="1" max="60" data-ref="pl:${pl.id}.gemeo.validadeMin" value="${op.validadeMin}"${papel === 'gemeo' ? ' disabled' : ''}></label></div>
            <p class="nota">${st}${e.erro ? ` · <span class="falta">erro: ${esc(e.erro)}</span>` : ''}</p>
            ${papel ? `<div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="gemeo-agora" data-pl="${pl.id}">${icone('nuvem')} ${papel === 'original' ? 'Enviar agora' : 'Buscar agora'}</button>${papel === 'gemeo' ? `<button type="button" class="btn btn-secondary btn-sm" data-acao="gemeo-tudo" data-pl="${pl.id}">${icone('baixar')} Receber tudo</button>` : ''}</div>` : ''}</div>`;
    }).join('');
    return `<section class="card" id="gemeo"><h2>Gêmeo pela nuvem</h2>
        <p class="nota">O <b>original</b> fica na rede da planta e é o cliente MQTT; a cada intervalo ele grava um arquivo só com as <b>mudanças</b> desde a última leitura do gêmeo. O <b>gêmeo</b>, em outro lugar e sem broker, lê e <b>apaga</b> esse arquivo (se ainda não leu, o original junta as mudanças no mesmo arquivo). Comandos e reconhecimentos dados no gêmeo vão por outro arquivo, que o original lê, executa (com as mesmas faixas), apaga e confirma. <b>Receber tudo</b> traz o dia inteiro do original e os dias anteriores do histórico da nuvem. A configuração da planta vem sempre do original. Emergência e intertravamentos nunca devem depender do gêmeo.</p>
        ${linhas || vazio('Nenhuma planta.')}
        <h3>Abrir uma planta da nuvem como gêmeo</h3>
        <div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="gemeo-listar">Ver plantas enviadas por originais</button></div><div id="gemeo-lista"></div></section>`;
}
Object.assign(ACOES, {
    'termo-config': el => {
        const pl = SUP.planta(el.dataset.pl), eq = SUP.equipamento(el.dataset.eq), t = eq.termometria;
        if (t && t.ativo && !t.base) Object.assign(t, { cabos: t.cabos || 5, sensores: t.sensores || 8, base: `${topicoBaseEquip(pl, eq)}/termometria`, limite: t.limite || 28, subidaDia: t.subidaDia || 2 });
        SUP.alterado('pl'); renderMenu();
    },
    'excluir-eq': async b => {
        const pl = SUP.planta(b.dataset.pl), eq = SUP.equipamento(b.dataset.eq); if (!eq) return;
        const tags = pl.tags.filter(t => t.equipId === eq.id), usos = usosDasVariaveis(pl, new Set(tags.map(t => t.id)));
        const r = await escolherOpcao(`Excluir "${eq.nome}"?`, `Sai do sistema o elemento com <b>${tags.length} variável(is)</b>, os comandos, os sensores presos a ele, o desenho e as linhas ligadas.${usos.length ? `<br><b>Atenção:</b> usado em ${esc(usos.join(', '))}.` : ''}`,
            [['excluir', 'Excluir', 'perigo']], { marca: 'Apagar também o histórico gravado (não dá para desfazer)', marcado: true });
        if (!r) return;
        const ids = tags.map(t => t.id);
        excluirEquipamento(pl, eq.id); await excluirVariaveisDoSistema(pl, ids, r.marcado);
        SUP.alterado('pl'); renderPagina(true); avisar(`"${eq.nome}" excluído (${ids.length} variável(is)).`);
    },
    'limpar-conexao': async b => {
        const pl = SUP.planta(b.dataset.pl);
        if (!(await confirmar('Apagar a conexão?', 'Desconecta e apaga o endereço do broker, o usuário, a senha guardada neste navegador e o prefixo. As variáveis e os tópicos continuam.', { botao: 'Apagar conexão', perigo: true }))) return;
        desconectarPlanta(pl.id, true);
        Object.assign(pl.conexao, { url: '', usuario: '', prefixo: '', campoVirtual: false, tipo: 'mqtt' }); Senhas.guardar(pl.id, '');
        SUP.alterado('pl'); renderPagina(true); avisar('Conexão apagada.');
    },
    'pedir-status': async b => {
        const pl = SUP.planta(b.dataset.pl);
        if (estadoConexao(pl.id) !== 'conectado') throw new Error('conecte a planta antes de pedir o status');
        avisar('Pedindo status ao campo…', 'ok', 6000);
        mostrarStatus(pl, await pedirStatus(pl));
    },
    'gemeo-papel': async b => {
        const pl = SUP.planta(b.dataset.pl), papel = b.dataset.papel;
        if (papel === 'gemeo' && !(await confirmar('Tornar este navegador o gêmeo?', `"${esc(pl.nome)}" deixa de conectar no broker aqui; valores, alarmes e configuração passam a vir do original pela nuvem, e os comandos vão para o original executar.`, { botao: 'Ser gêmeo' }))) return;
        if (papel) await nuvemGarantir();
        definirPapel(pl, papel); SUP.alterado('pl'); renderPagina(true);
        if (papel === 'original') ACOES['gemeo-agora']({ dataset: { pl: pl.id } }).catch(e => avisar(e.message, 'erro', 7000));
        if (papel === 'gemeo') ACOES['gemeo-tudo']({ dataset: { pl: pl.id } }).catch(e => avisar(e.message, 'erro', 7000));
    },
    'gemeo-agora': async b => {
        const pl = SUP.planta(b.dataset.pl); await nuvemGarantir();
        const papel = gemeoPapel(pl), e = gemeoEstado(pl.id);
        if (papel === 'original') { const n = await naFilaNuvem(() => gemeoEnviarOriginal(pl)); avisar(`Enviado para o gêmeo (${(n / 1024).toFixed(0)} kB).`); }
        else if (papel === 'gemeo') { const novo = await naFilaNuvem(() => gemeoReceber(pl)); avisar(novo ? 'Mudanças do original recebidas.' : 'Nada novo ainda: o original manda no próximo ciclo dele.'); }
        renderPagina(true);
    },
    'gemeo-tudo': async b => {
        const pl = SUP.planta(b.dataset.pl); await nuvemGarantir();
        const r = await gemeoPedirTudo(pl);
        avisar(`Pedido enviado: o dia todo chega no próximo envio do original.${r.dias ? ` ${r.dias} dia(s) anterior(es) trazidos do histórico.` : ''}`, 'ok', 8000); renderPagina(true);
    },
    'gemeo-listar': async () => {
        const lst = await listarGemeosNuvem(); App.gemeosNuvem = lst;
        $('#gemeo-lista').innerHTML = lst.length ? `<ul class="lista-nuvem">${lst.map((x, i) => `<li><b>${esc(x.nome)}</b> <span class="nota">configuração de ${x.quando ? x.quando.toLocaleString('pt-BR') : '—'}${SUP.planta(x.id) ? ' · já está neste navegador' : ''}</span>
            <button type="button" class="btn btn-primary btn-sm" data-acao="gemeo-abrir" data-i="${i}">Abrir como gêmeo</button></li>`).join('')}</ul>` : vazio('Nenhum original enviando para esta nuvem ainda.');
    },
    'gemeo-abrir': async b => {
        const x = App.gemeosNuvem[+b.dataset.i];
        if (gemeoPapel(SUP.planta(x.id)) === 'original') throw new Error('este navegador é o original desta planta');
        const pl = await abrirComoGemeo(x); renderPagina(true); avisar(`"${pl.nome}" aberta como gêmeo.`);
    }
});
Object.assign(ACOES, {
    'nuvem-entrar': async () => { await nuvemGarantir(); renderPagina(true); avisar('Nuvem conectada.'); },
    'nuvem-sair': () => { nuvemSair(); renderPagina(true); },
    'nuvem-enviar-hist': async () => { await nuvemGarantir(); avisar('Enviando o histórico…', 'ok', 60000); const n = await enviarHistoricoNuvem(); avisar(`${n} arquivo(s) de dia enviados.`); renderPagina(true); },
    'nuvem-enviar-7': async () => {
        await nuvemGarantir();
        for (const pl of SUP.p.plantas) await histMetaGravar('nuvem:' + pl.id, 0);
        avisar('Reenviando os últimos 7 dias…', 'ok', 60000); const n = await enviarHistoricoNuvem(7); avisar(`${n} arquivo(s) de dia enviados.`); renderPagina(true);
    },
    'nuvem-trazer': async () => {
        const pl = SUP.planta($('#nv-pl').value); if (!pl) throw new Error('escolha a planta');
        const t0 = new Date($('#nv-de').value + 'T00:00').getTime(), t1 = new Date($('#nv-ate').value + 'T23:59:59').getTime();
        if (!(t1 >= t0)) throw new Error('período inválido');
        const r = await trazerHistoricoNuvem(pl, t0, t1, dia => avisar('Baixando ' + dia + '…', 'ok', 20000));
        avisar(r.dias ? `${r.dias} dia(s), ${r.amostras.toLocaleString('pt-BR')} amostra(s) trazidas.` : 'A nuvem não tem dados desta planta no período.', 'ok', 7000);
    },
    'hist-importar-zip': async () => { const arq = await escolherArquivo('.zip'); if (!arq) return; const r = await importarZipDia(arq); avisar(`Importado: ${r.amostras} amostra(s) e ${r.eventos} evento(s).`); },
    'nuvem-salvar-config': async () => { const n = await salvarConfigNuvem(); avisar(`Configuração salva na nuvem (pasta ${n}).`); },
    'nuvem-listar-config': async () => {
        const lst = await listarConfigNuvem();
        App.nuvemCfg = lst;
        $('#nv-lista').innerHTML = lst.length ? `<ul class="lista-nuvem">${lst.map((x, i) => `<li><b>${esc(x.nome)}</b> <select data-nvver="${i}" aria-label="Versão">${x.versoes.map((v, k) => `<option value="${k}">${esc(quandoArquivo(v) ? quandoArquivo(v).toLocaleString('pt-BR') : v.name)}</option>`).join('')}</select>
            <button type="button" class="btn btn-primary btn-sm" data-acao="nuvem-abrir-config" data-i="${i}">Abrir</button></li>`).join('')}</ul>` : vazio('Nenhuma configuração na nuvem ainda.');
    },
    'nuvem-abrir-config': async b => {
        const x = App.nuvemCfg[+b.dataset.i], v = x.versoes[+$(`[data-nvver="${b.dataset.i}"]`).value];
        if (SUP.p.plantas.length && !(await confirmar('Abrir esta configuração?', 'Substitui a configuração deste navegador (o histórico continua).', { botao: 'Abrir' }))) return;
        const dados = JSON.parse(await (await baixar(v)).text());
        SUP.substituir(dados); location.hash = '#/inicio'; renderPagina(); avisar('Configuração aberta da nuvem.');
    },
    'hist-apagar': async () => {
        if (!(await confirmar('Apagar o histórico deste navegador?', 'Amostras, eventos e marcas de envio deste navegador somem. O que já está na nuvem continua lá.', { botao: 'Apagar', perigo: true }))) return;
        await histApagarTudo(); avisar('Histórico do navegador apagado.');
    }
});
