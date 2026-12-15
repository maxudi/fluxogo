const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DATA_FILE = path.join(DATA_DIR, 'site-data.json');

function ensureStorageDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getDefaultData() {
  return {
    site: {
      brandName: 'Fluxo Go',
      slogan: 'Seu compromisso é nossa missão!',
      cityBadge: 'Coromandel/MG',
      cityShort: 'Coromandel/MG • Até 25 mil hab.',
      populationBadge: 'Feito para cidades até 25.000 habitantes',
      heroTitlePrefix: 'Uma nova opção de mobilidade feita aqui na nossa cidade:',
      heroTitleHighlight: 'corridas a partir de R$ 8,99.',
      heroDescription:
        'O Fluxo Go nasceu em Coromandel e é feito por pessoas daqui, que conhecem a nossa rotina e acreditam no que construímos juntos. Uma alternativa simples, próxima e sem surpresa no final — com valor definido na hora, 5% acumulativo por indicação e sorteio de R$ 500 no Pix.',
      heroMetrics: [
        { value: 'R$ 8,99', label: 'Corridas a partir de', color: 'neonGold' },
        { value: '5%', label: 'Acumulativo por indicação', color: 'neonCyan' },
        { value: 'R$ 500', label: 'Sorteio no Pix (31/12)', color: 'neonPink' },
      ],
      mascotTitle: 'Mascote Oficial Fluxo Go',
      mascotQuote: '“Seu compromisso é nossa missão!”',
      mascotSubtitle: 'Preço transparente, sem surpresa nem acréscimo.',
      mascotImage: '/assets/mascote-robo.jpeg',
      logoImage: '/assets/logo-fg-neon.jpeg',
      advantagesTag: 'Coisa nossa, do interior',
      advantagesTitle: 'Pensado para a nossa realidade, passo a passo',
      advantagesSubtitle:
        'É muito bom ver um projeto daqui ganhando forma e acompanhando o crescimento da cidade, com os pés no chão. Começando por Coromandel/MG, o Fluxo Go valoriza quem mora, trabalha e empreende no município.',
      advantagesCards: [
        {
          num: '01',
          title: 'Feito por gente da cidade',
          text: 'Um aplicativo criado localmente, pensado para a rotina real do interior e para crescer junto com Coromandel e municípios vizinhos.',
        },
        {
          num: '02',
          title: 'Preço justo e sem surpresa',
          text: 'Corridas a partir de R$ 8,99 com valores acessíveis e definidos na hora em que você pede, do jeitinho que tem que ser, sem susto no final.',
        },
        {
          num: '03',
          title: 'Valor que fica na nossa terra',
          text: 'Fortalece a renda de motoristas da própria comunidade e mantém o movimento girando entre moradores, comércio e parceiros locais.',
        },
      ],
      campaignsTag: 'Promoções & vantagens',
      campaignsTitle: 'Indique, use o app e concorra',
      campaignsSubtitle: 'Acompanhe as campanhas ativas do Fluxo Go e clique nas artes para ampliar.',
      downloadTitle: 'Baixe o Fluxo Go e vá de preço justo',
      downloadSubtitle:
        'O aplicativo já está disponível no Google Play para Android. A versão para iOS (App Store) está chegando em breve.',
      contactTitle: 'Quero levar o Fluxo Go para minha cidade ou tirar dúvidas',
      contactSubtitle:
        'Atendemos prioritariamente cidades de até 25 mil habitantes. Envie sua mensagem para fluxogo@netminas.com ou fale pelo WhatsApp.',
    },
    pricing: {
      baseFareUpTo1Km: 8.99,
      additionalKmPrice: 0.5,
      referralPercent: 5,
      referralBadge: 'Até 31/12',
    },
    links: {
      googlePlayUrl: 'https://play.google.com/store/apps/details?id=pss.fluxogo',
      iosAvailable: false,
      appStoreUrl: '',
      iosStatusText: 'Em breve',
      instagramHandle: '@fluxogooficial',
      instagramUrl: 'https://www.instagram.com/fluxogooficial?dmpr=MXN1M2phc2dvcDE5MQ==',
      phone0800: '0800 000 4185',
      whatsappDisplay: '(34) 92002-1971',
      whatsappDigits: '5534920021971',
      email: 'fluxogo@netminas.com',
      siteDomain: 'fluxogoapp.com.br',
      mapCenterLat: -18.4744,
      mapCenterLng: -47.1994,
    },
    promotions: [
      {
        id: 'promo-corre50',
        active: true,
        priority: 1,
        mediaType: 'image',
        mediaUrl: '/assets/promo-corre50.jpg',
        badge: '50% OFF • Seg a Sex',
        title: 'Corra pagando só R$ 4,99!',
        highlightValue: 'R$ 4,99',
        description:
          'Aproveite 50% OFF em corridas no perímetro urbano até R$ 9,99. São 30 cupons por dia, de segunda a sexta, diretamente no aplicativo Fluxo Go.',
        rules: 'Válido para as 30 primeiras corridas do dia • Segunda a sexta • Corridas urbanas até R$ 9,99',
        couponCode: 'CORRE50',
        ctaText: 'Baixar app e usar cupom',
        ctaUrl: 'https://play.google.com/store/apps/details?id=pss.fluxogo',
        bannerTheme: 'gold-neon',
        startsAt: '',
        endsAt: '',
        weekdays: [],
        display: {
          topBar: true,
          floating: true,
          popup: false,
          campaigns: true,
        },
        createdAt: '2026-12-14T20:00:00.000Z',
        updatedAt: '2026-12-14T20:00:00.000Z',
      },
      {
        id: 'promo-indicacao-5',
        active: true,
        priority: 2,
        mediaType: 'image',
        mediaUrl: '/assets/banner-indicacao.jpeg',
        badge: 'Indique e Ganhe',
        title: '5% acumulativo sobre as corridas indicadas',
        highlightValue: '5% Bônus',
        description:
          'Compartilhe seu código de indicação no app, seu amigo baixa e faz corridas e você acumula bônus conforme as regras da campanha (válido até 31 de dezembro).',
        rules: 'Válido até 31 de dezembro conforme regulamento no app.',
        couponCode: '',
        ctaText: 'Baixar app',
        ctaUrl: 'https://play.google.com/store/apps/details?id=pss.fluxogo',
        bannerTheme: 'cyan-emerald',
        startsAt: '',
        endsAt: '',
        weekdays: [],
        display: {
          topBar: false,
          floating: false,
          popup: false,
          campaigns: true,
        },
        createdAt: '2026-12-14T20:00:00.000Z',
        updatedAt: '2026-12-14T20:00:00.000Z',
      },
      {
        id: 'promo-sorteio-500',
        active: true,
        priority: 3,
        mediaType: 'image',
        mediaUrl: '/assets/banner-sorteio-500.jpeg',
        badge: 'Sorteio 31/12',
        title: 'Sorteio de R$ 500 no Pix (31 de dezembro)',
        highlightValue: 'R$ 500 no Pix',
        description:
          'Baixe o aplicativo Fluxo Go, crie sua conta e use o app para participar conforme as condições vigentes. Quanto mais você usa, mais chances acumula até o resultado em 31 de dezembro.',
        rules: 'Resultado no dia 31 de dezembro.',
        couponCode: '',
        ctaText: 'Baixar app e participar',
        ctaUrl: 'https://play.google.com/store/apps/details?id=pss.fluxogo',
        bannerTheme: 'pink-purple',
        startsAt: '',
        endsAt: '',
        weekdays: [],
        display: {
          topBar: false,
          floating: false,
          popup: false,
          campaigns: true,
        },
        createdAt: '2026-12-14T20:00:00.000Z',
        updatedAt: '2026-12-14T20:00:00.000Z',
      },
    ],
  };
}

function deepMergeDefaults(defaults, saved) {
  if (!saved || typeof saved !== 'object') return defaults;
  return {
    site: {
      ...defaults.site,
      ...(saved.site || {}),
      heroMetrics: Array.isArray(saved.site?.heroMetrics) && saved.site.heroMetrics.length > 0
        ? saved.site.heroMetrics
        : defaults.site.heroMetrics,
      advantagesCards: Array.isArray(saved.site?.advantagesCards) && saved.site.advantagesCards.length > 0
        ? saved.site.advantagesCards
        : defaults.site.advantagesCards,
    },
    pricing: {
      ...defaults.pricing,
      ...(saved.pricing || {}),
    },
    links: {
      ...defaults.links,
      ...(saved.links || {}),
    },
    promotions: Array.isArray(saved.promotions) ? saved.promotions : defaults.promotions,
  };
}

function loadData() {
  ensureStorageDirs();
  const defaults = getDefaultData();
  if (!fs.existsSync(DATA_FILE)) {
    saveData(defaults);
    return defaults;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return deepMergeDefaults(defaults, parsed);
  } catch (err) {
    console.error('Erro ao ler site-data.json, usando padrão:', err.message);
    return defaults;
  }
}

function saveData(data) {
  ensureStorageDirs();
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

// Interpreta datas YYYY-MM-DDTHH:mm no fuso horário de Brasília (-03:00)
function parseBrazilDateTime(str) {
  if (!str || typeof str !== 'string') return null;
  const trimmed = str.trim();
  if (!trimmed) return null;
  const hasOffset = /[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed);
  const normalized = hasOffset ? trimmed : `${trimmed.length === 16 ? `${trimmed}:00` : trimmed}-03:00`;
  const ts = Date.parse(normalized);
  return Number.isNaN(ts) ? null : ts;
}

function getBrazilWeekday(now = new Date()) {
  try {
    const weekdayStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
    }).format(now);
    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return map[weekdayStr] ?? now.getDay();
  } catch (_) {
    return now.getDay();
  }
}

function evaluatePromotionStatus(promo, now = new Date()) {
  if (!promo || !promo.active) {
    return { isLive: false, state: 'paused', label: 'Pausada' };
  }
  const nowTs = now.getTime();
  const startTs = parseBrazilDateTime(promo.startsAt);
  const endTs = parseBrazilDateTime(promo.endsAt);

  if (startTs !== null && nowTs < startTs) {
    return { isLive: false, state: 'scheduled', label: 'Agendada' };
  }
  if (endTs !== null && nowTs > endTs) {
    return { isLive: false, state: 'expired', label: 'Expirada' };
  }
  if (Array.isArray(promo.weekdays) && promo.weekdays.length > 0) {
    const today = getBrazilWeekday(now);
    if (!promo.weekdays.includes(today)) {
      return { isLive: false, state: 'off_day', label: 'Fora do dia da semana' };
    }
  }
  return { isLive: true, state: 'live', label: 'Ativa no site' };
}

function normalizePromotion(input, existing = null) {
  const nowIso = new Date().toISOString();
  const mediaType = ['image', 'video', 'text'].includes(input.mediaType) ? input.mediaType : 'text';
  const bannerTheme = ['gold-neon', 'pink-purple', 'cyan-emerald', 'orange-fire'].includes(input.bannerTheme)
    ? input.bannerTheme
    : 'gold-neon';
  const weekdays = Array.isArray(input.weekdays)
    ? [...new Set(input.weekdays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : [];

  return {
    id: existing ? existing.id : `promo-${crypto.randomBytes(5).toString('hex')}`,
    active: Boolean(input.active !== undefined ? input.active : true),
    priority: Number.isFinite(Number(input.priority)) ? Number(input.priority) : 10,
    mediaType,
    mediaUrl: mediaType === 'text' ? '' : String(input.mediaUrl || '').trim(),
    badge: String(input.badge || '').trim().slice(0, 60),
    title: String(input.title || '').trim().slice(0, 120),
    highlightValue: String(input.highlightValue || '').trim().slice(0, 40),
    description: String(input.description || '').trim().slice(0, 600),
    rules: String(input.rules || '').trim().slice(0, 300),
    couponCode: String(input.couponCode || '').trim().toUpperCase().slice(0, 32),
    ctaText: String(input.ctaText || '').trim().slice(0, 60),
    ctaUrl: String(input.ctaUrl || '').trim().slice(0, 400),
    bannerTheme,
    startsAt: String(input.startsAt || '').trim(),
    endsAt: String(input.endsAt || '').trim(),
    weekdays,
    display: {
      topBar: Boolean(input.display?.topBar),
      floating: Boolean(input.display?.floating),
      popup: Boolean(input.display?.popup),
      campaigns: input.display?.campaigns !== undefined ? Boolean(input.display.campaigns) : true,
    },
    createdAt: existing ? existing.createdAt : nowIso,
    updatedAt: nowIso,
  };
}

function getSortedPromotions(promotions) {
  return [...(promotions || [])].sort((a, b) => {
    const pa = Number(a.priority) || 999;
    const pb = Number(b.priority) || 999;
    if (pa !== pb) return pa - pb;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
}

function getPublicData() {
  const data = loadData();
  const now = new Date();
  const livePromotions = getSortedPromotions(data.promotions)
    .map((p) => ({ ...p, status: evaluatePromotionStatus(p, now) }))
    .filter((p) => p.status.isLive);

  return {
    site: data.site,
    pricing: data.pricing,
    links: data.links,
    promotions: livePromotions,
    serverTime: now.toISOString(),
  };
}

function deleteUploadIfLocal(mediaUrl) {
  if (!mediaUrl || typeof mediaUrl !== 'string' || !mediaUrl.startsWith('/uploads/')) return;
  const filename = path.basename(mediaUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (fullPath.startsWith(UPLOADS_DIR) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch (_) {}
  }
}

module.exports = {
  DATA_DIR,
  UPLOADS_DIR,
  DATA_FILE,
  ensureStorageDirs,
  loadData,
  saveData,
  getDefaultData,
  evaluatePromotionStatus,
  normalizePromotion,
  getSortedPromotions,
  getPublicData,
  deleteUploadIfLocal,
  parseBrazilDateTime,
};
