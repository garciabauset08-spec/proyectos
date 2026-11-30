/* ==========================================================================
   Regatta · interacción principal
   - Datos de barcos, extras y eventos
   - Calculadora de evento (elemento estrella)
   - Formulario sin backend (confirmación en pantalla)
   - Animaciones: Lenis + GSAP ScrollTrigger (respeta prefers-reduced-motion)
   - Carga diferida de la escena 3D (solo escritorio y equipos capaces)
   ========================================================================== */
(() => {
  'use strict';

  /* ───────── Configuración editable ───────── */
  const CONFIG = {
    // Número de WhatsApp con prefijo de país y sin espacios, p. ej. '34600111222'.
    // Mientras esté vacío, los botones abren WhatsApp para elegir contacto con el mensaje ya escrito.
    whatsapp: '',
    serviceFee: 0.05,      // tarifa de servicio al cliente
    longDayDiscount: 0.1,  // descuento en el barco a partir de 6 h
    ownerCommission: 0.15, // comisión máxima usada en el estimador de propietarios
  };

  /* ───────── Datos ───────── */
  const BOATS = [
    { id: 'lancha', type: 'Lancha', name: 'Lancha con toldo', len: '7 m', cap: 8, minH: 2, hour: 195,
      desc: 'Ágil y divertida, para grupos pequeños y calas cercanas.', alt: 'Lancha blanca con franja coral y toldo navegando al atardecer' },
    { id: 'llaut', type: 'Llaüt', name: 'Llaüt mediterráneo', len: '9 m', cap: 10, minH: 3, hour: 185,
      desc: 'Barca tradicional de madera, con toldo y mucho encanto.', alt: 'Llaüt tradicional blanco con franja turquesa y toldo de lona' },
    { id: 'velero', type: 'Velero', name: 'Velero de crucero', len: '12 m', cap: 11, minH: 3, hour: 230,
      desc: 'Navegar a vela al atardecer: la experiencia más clásica.', alt: 'Velero de casco azul marino con las velas izadas al atardecer' },
    { id: 'catamaran', type: 'Catamarán', name: 'Catamarán', len: '12 m', cap: 12, minH: 3, hour: 350,
      desc: 'Estable y espacioso, con red de proa y solárium. El favorito para fiestas.', alt: 'Catamarán blanco con red de proa navegando al atardecer' },
    { id: 'yate', type: 'Yate', name: 'Yate a motor', len: '16 m', cap: 12, minH: 4, hour: 475,
      desc: 'Flybridge, solárium y salón interior para un evento de lujo.', alt: 'Yate a motor blanco con flybridge al atardecer' },
    { id: 'maxicat', type: 'Catamarán de eventos', name: 'Catamarán de eventos', len: '18 m', cap: 50, minH: 3, hour: 960,
      desc: 'Para grupos grandes y empresas, con barra y zona de baile.', alt: 'Catamarán grande para eventos navegando al atardecer' },
  ];

  const EXTRAS = [
    { id: 'catering', name: 'Catering mediterráneo', desc: 'Tapas, embutidos, fruta y postre, servidos a bordo.', unit: 'pp', price: 28, icon: 'i-food', label: '28 € por persona' },
    { id: 'barra', name: 'Barra libre', desc: 'Cerveza, vino, cava, refrescos y hielo durante toda la salida.', unit: 'pph', price: 6, icon: 'i-cocktail', label: '6 € por persona y hora' },
    { id: 'dj', name: 'DJ con equipo de sonido', desc: 'Tu música, con un equipo pensado para sonar bien en el mar.', unit: 'h', price: 110, min: 2, icon: 'i-music', label: '110 € por hora' },
    { id: 'deco', name: 'Decoración temática', desc: 'Globos, guirnaldas, flores o luces según la celebración.', unit: 'flat', price: 150, pp: 3, icon: 'i-balloon', label: '150 € + 3 € por persona' },
    { id: 'foto', name: 'Fotógrafo', desc: 'Fotos del evento editadas y entregadas en 72 horas.', unit: 'h', price: 95, min: 2, icon: 'i-camera', label: '95 € por hora' },
    { id: 'seguro', name: 'Seguro por mal tiempo', desc: 'Si no se puede salir y no os va bien otra fecha, recuperas tu dinero.', unit: 'pct', price: 0.06, icon: 'i-umbrella', label: '6% del barco', configOnly: true },
  ];

  const EVENTS = [
    { id: 'cumple', label: 'Cumpleaños', short: 'cumpleaños', icon: 'i-cake', extras: ['barra', 'deco'], people: 12 },
    { id: 'despedida', label: 'Despedida', short: 'despedida', icon: 'i-party', extras: ['barra', 'dj'], people: 12 },
    { id: 'pedida', label: 'Pedida de mano', short: 'pedida de mano', icon: 'i-ring', extras: ['deco', 'foto'], people: 2 },
    { id: 'aniversario', label: 'Aniversario', short: 'aniversario', icon: 'i-heart', extras: ['catering', 'foto'], people: 6 },
    { id: 'empresa', label: 'Empresa', short: 'evento de empresa', icon: 'i-briefcase', extras: ['catering', 'barra', 'foto'], people: 30 },
    { id: 'fiesta', label: 'Fiesta privada', short: 'fiesta privada', icon: 'i-glass', extras: ['barra', 'dj'], people: 10 },
  ];

  const HOURS = [2, 3, 4, 6, 8];

  /* ───────── Utilidades ───────── */
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const eur = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
  const icon = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const boatById = (id) => BOATS.find((b) => b.id === id);
  const fromPrice = (b) => b.hour * b.minH;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const motionOK = !reduceMotion && hasGsap;
  const img = (id, w) => `assets/img/boats/${id}-${w}`;

  const waLink = (text) => {
    const base = CONFIG.whatsapp ? `https://wa.me/${CONFIG.whatsapp}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(text)}`;
  };

  /* ───────── Render: tarjetas de barcos ───────── */
  const boatGrid = $('[data-boat-grid]');
  if (boatGrid) {
    boatGrid.innerHTML = BOATS.map((b) => `
      <li class="boat-card" data-reveal>
        <div class="boat-card__media">
          <picture>
            <source type="image/avif" srcset="${img(b.id, 800)}.avif 800w, ${img(b.id, 1200)}.avif 1200w" sizes="(min-width: 1100px) 380px, (min-width: 700px) 46vw, 92vw">
            <source type="image/webp" srcset="${img(b.id, 800)}.webp 800w, ${img(b.id, 1200)}.webp 1200w" sizes="(min-width: 1100px) 380px, (min-width: 700px) 46vw, 92vw">
            <img src="${img(b.id, 800)}.webp" alt="${b.alt}" width="800" height="600" loading="lazy" decoding="async">
          </picture>
          <span class="boat-card__badge">${icon('i-check')} Verificado</span>
        </div>
        <div class="boat-card__body">
          <p class="boat-card__type">${b.type} · ${b.len}</p>
          <h3 class="boat-card__name">${b.name}</h3>
          <p class="boat-card__desc">${b.desc}</p>
          <ul class="boat-card__specs">
            <li>${icon('i-users')} Hasta ${b.cap} personas</li>
            <li>${icon('i-clock')} Desde ${b.minH} h</li>
            <li>${icon('i-captain')} Con patrón</li>
          </ul>
          <div class="boat-card__foot">
            <p class="boat-card__price"><small>Desde, por grupo</small><strong>${eur(fromPrice(b))}</strong><small>${b.minH} h · precio orientativo</small></p>
            <button type="button" class="boat-card__cta" data-boat-calc="${b.id}" aria-label="Calcular un evento con ${b.name}">Calcular ${icon('i-arrow')}</button>
          </div>
        </div>
      </li>`).join('');
  }

  /* ───────── Render: extras ───────── */
  const extrasGrid = $('[data-extras-grid]');
  if (extrasGrid) {
    extrasGrid.innerHTML = EXTRAS.filter((e) => !e.configOnly).map((e) => `
      <li class="extra" data-reveal>
        <span class="extra__icon" aria-hidden="true">${icon(e.icon)}</span>
        <h3 class="h4">${e.name}</h3>
        <p>${e.desc}</p>
        <p class="extra__price">${e.label}</p>
      </li>`).join('');
  }

  /* ───────── Calculadora ───────── */
  const state = { event: 'cumple', people: 10, hours: 3, boat: 'catamaran', extras: new Set(['barra', 'deco']), split: true, touchedPeople: false };
  const els = {
    chips: $('[data-event-chips]'),
    people: $('[data-people]'),
    peopleOut: $('[data-people-out]'),
    hours: $('[data-hours]'),
    boats: $('[data-boat-pick]'),
    boatHint: $('[data-boat-hint]'),
    extras: $('[data-extra-pick]'),
    lines: $('[data-ticket-lines]'),
    meta: $('[data-ticket-meta]'),
    total: $('[data-total]'),
    pp: $('[data-pp]'),
    splitToggle: $('[data-split-toggle]'),
    splitText: $('[data-split-text]'),
    ticketImg: $('[data-ticket-img]'),
    ticketEvent: $('[data-ticket-event]'),
    waPlan: $('[data-wa-plan]'),
  };

  const extraCost = (e, s, eff, boatPrice) => {
    switch (e.unit) {
      case 'pp': return e.price * s.people;
      case 'pph': return e.price * s.people * eff;
      case 'h': return e.price * Math.max(eff, e.min || 0);
      case 'flat': return e.price + (e.pp || 0) * s.people;
      case 'pct': return e.price * boatPrice;
      default: return 0;
    }
  };

  const compute = (s = state) => {
    const boat = boatById(s.boat);
    const eff = Math.max(s.hours, boat.minH);
    const disc = eff >= 6 ? CONFIG.longDayDiscount : 0;
    const boatBase = boat.hour * eff;
    const boatPrice = boatBase * (1 - disc);
    const extras = EXTRAS.filter((e) => s.extras.has(e.id)).map((e) => ({ e, cost: extraCost(e, s, eff, boatPrice) }));
    const extrasTotal = extras.reduce((a, x) => a + x.cost, 0);
    const subtotal = boatPrice + extrasTotal;
    const fee = subtotal * CONFIG.serviceFee;
    const total = subtotal + fee;
    return { boat, eff, disc, boatBase, boatPrice, extras, fee, total, pp: total / s.people };
  };

  const setRangeFill = (input) => {
    const p = ((input.value - input.min) / (input.max - input.min)) * 100;
    input.style.setProperty('--p', `${p}%`);
  };

  const renderChips = () => {
    els.chips.innerHTML = EVENTS.map((ev) => `
      <button type="button" class="chip" role="radio" aria-checked="${ev.id === state.event}" tabindex="${ev.id === state.event ? 0 : -1}" data-event="${ev.id}">
        ${icon(ev.icon)} ${ev.label}
      </button>`).join('');
  };

  const renderHours = () => {
    els.hours.setAttribute('role', 'radiogroup');
    els.hours.innerHTML = HOURS.map((h) => `
      <button type="button" role="radio" aria-checked="${h === state.hours}" tabindex="${h === state.hours ? 0 : -1}" data-h="${h}">${h} h</button>`).join('');
  };

  const renderBoats = () => {
    els.boats.setAttribute('role', 'radiogroup');
    els.boats.setAttribute('aria-label', 'Barcos disponibles');
    els.boats.innerHTML = BOATS.map((b) => {
      const fits = b.cap >= state.people;
      const sel = b.id === state.boat;
      return `
      <button type="button" class="boat-opt" role="radio" aria-checked="${sel}" tabindex="${sel ? 0 : -1}" data-boat="${b.id}" ${fits ? '' : 'disabled'}>
        <img src="${img(b.id, 800)}.webp" alt="" width="64" height="48" loading="lazy" decoding="async">
        <span><span class="boat-opt__name">${b.name}</span><span class="boat-opt__meta">Hasta ${b.cap} pers. · ${b.len}${fits ? '' : ' · no cabéis'}</span></span>
        <span class="boat-opt__price">${eur(b.hour)}/h</span>
      </button>`;
    }).join('');
  };

  const renderExtras = () => {
    els.extras.innerHTML = EXTRAS.map((e) => `
      <label class="extra-opt">
        <input type="checkbox" value="${e.id}" ${state.extras.has(e.id) ? 'checked' : ''} data-extra>
        <span class="extra-opt__box" aria-hidden="true">${icon('i-check')}</span>
        <span><span class="extra-opt__name">${e.name}</span><span class="extra-opt__meta">${e.label}</span></span>
        <span class="extra-opt__price" data-extra-price="${e.id}"></span>
      </label>`).join('');
  };

  let shownTotal = 0;
  let shownPP = 0;
  const animateNumber = (el, from, to, done) => {
    if (!motionOK) { el.textContent = eur(to); done(to); return; }
    const o = { v: from };
    window.gsap.to(o, { v: to, duration: 0.55, ease: 'power3.out', overwrite: true, onUpdate: () => { el.textContent = eur(o.v); }, onComplete: () => done(to) });
  };

  const planSummary = (r) => {
    const ev = EVENTS.find((e) => e.id === state.event);
    const extras = r.extras.map((x) => x.e.name.toLowerCase()).join(', ');
    return `${ev.label} · ${state.people} personas · ${r.eff} h · ${r.boat.name}${extras ? ` · Extras: ${extras}` : ''} · Total estimado ${eur(r.total)} (${eur(r.pp)} por persona)`;
  };

  const update = () => {
    const r = compute();
    const ev = EVENTS.find((e) => e.id === state.event);

    els.peopleOut.textContent = state.people;
    els.people.value = state.people;
    setRangeFill(els.people);

    // Duraciones: marca la efectiva
    $$('[data-h]', els.hours).forEach((b) => {
      const on = Number(b.dataset.h) === state.hours;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
    });

    // Barcos
    $$('[data-boat]', els.boats).forEach((b) => {
      const boat = boatById(b.dataset.boat);
      const fits = boat.cap >= state.people;
      const on = boat.id === state.boat;
      b.disabled = !fits;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
      $('.boat-opt__meta', b).textContent = `Hasta ${boat.cap} pers. · ${boat.len}${fits ? '' : ' · no cabéis'}`;
    });
    els.boatHint.textContent = r.eff > state.hours
      ? `Este barco sale como mínimo ${r.boat.minH} h, así que calculamos ${r.eff} h.`
      : r.disc ? 'Jornada larga: 10% de descuento en el barco.' : 'Solo puedes elegir barcos donde cabe todo tu grupo.';

    // Extras: precio de cada uno con la configuración actual
    EXTRAS.forEach((e) => {
      const el = $(`[data-extra-price="${e.id}"]`, els.extras);
      if (el) el.textContent = `+${eur(extraCost(e, state, r.eff, r.boatPrice))}`;
    });

    // Ticket
    els.ticketEvent.textContent = ev.label;
    const newSrc = `${img(r.boat.id, 800)}.webp`;
    if (!els.ticketImg.src.endsWith(newSrc)) {
      els.ticketImg.style.opacity = 0;
      const pre = new Image();
      pre.onload = () => { els.ticketImg.src = newSrc; els.ticketImg.style.opacity = 1; };
      pre.src = newSrc;
    }
    els.ticketImg.alt = r.boat.alt;
    els.meta.textContent = `${state.people} personas · ${r.eff} horas · ${r.boat.name} (${r.boat.len})`;

    const rows = [[`${r.boat.name} con patrón · ${r.eff} h`, eur(r.boatBase)]];
    if (r.disc) rows.push(['Descuento jornada larga', `−${eur(r.boatBase - r.boatPrice)}`]);
    r.extras.forEach((x) => rows.push([x.e.name, eur(x.cost)]));
    rows.push(['Tarifa de servicio (5%)', eur(r.fee)]);
    els.lines.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

    animateNumber(els.total, shownTotal, r.total, (v) => { shownTotal = v; });
    animateNumber(els.pp, shownPP, r.pp, (v) => { shownPP = v; });

    const barT = $('[data-bar-total]');
    if (barT) { barT.textContent = eur(r.total); $('[data-bar-pp]').textContent = `${eur(r.pp)}/persona`; }

    els.splitText.innerHTML = state.split
      ? `Cada persona paga <strong>${eur(Math.ceil(r.pp))}</strong> con su propio enlace de pago. La reserva se confirma cuando está todo pagado.`
      : 'Una sola persona paga el total y luego lo repartís como queráis.';

    els.waPlan.href = waLink(`Hola, quiero organizar mi ${ev.short} en barco con Regatta: ${planSummary(r)}. ¿Está disponible?`);
  };

  const pickBestBoat = () => {
    const current = boatById(state.boat);
    if (current.cap >= state.people) return;
    const fitting = BOATS.filter((b) => b.cap >= state.people).sort((a, b) => fromPrice(a) - fromPrice(b));
    if (fitting.length) state.boat = fitting[0].id;
  };

  const setEvent = (id, { applyPeople = false } = {}) => {
    const ev = EVENTS.find((e) => e.id === id);
    if (!ev) return;
    state.event = id;
    state.extras = new Set(ev.extras);
    if (applyPeople || !state.touchedPeople) state.people = ev.people;
    pickBestBoat();
    $$('[data-event]', els.chips).forEach((c) => {
      const on = c.dataset.event === id;
      c.setAttribute('aria-checked', on);
      c.tabIndex = on ? 0 : -1;
    });
    $$('[data-extra]', els.extras).forEach((i) => { i.checked = state.extras.has(i.value); });
    update();
  };

  // Navegación con flechas dentro de grupos de radio personalizados
  const radioKeys = (container, selector, onPick) => {
    container.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const items = $$(selector, container).filter((b) => !b.disabled);
      const i = items.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      let n = i;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % items.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + items.length) % items.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = items.length - 1;
      items[n].focus();
      onPick(items[n]);
    });
  };

  if ($('[data-config]')) {
    renderChips();
    renderHours();
    renderBoats();
    renderExtras();

    els.chips.addEventListener('click', (e) => {
      const b = e.target.closest('[data-event]');
      if (b) setEvent(b.dataset.event);
    });
    radioKeys(els.chips, '[data-event]', (b) => setEvent(b.dataset.event));

    els.people.addEventListener('input', () => {
      state.people = Number(els.people.value);
      state.touchedPeople = true;
      pickBestBoat();
      update();
    });
    $$('[data-people-step]').forEach((b) => b.addEventListener('click', () => {
      state.people = Math.min(50, Math.max(2, state.people + Number(b.dataset.peopleStep)));
      state.touchedPeople = true;
      pickBestBoat();
      update();
    }));

    els.hours.addEventListener('click', (e) => {
      const b = e.target.closest('[data-h]');
      if (!b) return;
      state.hours = Number(b.dataset.h);
      update();
    });
    radioKeys(els.hours, '[data-h]', (b) => { state.hours = Number(b.dataset.h); update(); });

    els.boats.addEventListener('click', (e) => {
      const b = e.target.closest('[data-boat]');
      if (!b || b.disabled) return;
      state.boat = b.dataset.boat;
      update();
    });
    radioKeys(els.boats, '[data-boat]', (b) => { state.boat = b.dataset.boat; update(); });

    els.extras.addEventListener('change', (e) => {
      const i = e.target.closest('[data-extra]');
      if (!i) return;
      if (i.checked) state.extras.add(i.value); else state.extras.delete(i.value);
      update();
    });

    els.splitToggle.addEventListener('change', () => { state.split = els.splitToggle.checked; update(); });
    $('[data-config]').addEventListener('submit', (e) => e.preventDefault());

    update();
  }

  // Barra fija con el total (móvil y tablet), visible mientras se configura y el resumen no está a la vista
  const bar = $('[data-calc-bar]');
  if (bar && 'IntersectionObserver' in window) {
    let inPanel = false;
    let inTicket = false;
    const sync = () => {
      const show = inPanel && !inTicket;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', String(!show));
      $('a', bar).tabIndex = show ? 0 : -1;
      document.body.classList.toggle('calc-bar-on', show);
    };
    new IntersectionObserver(([e]) => { inPanel = e.isIntersecting; sync(); }, { rootMargin: '0px 0px -30% 0px' }).observe($('.config__panel'));
    new IntersectionObserver(([e]) => { inTicket = e.isIntersecting; sync(); }, { threshold: 0.25 }).observe($('.ticket'));
  }

  /* ───────── Desplazamiento suave (Lenis) ───────── */
  let lenis = null;
  const headerH = () => ($('[data-header]')?.offsetHeight || 68);
  const scrollToEl = (el, after) => {
    if (!el) return;
    if (lenis) {
      lenis.scrollTo(el, { offset: -headerH() + 1, duration: 1.4, onComplete: after });
    } else {
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      if (after) setTimeout(after, reduceMotion ? 0 : 700);
    }
  };
  const focusSection = (el) => {
    if (!el) return;
    const target = el.matches('section') ? el : el.closest('section') || el;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  };

  // Botones que llevan a la calculadora con un evento o barco preseleccionado
  document.addEventListener('click', (e) => {
    const evBtn = e.target.closest('[data-event-pick]');
    const boatBtn = e.target.closest('[data-boat-calc]');
    if (evBtn) {
      setEvent(evBtn.dataset.eventPick, { applyPeople: !state.touchedPeople });
      scrollToEl($('#calculadora'), () => $(`[data-event="${state.event}"]`)?.focus({ preventScroll: true }));
    } else if (boatBtn) {
      const b = boatById(boatBtn.dataset.boatCalc);
      if (state.people > b.cap) state.people = b.cap;
      state.boat = b.id;
      update();
      scrollToEl($('#calculadora'), () => $(`[data-boat="${b.id}"]`)?.focus({ preventScroll: true }));
    }
  });

  /* ───────── Formulario ───────── */
  const form = $('[data-form]');
  const done = $('[data-form-done]');
  const tabs = $$('[data-form-tab]');
  const setFormType = (type) => {
    $('[data-form-type]').value = type;
    tabs.forEach((t) => {
      const on = t.dataset.formTab === type;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      if (on) $('[data-form-panel]').setAttribute('aria-labelledby', t.id);
    });
    $$('[data-owner-fields]').forEach((el) => { el.hidden = type !== 'propietario'; });
    $$('[data-event-fields]').forEach((el) => { el.hidden = type !== 'evento'; });
    if (type === 'propietario') $('[data-form-plan]').hidden = true;
  };
  tabs.forEach((t) => {
    t.addEventListener('click', () => setFormType(t.dataset.formTab));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const other = tabs.find((x) => x !== t);
      other.focus();
      setFormType(other.dataset.formTab);
    });
  });

  const toForm = (type, after) => {
    if (!done.hidden) { done.hidden = true; form.hidden = false; }
    setFormType(type);
    scrollToEl($('#reserva'), () => { $('#f-name').focus({ preventScroll: true }); if (after) after(); });
  };

  $('[data-book-plan]')?.addEventListener('click', (e) => {
    e.preventDefault();
    const r = compute();
    $('[data-form-plan-text]').textContent = planSummary(r);
    $('[data-form-event]').value = state.event;
    toForm('evento');
    $('[data-form-plan]').hidden = false;
  });
  $('[data-owner-cta]')?.addEventListener('click', (e) => { e.preventDefault(); toForm('propietario'); });
  $('[data-business-cta]')?.addEventListener('click', (e) => {
    e.preventDefault();
    $('[data-form-event]').value = 'empresa';
    $('[data-form-plan]').hidden = true;
    toForm('evento');
  });

  const showError = (input, msg) => {
    const err = document.getElementById(`${input.id}-err`);
    if (msg) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', err.id);
      err.textContent = msg;
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      err.textContent = '';
    }
    return !msg;
  };

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#f-name');
    const email = $('#f-email');
    const privacy = $('#f-privacy');
    const okName = showError(name, name.value.trim() ? '' : 'Escribe tu nombre.');
    const okEmail = showError(email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim()) ? '' : 'Escribe un email válido, por ejemplo nombre@correo.com.');
    const okPrivacy = showError(privacy, privacy.checked ? '' : 'Necesitamos que aceptes la política de privacidad.');
    if (!(okName && okEmail && okPrivacy)) {
      [name, email, privacy].find((i) => i.getAttribute('aria-invalid') === 'true')?.focus();
      return;
    }
    const first = name.value.trim().split(/\s+/)[0];
    const owner = $('[data-form-type]').value === 'propietario';
    $('[data-form-done-text]').textContent = owner
      ? `Gracias, ${first}. Una persona del equipo de propietarios te llamará para conocer tu barco y explicarte el alta.`
      : `Gracias, ${first}. Tu event planner te escribirá en menos de 24 horas con una propuesta y un precio cerrado.`;
    form.hidden = true;
    done.hidden = false;
    done.focus();
    if (motionOK) window.gsap.from(done.children, { y: 16, opacity: 0, stagger: 0.07, duration: 0.6, ease: 'power3.out' });
  });
  $('[data-form-reset]')?.addEventListener('click', () => {
    form.reset();
    $('[data-form-plan]').hidden = true;
    setFormType('evento');
    done.hidden = true;
    form.hidden = false;
    $('#f-name').focus();
  });

  /* ───────── WhatsApp genérico ───────── */
  $$('[data-wa-generic]').forEach((a) => { a.href = waLink('Hola, quiero información para organizar un evento en barco con Regatta.'); });

  /* ───────── Estimador de propietarios ───────── */
  const est = $('[data-estimator]');
  if (est) {
    const d = $('[data-est-days]', est);
    const p = $('[data-est-price]', est);
    const run = () => {
      $('[data-est-days-out]', est).textContent = d.value;
      $('[data-est-price-out]', est).textContent = eur(p.value);
      $('[data-est-result]', est).textContent = eur(d.value * p.value * (1 - CONFIG.ownerCommission));
      setRangeFill(d);
      setRangeFill(p);
    };
    d.addEventListener('input', run);
    p.addEventListener('input', run);
    run();
  }

  /* ───────── Cabecera y menú ───────── */
  const header = $('[data-header]');
  const toggle = $('[data-menu-toggle]');
  const menu = $('#menu');
  const hero = $('[data-hero]');
  const fab = $('.wa-float');
  let lastY = 0;
  const onScroll = (y) => {
    const heroEnd = hero ? hero.offsetHeight - headerH() : 40;
    header.classList.toggle('is-scrolled', !hero || y > heroEnd - 8);
    const menuOpen = menu.classList.contains('is-open');
    header.classList.toggle('is-hidden', !menuOpen && y > lastY + 4 && y > heroEnd + 200);
    if (y < lastY - 4) header.classList.remove('is-hidden');
    if (fab) fab.classList.toggle('is-hidden', hero && y < heroEnd * 0.5);
    lastY = y;
  };

  const setMenu = (open) => {
    toggle.setAttribute('aria-expanded', open);
    $('.sr-only', toggle).textContent = open ? 'Cerrar menú' : 'Abrir menú';
    menu.classList.toggle('is-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (lenis) open ? lenis.stop() : lenis.start();
    header.classList.remove('is-hidden');
    if (open) $('a', menu).focus();
  };
  toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
  });
  menu?.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !menu.classList.contains('is-open')) return;
    const f = $$('a', menu);
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); toggle.focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); toggle.focus(); }
  });

  // Enlaces internos
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-book-plan') || a.hasAttribute('data-owner-cta') || a.hasAttribute('data-business-cta')) return;
    const id = a.getAttribute('href');
    if (id === '#') return;
    const target = document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    if (menu.classList.contains('is-open')) setMenu(false);
    scrollToEl(target, () => focusSection(target));
    history.replaceState(null, '', id);
  });

  // Sección activa en el menú
  if ('IntersectionObserver' in window) {
    const links = $$('.main-nav ul a');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((l) => l.setAttribute('aria-current', l.getAttribute('href') === `#${en.target.id}` ? 'true' : 'false'));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach((l) => { const s = document.querySelector(l.getAttribute('href')); if (s) io.observe(s); });
  }

  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ───────── Animaciones ───────── */
  if (motionOK) {
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);
    document.documentElement.classList.add('js-motion');

    if (typeof window.Lenis !== 'undefined') {
      lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
      lenis.on('scroll', (l) => { ScrollTrigger.update(); onScroll(l.scroll); });
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });
    }

    // Intro del hero
    gsap.from('[data-hero-item]', { y: 34, opacity: 0, duration: 1.2, stagger: 0.1, ease: 'expo.out', delay: 0.15 });
    gsap.fromTo('.hero__poster img', { scale: 1.08 }, { scale: 1, duration: 2.6, ease: 'power2.out' });
    gsap.to('.hero__content', {
      yPercent: -12, opacity: 0.2, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });

    // Titulares: palabra a palabra
    $$('[data-split]').forEach((h) => {
      const walk = (node) => {
        [...node.childNodes].forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              const w = document.createElement('span');
              w.className = 'split-w';
              const i = document.createElement('span');
              i.textContent = part;
              w.appendChild(i);
              frag.appendChild(w);
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1) walk(n);
        });
      };
      walk(h);
      gsap.from($$('.split-w > span', h), {
        yPercent: 110, duration: 1, stagger: 0.045, ease: 'expo.out',
        scrollTrigger: { trigger: h, start: 'top 88%' },
      });
    });

    // Revelados genéricos
    ScrollTrigger.batch('[data-reveal]', {
      start: 'top 90%',
      onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 1, stagger: 0.08, ease: 'expo.out', overwrite: true }),
    });

    // Línea ondulada de los pasos
    const wave = $('[data-draw]');
    if (wave) {
      const len = wave.getTotalLength();
      gsap.set(wave, { strokeDasharray: len, strokeDashoffset: len });
      gsap.to(wave, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.steps', start: 'top 75%', end: 'bottom 40%', scrub: true } });
    }

    // Parallax suave de imágenes
    gsap.fromTo('.business__bg img', { yPercent: -6, scale: 1.12 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: '.business', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.owners__media img', { scale: 1.1 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.owners__media', start: 'top bottom', end: 'center center', scrub: true } });
    gsap.from('.owners__badge', { y: 40, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.owners__media', start: 'top 70%' } });
    gsap.from('.ticket__inner', { y: 60, opacity: 0, rotate: 1.5, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.config', start: 'top 75%' } });

    // Marquesina: acelera con el scroll
    const track = $('[data-marquee]');
    if (track) {
      ScrollTrigger.create({
        trigger: '.marquee', start: 'top bottom', end: 'bottom top',
        onUpdate: (self) => {
          const v = Math.min(Math.abs(self.getVelocity()) / 1500, 3);
          track.getAnimations().forEach((a) => { a.playbackRate = 1 + v; });
        },
      });
    }

    window.addEventListener('load', () => ScrollTrigger.refresh());
  } else {
    window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });
  }
  onScroll(window.scrollY);

  /* ───────── Escena 3D del hero (carga diferida) ───────── */
  const canvas = $('[data-hero-canvas]');
  const canDo3D = () => {
    if (!canvas || reduceMotion) return false;
    if (!window.matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches) return false;
    if (navigator.connection && navigator.connection.saveData) return false;
    if ((navigator.hardwareConcurrency || 4) < 4) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    try {
      const c = document.createElement('canvas');
      return !!c.getContext('webgl2');
    } catch { return false; }
  };

  if (canDo3D()) {
    const start = () => import('./hero3d.js').then(({ initHero }) => initHero(canvas, {
      onReady: () => hero.classList.add('has-3d'),
    })).then((api) => {
      if (!api) return;
      if (hasGsap) {
        window.ScrollTrigger.create({
          trigger: hero, start: 'top top', end: 'bottom top',
          onUpdate: (self) => api.setProgress(self.progress),
        });
      }
    }).catch((err) => { console.warn('3D no disponible, se mantiene la imagen.', err); });
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1200 }); else setTimeout(start, 300);
  }
})();
