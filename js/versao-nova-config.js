/* © 2026 Marlon Soares Sigales (ver LICENSE). O que a versão atualizada recolhe neste aplicativo. */
(() => {
  "use strict";
  VersaoNova.iniciar({
    id: "supervisorio", padrao: true, chave: ".link-central", chaveAntes: true, semGuia: true, raiz: "#app", tela: () => (location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "inicio"),
    // telas de operação que a planta já usa (controladores, horímetros) nunca saem do menu
    menu: { nav: "#menu", links: ".menu-link", grupo: ".menu-grupo", opcionais: [/psicrometria/, /logs/, /controle/, /horimetros/, /nuvem/],
      emUso: (h) => { try { const P = SUP.p.plantas, tem = (f) => P.some(f), t = JSON.stringify(P); return (/controle/.test(h) && tem((p) => p.controladores.length || p.publicacoes.length || p.comandos.length)) || (/horimetros/.test(h) && /"horimetro":\{"ativo":true/.test(t)) || (/psicrometria/.test(h) && /"(psicrometria|cartas\w*|psicro\w*)":(\[\{|\{")/.test(t)) || (/nuvem/.test(h) && !document.getElementById("topo-nuvem").hidden); } catch (e) { return true; } } },
    telas: {}
  });
})();
