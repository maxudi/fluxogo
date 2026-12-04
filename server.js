const express = require('express');
const nodemailer = require('nodemailer');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '50kb' }));

// 1. Bloqueia acesso direto a arquivos internos do servidor
app.use((req, res, next) => {
  const blocked = ['/server.js', '/package.json', '/package-lock.json', '/Dockerfile', '/.env'];
  if (blocked.includes(req.path)) {
    return res.status(403).json({ ok: false, error: 'Acesso negado.' });
  }
  next();
});

// Serve apenas assets públicos (imagens) e o index.html pelado
app.use('/assets', express.static('assets'));
app.get('/', (req, res) => res.sendFile('index.html', { root: '.' }));
app.get('/robots.txt', (req, res) => res.sendFile('robots.txt', { root: '.' }));
app.get('/sitemap.xml', (req, res) => res.sendFile('sitemap.xml', { root: '.' }));

// 2. Proteção de Origem + Rate Limit leve em memória
const rateMap = new Map();
function protectApi(req, res, next) {
  const origin = req.get('origin') || req.get('referer') || '';
  const allowedHosts = ['fluxogoapp.com.br', 'localhost', '127.0.0.1'];
  const isAllowedOrigin = origin && allowedHosts.some((host) => origin.includes(host));

  if (!isAllowedOrigin) {
    return res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
  }

  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = rateMap.get(ip) || { count: 0, start: now };
  if (now - entry.start > 60_000) {
    entry.count = 1;
    entry.start = now;
  } else {
    entry.count += 1;
  }
  rateMap.set(ip, entry);

  if (entry.count > 80) {
    return res.status(429).json({ ok: false, error: 'Muitas solicitações.' });
  }

  next();
}

// Regras de negócio protegidas no Backend
const TARIFA_BASE_ATE_1KM = 8.99;
const VALOR_KM_ADICIONAL = 0.50;
const PERCENTUAL_INDICACAO = 0.05;

function calcularValorCorrida(km) {
  const distancia = Math.max(0.1, Number(km) || 1);
  if (distancia <= 1) return TARIFA_BASE_ATE_1KM;
  return Number((TARIFA_BASE_ATE_1KM + (distancia - 1) * VALOR_KM_ADICIONAL).toFixed(2));
}

function formatBRL(val) {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// 3. Entrega o HTML das seções dinamicamente apenas para o domínio autorizado
const TEMPLATE_HTML = `
  <header class="sticky top-0 z-40 glass-panel border-b border-white/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <a href="#topo" class="flex items-center gap-3 group">
        <span class="w-10 h-10 rounded-xl overflow-hidden border border-white/15 bg-bgCard flex items-center justify-center shrink-0">
          <img src="./assets/logo-fg-neon.jpeg" alt="Logo Fluxo Go" class="w-full h-full object-cover" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
          <span class="hidden w-full h-full items-center justify-center font-extrabold text-sm neon-gradient-text">FG</span>
        </span>
        <div>
          <span class="font-extrabold tracking-tight text-lg block leading-none">Fluxo Go</span>
          <span class="text-[11px] text-slate-400">Coromandel/MG • Até 25 mil hab.</span>
        </div>
      </a>
      <nav class="hidden md:flex items-center gap-6 text-sm text-slate-300">
        <a href="#vantagens" class="hover:text-white transition">Por que Fluxo Go</a>
        <a href="#simuladores" class="hover:text-white transition">Simuladores</a>
        <a href="#campanhas" class="hover:text-white transition">Campanhas</a>
        <a href="#baixar" class="hover:text-white transition">Baixar App</a>
        <a href="#contato" class="hover:text-white transition">Contato</a>
      </nav>
      <div class="flex items-center gap-2.5">
        <a href="https://www.instagram.com/fluxogooficial?dmpr=MXN1M2phc2dvcDE5MQ==" target="_blank" rel="noopener noreferrer" class="hidden sm:inline-flex items-center px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 transition">@fluxogooficial</a>
        <a href="https://play.google.com/store/apps/details?id=pss.fluxogo" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition shadow-lg shadow-neonPink/20">Baixar Android</a>
      </div>
    </div>
  </header>

  <section id="topo" class="relative overflow-hidden pt-10 pb-16 sm:pt-14 sm:pb-24">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
      <div class="lg:col-span-7 space-y-6">
        <div class="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-slate-200">
          <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span>Nascido em <strong>Coromandel/MG</strong></span>
          <span class="text-slate-500">•</span>
          <span>Feito para cidades até <strong>25.000 habitantes</strong></span>
        </div>
        <p class="text-sm sm:text-base font-bold uppercase tracking-wider text-neonCyan">Seu compromisso é nossa missão!</p>
        <h1 class="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
          Uma nova opção de mobilidade feita aqui na nossa cidade:
          <span class="neon-gradient-text">corridas a partir de R$ 8,99.</span>
        </h1>
        <p class="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
          O <strong class="text-white">Fluxo Go</strong> nasceu em Coromandel e é feito por pessoas daqui, que conhecem a nossa rotina e acreditam no que construímos juntos. Uma alternativa simples, próxima e sem surpresa no final — com valor definido na hora, <strong class="text-neonGold">5% acumulativo</strong> por indicação e <strong class="text-white">sorteio de R$ 500 no Pix</strong>.
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-1">
          <a href="https://play.google.com/store/apps/details?id=pss.fluxogo" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center px-6 py-3.5 rounded-xl font-bold text-sm sm:text-base text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition shadow-xl shadow-neonPink/25">Disponível no Google Play</a>
          <span class="inline-flex items-center px-4 py-3.5 rounded-xl font-semibold text-xs sm:text-sm text-slate-300 bg-white/5 border border-white/10">iOS (App Store): <strong class="ml-1.5 text-neonCyan">Em breve</strong></span>
          <a href="#contato" class="inline-flex items-center justify-center px-5 py-3.5 rounded-xl font-semibold text-sm text-slate-200 hover:bg-white/5 border border-white/15 transition">Levar para minha cidade</a>
        </div>
        <div class="grid grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-white/10 max-w-xl">
          <div class="bg-bgCard/80 rounded-xl p-3 border border-white/10"><div class="text-lg sm:text-2xl font-extrabold text-neonGold">R$ 8,99</div><div class="text-[11px] sm:text-xs text-slate-400">Corridas a partir de</div></div>
          <div class="bg-bgCard/80 rounded-xl p-3 border border-white/10"><div class="text-lg sm:text-2xl font-extrabold text-neonCyan">5%</div><div class="text-[11px] sm:text-xs text-slate-400">Acumulativo por indicação</div></div>
          <div class="bg-bgCard/80 rounded-xl p-3 border border-white/10"><div class="text-lg sm:text-2xl font-extrabold text-neonPink">R$ 500</div><div class="text-[11px] sm:text-xs text-slate-400">Sorteio no Pix (31/12)</div></div>
        </div>
      </div>
      <div class="lg:col-span-5">
        <div class="relative rounded-3xl bg-bgCard neon-border p-5 sm:p-6 overflow-hidden">
          <div class="flex items-center justify-between mb-4">
            <span class="text-xs font-semibold uppercase tracking-wider text-neonCyan">Mascote Oficial Fluxo Go</span>
            <span class="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">Coromandel/MG</span>
          </div>
          <div class="rounded-2xl overflow-hidden bg-bgBase/80 border border-white/10 aspect-[4/5] flex items-center justify-center relative">
            <img src="./assets/mascote-robo.jpeg" alt="Mascote oficial do Fluxo Go" class="w-full h-full object-cover cursor-pointer" onclick="openImageModal('./assets/mascote-robo.jpeg', 'Mascote Oficial Fluxo Go — Seu compromisso é nossa missão!')" />
          </div>
          <div class="mt-4 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-bold text-white">“Seu compromisso é nossa missão!”</p>
              <p class="text-xs text-slate-400">Preço transparente, sem surpresa nem acréscimo.</p>
            </div>
            <button type="button" onclick="openImageModal('./assets/mascote-robo.jpeg', 'Mascote Oficial Fluxo Go — Seu compromisso é nossa missão!')" class="px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 transition shrink-0">Ampliar</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section id="vantagens" class="py-16 border-t border-white/10 bg-bgCard/40">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-wider text-neonOrange">Coisa nossa, do interior</span>
        <h2 class="text-2xl sm:text-4xl font-extrabold mt-2">Pensado para a nossa realidade, passo a passo</h2>
        <p class="text-slate-300 mt-3">É muito bom ver um projeto daqui ganhando forma e acompanhando o crescimento da cidade, com os pés no chão. Começando por <strong class="text-white">Coromandel/MG</strong>, o Fluxo Go valoriza quem mora, trabalha e empreende no município.</p>
      </div>
      <div class="grid md:grid-cols-3 gap-6">
        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-3"><div class="w-10 h-10 rounded-xl bg-neonOrange/15 text-neonOrange flex items-center justify-center font-extrabold">01</div><h3 class="text-lg font-bold">Feito por gente da cidade</h3><p class="text-sm text-slate-300 leading-relaxed">Um aplicativo criado localmente, pensado para a rotina real do interior e para crescer junto com <strong class="text-white">Coromandel</strong> e municípios vizinhos.</p></div>
        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-3"><div class="w-10 h-10 rounded-xl bg-neonPink/15 text-neonPink flex items-center justify-center font-extrabold">02</div><h3 class="text-lg font-bold">Preço justo e sem surpresa</h3><p class="text-sm text-slate-300 leading-relaxed">Corridas a partir de <strong class="text-white">R$ 8,99</strong> com valores acessíveis e definidos na hora em que você pede, do jeitinho que tem que ser, sem susto no final.</p></div>
        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-3"><div class="w-10 h-10 rounded-xl bg-neonCyan/15 text-neonCyan flex items-center justify-center font-extrabold">03</div><h3 class="text-lg font-bold">Valor que fica na nossa terra</h3><p class="text-sm text-slate-300 leading-relaxed">Fortalece a renda de motoristas da própria comunidade e mantém o movimento girando entre moradores, comércio e parceiros locais.</p></div>
      </div>
    </div>
  </section>

  <section id="simuladores" class="py-16 border-t border-white/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-wider text-neonCyan">Ferramentas interativas</span>
        <h2 class="text-2xl sm:text-4xl font-extrabold mt-2">Simule corridas e ganhos por indicação</h2>
        <p class="text-slate-300 mt-2">Estimativas ilustrativas para você testar cenários de deslocamento a partir de R$ 8,99 e bônus de 5% acumulativo.</p>
      </div>
      <div class="grid lg:grid-cols-2 gap-8">
        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-5">
          <div class="flex items-center justify-between">
            <h3 class="text-xl font-bold">Simulador de corrida urbana</h3>
            <span class="text-xs px-2.5 py-1 rounded-full bg-neonOrange/15 text-neonOrange font-semibold">A partir de R$ 8,99</span>
          </div>
          <div class="space-y-4">
            <div>
              <div class="flex justify-between text-sm mb-1.5"><label for="distRange" class="text-slate-300">Distância aproximada (km)</label><span id="distLabel" class="font-bold text-white">até 1,0 km</span></div>
              <input id="distRange" type="range" min="1" max="15" step="0.5" value="1" class="w-full" />
            </div>
            <div>
              <div class="flex justify-between text-sm mb-1.5"><label for="ridesMonthRange" class="text-slate-300">Corridas no mês</label><span id="ridesMonthLabel" class="font-bold text-white">20 corridas</span></div>
              <input id="ridesMonthRange" type="range" min="4" max="80" step="2" value="20" class="w-full" />
            </div>
          </div>
          <div class="grid sm:grid-cols-2 gap-4 pt-2">
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Estimativa por corrida</div><div id="rideEstimate" class="text-2xl font-extrabold text-neonGold mt-1">R$ 8,99</div></div>
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Estimativa mensal</div><div id="monthEstimate" class="text-2xl font-extrabold text-neonCyan mt-1">R$ 179,80</div></div>
          </div>
          <div class="pt-1">
            <button type="button" onclick="openMapSimulator()" class="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonCyan/20 to-neonPurple/20 hover:from-neonCyan/30 hover:to-neonPurple/30 border border-neonCyan/40 transition">
              <span>📍 Simular rota pelo mapa</span>
            </button>
          </div>
          <p class="text-xs text-slate-400">*Valores meramente ilustrativos para simulação. Tarifas finais podem variar conforme rota, distância, demanda e regras vigentes no app.</p>
        </div>

        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-5">
          <div class="flex items-center justify-between">
            <h3 class="text-xl font-bold">Indique e Ganhe — 5% acumulativo</h3>
            <span class="text-xs px-2.5 py-1 rounded-full bg-neonGold/15 text-neonGold font-semibold">Até 31/12</span>
          </div>
          <div class="space-y-4">
            <div>
              <div class="flex justify-between text-sm mb-1.5"><label for="friendsRange" class="text-slate-300">Amigos indicados ativos</label><span id="friendsLabel" class="font-bold text-white">10 amigos</span></div>
              <input id="friendsRange" type="range" min="1" max="100" step="1" value="10" class="w-full" />
            </div>
            <div>
              <div class="flex justify-between text-sm mb-1.5"><label for="friendSpendRange" class="text-slate-300">Gasto médio mensal por indicado (R$)</label><span id="friendSpendLabel" class="font-bold text-white">R$ 120,00</span></div>
              <input id="friendSpendRange" type="range" min="30" max="500" step="10" value="120" class="w-full" />
            </div>
          </div>
          <div class="grid sm:grid-cols-2 gap-4 pt-2">
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Bônus estimado (5% / mês)</div><div id="bonusMonthEstimate" class="text-2xl font-extrabold text-neonPink mt-1">R$ 60,00</div></div>
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Volume movimentado pelos indicados</div><div id="totalIndicadosVolume" class="text-2xl font-extrabold text-white mt-1">R$ 1.200,00</div></div>
          </div>
          <p class="text-xs text-slate-400">*Simulação ilustrativa baseada em 5% sobre o valor das corridas dos indicados, conforme regulamento e prazo promocional divulgados no app.</p>
        </div>
      </div>
    </div>
  </section>

  <section id="campanhas" class="py-16 border-t border-white/10 bg-bgCard/40">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-wider text-neonGold">Promoções &amp; vantagens</span>
        <h2 class="text-2xl sm:text-4xl font-extrabold mt-2">Indique, use o app e concorra</h2>
        <p class="text-slate-300 mt-2">Acompanhe as campanhas ativas do Fluxo Go e clique nas artes para ampliar.</p>
      </div>
      <div class="grid md:grid-cols-2 gap-8">
        <div class="rounded-2xl bg-bgCard neon-border overflow-hidden flex flex-col">
          <div class="aspect-[4/5] bg-bgBase/80 relative overflow-hidden">
            <img src="./assets/banner-indicacao.jpeg" alt="Indique e ganhe 5% acumulativo com o Fluxo Go" class="w-full h-full object-cover cursor-pointer" onclick="openImageModal('./assets/banner-indicacao.jpeg', 'Indique e Ganhe — 5% acumulativo nas corridas dos indicados')" />
          </div>
          <div class="p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div class="space-y-2"><h3 class="text-xl font-bold">5% acumulativo sobre as corridas indicadas</h3><p class="text-sm text-slate-300 leading-relaxed">Compartilhe seu código de indicação no app, seu amigo baixa e faz corridas e você acumula bônus conforme as regras da campanha (válido até 31 de dezembro).</p></div>
            <div class="pt-2"><button type="button" onclick="openImageModal('./assets/banner-indicacao.jpeg', 'Indique e Ganhe — 5% acumulativo nas corridas dos indicados')" class="text-xs font-semibold text-neonCyan hover:underline">Ver arte em tamanho ampliado →</button></div>
          </div>
        </div>
        <div class="rounded-2xl bg-bgCard neon-border overflow-hidden flex flex-col">
          <div class="aspect-[4/5] bg-bgBase/80 relative overflow-hidden">
            <img src="./assets/banner-sorteio-500.jpeg" alt="Concorra a R$ 500 no Pix no sorteio do dia 31 de dezembro" class="w-full h-full object-cover cursor-pointer" onclick="openImageModal('./assets/banner-sorteio-500.jpeg', 'Sorteio de R$ 500 no Pix — Resultado dia 31 de dezembro')" />
          </div>
          <div class="p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div class="space-y-2"><h3 class="text-xl font-bold">Sorteio de R$ 500 no Pix (31 de dezembro)</h3><p class="text-sm text-slate-300 leading-relaxed">Baixe o aplicativo Fluxo Go, crie sua conta e use o app para participar conforme as condições vigentes. Quanto mais você usa, mais chances acumula até o resultado em 31 de dezembro.</p></div>
            <div class="pt-2"><button type="button" onclick="openImageModal('./assets/banner-sorteio-500.jpeg', 'Sorteio de R$ 500 no Pix — Resultado dia 31 de dezembro')" class="text-xs font-semibold text-neonCyan hover:underline">Ver arte em tamanho ampliado →</button></div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section id="baixar" class="py-16 border-t border-white/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="rounded-3xl bg-gradient-to-br from-bgCard via-bgCardAlt to-bgBase neon-border p-7 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-7 space-y-4">
          <span class="text-xs font-bold uppercase tracking-wider text-neonCyan">Seu compromisso é nossa missão!</span>
          <h2 class="text-2xl sm:text-4xl font-extrabold">Baixe o Fluxo Go e vá de preço justo</h2>
          <p class="text-slate-300 text-sm sm:text-base leading-relaxed">O aplicativo já está disponível no <strong class="text-white">Google Play</strong> para Android. A versão para <strong class="text-white">iOS (App Store)</strong> está chegando <strong class="text-neonCyan">em breve</strong>.</p>
          <div class="flex flex-wrap gap-3.5 pt-2">
            <a href="https://play.google.com/store/apps/details?id=pss.fluxogo" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition"><span>Google Play (Android)</span><span>→</span></a>
            <div class="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-semibold text-sm text-slate-300 bg-white/5 border border-white/10 cursor-default"><span>App Store (iOS)</span><span class="px-2 py-0.5 text-xs rounded-md bg-neonCyan/15 text-neonCyan font-bold">Em breve</span></div>
          </div>
        </div>
        <div class="lg:col-span-5 bg-bgBase/80 rounded-2xl border border-white/10 p-6 space-y-4">
          <div class="text-sm font-bold text-white">Canais oficiais de atendimento</div>
          <div class="space-y-2.5 text-sm text-slate-300">
            <p><strong class="text-white">0800:</strong> 0800 000 4185</p>
            <p><strong class="text-white">WhatsApp / Dúvidas:</strong> (34) 92002-1971</p>
            <p><strong class="text-white">Instagram:</strong> <a href="https://www.instagram.com/fluxogooficial?dmpr=MXN1M2phc2dvcDE5MQ==" target="_blank" rel="noopener noreferrer" class="text-neonCyan hover:underline">@fluxogooficial</a></p>
            <p><strong class="text-white">E-mail:</strong> fluxogo@netminas.com</p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section id="contato" class="py-16 border-t border-white/10 bg-bgCard/40">
    <div class="max-w-4xl mx-auto px-4 sm:px-6">
      <div class="rounded-3xl bg-bgCard neon-border p-6 sm:p-10">
        <div class="mb-8">
          <span class="text-xs font-bold uppercase tracking-wider text-neonPink">Fale com a equipe</span>
          <h2 class="text-2xl sm:text-3xl font-extrabold mt-2">Quero levar o Fluxo Go para minha cidade ou tirar dúvidas</h2>
          <p class="text-slate-300 text-sm sm:text-base mt-2">Atendemos prioritariamente cidades de até 25 mil habitantes. Envie sua mensagem para <strong class="text-white">fluxogo@netminas.com</strong> ou fale pelo WhatsApp.</p>
        </div>
        <form id="contactForm" class="space-y-4">
          <div class="grid sm:grid-cols-2 gap-4">
            <div><label for="name" class="block text-xs font-semibold text-slate-300 mb-1.5">Seu nome *</label><input id="name" name="name" type="text" required placeholder="Ex.: João Silva" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan" /></div>
            <div><label for="phone" class="block text-xs font-semibold text-slate-300 mb-1.5">Telefone / WhatsApp *</label><input id="phone" name="phone" type="tel" required placeholder="(34) 99999-9999" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan" /></div>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            <div><label for="city" class="block text-xs font-semibold text-slate-300 mb-1.5">Cidade / UF *</label><input id="city" name="city" type="text" required placeholder="Ex.: Coromandel/MG" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan" /></div>
            <div>
              <label for="topic" class="block text-xs font-semibold text-slate-300 mb-1.5">Assunto</label>
              <select id="topic" name="topic" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-neonCyan">
                <option value="Quero levar o Fluxo Go para minha cidade">Quero levar o Fluxo Go para minha cidade</option>
                <option value="Quero ser motorista parceiro">Quero ser motorista parceiro</option>
                <option value="Dúvidas sobre corridas ou promoções">Dúvidas sobre corridas ou promoções</option>
                <option value="Parceria comercial / suporte">Parceria comercial / suporte</option>
              </select>
            </div>
          </div>
          <div><label for="message" class="block text-xs font-semibold text-slate-300 mb-1.5">Mensagem *</label><textarea id="message" name="message" rows="4" required placeholder="Conte como podemos ajudar ou informe os detalhes da sua cidade..." class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan"></textarea></div>
          <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
            <button id="submitBtn" type="submit" class="inline-flex items-center justify-center px-6 py-3.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition">Enviar mensagem</button>
            <a href="https://wa.me/5534920021971?text=Ol%C3%A1%2C%20gostaria%20de%20falar%20com%20a%20equipe%20do%20Fluxo%20Go!" target="_blank" rel="noopener noreferrer" class="text-sm font-semibold text-emerald-400 hover:underline">Chamar direto no WhatsApp (34) 92002-1971 →</a>
          </div>
          <div id="formFeedback" class="hidden rounded-xl p-4 text-sm border"></div>
        </form>
      </div>
    </div>
  </section>

  <footer class="border-t border-white/10 py-10 bg-bgBase">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
      <div class="space-y-1">
        <div class="font-extrabold text-lg">Fluxo Go <span class="text-xs font-normal text-slate-400">fluxogoapp.com.br</span></div>
        <p class="text-xs text-neonCyan font-semibold">Seu compromisso é nossa missão!</p>
        <p class="text-xs text-slate-400">Coromandel/MG • Cidades até 25.000 habitantes • 0800 000 4185 • (34) 92002-1971</p>
      </div>
      <div class="flex flex-wrap items-center gap-4 text-xs text-slate-300">
        <a href="https://play.google.com/store/apps/details?id=pss.fluxogo" target="_blank" rel="noopener noreferrer" class="hover:text-white transition">Google Play</a>
        <span class="text-slate-600">•</span>
        <span class="text-slate-400">iOS (Em breve)</span>
        <span class="text-slate-600">•</span>
        <a href="https://www.instagram.com/fluxogooficial?dmpr=MXN1M2phc2dvcDE5MQ==" target="_blank" rel="noopener noreferrer" class="hover:text-white transition">Instagram</a>
        <span class="text-slate-600">•</span>
        <a href="mailto:fluxogo@netminas.com" class="hover:text-white transition">fluxogo@netminas.com</a>
      </div>
    </div>
  </footer>

  <div id="imageModal" class="fixed inset-0 z-50 hidden items-center justify-center bg-black/80 backdrop-blur-sm p-4" onclick="if (event.target === this) closeImageModal();">
    <div class="max-w-2xl w-full rounded-2xl bg-bgCard border border-white/15 overflow-hidden p-4 sm:p-6 space-y-4">
      <div class="flex items-center justify-between gap-4"><p id="modalCaption" class="text-sm font-bold text-white"></p><button type="button" onclick="closeImageModal()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition">Fechar</button></div>
      <div class="rounded-xl overflow-hidden bg-bgBase flex items-center justify-center max-h-[75vh]"><img id="modalImg" src="" alt="" class="max-h-[72vh] w-auto object-contain" /></div>
    </div>
  </div>

  <div id="mapModal" class="fixed inset-0 z-50 hidden items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5" onclick="if (event.target === this) closeMapSimulator();">
    <div class="max-w-3xl w-full rounded-2xl bg-bgCard border border-white/15 overflow-hidden p-4 sm:p-6 space-y-4">
      <div class="flex items-start justify-between gap-4">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-neonCyan">Simulação Interativa por Rota</span>
          <h3 class="text-lg font-extrabold text-white">Selecione origem e destino no mapa</h3>
          <p id="mapInstruction" class="text-xs text-slate-300 mt-0.5">Localizando sua posição atual... Clique no mapa para marcar o destino.</p>
        </div>
        <button type="button" onclick="closeMapSimulator()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition shrink-0">Fechar</button>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onclick="setSelectionMode('origin')" id="btnModeOrigin" class="px-3 py-1.5 rounded-lg font-semibold border border-white/15 bg-white/5 text-slate-200 transition">1. Alterar Origem</button>
        <button type="button" onclick="setSelectionMode('dest')" id="btnModeDest" class="px-3 py-1.5 rounded-lg font-semibold border border-neonPink bg-neonPink/20 text-white transition">2. Marcar Destino</button>
        <button type="button" onclick="useMyCurrentLocation()" class="px-3 py-1.5 rounded-lg font-semibold border border-neonCyan/40 bg-neonCyan/10 text-neonCyan hover:bg-neonCyan/20 transition ml-auto">Usar meu GPS atual</button>
      </div>
      <div id="routeMap" class="w-full h-72 sm:h-96 rounded-xl overflow-hidden border border-white/15 bg-bgBase z-10"></div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div class="rounded-xl bg-bgBase/90 border border-white/10 p-3"><div class="text-[11px] text-slate-400">Distância da rota</div><div id="mapDistDisplay" class="text-lg sm:text-xl font-extrabold text-white mt-0.5">-- km</div></div>
        <div class="rounded-xl bg-bgBase/90 border border-white/10 p-3"><div class="text-[11px] text-slate-400">Estimativa da corrida</div><div id="mapPriceDisplay" class="text-lg sm:text-xl font-extrabold text-neonGold mt-0.5">R$ 8,99</div></div>
        <div class="col-span-2 sm:col-span-1 flex items-center"><button type="button" onclick="applyMapToSimulator()" class="w-full h-full py-2.5 px-3 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition">Aplicar no simulador mensal</button></div>
      </div>
      <p class="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2"><strong>Aviso:</strong> Este cálculo é apenas uma <strong>estimativa ilustrativa</strong> (até 1 km por R$ 8,99 + R$ 0,50 por km adicional). O valor real da corrida é calculado e confirmado diretamente dentro do aplicativo Fluxo Go no momento da solicitação.</p>
    </div>
  </div>
`;

app.post('/api/ui', protectApi, (req, res) => {
  return res.json({ ok: true, html: TEMPLATE_HTML });
});

// 4. Entrega o script controlador da página
const CLIENT_SCRIPT = `
(async function initApp() {
  const root = document.getElementById('app');
  try {
    const res = await fetch('/api/ui', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    const data = await res.json();
    if (!data.ok) throw new Error('Bloqueado');
    root.className = '';
    root.innerHTML = data.html;
    bindEvents();
  } catch (e) {
    root.innerHTML = '<div class="text-center p-6 text-slate-400 text-sm">Acesso não autorizado ou falha de conexão.</div>';
  }
})();

function bindEvents() {
  const distRange = document.getElementById('distRange');
  const ridesMonthRange = document.getElementById('ridesMonthRange');
  const distLabel = document.getElementById('distLabel');
  const ridesMonthLabel = document.getElementById('ridesMonthLabel');
  const rideEstimate = document.getElementById('rideEstimate');
  const monthEstimate = document.getElementById('monthEstimate');

  const friendsRange = document.getElementById('friendsRange');
  const friendSpendRange = document.getElementById('friendSpendRange');
  const friendsLabel = document.getElementById('friendsLabel');
  const friendSpendLabel = document.getElementById('friendSpendLabel');
  const bonusMonthEstimate = document.getElementById('bonusMonthEstimate');
  const totalIndicadosVolume = document.getElementById('totalIndicadosVolume');

  let rideSimTimer = null;
  window.updateRideSim = function () {
    const km = parseFloat(distRange.value);
    const rides = parseInt(ridesMonthRange.value, 10);
    distLabel.textContent = km <= 1 ? 'até 1,0 km' : km.toFixed(1).replace('.', ',') + ' km';
    ridesMonthLabel.textContent = rides + ' corridas';
    clearTimeout(rideSimTimer);
    rideSimTimer = setTimeout(async () => {
      try {
        const res = await fetch('/api/simular-corrida', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ km, rides })
        });
        const data = await res.json();
        if (data.ok) {
          rideEstimate.textContent = data.perRideFormatted;
          monthEstimate.textContent = data.perMonthFormatted;
        }
      } catch (_) {}
    }, 120);
  };

  let bonusSimTimer = null;
  window.updateBonusSim = function () {
    const friends = parseInt(friendsRange.value, 10);
    const spend = parseFloat(friendSpendRange.value);
    friendsLabel.textContent = friends + (friends === 1 ? ' amigo' : ' amigos');
    friendSpendLabel.textContent = spend.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    clearTimeout(bonusSimTimer);
    bonusSimTimer = setTimeout(async () => {
      try {
        const res = await fetch('/api/simular-indicacao', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ friends, spend })
        });
        const data = await res.json();
        if (data.ok) {
          totalIndicadosVolume.textContent = data.totalVolumeFormatted;
          bonusMonthEstimate.textContent = data.bonusFormatted;
        }
      } catch (_) {}
    }, 120);
  };

  distRange.addEventListener('input', window.updateRideSim);
  ridesMonthRange.addEventListener('input', window.updateRideSim);
  friendsRange.addEventListener('input', window.updateBonusSim);
  friendSpendRange.addEventListener('input', window.updateBonusSim);
  window.updateRideSim();
  window.updateBonusSim();

  // Modal de Imagem
  const imageModal = document.getElementById('imageModal');
  const modalImg = document.getElementById('modalImg');
  const modalCaption = document.getElementById('modalCaption');
  window.openImageModal = function (src, caption) {
    modalImg.src = src; modalImg.alt = caption; modalCaption.textContent = caption;
    imageModal.classList.remove('hidden'); imageModal.classList.add('flex');
  };
  window.closeImageModal = function () {
    imageModal.classList.add('hidden'); imageModal.classList.remove('flex'); modalImg.src = '';
  };

  // Mapa Leaflet
  const COROMANDEL_CENTER = [-18.4744, -47.1994];
  let mapInstance = null, originMarker = null, destMarker = null, routeLayer = null;
  let selectionMode = 'dest', lastCalculatedKm = 1.0;
  const mapModal = document.getElementById('mapModal');
  const mapInstruction = document.getElementById('mapInstruction');
  const mapDistDisplay = document.getElementById('mapDistDisplay');
  const mapPriceDisplay = document.getElementById('mapPriceDisplay');

  function getDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  window.setSelectionMode = function (mode) {
    selectionMode = mode;
    const btnOrig = document.getElementById('btnModeOrigin');
    const btnDest = document.getElementById('btnModeDest');
    if (mode === 'origin') {
      btnOrig.className = 'px-3 py-1.5 rounded-lg font-semibold border border-neonCyan bg-neonCyan/20 text-white transition';
      btnDest.className = 'px-3 py-1.5 rounded-lg font-semibold border border-white/15 bg-white/5 text-slate-200 transition';
      mapInstruction.textContent = 'Clique no mapa para definir o ponto de PARTIDA (Origem).';
    } else {
      btnDest.className = 'px-3 py-1.5 rounded-lg font-semibold border border-neonPink bg-neonPink/20 text-white transition';
      btnOrig.className = 'px-3 py-1.5 rounded-lg font-semibold border border-white/15 bg-white/5 text-slate-200 transition';
      mapInstruction.textContent = 'Clique no mapa para marcar o ponto de CHEGADA (Destino) ou arraste os pinos.';
    }
  };

  function setOriginPoint(lat, lng, labelText) {
    if (!originMarker) {
      originMarker = L.marker([lat, lng], { draggable: true }).addTo(mapInstance);
      originMarker.on('dragend', () => { if (destMarker) calculateMapRoute(); });
    } else { originMarker.setLatLng([lat, lng]); }
    originMarker.bindPopup(labelText).openPopup();
    if (destMarker) calculateMapRoute();
  }

  function setDestPoint(lat, lng) {
    if (!destMarker) {
      destMarker = L.marker([lat, lng], { draggable: true }).addTo(mapInstance);
      destMarker.on('dragend', () => calculateMapRoute());
    } else { destMarker.setLatLng([lat, lng]); }
    destMarker.bindPopup('Destino (Chegada)').openPopup();
    calculateMapRoute();
  }

  async function calculateMapRoute() {
    if (!originMarker || !destMarker) return;
    const orig = originMarker.getLatLng(), dest = destMarker.getLatLng();
    mapDistDisplay.textContent = 'Calculando...';
    try {
      const res = await fetch('/api/simular-rota', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ originLat: orig.lat, originLng: orig.lng, destLat: dest.lat, destLng: dest.lng })
      });
      const data = await res.json();
      if (data.ok) {
        lastCalculatedKm = data.km;
        if (routeLayer) { mapInstance.removeLayer(routeLayer); routeLayer = null; }
        if (data.geometry) {
          routeLayer = L.geoJSON(data.geometry, { style: { color: '#ff2e93', weight: 5, opacity: 0.9 } }).addTo(mapInstance);
          mapInstance.fitBounds(routeLayer.getBounds(), { padding: [35, 35] });
        }
        mapDistDisplay.textContent = data.kmFormatted;
        mapPriceDisplay.textContent = data.priceFormatted;
        mapInstruction.textContent = 'Rota calculada! Arraste os pinos ou clique no mapa para simular outro trajeto.';
      }
    } catch (_) { mapDistDisplay.textContent = 'Erro'; }
  }

  window.useMyCurrentLocation = function () {
    if (!navigator.geolocation) {
      mapInstance.setView(COROMANDEL_CENTER, 14);
      setOriginPoint(COROMANDEL_CENTER[0], COROMANDEL_CENTER[1], 'Origem (Centro - Coromandel/MG)');
      return;
    }
    mapInstruction.textContent = 'Obtendo sua localização atual...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (getDistanceKm(latitude, longitude, COROMANDEL_CENTER[0], COROMANDEL_CENTER[1]) > 60) {
          mapInstance.setView(COROMANDEL_CENTER, 14);
          setOriginPoint(COROMANDEL_CENTER[0], COROMANDEL_CENTER[1], 'Origem (Centro - Coromandel/MG)');
          window.setSelectionMode('dest');
          mapInstruction.textContent = 'Mapa centralizado em Coromandel/MG. Clique para marcar o destino.';
          return;
        }
        mapInstance.setView([latitude, longitude], 15);
        setOriginPoint(latitude, longitude, 'Sua localização atual');
        window.setSelectionMode('dest');
      },
      () => {
        mapInstance.setView(COROMANDEL_CENTER, 14);
        setOriginPoint(COROMANDEL_CENTER[0], COROMANDEL_CENTER[1], 'Origem (Centro - Coromandel/MG)');
        window.setSelectionMode('dest');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  window.openMapSimulator = function () {
    mapModal.classList.remove('hidden'); mapModal.classList.add('flex');
    if (!mapInstance) {
      mapInstance = L.map('routeMap').setView(COROMANDEL_CENTER, 14);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(mapInstance);
      mapInstance.on('click', (e) => {
        if (selectionMode === 'origin') { setOriginPoint(e.latlng.lat, e.latlng.lng, 'Origem selecionada'); window.setSelectionMode('dest'); }
        else { setDestPoint(e.latlng.lat, e.latlng.lng); }
      });
      window.useMyCurrentLocation();
    } else { setTimeout(() => mapInstance.invalidateSize(), 150); }
  };

  window.closeMapSimulator = function () { mapModal.classList.add('hidden'); mapModal.classList.remove('flex'); };
  window.applyMapToSimulator = function () {
    distRange.value = Math.min(15, Math.max(1, Math.round(lastCalculatedKm * 2) / 2));
    window.updateRideSim();
    window.closeMapSimulator();
  };

  // Formulário de Contato
  const form = document.getElementById('contactForm');
  const submitBtn = document.getElementById('submitBtn');
  const feedback = document.getElementById('formFeedback');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name.value.trim(), phone: form.phone.value.trim(),
      city: form.city.value.trim(), topic: form.topic.value, message: form.message.value.trim()
    };
    submitBtn.disabled = true; submitBtn.textContent = 'Enviando...';
    try {
      const res = await fetch('/api/contato', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      feedback.classList.remove('hidden', 'border-emerald-500/40', 'bg-emerald-500/10', 'text-emerald-200', 'border-amber-500/40', 'bg-amber-500/10', 'text-amber-200');
      if (res.ok) {
        feedback.classList.add('border-emerald-500/40', 'bg-emerald-500/10', 'text-emerald-200');
        feedback.innerHTML = 'Mensagem enviada com sucesso para <strong>fluxogo@netminas.com</strong>!';
        form.reset();
      } else { throw new Error(); }
    } catch (_) {
      feedback.classList.add('border-amber-500/40', 'bg-amber-500/10', 'text-amber-200');
      feedback.innerHTML = 'Envio automático indisponível agora. Fale pelo WhatsApp <strong>(34) 92002-1971</strong>.';
    } finally { submitBtn.disabled = false; submitBtn.textContent = 'Enviar mensagem'; }
  });
}
`;

app.get('/app.js', protectApi, (req, res) => {
  res.type('application/javascript').send(CLIENT_SCRIPT);
});

// 5. APIs de Simulação
app.post('/api/simular-corrida', protectApi, (req, res) => {
  const km = Math.min(50, Math.max(0.5, Number(req.body?.km) || 1));
  const rides = Math.min(200, Math.max(1, parseInt(req.body?.rides, 10) || 1));
  const perRide = calcularValorCorrida(km);
  const perMonth = Number((perRide * rides).toFixed(2));
  return res.json({ ok: true, perRide, perMonth, perRideFormatted: formatBRL(perRide), perMonthFormatted: formatBRL(perMonth) });
});

app.post('/api/simular-indicacao', protectApi, (req, res) => {
  const friends = Math.min(500, Math.max(1, parseInt(req.body?.friends, 10) || 1));
  const spend = Math.min(2000, Math.max(10, Number(req.body?.spend) || 30));
  const totalVolume = Number((friends * spend).toFixed(2));
  const bonus = Number((totalVolume * PERCENTUAL_INDICACAO).toFixed(2));
  return res.json({ ok: true, totalVolume, bonus, totalVolumeFormatted: formatBRL(totalVolume), bonusFormatted: formatBRL(bonus) });
});

app.post('/api/simular-rota', protectApi, async (req, res) => {
  try {
    const oLat = Number(req.body?.originLat), oLng = Number(req.body?.originLng);
    const dLat = Number(req.body?.destLat), dLng = Number(req.body?.destLng);
    if ([oLat, oLng, dLat, dLng].some((n) => Number.isNaN(n))) return res.status(400).json({ ok: false });

    try {
      const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=full&geometries=geojson`);
      const data = await response.json();
      if (data.routes && data.routes.length > 0) {
        const km = Math.max(0.1, Number((data.routes[0].distance / 1000).toFixed(2)));
        const price = calcularValorCorrida(km);
        return res.json({ ok: true, km, price, kmFormatted: `${km.toFixed(2).replace('.', ',')} km`, priceFormatted: formatBRL(price), geometry: data.routes[0].geometry });
      }
    } catch (_) {}

    const fallbackKm = Math.max(0.1, Number((haversineKm(oLat, oLng, dLat, dLng) * 1.25).toFixed(2)));
    const fallbackPrice = calcularValorCorrida(fallbackKm);
    return res.json({ ok: true, km: fallbackKm, price: fallbackPrice, kmFormatted: `~${fallbackKm.toFixed(2).replace('.', ',')} km`, priceFormatted: formatBRL(fallbackPrice), geometry: null });
  } catch (_) { return res.status(500).json({ ok: false }); }
});

// 6. API de Contato
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

app.post('/api/contato', protectApi, async (req, res) => {
  try {
    const { name, phone, city, topic, message } = req.body || {};
    if (!name || !phone || !city || !message) return res.status(400).json({ ok: false });
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: process.env.MAIL_TO || 'fluxogo@netminas.com',
      subject: `[Fluxo Go] ${topic || 'Contato'} - ${city}`,
      text: `Nome: ${name}\nTelefone/WhatsApp: ${phone}\nCidade/UF: ${city}\nAssunto: ${topic}\n\nMensagem:\n${message}`,
    });
    return res.json({ ok: true });
  } catch (_) { return res.status(500).json({ ok: false }); }
});

app.listen(process.env.PORT || 3000, () => console.log('Servidor Fluxo Go protegido ativo.'));