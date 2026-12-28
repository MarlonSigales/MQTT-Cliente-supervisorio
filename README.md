# Supervisório MQTT

Cliente MQTT supervisório que roda só no navegador (HTML, CSS e JavaScript puros, sem servidor e sem instalar nada).
Feito para unidades de pós-colheita e armazenagem, laboratórios e pequenas indústrias.

**Usar:** https://marlonsigales.github.io/MQTT-Cliente-supervisorio/ (GitHub Pages) ou abra `index.html` por um servidor local
(`python3 -m http.server`).

## O que faz

- **Várias plantas**, cada uma com a sua conexão (WebSocket MQTT), prefixo de tópicos, áreas e equipamentos.
- **Variáveis com nome próprio editável e ícone por tipo**: umidade, temperatura, CO₂, pressão, ponto de orvalho (equação de Magnus),
  peso, volume, nível, velocidade, aceleração, potência (equação do usuário, ex. `pot_tri(tensao, corrente, fp)`), energia
  (integral da potência), corrente, tensão, fator de potência e equações livres.
- **Passar o mouse** mostra o histórico da última hora; **gráficos** com zoom em X e Y, caixa, pinça no celular, CSV e PNG.
- **Carta psicrométrica**: ponto atual, ponto objetivo (variáveis da planta, marcado com clique) e rastro do histórico
  colorido pelo tempo (hora, 12 h, dia, semana, mês, ano ou um dia escolhido); bulbo úmido, orvalho, entalpia e volume.
- **Alarmes e avisos** (ISA-18.2): prioridades, atraso, histerese, reconhecimento, supressão, taxa por 10 min.
- **Controle**: chaves, setpoints, regras que conferem variáveis e publicam em tópicos (cada uma vira variável) e controladores discretos (PID, liga/desliga, C(z), espaço de estados,
  realimentação de estados com observador) com ganhos carregados de arquivo .m/.json, colados ou recebidos por MQTT, e
  sintonia pelo degrau no histórico.
- **Horímetros**: desligado, ligado em vazio e trabalhando; partidas, utilização e energia gasta em vazio.
- **Sinótico**: 204 símbolos (UBG de arroz, balanças e misturadoras, caminhões, guilhotinas e comportas para material e ar,
  selecionadores de N saídas, ciclones e filtros, leite, ração, frutas, utilidades, proteção contra explosão, elétrica, P&ID da
  ISA 5.1 e dezenas de sensores). Cada símbolo tem **entradas e saídas tipadas** (material, ar, líquido, vapor, ar comprimido,
  elétrico, sinal); a tubulação (**L**) vai sempre de uma saída a uma entrada do mesmo tipo e acompanha o símbolo. Sensores
  são sempre de um elemento, com tópico **área/elemento/sensor**; **modelos prontos** com simulação para testar sem broker.
- **Salvar** (botão no topo ou Ctrl+S): navegador + nuvem da equipe, ou baixa o projeto.
- **Relatórios** do período (energia e custo, horímetros, variáveis, gráficos, alarmes, comandos) em PDF, HTML e CSV.
- **Logs**, monitor MQTT, publicar à mão e **descobrir tópicos** (cria as variáveis com um clique).
- **Nuvem da equipe (MEGA)**: configuração com versões e os **dados passados**, um arquivo por planta e por dia.
- **Exemplo UBG de arroz completa** funcionando no `broker.emqx.io`: a planta virtual publica todos os sensores, segue os
  comandos e responde ao **status** (`<prefixo>/status/get` → `<prefixo>/status` com todos os tópicos). Também roda sem
  navegador: `node campo/planta-virtual.js` (ver `campo/LEIAME.md`).
- **Perfis de acesso** (operador, técnico, engenheiro) com PIN local.
- **Termometria por cabos**: mapa de calor do silo, máximo por cabo e alerta de ponto quente (°C/dia).
- **Lotes de secagem**: umidade de entrada e saída, água evaporada, combustível e kWh por tonelada seca, relatório por lote.
- **Agente de borda 24 h** em Node (`agente/agente.js`): roda sem navegador, grava o histórico e envia ao MEGA.
- **MQTT 5, QoS 2, JSON com vários campos e Sparkplug B**; **aplicativo instalável** que abre sem internet; **importar CSV**.
- **Gêmeo pela nuvem**: o original (na rede da planta) sobrescreve a cada minuto um arquivo com o log do dia e o estado; o
  gêmeo, em outro lugar e sem broker, é um supervisório completo com esses dados e manda comandos por outro arquivo, que o
  original executa e confirma.

## Servidor agrícola (Orange Pi)

Com o broker do servidor MQTT agrícola (Orange Pi do TCC "Desenvolvimento de uma rede baseada no protocolo MQTT para
aplicações agrícolas"), aparece no menu a página **Servidor agrícola** (perfil engenheiro): e-mail que envia os dados,
horário do envio diário, usuários, envio na hora e Wi-Fi da placa. Conexão rápida em Configurar → Conexão:
`wss://10.0.0.100:9443` (certificado da placa em `http://10.0.0.100:8080`).

## Conectar no broker

O navegador só fala MQTT por **WebSocket**. EMQX: `ws://servidor:8083/mqtt` e `wss://servidor:8084/mqtt`; Mosquitto: a porta do
`listener ... protocol websockets`. Página em https (GitHub Pages) só conecta em `wss://`.

Para testar sem internet: `node tests/broker-ws.js 8090` e use `ws://localhost:8090/mqtt`.

## Segurança

O controle feito aqui roda enquanto a página está aberta (ciclo de 1 s): use para referências e malhas lentas; o controle
crítico fica no CLP/embarcado. Ative o Last Will para o campo saber quando o supervisório caiu. Broker público só para testes.

## Estrutura

`js/dados.js` modelo · `js/expr.js` equações e matrizes · `js/mqtt.js` cliente MQTT e broker da simulação ·
`js/runtime.js` tempo real · `js/alarmes.js` · `js/controle.js` · `js/historico.js` · `js/nuvem.js` · `js/sinotico.js` ·
`js/modelos.js` · `js/simulador.js` · `js/grafico.js` · telas em `js/app.js`, `js/paginas.js`, `js/configurar.js`,
`js/controle-ui.js`, `js/relatorio.js` · testes em `tests/` · pendências e histórico em `todoQA.txt`.

## Como citar

SIGALES, Marlon Soares. **Sinótico: Supervisório MQTT**. Pelotas: UFPel, 2026. Software. Disponível em: https://marlonsigales.github.io/MQTT-Cliente-supervisorio/. Código: https://github.com/MarlonSigales/MQTT-Cliente-supervisorio. Acesso em: dia mês ano.

O GitHub também gera a citação em BibTeX e APA no botão "Cite this repository" (arquivo `CITATION.cff`).

© 2026 Supervisório MQTT — InstAgri, Laboratório de Instrumentação Agrícola (Engenharia Agrícola, UFPel). Desenvolvedor: Marlon Soares Sigales. Código aberto (licença MIT): pode copiar, alterar e distribuir, desde que mantenha a autoria e cite este repositório (ver LICENSE).
