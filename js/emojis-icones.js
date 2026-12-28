/* © 2026 Marlon Soares Sigales. Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE). */
/* Ícones: Lucide (https://lucide.dev), licença ISC — Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of
   Feather (MIT); all other copyright (c) for Lucide are held by Lucide Contributors 2022. Só os ícones usados neste app. */
/**
 * Ícones no lugar de emojis: tudo o que aparece na tela com um emoji do MAPA (textos fixos, botões que mudam de nome, avisos)
 * é trocado na hora pelo ícone SVG. Em atributos (title, aria-label, placeholder) e opções de <select> o emoji é só retirado.
 * Campos editáveis nunca são tocados. Para um símbolo novo, inclua-o no MAPA e o desenho em ICONES.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const ICONES = {"download":"<path d=\"M12 15V3\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><path d=\"m7 10 5 5 5-5\" />","cloud":"<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9\" />","triangle-alert":"<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\" /><path d=\"M12 9v4\" /><path d=\"M12 17h.01\" />","folder-open":"<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\" />","upload":"<path d=\"M12 3v12\" /><path d=\"m17 8-5-5-5 5\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />","lock":"<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" /><path d=\"M7 11V7a5 5 0 0 1 10 0v4\" />","save":"<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\" /><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\" /><path d=\"M7 3v4a1 1 0 0 0 1 1h7\" />","clipboard-list":"<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\" /><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\" /><path d=\"M12 11h4\" /><path d=\"M12 16h4\" /><path d=\"M8 11h.01\" /><path d=\"M8 16h.01\" />","inbox":"<polyline points=\"22 12 16 12 14 15 10 15 8 12 2 12\" /><path d=\"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11\" />","printer":"<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\" /><path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\" /><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\" />","user":"<path d=\"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2\" /><circle cx=\"12\" cy=\"7\" r=\"4\" />","plus":"<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />","circle-help":"<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5\" /><path d=\"M12 17h.01\" />","thumbs-up":"<path d=\"M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88\" /><path d=\"M7 10v12\" />","keyboard":"<path d=\"M10 8h.01\" /><path d=\"M12 12h.01\" /><path d=\"M14 8h.01\" /><path d=\"M16 12h.01\" /><path d=\"M18 8h.01\" /><path d=\"M6 8h.01\" /><path d=\"M7 16h10\" /><path d=\"M8 12h.01\" /><rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\" />","menu":"<path d=\"M4 5h16\" /><path d=\"M4 12h16\" /><path d=\"M4 19h16\" />"};
  const MAPA = {"⬇":"download","☁":"cloud","⚠":"triangle-alert","📂":"folder-open","⬆":"upload","🔒":"lock","💾":"save","📋":"clipboard-list","📥":"inbox","🖨":"printer","👤":"user","➕":"plus","❓":"circle-help","👍":"thumbs-up","⌨":"keyboard","☰":"menu"};
  const COR = { '🟢': '#1f9d55', '❌': '#b3261e', '⛔': '#b3261e', '🚨': '#b3261e' };
  const RE = new RegExp('(' + Object.keys(MAPA).join('|') + ')\\uFE0F?', 'gu'), TEM = new RegExp(Object.keys(MAPA).join('|'), 'u');
  const SO = new RegExp('^\\s*(' + Object.keys(MAPA).join('|') + ')\\uFE0F?\\s*$', 'u'), NS = 'http://www.w3.org/2000/svg';
  const PULA = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CANVAS', 'CODE', 'PRE']);
  const svg = (nome, cor) => (ICONES[nome] ? `<svg class="ic" width="1em" height="1em" xmlns="${NS}" viewBox="0 0 24 24" fill="none" stroke="${cor || 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nome]}</svg>` : '');
  const tira = (t) => t.replace(RE, '').replace(/^\s+/, '').replace(/\s{2,}/g, ' ');
  /** Desenhos em SVG: um <text> só com o emoji vira o ícone, no mesmo lugar e tamanho; no meio de um texto, sai. */
  function trocarNoDesenho(n, p) {
    const m = SO.exec(n.nodeValue);
    if (!m || p.nodeName !== 'text' || !p.parentNode) { n.nodeValue = tira(n.nodeValue); return; }
    const est = getComputedStyle(p), tam = parseFloat(est.fontSize) || 16, x = +p.getAttribute('x') || 0, y = +p.getAttribute('y') || 0;
    const anc = est.textAnchor === 'middle' ? tam / 2 : est.textAnchor === 'end' ? tam : 0;
    const s = document.createElementNS(NS, 'svg');
    [['class', 'ic-desenho ' + (p.getAttribute('class') || '')], ['x', x - anc], ['y', y - tam * 0.85], ['width', tam], ['height', tam], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', COR[m[1]] || (est.fill && est.fill !== 'none' ? est.fill : '#085357')], ['stroke-width', 2], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']].forEach(([a, v]) => s.setAttribute(a, v));
    if (p.id) s.id = p.id;
    s.innerHTML = ICONES[MAPA[m[1]]];
    let alvo = s; const tr = p.getAttribute('transform');
    if (tr) { alvo = document.createElementNS(NS, 'g'); alvo.setAttribute('transform', tr); alvo.appendChild(s); }
    p.parentNode.replaceChild(alvo, p);
  }
  function trocarTexto(n) {
    const t = n.nodeValue, p = n.parentNode;
    if (!t || !p || !TEM.test(t) || PULA.has(p.nodeName) || p.isContentEditable) return;
    if (p.nodeName === 'OPTION' || p.nodeName === 'TITLE') { n.nodeValue = tira(t); return; }
    if (p.namespaceURI === NS) { trocarNoDesenho(n, p); return; }
    const tpl = document.createElement('template');
    const est = /^\s*\S/.test(t) ? getComputedStyle(p) : null, vao = est && /flex/.test(est.display) && parseFloat(est.columnGap) > 0; // o próprio menu já dá o espaço
    tpl.innerHTML = t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(RE, (m, k) => svg(MAPA[k], COR[k])).replace(/<\/svg> (?=\S)/g, vao ? '</svg>' : '</svg><span class="ic-esp"> </span>');
    p.replaceChild(tpl.content, n);
  }
  function trocarAtributos(el) {
    ['title', 'aria-label', 'placeholder'].forEach((a) => { const v = el.getAttribute && el.getAttribute(a); if (v && TEM.test(v)) { const l = tira(v); if (l) el.setAttribute(a, l); } });
  }
  function trocar(raiz) {
    if (raiz.nodeType === 3) { trocarTexto(raiz); return; }
    if (raiz.nodeType !== 1 || PULA.has(raiz.nodeName)) return;
    trocarAtributos(raiz);
    raiz.querySelectorAll('[title],[aria-label],[placeholder]').forEach(trocarAtributos);
    if (!TEM.test(raiz.textContent)) return;
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), lista = [];
    while (w.nextNode()) if (TEM.test(w.currentNode.nodeValue)) lista.push(w.currentNode);
    lista.forEach(trocarTexto);
  }
  function ligar() {
    const st = document.createElement('style');
    st.textContent = '.ic{width:1em;height:1em;vertical-align:-.14em;flex:none;display:inline-block}.ic-esp{white-space:pre;display:inline-block;width:.35em}';
    document.head.appendChild(st);
    trocar(document.body);
    if (TEM.test(document.title)) document.title = tira(document.title);
    new MutationObserver((ms) => ms.forEach((m) => {
      if (m.type === 'characterData') trocarTexto(m.target);
      else if (m.type === 'attributes') trocarAtributos(m.target);
      else m.addedNodes.forEach(trocar);
    })).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] });
  }
  window.Icones = { svg: (n) => svg(n), trocar, tira };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
})();
