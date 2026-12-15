const express = require('express');
const nodemailer = require('nodemailer');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const {
  UPLOADS_DIR,
  ensureStorageDirs,
  loadData,
  saveData,
  evaluatePromotionStatus,
  normalizePromotion,
  getSortedPromotions,
  getPublicData,
  deleteUploadIfLocal,
} = require('./lib/store');
const {
  verifyCredentials,
  updateCredentials,
  createSessionCookie,
  clearSessionCookie,
  getAuthenticatedSession,
  requireAdmin,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
} = require('./lib/auth');
const { renderSiteHtml, formatBRL } = require('./lib/renderSite');

ensureStorageDirs();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// 1. Bloqueia acesso direto a arquivos internos do servidor
app.use((req, res, next) => {
  const blocked = ['/server.js', '/package.json', '/package-lock.json', '/Dockerfile', '/.env'];
  if (blocked.includes(req.path) || req.path.startsWith('/lib/') || req.path.startsWith('/data/')) {
    return res.status(403).json({ ok: false, error: 'Acesso negado.' });
  }
  next();
});

// Assets públicos e uploads persistentes
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(UPLOADS_DIR)
);

function noCache(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

app.get('/', (req, res) => {
  noCache(res);
  res.sendFile('index.html', { root: __dirname });
});
app.get('/admin', (req, res) => {
  noCache(res);
  res.sendFile('admin.html', { root: __dirname });
});
app.get('/robots.txt', (req, res) => res.sendFile('robots.txt', { root: __dirname }));
app.get('/sitemap.xml', (req, res) => res.sendFile('sitemap.xml', { root: __dirname }));

// 2. Proteção de Origem + Rate Limit leve em memória
const rateMap = new Map();
function protectApi(req, res, next) {
  const origin = req.get('origin') || req.get('referer') || '';
  const host = (req.get('host') || '').split(':')[0];
  const allowedHosts = ['fluxogoapp.com.br', 'localhost', '127.0.0.1'];
  if (host) allowedHosts.push(host);

  const isAllowedOrigin = origin && allowedHosts.some((h) => origin.includes(h));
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

  if (entry.count > 100) {
    return res.status(429).json({ ok: false, error: 'Muitas solicitações.' });
  }

  next();
}

function calcularValorCorrida(km, pricing) {
  const baseFare = Number(pricing?.baseFareUpTo1Km) || 8.99;
  const addKm = Number(pricing?.additionalKmPrice) || 0.5;
  const distancia = Math.max(0.1, Number(km) || 1);
  if (distancia <= 1) return baseFare;
  return Number((baseFare + (distancia - 1) * addKm).toFixed(2));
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

// 3. Entrega o HTML das seções dinamicamente com promoções e textos atualizados
app.post('/api/ui', protectApi, (req, res) => {
  noCache(res);
  const publicData = getPublicData();
  const html = renderSiteHtml(publicData);
  return res.json({
    ok: true,
    html,
    meta: {
      brandName: publicData.site.brandName,
      logoImage: publicData.site.logoImage,
      googlePlayUrl: publicData.links.googlePlayUrl,
      contactEmail: publicData.links.email,
      whatsappDisplay: publicData.links.whatsappDisplay,
      mapCenter: [
        Number(publicData.links.mapCenterLat) || -18.4744,
        Number(publicData.links.mapCenterLng) || -47.1994,
      ],
      cityBadge: publicData.site.cityBadge,
      promotions: publicData.promotions,
    },
  });
});

// 4. Script controlador da página pública
const CLIENT_SCRIPT = `
(async function initApp() {
  const root = document.getElementById('app');
  try {
    const res = await fetch('/api/ui', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    const data = await res.json();
    if (!data.ok) throw new Error('Bloqueado');
    root.className = '';
    root.innerHTML = data.html;
    window.__FLUXO_META__ = data.meta || {};
    bindEvents();
  } catch (e) {
    root.innerHTML = '<div class="text-center p-6 text-slate-400 text-sm">Acesso não autorizado ou falha de conexão.</div>';
  }
})();

function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeHref(url, fallback) {
  const u = String(url || '').trim();
  if (!u) return fallback || '#';
  if (u.startsWith('/') || u.startsWith('./') || u.startsWith('#') || /^https?:\\/\\//i.test(u)) return escHtml(u);
  return fallback || '#';
}

function formatValidityPt(endsAt) {
  if (!endsAt) return '';
  const m = String(endsAt).match(/^(\\d{4})-(\\d{2})-(\\d{2})(?:T(\\d{2}):(\\d{2}))?/);
  if (!m) return '';
  return 'Válido até ' + m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' às ' + m[4] + ':' + m[5] : '');
}

const MODAL_THEMES = {
  'gold-neon': {
    bg: 'from-[#1a1305] via-[#0e1626] to-[#1a0b24]',
    border: 'border-amber-400/40',
    badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
    value: 'from-amber-200 via-amber-400 to-orange-500',
    coupon: 'bg-gradient-to-r from-red-700 via-red-600 to-amber-600 border-amber-300/60 text-white'
  },
  'pink-purple': {
    bg: 'from-[#220a1f] via-[#0e1626] to-[#150c2e]',
    border: 'border-neonPink/40',
    badge: 'bg-neonPink/20 text-pink-200 border-neonPink/40',
    value: 'from-orange-300 via-neonPink to-purple-400',
    coupon: 'bg-gradient-to-r from-neonPink via-neonPurple to-indigo-600 border-pink-300/50 text-white'
  },
  'cyan-emerald': {
    bg: 'from-[#061e26] via-[#0e1626] to-[#071f1a]',
    border: 'border-neonCyan/40',
    badge: 'bg-neonCyan/15 text-cyan-200 border-neonCyan/40',
    value: 'from-cyan-200 via-neonCyan to-emerald-300',
    coupon: 'bg-gradient-to-r from-cyan-600 via-teal-600 to-emerald-600 border-cyan-300/50 text-white'
  },
  'orange-fire': {
    bg: 'from-[#261105] via-[#0e1626] to-[#240a16]',
    border: 'border-neonOrange/40',
    badge: 'bg-neonOrange/20 text-orange-200 border-neonOrange/40',
    value: 'from-yellow-200 via-neonOrange to-neonPink',
    coupon: 'bg-gradient-to-r from-orange-600 via-red-600 to-pink-600 border-orange-300/50 text-white'
  }
};

function bindEvents() {
  const meta = window.__FLUXO_META__ || {};
  const promos = Array.isArray(meta.promotions) ? meta.promotions : [];

  // Copiar Cupom
  window.copyCoupon = async function (code, btn) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = 'Copiado! ✓';
        setTimeout(() => { btn.textContent = prev; }, 1800);
      }
    } catch (_) {}
  };

  // Helper seguro de sessionStorage
  function safeGetStore(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }
  function safeSetStore(k, v) { try { sessionStorage.setItem(k, v); } catch (_) {} }

  // Top bar & floating dismiss
  const topBar = document.getElementById('promoTopBar');
  const floatingWidget = document.getElementById('floatingPromoWidget');
  if (topBar && safeGetStore('fluxo_hide_topbar') === '1') topBar.classList.add('hidden');
  if (floatingWidget && safeGetStore('fluxo_hide_floating') === '1') floatingWidget.classList.add('hidden');

  window.dismissTopBar = function () {
    const el = document.getElementById('promoTopBar');
    if (el) el.classList.add('hidden');
    safeSetStore('fluxo_hide_topbar', '1');
  };
  window.dismissFloatingPromo = function () {
    const el = document.getElementById('floatingPromoWidget');
    if (el) el.classList.add('hidden');
    safeSetStore('fluxo_hide_floating', '1');
  };

  // Modal de Promoção (Imagem, Vídeo ou Banner Texto Automático)
  window.openPromoModal = function (promoId) {
    const promo = promos.find((p) => p.id === promoId);
    const promoModal = document.getElementById('promoModal');
    const promoModalHeader = document.getElementById('promoModalHeader');
    const promoModalBody = document.getElementById('promoModalBody');
    if (!promo || !promoModal || !promoModalHeader || !promoModalBody) return;

    const validity = formatValidityPt(promo.endsAt);
    promoModalHeader.innerHTML =
      (promo.badge ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-neonGold/15 text-neonGold border border-neonGold/35">' + escHtml(promo.badge) + '</span>' : '') +
      (validity ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-neonPink/15 text-pink-200 border border-neonPink/30">' + escHtml(validity) + '</span>' : '');

    let mediaHtml = '';
    if (promo.mediaType === 'video' && promo.mediaUrl) {
      mediaHtml = '<div class="rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center max-h-[60vh]"><video id="promoModalVideo" src="' + safeHref(promo.mediaUrl) + '" controls playsinline autoplay class="max-h-[60vh] w-full object-contain"></video></div>';
    } else if (promo.mediaType === 'image' && promo.mediaUrl) {
      mediaHtml = '<div class="rounded-2xl overflow-hidden bg-bgBase border border-white/10 flex items-center justify-center p-2"><img src="' + safeHref(promo.mediaUrl) + '" alt="' + escHtml(promo.title) + '" class="max-h-[62vh] w-auto max-w-full rounded-xl object-contain" /></div>';
    } else {
      const theme = MODAL_THEMES[promo.bannerTheme] || MODAL_THEMES['gold-neon'];
      mediaHtml =
        '<div class="relative rounded-2xl p-7 sm:p-9 bg-gradient-to-br ' + theme.bg + ' border ' + theme.border + ' text-center space-y-3 overflow-hidden">' +
          '<div class="flex items-center justify-center gap-2">' +
            '<img src="' + safeHref(meta.logoImage, '/assets/logo-fg-neon.jpeg') + '" alt="" class="w-9 h-9 rounded-lg object-cover border border-white/20" />' +
            '<span class="font-extrabold text-lg neon-gradient-text">' + escHtml(meta.brandName || 'Fluxo Go') + '</span>' +
          '</div>' +
          (promo.badge ? '<div><span class="inline-flex px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ' + theme.badge + '">' + escHtml(promo.badge) + '</span></div>' : '') +
          '<h3 class="text-2xl sm:text-3xl font-extrabold text-white">' + escHtml(promo.title) + '</h3>' +
          (promo.highlightValue ? '<div class="text-5xl sm:text-6xl font-black bg-gradient-to-r ' + theme.value + ' bg-clip-text text-transparent">' + escHtml(promo.highlightValue) + '</div>' : '') +
          (promo.couponCode ? '<div class="pt-1"><span class="inline-flex items-center gap-2 px-5 py-2 rounded-xl border text-sm font-extrabold tracking-widest ' + theme.coupon + '">CUPOM: ' + escHtml(promo.couponCode) + '</span></div>' : '') +
        '</div>';
    }

    const ctaHref = safeHref(promo.ctaUrl || meta.googlePlayUrl);
    promoModalBody.innerHTML =
      mediaHtml +
      '<div class="space-y-3 pt-1">' +
        '<h3 class="text-xl sm:text-2xl font-extrabold text-white">' + escHtml(promo.title) + '</h3>' +
        (promo.description ? '<p class="text-sm text-slate-300 leading-relaxed">' + escHtml(promo.description) + '</p>' : '') +
        (promo.couponCode ?
          '<div class="rounded-2xl bg-bgBase/90 border border-neonGold/35 p-3.5 flex flex-wrap items-center justify-between gap-3">' +
            '<div><div class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Código do cupom</div><div class="text-xl font-black tracking-widest text-neonGold">' + escHtml(promo.couponCode) + '</div></div>' +
            '<button type="button" onclick="copyCoupon(\\'' + escHtml(promo.couponCode) + '\\', this)" class="px-4 py-2 rounded-xl font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition">Copiar cupom</button>' +
          '</div>' : '') +
        (promo.rules ? '<p class="text-xs text-slate-400 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">' + escHtml(promo.rules) + '</p>' : '') +
        '<div class="flex flex-wrap items-center gap-3 pt-1">' +
          '<a href="' + ctaHref + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition">' + escHtml(promo.ctaText || 'Aproveitar no app') + ' →</a>' +
          '<button type="button" onclick="closePromoModal()" class="px-4 py-3 rounded-xl text-xs font-semibold text-slate-300 bg-white/5 hover:bg-white/10 border border-white/10 transition">Voltar ao site</button>' +
        '</div>' +
      '</div>';

    promoModal.classList.remove('hidden');
    promoModal.classList.add('flex');
  };

  window.closePromoModal = function () {
    const promoModal = document.getElementById('promoModal');
    const vid = document.getElementById('promoModalVideo');
    if (vid) { try { vid.pause(); vid.src = ''; } catch (_) {} }
    if (promoModal) {
      promoModal.classList.add('hidden');
      promoModal.classList.remove('flex');
    }
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (window.closePromoModal) window.closePromoModal();
      if (window.closeImageModal) window.closeImageModal();
      if (window.closeMapSimulator) window.closeMapSimulator();
    }
  });

  // Pop-up automático ao entrar (se alguma promoção ativa tiver display.popup = true)
  const popupPromo = promos.find((p) => p.display && p.display.popup);
  if (popupPromo) {
    const seenKey = 'fluxo_popup_seen_' + popupPromo.id + '_' + (popupPromo.updatedAt || '');
    if (!safeGetStore(seenKey)) {
      setTimeout(() => {
        safeSetStore(seenKey, '1');
        window.openPromoModal(popupPromo.id);
      }, 900);
    }
  }

  // Simuladores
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
    if (!distRange || !ridesMonthRange) return;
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
    if (!friendsRange || !friendSpendRange) return;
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

  if (distRange) {
    distRange.addEventListener('input', window.updateRideSim);
    ridesMonthRange.addEventListener('input', window.updateRideSim);
    window.updateRideSim();
  }
  if (friendsRange) {
    friendsRange.addEventListener('input', window.updateBonusSim);
    friendSpendRange.addEventListener('input', window.updateBonusSim);
    window.updateBonusSim();
  }

  // Modal de Imagem simples (Mascote)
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
  const CITY_CENTER = Array.isArray(meta.mapCenter) && meta.mapCenter.length === 2 ? meta.mapCenter : [-18.4744, -47.1994];
  const cityLabel = meta.cityBadge || 'Coromandel/MG';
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
      mapInstance.setView(CITY_CENTER, 14);
      setOriginPoint(CITY_CENTER[0], CITY_CENTER[1], 'Origem (Centro - ' + cityLabel + ')');
      return;
    }
    mapInstruction.textContent = 'Obtendo sua localização atual...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (getDistanceKm(latitude, longitude, CITY_CENTER[0], CITY_CENTER[1]) > 60) {
          mapInstance.setView(CITY_CENTER, 14);
          setOriginPoint(CITY_CENTER[0], CITY_CENTER[1], 'Origem (Centro - ' + cityLabel + ')');
          window.setSelectionMode('dest');
          mapInstruction.textContent = 'Mapa centralizado em ' + cityLabel + '. Clique para marcar o destino.';
          return;
        }
        mapInstance.setView([latitude, longitude], 15);
        setOriginPoint(latitude, longitude, 'Sua localização atual');
        window.setSelectionMode('dest');
      },
      () => {
        mapInstance.setView(CITY_CENTER, 14);
        setOriginPoint(CITY_CENTER[0], CITY_CENTER[1], 'Origem (Centro - ' + cityLabel + ')');
        window.setSelectionMode('dest');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  window.openMapSimulator = function () {
    mapModal.classList.remove('hidden'); mapModal.classList.add('flex');
    if (!mapInstance) {
      mapInstance = L.map('routeMap').setView(CITY_CENTER, 14);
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
  if (form) {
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
          feedback.innerHTML = 'Mensagem enviada com sucesso para <strong>' + escHtml(meta.contactEmail || 'fluxogo@netminas.com') + '</strong>!';
          form.reset();
        } else { throw new Error(); }
      } catch (_) {
        feedback.classList.add('border-amber-500/40', 'bg-amber-500/10', 'text-amber-200');
        feedback.innerHTML = 'Envio automático indisponível agora. Fale pelo WhatsApp <strong>' + escHtml(meta.whatsappDisplay || '(34) 92002-1971') + '</strong>.';
      } finally { submitBtn.disabled = false; submitBtn.textContent = 'Enviar mensagem'; }
    });
  }
}
`;

app.get('/app.js', protectApi, (req, res) => {
  noCache(res);
  res.type('application/javascript').send(CLIENT_SCRIPT);
});

// 5. APIs Públicas de Simulação (usando tarifas dinâmicas do Admin)
app.post('/api/simular-corrida', protectApi, (req, res) => {
  const { pricing } = loadData();
  const km = Math.min(50, Math.max(0.5, Number(req.body?.km) || 1));
  const rides = Math.min(200, Math.max(1, parseInt(req.body?.rides, 10) || 1));
  const perRide = calcularValorCorrida(km, pricing);
  const perMonth = Number((perRide * rides).toFixed(2));
  return res.json({
    ok: true,
    perRide,
    perMonth,
    perRideFormatted: formatBRL(perRide),
    perMonthFormatted: formatBRL(perMonth),
  });
});

app.post('/api/simular-indicacao', protectApi, (req, res) => {
  const { pricing } = loadData();
  const pct = (Number(pricing?.referralPercent) || 5) / 100;
  const friends = Math.min(500, Math.max(1, parseInt(req.body?.friends, 10) || 1));
  const spend = Math.min(2000, Math.max(10, Number(req.body?.spend) || 30));
  const totalVolume = Number((friends * spend).toFixed(2));
  const bonus = Number((totalVolume * pct).toFixed(2));
  return res.json({
    ok: true,
    totalVolume,
    bonus,
    totalVolumeFormatted: formatBRL(totalVolume),
    bonusFormatted: formatBRL(bonus),
  });
});

app.post('/api/simular-rota', protectApi, async (req, res) => {
  try {
    const { pricing } = loadData();
    const oLat = Number(req.body?.originLat), oLng = Number(req.body?.originLng);
    const dLat = Number(req.body?.destLat), dLng = Number(req.body?.destLng);
    if ([oLat, oLng, dLat, dLng].some((n) => Number.isNaN(n))) return res.status(400).json({ ok: false });

    try {
      const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=full&geometries=geojson`);
      const data = await response.json();
      if (data.routes && data.routes.length > 0) {
        const km = Math.max(0.1, Number((data.routes[0].distance / 1000).toFixed(2)));
        const price = calcularValorCorrida(km, pricing);
        return res.json({ ok: true, km, price, kmFormatted: `${km.toFixed(2).replace('.', ',')} km`, priceFormatted: formatBRL(price), geometry: data.routes[0].geometry });
      }
    } catch (_) {}

    const fallbackKm = Math.max(0.1, Number((haversineKm(oLat, oLng, dLat, dLng) * 1.25).toFixed(2)));
    const fallbackPrice = calcularValorCorrida(fallbackKm, pricing);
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
    const { links, site } = loadData();
    const { name, phone, city, topic, message } = req.body || {};
    if (!name || !phone || !city || !message) return res.status(400).json({ ok: false });
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: process.env.MAIL_TO || links.email || 'fluxogo@netminas.com',
      subject: `[${site.brandName || 'Fluxo Go'}] ${topic || 'Contato'} - ${city}`,
      text: `Nome: ${name}\nTelefone/WhatsApp: ${phone}\nCidade/UF: ${city}\nAssunto: ${topic}\n\nMensagem:\n${message}`,
    });
    return res.json({ ok: true });
  } catch (_) { return res.status(500).json({ ok: false }); }
});

// =========================================================================
// 7. PAINEL ADMIN — Autenticação, Uploads e Gerenciamento Completo do Site
// =========================================================================

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
      const ext = MIME_EXT[file.mimetype] || path.extname(file.originalname || '').toLowerCase() || '.bin';
      const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, safeName);
    },
  }),
  limits: { fileSize: 60 * 1024 * 1024 }, // até 60 MB (vídeos curtos)
  fileFilter: (req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype) || ALLOWED_VIDEO_MIMES.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('Formato não suportado. Envie imagem (JPG, PNG, WebP, GIF) ou vídeo (MP4, WebM, MOV).'));
  },
});

app.get('/api/admin/me', (req, res) => {
  const session = getAuthenticatedSession(req);
  if (!session) return res.json({ ok: true, authenticated: false });
  return res.json({ ok: true, authenticated: true, username: session.username, isDefaultPassword: session.isDefaultPassword });
});

app.post('/api/admin/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkLoginRateLimit(ip)) {
    return res.status(429).json({ ok: false, error: 'Muitas tentativas de login. Aguarde 15 minutos.' });
  }
  const { username, password } = req.body || {};
  if (!verifyCredentials(username, password)) {
    recordFailedLogin(ip);
    return res.status(401).json({ ok: false, error: 'Usuário ou senha inválidos.' });
  }
  clearLoginAttempts(ip);
  createSessionCookie(req, res, String(username).trim());
  const session = getAuthenticatedSession({ headers: { cookie: res.getHeader('Set-Cookie') } });
  return res.json({ ok: true, username: String(username).trim(), isDefaultPassword: session ? session.isDefaultPassword : false });
});

app.post('/api/admin/logout', (req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

app.post('/api/admin/change-password', requireAdmin, (req, res) => {
  const { currentPassword, newUsername, newPassword } = req.body || {};
  const result = updateCredentials({ currentPassword, newUsername, newPassword });
  if (!result.ok) return res.status(400).json(result);
  createSessionCookie(req, res, result.username);
  return res.json({ ok: true, username: result.username });
});

app.get('/api/admin/data', requireAdmin, (req, res) => {
  const data = loadData();
  const now = new Date();
  const promotions = getSortedPromotions(data.promotions).map((p) => ({
    ...p,
    status: evaluatePromotionStatus(p, now),
  }));
  return res.json({
    ok: true,
    site: data.site,
    pricing: data.pricing,
    links: data.links,
    promotions,
    serverTime: now.toISOString(),
  });
});

app.post('/api/admin/upload', requireAdmin, (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ ok: false, error: err.message || 'Erro ao enviar arquivo.' });
    }
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Nenhum arquivo enviado.' });
    }
    const isVideo = ALLOWED_VIDEO_MIMES.has(req.file.mimetype);
    if (!isVideo && req.file.size > 15 * 1024 * 1024) {
      deleteUploadIfLocal(`/uploads/${req.file.filename}`);
      return res.status(400).json({ ok: false, error: 'Imagens devem ter no máximo 15 MB.' });
    }
    return res.json({
      ok: true,
      url: `/uploads/${req.file.filename}`,
      mediaType: isVideo ? 'video' : 'image',
      size: req.file.size,
    });
  });
});

app.post('/api/admin/promotions', requireAdmin, (req, res) => {
  const data = loadData();
  const promo = normalizePromotion(req.body || {}, null);
  if (!promo.title) {
    return res.status(400).json({ ok: false, error: 'Informe um título para a promoção.' });
  }
  if ((promo.mediaType === 'image' || promo.mediaType === 'video') && !promo.mediaUrl) {
    return res.status(400).json({ ok: false, error: 'Envie uma imagem/vídeo ou mude o tipo para "Somente texto".' });
  }
  data.promotions.push(promo);
  saveData(data);
  return res.json({ ok: true, promotion: { ...promo, status: evaluatePromotionStatus(promo) } });
});

app.put('/api/admin/promotions/:id', requireAdmin, (req, res) => {
  const data = loadData();
  const idx = data.promotions.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'Promoção não encontrada.' });

  const prev = data.promotions[idx];
  const updated = normalizePromotion(req.body || {}, prev);
  if (!updated.title) {
    return res.status(400).json({ ok: false, error: 'Informe um título para a promoção.' });
  }
  if ((updated.mediaType === 'image' || updated.mediaType === 'video') && !updated.mediaUrl) {
    return res.status(400).json({ ok: false, error: 'Envie uma imagem/vídeo ou mude o tipo para "Somente texto".' });
  }

  data.promotions[idx] = updated;
  saveData(data);

  // Limpa upload antigo se foi substituído e não é usado em outra promoção
  if (prev.mediaUrl && prev.mediaUrl !== updated.mediaUrl) {
    const stillUsed = data.promotions.some((p) => p.mediaUrl === prev.mediaUrl);
    if (!stillUsed) deleteUploadIfLocal(prev.mediaUrl);
  }

  return res.json({ ok: true, promotion: { ...updated, status: evaluatePromotionStatus(updated) } });
});

app.delete('/api/admin/promotions/:id', requireAdmin, (req, res) => {
  const data = loadData();
  const idx = data.promotions.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'Promoção não encontrada.' });

  const [removed] = data.promotions.splice(idx, 1);
  saveData(data);

  if (removed.mediaUrl) {
    const stillUsed = data.promotions.some((p) => p.mediaUrl === removed.mediaUrl);
    if (!stillUsed) deleteUploadIfLocal(removed.mediaUrl);
  }

  return res.json({ ok: true });
});

app.put('/api/admin/site', requireAdmin, (req, res) => {
  const data = loadData();
  const incoming = req.body || {};
  const prevLogo = data.site.logoImage;
  const prevMascot = data.site.mascotImage;

  const allowedStrings = [
    'brandName', 'slogan', 'cityBadge', 'cityShort', 'populationBadge',
    'heroTitlePrefix', 'heroTitleHighlight', 'heroDescription',
    'mascotTitle', 'mascotQuote', 'mascotSubtitle', 'mascotImage', 'logoImage',
    'advantagesTag', 'advantagesTitle', 'advantagesSubtitle',
    'campaignsTag', 'campaignsTitle', 'campaignsSubtitle',
    'downloadTitle', 'downloadSubtitle', 'contactTitle', 'contactSubtitle',
  ];
  for (const key of allowedStrings) {
    if (incoming[key] !== undefined) {
      data.site[key] = String(incoming[key]).trim();
    }
  }
  if (Array.isArray(incoming.heroMetrics) && incoming.heroMetrics.length > 0) {
    data.site.heroMetrics = incoming.heroMetrics.slice(0, 3).map((m, i) => ({
      value: String(m.value || '').trim().slice(0, 30),
      label: String(m.label || '').trim().slice(0, 60),
      color: ['neonGold', 'neonCyan', 'neonPink'][i % 3],
    }));
  }
  if (Array.isArray(incoming.advantagesCards) && incoming.advantagesCards.length > 0) {
    data.site.advantagesCards = incoming.advantagesCards.slice(0, 6).map((c, i) => ({
      num: String(c.num || String(i + 1).padStart(2, '0')).trim().slice(0, 5),
      title: String(c.title || '').trim().slice(0, 80),
      text: String(c.text || '').trim().slice(0, 400),
    }));
  }

  saveData(data);
  if (prevLogo && prevLogo !== data.site.logoImage) deleteUploadIfLocal(prevLogo);
  if (prevMascot && prevMascot !== data.site.mascotImage) deleteUploadIfLocal(prevMascot);

  return res.json({ ok: true, site: data.site });
});

app.put('/api/admin/pricing', requireAdmin, (req, res) => {
  const data = loadData();
  const incoming = req.body || {};
  const baseFare = Number(incoming.baseFareUpTo1Km);
  const addKm = Number(incoming.additionalKmPrice);
  const refPct = Number(incoming.referralPercent);

  if (!Number.isFinite(baseFare) || baseFare < 0.5 || baseFare > 500) {
    return res.status(400).json({ ok: false, error: 'Tarifa base inválida.' });
  }
  if (!Number.isFinite(addKm) || addKm < 0 || addKm > 100) {
    return res.status(400).json({ ok: false, error: 'Valor por km adicional inválido.' });
  }
  if (!Number.isFinite(refPct) || refPct < 0 || refPct > 100) {
    return res.status(400).json({ ok: false, error: 'Percentual de indicação inválido.' });
  }

  data.pricing = {
    baseFareUpTo1Km: Number(baseFare.toFixed(2)),
    additionalKmPrice: Number(addKm.toFixed(2)),
    referralPercent: Number(refPct.toFixed(2)),
    referralBadge: String(incoming.referralBadge || '').trim().slice(0, 40),
  };
  saveData(data);
  return res.json({ ok: true, pricing: data.pricing });
});

app.put('/api/admin/links', requireAdmin, (req, res) => {
  const data = loadData();
  const incoming = req.body || {};
  data.links = {
    googlePlayUrl: String(incoming.googlePlayUrl || '').trim(),
    iosAvailable: Boolean(incoming.iosAvailable),
    appStoreUrl: String(incoming.appStoreUrl || '').trim(),
    iosStatusText: String(incoming.iosStatusText || 'Em breve').trim().slice(0, 30),
    instagramHandle: String(incoming.instagramHandle || '').trim().slice(0, 60),
    instagramUrl: String(incoming.instagramUrl || '').trim(),
    phone0800: String(incoming.phone0800 || '').trim().slice(0, 40),
    whatsappDisplay: String(incoming.whatsappDisplay || '').trim().slice(0, 40),
    whatsappDigits: String(incoming.whatsappDigits || '').replace(/\D/g, '').slice(0, 20),
    email: String(incoming.email || '').trim().slice(0, 120),
    siteDomain: String(incoming.siteDomain || '').trim().slice(0, 100),
    mapCenterLat: Number.isFinite(Number(incoming.mapCenterLat)) ? Number(incoming.mapCenterLat) : -18.4744,
    mapCenterLng: Number.isFinite(Number(incoming.mapCenterLng)) ? Number(incoming.mapCenterLng) : -47.1994,
  };
  saveData(data);
  return res.json({ ok: true, links: data.links });
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`Servidor Fluxo Go ativo na porta ${process.env.PORT || 3000} (Admin em /admin).`);
});
