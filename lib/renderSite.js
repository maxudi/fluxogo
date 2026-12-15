function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url, fallback = '#') {
  const raw = String(url || '').trim();
  if (!raw) return fallback;
  if (raw.startsWith('/') || raw.startsWith('./') || raw.startsWith('#')) return escapeHtml(raw);
  if (/^https?:\/\//i.test(raw) || /^mailto:/i.test(raw) || /^tel:/i.test(raw)) return escapeHtml(raw);
  return fallback;
}

function formatBRL(val) {
  return Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatValidityLabel(endsAt) {
  if (!endsAt) return '';
  const m = String(endsAt).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return '';
  const [, year, month, day, hh, mm] = m;
  const timePart = hh && mm ? ` às ${hh}:${mm}` : '';
  return `Válido até ${day}/${month}/${year}${timePart}`;
}

const BANNER_THEMES = {
  'gold-neon': {
    bg: 'from-[#1a1305] via-[#0e1626] to-[#1a0b24]',
    border: 'border-amber-400/40',
    glow1: 'bg-amber-400/20',
    glow2: 'bg-neonPink/20',
    badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
    value: 'from-amber-200 via-amber-400 to-orange-500',
    coupon: 'bg-gradient-to-r from-red-700 via-red-600 to-amber-600 border-amber-300/60 text-white',
  },
  'pink-purple': {
    bg: 'from-[#220a1f] via-[#0e1626] to-[#150c2e]',
    border: 'border-neonPink/40',
    glow1: 'bg-neonPink/25',
    glow2: 'bg-neonPurple/25',
    badge: 'bg-neonPink/20 text-pink-200 border-neonPink/40',
    value: 'from-orange-300 via-neonPink to-purple-400',
    coupon: 'bg-gradient-to-r from-neonPink via-neonPurple to-indigo-600 border-pink-300/50 text-white',
  },
  'cyan-emerald': {
    bg: 'from-[#061e26] via-[#0e1626] to-[#071f1a]',
    border: 'border-neonCyan/40',
    glow1: 'bg-neonCyan/20',
    glow2: 'bg-emerald-400/20',
    badge: 'bg-neonCyan/15 text-cyan-200 border-neonCyan/40',
    value: 'from-cyan-200 via-neonCyan to-emerald-300',
    coupon: 'bg-gradient-to-r from-cyan-600 via-teal-600 to-emerald-600 border-cyan-300/50 text-white',
  },
  'orange-fire': {
    bg: 'from-[#261105] via-[#0e1626] to-[#240a16]',
    border: 'border-neonOrange/40',
    glow1: 'bg-neonOrange/25',
    glow2: 'bg-amber-500/20',
    badge: 'bg-neonOrange/20 text-orange-200 border-neonOrange/40',
    value: 'from-yellow-200 via-neonOrange to-neonPink',
    coupon: 'bg-gradient-to-r from-orange-600 via-red-600 to-pink-600 border-orange-300/50 text-white',
  },
};

function renderAutoTextBanner(promo, site, compact = false) {
  const theme = BANNER_THEMES[promo.bannerTheme] || BANNER_THEMES['gold-neon'];
  const validity = formatValidityLabel(promo.endsAt);
  const logoSrc = safeUrl(site.logoImage, '/assets/logo-fg-neon.jpeg');

  return `
    <div class="relative w-full ${compact ? 'min-h-[340px] p-6' : 'min-h-[380px] p-7 sm:p-8'} rounded-2xl bg-gradient-to-br ${theme.bg} border ${theme.border} overflow-hidden flex flex-col justify-between text-center select-none">
      <div class="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full ${theme.glow1} blur-3xl"></div>
      <div class="pointer-events-none absolute -bottom-16 -right-16 w-52 h-52 rounded-full ${theme.glow2} blur-3xl"></div>
      <div class="relative z-10 flex items-center justify-center gap-2.5">
        <img src="${logoSrc}" alt="${escapeHtml(site.brandName)}" class="w-8 h-8 rounded-lg object-cover border border-white/20" />
        <span class="font-extrabold text-base tracking-tight neon-gradient-text">${escapeHtml(site.brandName)}</span>
      </div>
      <div class="relative z-10 my-5 space-y-3">
        ${promo.badge ? `<span class="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${theme.badge}">${escapeHtml(promo.badge)}</span>` : ''}
        <h4 class="${compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'} font-extrabold text-white leading-tight">${escapeHtml(promo.title)}</h4>
        ${promo.highlightValue ? `<div class="${compact ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'} font-black tracking-tight bg-gradient-to-r ${theme.value} bg-clip-text text-transparent drop-shadow">${escapeHtml(promo.highlightValue)}</div>` : ''}
        ${promo.couponCode ? `
          <div class="pt-1">
            <span class="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold tracking-widest shadow-lg ${theme.coupon}">
              <span>CUPOM:</span>
              <span>${escapeHtml(promo.couponCode)}</span>
            </span>
          </div>` : ''}
      </div>
      <div class="relative z-10 space-y-1.5 pt-3 border-t border-white/10">
        ${promo.rules ? `<p class="text-[11px] sm:text-xs text-slate-200/90 leading-snug">${escapeHtml(promo.rules)}</p>` : ''}
        ${validity ? `<p class="text-[11px] font-semibold text-amber-300">${escapeHtml(validity)}</p>` : ''}
      </div>
    </div>
  `;
}

function renderMediaBlock(promo, site, isFeatured = false) {
  const promoIdJs = escapeHtml(promo.id);
  if (promo.mediaType === 'video' && promo.mediaUrl) {
    const videoUrl = safeUrl(promo.mediaUrl);
    return `
      <div class="${isFeatured ? 'min-h-[340px] max-h-[520px]' : 'aspect-[4/5]'} bg-bgBase relative overflow-hidden flex items-center justify-center rounded-2xl border border-white/10">
        <video src="${videoUrl}" controls playsinline preload="metadata" class="w-full h-full object-contain bg-black"></video>
      </div>
    `;
  }
  if (promo.mediaType === 'image' && promo.mediaUrl) {
    const imgUrl = safeUrl(promo.mediaUrl);
    if (isFeatured) {
      return `
        <div class="relative rounded-2xl overflow-hidden bg-bgBase/90 border border-white/10 flex items-center justify-center p-2 sm:p-3 cursor-pointer group" onclick="openPromoModal('${promoIdJs}')">
          <img src="${imgUrl}" alt="${escapeHtml(promo.title)}" class="max-h-[460px] w-auto max-w-full rounded-xl object-contain transition duration-300 group-hover:scale-[1.02]" />
          <span class="absolute bottom-4 right-4 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur text-[11px] font-semibold text-white border border-white/15">Clique para ampliar</span>
        </div>
      `;
    }
    return `
      <div class="aspect-[4/5] bg-bgBase/90 relative overflow-hidden flex items-center justify-center cursor-pointer group" onclick="openPromoModal('${promoIdJs}')">
        <img src="${imgUrl}" alt="${escapeHtml(promo.title)}" class="w-full h-full object-contain transition duration-300 group-hover:scale-[1.02]" />
      </div>
    `;
  }
  return `
    <div class="cursor-pointer" onclick="openPromoModal('${promoIdJs}')">
      ${renderAutoTextBanner(promo, site, !isFeatured)}
    </div>
  `;
}

function renderFeaturedPromotionCard(promo, site, links) {
  const validity = formatValidityLabel(promo.endsAt);
  const ctaUrl = safeUrl(promo.ctaUrl || links.googlePlayUrl);
  const ctaText = promo.ctaText || 'Aproveitar no app';

  return `
    <div class="mb-8 rounded-3xl bg-gradient-to-br from-bgCard via-bgCardAlt to-bgBase neon-border overflow-hidden p-5 sm:p-7 grid lg:grid-cols-12 gap-6 sm:gap-8 items-center relative">
      <div class="lg:col-span-5">
        ${renderMediaBlock(promo, site, true)}
      </div>
      <div class="lg:col-span-7 space-y-5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-neonGold/15 text-neonGold border border-neonGold/35">
            <span class="w-2 h-2 rounded-full bg-neonGold animate-pulse"></span>
            Destaque Ativo
          </span>
          ${promo.badge ? `<span class="px-3 py-1 rounded-full text-xs font-semibold bg-white/5 text-slate-200 border border-white/10">${escapeHtml(promo.badge)}</span>` : ''}
          ${validity ? `<span class="px-3 py-1 rounded-full text-xs font-semibold bg-neonPink/15 text-pink-200 border border-neonPink/30">${escapeHtml(validity)}</span>` : ''}
        </div>

        <div class="space-y-2.5">
          <h3 class="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">${escapeHtml(promo.title)}</h3>
          ${promo.description ? `<p class="text-sm sm:text-base text-slate-300 leading-relaxed">${escapeHtml(promo.description)}</p>` : ''}
        </div>

        ${promo.couponCode ? `
          <div class="rounded-2xl bg-bgBase/85 border border-neonGold/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Código do cupom</div>
              <div class="text-xl sm:text-2xl font-black tracking-widest text-neonGold mt-0.5">${escapeHtml(promo.couponCode)}</div>
            </div>
            <button type="button" onclick="copyCoupon('${escapeHtml(promo.couponCode)}', this)" class="px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition shadow-lg shadow-neonPink/20">
              Copiar cupom
            </button>
          </div>` : ''}

        ${promo.rules ? `<p class="text-xs text-slate-400 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed">${escapeHtml(promo.rules)}</p>` : ''}

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <a href="${ctaUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition shadow-lg shadow-neonPink/20">
            <span>${escapeHtml(ctaText)}</span><span>→</span>
          </a>
          <button type="button" onclick="openPromoModal('${escapeHtml(promo.id)}')" class="inline-flex items-center justify-center px-4 py-3 rounded-xl font-semibold text-xs sm:text-sm text-slate-200 bg-white/5 hover:bg-white/10 border border-white/15 transition">
            Ver em tela cheia
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderStandardPromotionCard(promo, site, links) {
  const validity = formatValidityLabel(promo.endsAt);
  const ctaUrl = safeUrl(promo.ctaUrl || links.googlePlayUrl);

  return `
    <div class="rounded-2xl bg-bgCard neon-border overflow-hidden flex flex-col">
      <div class="${promo.mediaType === 'text' ? 'p-4 pb-0' : ''}">
        ${renderMediaBlock(promo, site, false)}
      </div>
      <div class="p-6 space-y-3 flex-1 flex flex-col justify-between">
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center gap-2">
            ${promo.badge ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-neonGold/15 text-neonGold border border-neonGold/25">${escapeHtml(promo.badge)}</span>` : ''}
            ${validity ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-white/5 text-slate-300 border border-white/10">${escapeHtml(validity)}</span>` : ''}
          </div>
          <h3 class="text-xl font-bold text-white">${escapeHtml(promo.title)}</h3>
          ${promo.description ? `<p class="text-sm text-slate-300 leading-relaxed">${escapeHtml(promo.description)}</p>` : ''}
          ${promo.couponCode ? `
            <div class="pt-1 flex items-center justify-between gap-2 rounded-xl bg-bgBase/80 border border-neonGold/30 px-3 py-2">
              <span class="text-xs font-extrabold tracking-widest text-neonGold">CUPOM: ${escapeHtml(promo.couponCode)}</span>
              <button type="button" onclick="copyCoupon('${escapeHtml(promo.couponCode)}', this)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-neonGold/20 text-neonGold hover:bg-neonGold/30 transition">Copiar</button>
            </div>` : ''}
        </div>
        <div class="pt-3 flex items-center justify-between gap-3 border-t border-white/10">
          <button type="button" onclick="openPromoModal('${escapeHtml(promo.id)}')" class="text-xs font-semibold text-neonCyan hover:underline">Ver detalhes →</button>
          ${promo.ctaText ? `<a href="${ctaUrl}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-white hover:text-neonPink transition">${escapeHtml(promo.ctaText)}</a>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderSiteHtml(publicData) {
  const { site, pricing, links, promotions } = publicData;

  const topBarPromo = promotions.find((p) => p.display?.topBar);
  const floatingPromos = promotions.filter((p) => p.display?.floating);
  const campaignPromos = promotions.filter((p) => p.display?.campaigns !== false);

  const featuredPromo =
    campaignPromos.find((p) => p.display?.topBar || p.display?.floating || p.display?.popup || p.couponCode) ||
    (campaignPromos.length % 2 === 1 && campaignPromos.length >= 3 ? campaignPromos[0] : null);
  const gridPromos = featuredPromo ? campaignPromos.filter((p) => p.id !== featuredPromo.id) : campaignPromos;

  const baseFareFormatted = formatBRL(pricing.baseFareUpTo1Km);
  const addKmFormatted = formatBRL(pricing.additionalKmPrice);
  const refPercent = Number(pricing.referralPercent) || 5;
  const logoSrc = safeUrl(site.logoImage, '/assets/logo-fg-neon.jpeg');
  const mascotSrc = safeUrl(site.mascotImage, '/assets/mascote-robo.jpeg');
  const googlePlayUrl = safeUrl(links.googlePlayUrl);
  const instagramUrl = safeUrl(links.instagramUrl);
  const waHref = `https://wa.me/${escapeHtml(String(links.whatsappDigits || '').replace(/\D/g, ''))}?text=${encodeURIComponent('Olá, gostaria de falar com a equipe do ' + site.brandName + '!')}`;

  const iosHeroButton = links.iosAvailable && links.appStoreUrl
    ? `<a href="${safeUrl(links.appStoreUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center px-5 py-3.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-white/10 hover:bg-white/15 border border-neonCyan/40 transition">Disponível na App Store (iOS)</a>`
    : `<span class="inline-flex items-center px-4 py-3.5 rounded-xl font-semibold text-xs sm:text-sm text-slate-300 bg-white/5 border border-white/10">iOS (App Store): <strong class="ml-1.5 text-neonCyan">${escapeHtml(links.iosStatusText || 'Em breve')}</strong></span>`;

  const iosDownloadButton = links.iosAvailable && links.appStoreUrl
    ? `<a href="${safeUrl(links.appStoreUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-xl font-bold text-sm text-white bg-white/10 hover:bg-white/15 border border-neonCyan/40 transition"><span>App Store (iOS)</span><span>→</span></a>`
    : `<div class="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-semibold text-sm text-slate-300 bg-white/5 border border-white/10 cursor-default"><span>App Store (iOS)</span><span class="px-2 py-0.5 text-xs rounded-md bg-neonCyan/15 text-neonCyan font-bold">${escapeHtml(links.iosStatusText || 'Em breve')}</span></div>`;

  const metricColors = ['text-neonGold', 'text-neonCyan', 'text-neonPink'];
  const advColors = [
    'bg-neonOrange/15 text-neonOrange',
    'bg-neonPink/15 text-neonPink',
    'bg-neonCyan/15 text-neonCyan',
  ];

  const topBarHtml = topBarPromo
    ? `
    <div id="promoTopBar" class="relative z-50 bg-gradient-to-r from-[#1f102e] via-[#2b0f26] to-[#1f1608] border-b border-neonGold/30">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs sm:text-sm">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neonGold/20 text-neonGold font-extrabold text-[11px] uppercase tracking-wider shrink-0">
            <span class="w-1.5 h-1.5 rounded-full bg-neonGold animate-ping"></span>
            ${escapeHtml(topBarPromo.badge || 'Promoção')}
          </span>
          <span class="font-bold text-white truncate">${escapeHtml(topBarPromo.title)}</span>
          ${topBarPromo.couponCode ? `
            <button type="button" onclick="copyCoupon('${escapeHtml(topBarPromo.couponCode)}', this)" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 border border-neonGold/40 text-neonGold font-extrabold tracking-wider text-[11px] transition">
              Cupom: ${escapeHtml(topBarPromo.couponCode)}
            </button>` : ''}
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <button type="button" onclick="if(window.openPromoModal){openPromoModal('${escapeHtml(topBarPromo.id)}');}else{var c=document.getElementById('campanhas');if(c)c.scrollIntoView({behavior:'smooth'});}" class="px-3 py-1 rounded-lg font-bold text-xs text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition shadow">
            Ver promoção →
          </button>
          <button type="button" onclick="if(window.dismissTopBar){dismissTopBar();}else{var b=document.getElementById('promoTopBar');if(b)b.style.display='none';}" aria-label="Fechar aviso" class="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition">✕</button>
        </div>
      </div>
    </div>`
    : '';

  const mainFloating = floatingPromos[0];
  const floatingHtml = mainFloating
    ? `
    <div id="floatingPromoWidget" class="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 max-w-[300px] sm:max-w-[330px] animate-float-soft">
      <div class="relative rounded-2xl bg-bgCard/95 backdrop-blur-xl border border-neonGold/50 shadow-[0_14px_40px_-8px_rgba(255,46,147,0.45)] p-3 pr-9 flex items-center gap-3 cursor-pointer hover:scale-[1.02] transition" onclick="if(window.openPromoModal){openPromoModal('${escapeHtml(mainFloating.id)}');}else{var c=document.getElementById('campanhas');if(c)c.scrollIntoView({behavior:'smooth'});}">
        <button type="button" onclick="event.stopPropagation(); if(window.dismissFloatingPromo){dismissFloatingPromo();}else{var f=document.getElementById('floatingPromoWidget');if(f)f.style.display='none';}" aria-label="Fechar destaque flutuante" class="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white text-xs flex items-center justify-center transition">✕</button>
        <div class="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-neonGold/40 bg-gradient-to-br from-neonOrange/30 via-neonPink/30 to-neonPurple/30 flex items-center justify-center">
          ${mainFloating.mediaType === 'image' && mainFloating.mediaUrl
            ? `<img src="${safeUrl(mainFloating.mediaUrl)}" alt="" class="w-full h-full object-cover" />`
            : `<span class="text-xl">${mainFloating.mediaType === 'video' ? '🎬' : '🎁'}</span>`}
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-neonGold truncate">${escapeHtml(mainFloating.badge || 'Promoção Ativa')}</span>
          </div>
          <div class="text-xs sm:text-sm font-extrabold text-white truncate mt-0.5">${escapeHtml(mainFloating.title)}</div>
          <div class="text-[11px] text-neonCyan font-semibold mt-0.5">
            ${mainFloating.couponCode ? `Cupom: ${escapeHtml(mainFloating.couponCode)} • ` : ''}Clique para ver →
          </div>
        </div>
      </div>
    </div>`
    : '';

  return `
  <style>
    @keyframes floatSoft {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-6px); }
    }
    .animate-float-soft { animation: floatSoft 3.8s ease-in-out infinite; }
  </style>

  ${topBarHtml}

  <header class="sticky top-0 z-40 glass-panel border-b border-white/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <a href="#topo" class="flex items-center gap-3 group">
        <span class="w-10 h-10 rounded-xl overflow-hidden border border-white/15 bg-bgCard flex items-center justify-center shrink-0">
          <img src="${logoSrc}" alt="Logo ${escapeHtml(site.brandName)}" class="w-full h-full object-cover" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
          <span class="hidden w-full h-full items-center justify-center font-extrabold text-sm neon-gradient-text">FG</span>
        </span>
        <div>
          <span class="font-extrabold tracking-tight text-lg block leading-none">${escapeHtml(site.brandName)}</span>
          <span class="text-[11px] text-slate-400">${escapeHtml(site.cityShort)}</span>
        </div>
      </a>
      <nav class="hidden md:flex items-center gap-6 text-sm text-slate-300">
        <a href="#vantagens" class="hover:text-white transition">Por que ${escapeHtml(site.brandName)}</a>
        <a href="#simuladores" class="hover:text-white transition">Simuladores</a>
        <a href="#campanhas" class="hover:text-white transition inline-flex items-center gap-1.5">
          <span>Campanhas</span>
          ${promotions.length > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-neonPink/25 text-neonPink border border-neonPink/40">${promotions.length}</span>` : ''}
        </a>
        <a href="#baixar" class="hover:text-white transition">Baixar App</a>
        <a href="#contato" class="hover:text-white transition">Contato</a>
      </nav>
      <div class="flex items-center gap-2.5">
        <a href="${instagramUrl}" target="_blank" rel="noopener noreferrer" class="hidden sm:inline-flex items-center px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 transition">${escapeHtml(links.instagramHandle)}</a>
        <a href="${googlePlayUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition shadow-lg shadow-neonPink/20">Baixar Android</a>
      </div>
    </div>
  </header>

  <section id="topo" class="relative overflow-hidden pt-10 pb-16 sm:pt-14 sm:pb-24">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
      <div class="lg:col-span-7 space-y-6">
        <div class="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-slate-200">
          <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span>Nascido em <strong>${escapeHtml(site.cityBadge)}</strong></span>
          <span class="text-slate-500">•</span>
          <span>${escapeHtml(site.populationBadge)}</span>
        </div>
        <p class="text-sm sm:text-base font-bold uppercase tracking-wider text-neonCyan">${escapeHtml(site.slogan)}</p>
        <h1 class="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
          ${escapeHtml(site.heroTitlePrefix)}
          <span class="neon-gradient-text">${escapeHtml(site.heroTitleHighlight)}</span>
        </h1>
        <p class="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
          ${escapeHtml(site.heroDescription)}
        </p>
        <div class="flex flex-wrap items-center gap-3.5 pt-1">
          <a href="${googlePlayUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center px-6 py-3.5 rounded-xl font-bold text-sm sm:text-base text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:brightness-110 transition shadow-xl shadow-neonPink/25">Disponível no Google Play</a>
          ${iosHeroButton}
          <a href="#contato" class="inline-flex items-center justify-center px-5 py-3.5 rounded-xl font-semibold text-sm text-slate-200 hover:bg-white/5 border border-white/15 transition">Levar para minha cidade</a>
        </div>
        <div class="grid grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-white/10 max-w-xl">
          ${(site.heroMetrics || []).slice(0, 3).map((m, i) => `
            <div class="bg-bgCard/80 rounded-xl p-3 border border-white/10">
              <div class="text-lg sm:text-2xl font-extrabold ${metricColors[i % metricColors.length]}">${escapeHtml(m.value)}</div>
              <div class="text-[11px] sm:text-xs text-slate-400">${escapeHtml(m.label)}</div>
            </div>`).join('')}
        </div>
      </div>
      <div class="lg:col-span-5">
        <div class="relative rounded-3xl bg-bgCard neon-border p-5 sm:p-6 overflow-hidden">
          <div class="flex items-center justify-between mb-4">
            <span class="text-xs font-semibold uppercase tracking-wider text-neonCyan">${escapeHtml(site.mascotTitle)}</span>
            <span class="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">${escapeHtml(site.cityBadge)}</span>
          </div>
          <div class="rounded-2xl overflow-hidden bg-bgBase/80 border border-white/10 aspect-[4/5] flex items-center justify-center relative">
            <img src="${mascotSrc}" alt="${escapeHtml(site.mascotTitle)}" class="w-full h-full object-cover cursor-pointer" onclick="openImageModal('${mascotSrc}', '${escapeHtml(site.mascotTitle)} — ${escapeHtml(site.slogan)}')" />
          </div>
          <div class="mt-4 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <div>
              <p class="text-sm font-bold text-white">${escapeHtml(site.mascotQuote)}</p>
              <p class="text-xs text-slate-400">${escapeHtml(site.mascotSubtitle)}</p>
            </div>
            <button type="button" onclick="openImageModal('${mascotSrc}', '${escapeHtml(site.mascotTitle)} — ${escapeHtml(site.slogan)}')" class="px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 transition shrink-0">Ampliar</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section id="vantagens" class="py-16 border-t border-white/10 bg-bgCard/40">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-wider text-neonOrange">${escapeHtml(site.advantagesTag)}</span>
        <h2 class="text-2xl sm:text-4xl font-extrabold mt-2">${escapeHtml(site.advantagesTitle)}</h2>
        <p class="text-slate-300 mt-3">${escapeHtml(site.advantagesSubtitle)}</p>
      </div>
      <div class="grid md:grid-cols-3 gap-6">
        ${(site.advantagesCards || []).map((card, i) => `
          <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-3">
            <div class="w-10 h-10 rounded-xl ${advColors[i % advColors.length]} flex items-center justify-center font-extrabold">${escapeHtml(card.num || String(i + 1).padStart(2, '0'))}</div>
            <h3 class="text-lg font-bold">${escapeHtml(card.title)}</h3>
            <p class="text-sm text-slate-300 leading-relaxed">${escapeHtml(card.text)}</p>
          </div>`).join('')}
      </div>
    </div>
  </section>

  <section id="simuladores" class="py-16 border-t border-white/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-wider text-neonCyan">Ferramentas interativas</span>
        <h2 class="text-2xl sm:text-4xl font-extrabold mt-2">Simule corridas e ganhos por indicação</h2>
        <p class="text-slate-300 mt-2">Estimativas ilustrativas para você testar cenários de deslocamento a partir de ${escapeHtml(baseFareFormatted)} e bônus de ${escapeHtml(refPercent)}% acumulativo.</p>
      </div>
      <div class="grid lg:grid-cols-2 gap-8">
        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xl font-bold">Simulador de corrida urbana</h3>
            <span class="text-xs px-2.5 py-1 rounded-full bg-neonOrange/15 text-neonOrange font-semibold shrink-0">A partir de ${escapeHtml(baseFareFormatted)}</span>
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
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Estimativa por corrida</div><div id="rideEstimate" class="text-2xl font-extrabold text-neonGold mt-1">${escapeHtml(baseFareFormatted)}</div></div>
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Estimativa mensal</div><div id="monthEstimate" class="text-2xl font-extrabold text-neonCyan mt-1">${escapeHtml(formatBRL(pricing.baseFareUpTo1Km * 20))}</div></div>
          </div>
          <div class="pt-1">
            <button type="button" onclick="openMapSimulator()" class="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonCyan/20 to-neonPurple/20 hover:from-neonCyan/30 hover:to-neonPurple/30 border border-neonCyan/40 transition">
              <span>📍 Simular rota pelo mapa</span>
            </button>
          </div>
          <p class="text-xs text-slate-400">*Valores meramente ilustrativos para simulação. Tarifas finais podem variar conforme rota, distância, demanda e regras vigentes no app.</p>
        </div>

        <div class="rounded-2xl bg-bgCard neon-border p-6 space-y-5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xl font-bold">Indique e Ganhe — ${escapeHtml(refPercent)}% acumulativo</h3>
            ${pricing.referralBadge ? `<span class="text-xs px-2.5 py-1 rounded-full bg-neonGold/15 text-neonGold font-semibold shrink-0">${escapeHtml(pricing.referralBadge)}</span>` : ''}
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
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Bônus estimado (${escapeHtml(refPercent)}% / mês)</div><div id="bonusMonthEstimate" class="text-2xl font-extrabold text-neonPink mt-1">${escapeHtml(formatBRL(1200 * (refPercent / 100)))}</div></div>
            <div class="rounded-xl bg-bgBase/80 border border-white/10 p-4"><div class="text-xs text-slate-400">Volume movimentado pelos indicados</div><div id="totalIndicadosVolume" class="text-2xl font-extrabold text-white mt-1">R$ 1.200,00</div></div>
          </div>
          <p class="text-xs text-slate-400">*Simulação ilustrativa baseada em ${escapeHtml(refPercent)}% sobre o valor das corridas dos indicados, conforme regulamento e prazo promocional divulgados no app.</p>
        </div>
      </div>
    </div>
  </section>

  ${campaignPromos.length > 0 ? `
  <section id="campanhas" class="py-16 border-t border-white/10 bg-bgCard/40">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-wider text-neonGold">${escapeHtml(site.campaignsTag)}</span>
        <h2 class="text-2xl sm:text-4xl font-extrabold mt-2">${escapeHtml(site.campaignsTitle)}</h2>
        <p class="text-slate-300 mt-2">${escapeHtml(site.campaignsSubtitle)}</p>
      </div>
      ${featuredPromo ? renderFeaturedPromotionCard(featuredPromo, site, links) : ''}
      ${gridPromos.length > 0 ? `
        <div class="grid ${gridPromos.length === 1 ? 'md:grid-cols-1 max-w-xl' : gridPromos.length >= 3 ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'} gap-8">
          ${gridPromos.map((p) => renderStandardPromotionCard(p, site, links)).join('')}
        </div>` : ''}
    </div>
  </section>` : ''}

  <section id="baixar" class="py-16 border-t border-white/10">
    <div class="max-w-6xl mx-auto px-4 sm:px-6">
      <div class="rounded-3xl bg-gradient-to-br from-bgCard via-bgCardAlt to-bgBase neon-border p-7 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-7 space-y-4">
          <span class="text-xs font-bold uppercase tracking-wider text-neonCyan">${escapeHtml(site.slogan)}</span>
          <h2 class="text-2xl sm:text-4xl font-extrabold">${escapeHtml(site.downloadTitle)}</h2>
          <p class="text-slate-300 text-sm sm:text-base leading-relaxed">${escapeHtml(site.downloadSubtitle)}</p>
          <div class="flex flex-wrap gap-3.5 pt-2">
            <a href="${googlePlayUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition"><span>Google Play (Android)</span><span>→</span></a>
            ${iosDownloadButton}
          </div>
        </div>
        <div class="lg:col-span-5 bg-bgBase/80 rounded-2xl border border-white/10 p-6 space-y-4">
          <div class="text-sm font-bold text-white">Canais oficiais de atendimento</div>
          <div class="space-y-2.5 text-sm text-slate-300">
            <p><strong class="text-white">0800:</strong> ${escapeHtml(links.phone0800)}</p>
            <p><strong class="text-white">WhatsApp / Dúvidas:</strong> ${escapeHtml(links.whatsappDisplay)}</p>
            <p><strong class="text-white">Instagram:</strong> <a href="${instagramUrl}" target="_blank" rel="noopener noreferrer" class="text-neonCyan hover:underline">${escapeHtml(links.instagramHandle)}</a></p>
            <p><strong class="text-white">E-mail:</strong> ${escapeHtml(links.email)}</p>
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
          <h2 class="text-2xl sm:text-3xl font-extrabold mt-2">${escapeHtml(site.contactTitle)}</h2>
          <p class="text-slate-300 text-sm sm:text-base mt-2">${escapeHtml(site.contactSubtitle)}</p>
        </div>
        <form id="contactForm" class="space-y-4">
          <div class="grid sm:grid-cols-2 gap-4">
            <div><label for="name" class="block text-xs font-semibold text-slate-300 mb-1.5">Seu nome *</label><input id="name" name="name" type="text" required placeholder="Ex.: João Silva" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan" /></div>
            <div><label for="phone" class="block text-xs font-semibold text-slate-300 mb-1.5">Telefone / WhatsApp *</label><input id="phone" name="phone" type="tel" required placeholder="(34) 99999-9999" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan" /></div>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            <div><label for="city" class="block text-xs font-semibold text-slate-300 mb-1.5">Cidade / UF *</label><input id="city" name="city" type="text" required placeholder="Ex.: ${escapeHtml(site.cityBadge)}" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan" /></div>
            <div>
              <label for="topic" class="block text-xs font-semibold text-slate-300 mb-1.5">Assunto</label>
              <select id="topic" name="topic" class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-neonCyan">
                <option value="Quero levar o ${escapeHtml(site.brandName)} para minha cidade">Quero levar o ${escapeHtml(site.brandName)} para minha cidade</option>
                <option value="Quero ser motorista parceiro">Quero ser motorista parceiro</option>
                <option value="Dúvidas sobre corridas ou promoções">Dúvidas sobre corridas ou promoções</option>
                <option value="Parceria comercial / suporte">Parceria comercial / suporte</option>
              </select>
            </div>
          </div>
          <div><label for="message" class="block text-xs font-semibold text-slate-300 mb-1.5">Mensagem *</label><textarea id="message" name="message" rows="4" required placeholder="Conte como podemos ajudar ou informe os detalhes da sua cidade..." class="w-full rounded-xl bg-bgBase border border-white/15 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-neonCyan"></textarea></div>
          <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
            <button id="submitBtn" type="submit" class="inline-flex items-center justify-center px-6 py-3.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition">Enviar mensagem</button>
            <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="text-sm font-semibold text-emerald-400 hover:underline">Chamar direto no WhatsApp ${escapeHtml(links.whatsappDisplay)} →</a>
          </div>
          <div id="formFeedback" class="hidden rounded-xl p-4 text-sm border"></div>
        </form>
      </div>
    </div>
  </section>

  <footer class="border-t border-white/10 py-10 bg-bgBase">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
      <div class="space-y-1">
        <div class="font-extrabold text-lg">${escapeHtml(site.brandName)} <span class="text-xs font-normal text-slate-400">${escapeHtml(links.siteDomain)}</span></div>
        <p class="text-xs text-neonCyan font-semibold">${escapeHtml(site.slogan)}</p>
        <p class="text-xs text-slate-400">${escapeHtml(site.cityBadge)} • ${escapeHtml(links.phone0800)} • ${escapeHtml(links.whatsappDisplay)}</p>
      </div>
      <div class="flex flex-wrap items-center gap-4 text-xs text-slate-300">
        <a href="${googlePlayUrl}" target="_blank" rel="noopener noreferrer" class="hover:text-white transition">Google Play</a>
        <span class="text-slate-600">•</span>
        ${links.iosAvailable && links.appStoreUrl
          ? `<a href="${safeUrl(links.appStoreUrl)}" target="_blank" rel="noopener noreferrer" class="hover:text-white transition">App Store (iOS)</a>`
          : `<span class="text-slate-400">iOS (${escapeHtml(links.iosStatusText || 'Em breve')})</span>`}
        <span class="text-slate-600">•</span>
        <a href="${instagramUrl}" target="_blank" rel="noopener noreferrer" class="hover:text-white transition">Instagram</a>
        <span class="text-slate-600">•</span>
        <a href="mailto:${escapeHtml(links.email)}" class="hover:text-white transition">${escapeHtml(links.email)}</a>
      </div>
    </div>
  </footer>

  ${floatingHtml}

  <div id="imageModal" class="fixed inset-0 z-[60] hidden items-center justify-center bg-black/80 backdrop-blur-sm p-4" onclick="if (event.target === this) closeImageModal();">
    <div class="max-w-2xl w-full rounded-2xl bg-bgCard border border-white/15 overflow-hidden p-4 sm:p-6 space-y-4">
      <div class="flex items-center justify-between gap-4"><p id="modalCaption" class="text-sm font-bold text-white"></p><button type="button" onclick="closeImageModal()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition">Fechar</button></div>
      <div class="rounded-xl overflow-hidden bg-bgBase flex items-center justify-center max-h-[75vh]"><img id="modalImg" src="" alt="" class="max-h-[72vh] w-auto object-contain" /></div>
    </div>
  </div>

  <div id="promoModal" class="fixed inset-0 z-[60] hidden items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto" onclick="if (event.target === this) closePromoModal();">
    <div class="max-w-3xl w-full rounded-3xl bg-bgCard border border-white/15 overflow-hidden p-4 sm:p-6 space-y-4 my-auto max-h-[94vh] overflow-y-auto">
      <div class="flex items-center justify-between gap-3">
        <div id="promoModalHeader" class="flex flex-wrap items-center gap-2"></div>
        <button type="button" onclick="closePromoModal()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition shrink-0">Fechar ✕</button>
      </div>
      <div id="promoModalBody" class="space-y-4"></div>
    </div>
  </div>

  <div id="mapModal" class="fixed inset-0 z-[60] hidden items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5" onclick="if (event.target === this) closeMapSimulator();">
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
        <div class="rounded-xl bg-bgBase/90 border border-white/10 p-3"><div class="text-[11px] text-slate-400">Estimativa da corrida</div><div id="mapPriceDisplay" class="text-lg sm:text-xl font-extrabold text-neonGold mt-0.5">${escapeHtml(baseFareFormatted)}</div></div>
        <div class="col-span-2 sm:col-span-1 flex items-center"><button type="button" onclick="applyMapToSimulator()" class="w-full h-full py-2.5 px-3 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-neonOrange via-neonPink to-neonPurple hover:opacity-95 transition">Aplicar no simulador mensal</button></div>
      </div>
      <p class="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2"><strong>Aviso:</strong> Este cálculo é apenas uma <strong>estimativa ilustrativa</strong> (até 1 km por ${escapeHtml(baseFareFormatted)} + ${escapeHtml(addKmFormatted)} por km adicional). O valor real da corrida é calculado e confirmado diretamente dentro do aplicativo ${escapeHtml(site.brandName)} no momento da solicitação.</p>
    </div>
  </div>
  `;
}

module.exports = {
  renderSiteHtml,
  renderAutoTextBanner,
  escapeHtml,
  safeUrl,
  formatBRL,
  formatValidityLabel,
  BANNER_THEMES,
};
