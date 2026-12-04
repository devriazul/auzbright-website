/* Auzbright homepage — interactions (no dependencies) */
(function () {
  'use strict';
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  // Site root (handles the GitHub Pages sub-folder): this script lives at <root>/assets/js/main.js
  var SITE_BASE = ((document.currentScript && document.currentScript.src) || '').replace(/\/assets\/js\/main\.js.*$/, '').replace(/^https?:\/\/[^/]+/, '');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Sending leads ----------
     The eligibility check and enquiry form send through window.auzLead (lib/lead.ts, set up in
     components/SiteScript.tsx). Its URL comes from NEXT_PUBLIC_LEAD_ENDPOINT at build time.
     While that is empty, eligibility checks are NOT sent anywhere and the enquiry form opens the
     visitor's email app with the message filled in. */
  var lead = window.auzLead || { enabled: false };
  var CONTACT_EMAIL = 'admin@auzbright.com.au';

  /* ---------- Live chat ----------
     To connect Tawk.to live chat, paste the two IDs from your Tawk.to dashboard
     (Administration → Chat Widget → Direct Chat Link: https://tawk.to/chat/<propertyId>/<widgetId>).
     While they are empty, the Chat button opens the contact panel instead. */
  var CHAT = { tawkPropertyId: '', tawkWidgetId: '' };

  /* ---------- Postcode suggestions ----------
     Inputs with data-postcode suggest suburbs once two digits are typed ("3026 Derrimut VIC").
     The list, public/assets/data/postcodes.json ([postcode, suburb, state] rows built from G-NAF by
     scripts/build-postcodes.py), loads the first time a postcode field gets focus. Choosing a
     suburb fills the postcode and stores "Derrimut VIC" in the input's data-suburb, which the forms
     send with the lead. A postcode with only one suburb is matched without choosing.
     React components that show a postcode box only some of the time (the chat) call
     window.auzPostcode.attach(input, { up, hint, onChoose }) and the returned function to detach. */
  var pcData = null, pcLoading = null;
  var loadPostcodes = function () {
    if (!pcLoading) {
      pcLoading = fetch(SITE_BASE + '/assets/data/postcodes.json')
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { pcData = d; return d; })
        .catch(function () { pcLoading = null; return null; }); // try again on the next focus
    }
    return pcLoading;
  };
  // Set the value the way typing does, so React-controlled inputs (quick quote, chat) update too
  var valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  var pcCount = 0;
  /* opts.up: open the list above the input. opts.hint (default true): show "Derrimut, VIC" under it.
     opts.onChoose(row): called after a suburb is picked from the list. */
  function attachPostcode(input, opts) {
    opts = opts || {};
    var list = document.createElement('ul');
    list.id = 'pc-list-' + pcCount++;
    list.className = 'pc-list' + (opts.up ? ' pc-up' : '');
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Suburbs');
    list.hidden = true;
    var hint = document.createElement('p');
    hint.className = 'pc-hint';
    hint.hidden = true;
    var wrap = input.parentNode;
    var hadWrap = wrap.classList.contains('pc-wrap');
    var oldAuto = input.getAttribute('autocomplete');
    wrap.classList.add('pc-wrap');
    input.insertAdjacentElement('afterend', list);
    if (opts.hint !== false) list.insertAdjacentElement('afterend', hint);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('autocomplete', 'off'); // the browser's own autofill list would cover ours

    var matches = [], active = -1, choosing = false;
    var close = function () {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    };
    var setSuburb = function (m) {
      if (m) { input.dataset.suburb = m[1] + ' ' + m[2]; hint.textContent = m[1] + ', ' + m[2]; }
      else { delete input.dataset.suburb; hint.textContent = ''; }
      hint.hidden = !m;
    };
    var setActive = function (i) {
      var items = list.children;
      if (active >= 0 && items[active]) items[active].setAttribute('aria-selected', 'false');
      active = i;
      if (i >= 0 && items[i]) {
        items[i].setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', items[i].id);
        items[i].scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    };
    var choose = function (m) {
      setSuburb(m);
      if (input.value !== m[0]) {
        choosing = true;
        valueSetter.call(input, m[0]);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        choosing = false;
      }
      close();
      if (opts.onChoose) opts.onChoose(m);
    };
    var render = function () {
      var q = input.value.replace(/\D/g, '');
      if (q.length < 2 || !pcData || document.activeElement !== input) { close(); return; }
      if (q.length === 4) {
        var all = pcData.filter(function (r) { return r[0] === q; });
        if (all.length === 1) { setSuburb(all[0]); close(); return; }
      }
      matches = [];
      for (var i = 0; i < pcData.length && matches.length < 8; i++) {
        if (pcData[i][0].indexOf(q) === 0) matches.push(pcData[i]);
      }
      if (!matches.length) { close(); return; }
      list.textContent = '';
      matches.forEach(function (m, i) {
        var li = document.createElement('li');
        li.id = list.id + '-' + i;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.dataset.i = i;
        var code = document.createElement('strong');
        code.textContent = m[0];
        li.appendChild(code);
        li.appendChild(document.createTextNode(' ' + m[1] + ' ' + m[2]));
        list.appendChild(li);
      });
      active = -1;
      if (opts.up) {
        list.style.top = 'auto';
        list.style.bottom = (wrap.offsetHeight - input.offsetTop + 6) + 'px';
      } else list.style.top = (input.offsetTop + input.offsetHeight + 6) + 'px';
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };

    var onInput = function () {
      if (choosing) return;
      setSuburb(null);
      if (pcData) render(); else loadPostcodes().then(render);
    };
    var onKey = function (e) {
      if (list.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var next = active + (e.key === 'ArrowDown' ? 1 : -1);
        setActive(next < 0 ? matches.length - 1 : next >= matches.length ? 0 : next);
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        choose(matches[active]);
      } else if (e.key === 'Escape') {
        e.preventDefault(); // close the list, not the dialog or chat panel around it
        e.stopPropagation();
        close();
      }
    };
    var onListDown = function (e) { e.preventDefault(); }; // keep focus in the input
    var onListClick = function (e) {
      var li = e.target.closest('li');
      if (li) choose(matches[Number(li.dataset.i)]);
    };
    var onReset = function () { setSuburb(null); close(); };
    var form = input.form;
    input.addEventListener('focus', loadPostcodes);
    input.addEventListener('input', onInput);
    input.addEventListener('blur', close);
    input.addEventListener('keydown', onKey);
    list.addEventListener('mousedown', onListDown);
    list.addEventListener('click', onListClick);
    if (form) form.addEventListener('reset', onReset);
    if (document.activeElement === input) loadPostcodes();

    return function detach() {
      input.removeEventListener('focus', loadPostcodes);
      input.removeEventListener('input', onInput);
      input.removeEventListener('blur', close);
      input.removeEventListener('keydown', onKey);
      if (form) form.removeEventListener('reset', onReset);
      list.remove();
      hint.remove();
      if (!hadWrap) wrap.classList.remove('pc-wrap');
      ['role', 'aria-autocomplete', 'aria-expanded', 'aria-controls', 'aria-activedescendant'].forEach(function (a) { input.removeAttribute(a); });
      if (oldAuto === null) input.removeAttribute('autocomplete'); else input.setAttribute('autocomplete', oldAuto);
      delete input.dataset.suburb;
    };
  }
  window.auzPostcode = { attach: attachPostcode };
  $$('input[data-postcode]').forEach(function (input) { attachPostcode(input); });

  /* ---------- Sticky glass nav: compact state once the page scrolls ---------- */
  var siteNav = $('#site-nav');
  if (siteNav) {
    var navTicking = false;
    // Two thresholds, not one: the compact bar is 20px shorter (8px on phones), and the browser's
    // scroll anchoring moves scrollY by that amount when it changes. With a single 8px threshold,
    // a small scroll flipped the class on every frame (the nav flickered). The 32px gap between
    // these two is wider than the height change, so the bar settles in one state.
    var NAV_COMPACT_AT = 40, NAV_FULL_BELOW = 8;
    var updateNav = function () {
      navTicking = false;
      var y = window.scrollY;
      if (y > NAV_COMPACT_AT) siteNav.classList.add('scrolled');
      else if (y < NAV_FULL_BELOW) siteNav.classList.remove('scrolled');
      var max = document.documentElement.scrollHeight - window.innerHeight;
      siteNav.style.setProperty('--sp', max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : 0);
    };
    window.addEventListener('scroll', function () {
      if (!navTicking) { navTicking = true; requestAnimationFrame(updateNav); }
    }, { passive: true });
    updateNav();
  }

  /* ---------- Desktop dropdowns ---------- */
  var ddButtons = $$('[data-onclick^="dd."]');
  function closeDropdowns(except) {
    ddButtons.forEach(function (b) {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      var m = document.getElementById(b.getAttribute('aria-controls'));
      if (m) m.hidden = true;
    });
  }
  ddButtons.forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var m = document.getElementById(b.getAttribute('aria-controls'));
      var open = b.getAttribute('aria-expanded') === 'true';
      closeDropdowns(b);
      b.setAttribute('aria-expanded', open ? 'false' : 'true');
      if (m) m.hidden = open;
    });
  });
  /* Dropdowns whose label is a link open on mouse hover; the caret button covers keyboard and touch */
  var hoverTimer = null;
  $$('.dd-hover').forEach(function (wrap) {
    var b = $('[data-onclick^="dd."]', wrap);
    var m = b && document.getElementById(b.getAttribute('aria-controls'));
    if (!m) return;
    wrap.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hoverTimer);
      closeDropdowns(b);
      b.setAttribute('aria-expanded', 'true');
      m.hidden = false;
    });
    wrap.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      hoverTimer = setTimeout(function () {
        b.setAttribute('aria-expanded', 'false');
        m.hidden = true;
      }, 150);
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.dd-wrap')) closeDropdowns(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      var openBtn = ddButtons.filter(function (b) { return b.getAttribute('aria-expanded') === 'true'; })[0];
      closeDropdowns();
      if (openBtn) openBtn.focus();
    }
  });

  /* ---------- Mobile menu ---------- */
  var menuBtn = $('[data-onclick="toggleMenu"]');
  var mnav = $('#mnav');
  if (menuBtn && mnav) {
    menuBtn.addEventListener('click', function () {
      var open = menuBtn.getAttribute('aria-expanded') === 'true';
      menuBtn.setAttribute('aria-expanded', open ? 'false' : 'true');
      mnav.hidden = open;
      var fabEl = document.getElementById('fab'); // floating buttons would cover the open menu
      if (fabEl) fabEl.classList.toggle('is-hidden', !open);
    });
  }
  $$('[data-onclick^="mg."]').forEach(function (b) {
    var key = b.getAttribute('data-onclick').split('.')[1];
    var sub = $('[data-mg="' + key + '"]');
    b.addEventListener('click', function () {
      var open = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', open ? 'false' : 'true');
      if (sub) sub.hidden = open;
    });
  });

  /* ---------- Hero slider ---------- */
  var slides = $$('[data-slide]');
  var dots = $$('.dotbtn');
  var countEl = $('#slide-count');
  var pauseBtn = $('[data-onclick="togglePause"]');
  var current = 0, paused = reduceMotion;
  var sliderEl = slides.length ? slides[0].closest('.slider') : null, hoverHold = false, focusHold = false;
  var DUR = 7000, remaining = DUR, startedAt = 0, timer = null;
  function held() { return paused || hoverHold || focusHold || document.hidden; }
  function stopTimer() { if (timer) { clearTimeout(timer); timer = null; remaining -= Date.now() - startedAt; } }
  function startTimer() {
    if (timer || held()) return;
    startedAt = Date.now();
    timer = setTimeout(function () { timer = null; show(current + 1); startTimer(); }, Math.max(0, remaining));
  }
  function updateHold() {
    if (sliderEl) sliderEl.classList.toggle('is-held', hoverHold || focusHold || document.hidden);
    if (held()) stopTimer(); else startTimer();
  }
  // Slides 2+ ship without a real src so they don't compete with the first image.
  function loadSlideImg(s) {
    var img = s && s.querySelector('img[data-src]');
    if (!img) return;
    if (img.getAttribute('data-srcset')) img.srcset = img.getAttribute('data-srcset');
    img.src = img.getAttribute('data-src');
    img.removeAttribute('data-src');
    img.removeAttribute('data-srcset');
  }
  function show(i) {
    current = (i + slides.length) % slides.length;
    remaining = DUR; // each slide gets the full time; the dot animation restarts too
    loadSlideImg(slides[current]);
    slides.forEach(function (s, n) { s.hidden = n !== current; });
    var cur = slides[current];
    cur.classList.remove('enter');
    void cur.offsetWidth; // restart the entrance animation
    cur.classList.add('enter');
    dots.forEach(function (d, n) { d.classList.toggle('on', n === current); d.setAttribute('aria-current', n === current ? 'true' : 'false'); });
    if (countEl) countEl.textContent = '0' + (current + 1) + ' / 0' + slides.length;
  }
  function setPaused(p) {
    paused = p;
    if (sliderEl) sliderEl.classList.toggle('is-paused', p);
    if (p) stopTimer(); else { stopTimer(); remaining = DUR; startTimer(); }
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-label', p ? 'Play slideshow' : 'Pause slideshow');
      var play = $('.i-play', pauseBtn), pause = $('.i-pause', pauseBtn);
      if (play) play.toggleAttribute('hidden', !p);
      if (pause) pause.toggleAttribute('hidden', p);
    }
    var live = slides.length ? slides[0].parentElement : null;
    if (live) live.setAttribute('aria-live', p ? 'polite' : 'off');
  }
  if (slides.length) {
    dots.forEach(function (d, n) { d.addEventListener('click', function () { show(n); setPaused(true); }); });
    var prevBtn = $('[data-onclick="prev"]'), nextBtn = $('[data-onclick="next"]');
    if (prevBtn) prevBtn.addEventListener('click', function () { show(current - 1); setPaused(true); });
    if (nextBtn) nextBtn.addEventListener('click', function () { show(current + 1); setPaused(true); });
    if (pauseBtn) pauseBtn.addEventListener('click', function () { setPaused(!paused); });
    setPaused(paused);
    // Hold rotation while the pointer is over the hero or focus is inside it.
    if (sliderEl) {
      sliderEl.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hoverHold = true; updateHold(); } });
      sliderEl.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { hoverHold = false; updateHold(); } });
      sliderEl.addEventListener('focusin', function () { focusHold = true; updateHold(); });
      sliderEl.addEventListener('focusout', function (e) { if (!sliderEl.contains(e.relatedTarget)) { focusHold = false; updateHold(); } });
    }
    document.addEventListener('visibilitychange', updateHold);
    updateHold();
    // Fetch the other slides' images once the page has finished loading.
    var warm = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 1200); })(function () { slides.forEach(loadSlideImg); }); };
    if (document.readyState === 'complete') warm(); else window.addEventListener('load', warm);
  }

  /* ---------- Deferred thumbnails ----------
     Images marked data-lazy-src wait until the hero image has loaded, then load as they
     come within 300px of the screen. Native lazy loading starts much earlier on slow
     connections, which delayed the hero image on phones. */
  var deferImgs = $$('img[data-lazy-src]');
  function loadDeferred(img) {
    if (!img.hasAttribute('data-lazy-src')) return;
    img.src = img.getAttribute('data-lazy-src');
    img.removeAttribute('data-lazy-src');
  }
  var deferStarted = false;
  function startDeferred() {
    if (deferStarted) return;
    deferStarted = true;
    if (!('IntersectionObserver' in window)) { deferImgs.forEach(loadDeferred); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); loadDeferred(en.target); } });
    }, { rootMargin: '300px 0px' });
    deferImgs.forEach(function (i) { io.observe(i); });
  }
  if (deferImgs.length) {
    var heroImg = $('.slide img[fetchpriority="high"]');
    if (heroImg && !heroImg.complete) {
      heroImg.addEventListener('load', startDeferred, { once: true });
      heroImg.addEventListener('error', startDeferred, { once: true });
      setTimeout(startDeferred, 4000); // safety net
    } else startDeferred();
  }

  /* ---------- Service selector ---------- */
  var svcNames = { hw: 'Residential Heat Pump', ac: 'Air Conditioner', bat: 'Solar & Battery', ev: 'EV Charger', wf: 'Water Filter', led: 'LED Lighting' };
  var svcOrder = ['hw', 'ac', 'wf', 'bat', 'ev', 'led'];
  var selected = { hw: true };
  function updateSummary() {
    var names = svcOrder.filter(function (k) { return selected[k]; }).map(function (k) { return svcNames[k]; });
    var c = $('#sel-count'), n = $('#sel-names');
    if (c) c.textContent = names.length === 0 ? 'No upgrades selected yet' : names.length === 1 ? '1 upgrade selected' : names.length + ' upgrades selected';
    if (n) n.textContent = names.length ? names.join(' · ') : 'Pick one or more above — you can change this later';
  }
  $$('[data-onclick^="svc."]').forEach(function (b) {
    var key = b.getAttribute('data-onclick').split('.')[1];
    b.addEventListener('click', function () {
      selected[key] = !selected[key];
      var on = !!selected[key];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var tick = $('.tick path', b); if (tick) tick.setAttribute('stroke', on ? '#0E193F' : 'transparent');
      var st = $('.state', b); if (st) st.textContent = on ? '✓ Selected' : 'Select this upgrade';
      updateSummary();
    });
  });

  /* ---------- Eligibility form ---------- */
  var steps = $$('.step[data-step]');
  var stepNames = ['Property', 'Location', 'Upgrade & contact', 'Done'];
  var step = 1;
  function goStep(n) {
    step = n;
    steps.forEach(function (s) { s.hidden = Number(s.getAttribute('data-step')) !== n; });
    $$('[data-bar]').forEach(function (bar) { bar.classList.toggle('on', Number(bar.getAttribute('data-bar')) <= n); });
    var l = $('#step-label'), nm = $('#step-name');
    if (l) l.textContent = n < 4 ? 'Step ' + n + ' of 3' : 'Complete';
    if (nm) nm.textContent = stepNames[n - 1];
    var first = steps.filter(function (s) { return !s.hidden; })[0];
    var focusable = first && first.querySelector('input, select, button, h3');
    if (focusable && n > 1) { if (focusable.tagName === 'H3') focusable.setAttribute('tabindex', '-1'); focusable.focus({ preventScroll: true }); }
  }
  $$('input[name="ptype"]').forEach(function (r) {
    r.addEventListener('change', function () {
      $$('input[name="ptype"]').forEach(function (o) { o.closest('.opt').classList.toggle('on', o.checked); });
    });
  });
  var pc = $('#pc'), pcErr = $('#pc-err'), pcHelp = $('#pc-help'), pcWrap = pc ? pc.closest('.fld') : null;
  function setPcError(bad) {
    if (!pc) return;
    pc.setAttribute('aria-invalid', bad ? 'true' : 'false');
    pc.setAttribute('aria-describedby', bad ? 'pc-err' : 'pc-help');
    if (pcErr) pcErr.hidden = !bad;
    if (pcHelp) pcHelp.hidden = bad;
    if (pcWrap) pcWrap.classList.toggle('err', bad);
  }
  if (pc) pc.addEventListener('input', function () { pc.value = pc.value.replace(/\D/g, '').slice(0, 4); if (/^\d{4}$/.test(pc.value)) setPcError(false); });
  function on(act, fn) { $$('[data-onclick="' + act + '"]').forEach(function (b) { b.addEventListener('click', fn); }); }
  on('next1', function () { goStep(2); });
  on('next2', function () { if (pc && /^\d{4}$/.test(pc.value)) { setPcError(false); goStep(3); } else { setPcError(true); if (pc) pc.focus(); } });
  on('back', function () { goStep(Math.max(1, step - 1)); });
  on('submit', function () {
    var payload = {
      propertyType: (($('input[name="ptype"]:checked') || {}).parentElement || { textContent: '' }).textContent.trim(),
      postcode: pc ? pc.value : '',
      upgrade: ($('#up') || {}).value || '',
      selectedServices: svcOrder.filter(function (k) { return selected[k]; }).map(function (k) { return svcNames[k]; }),
      firstName: ($('#fn') || {}).value || '',
      mobile: ($('#mb') || {}).value || '',
      source: 'Homepage eligibility check'
    };
    if (lead.enabled) {
      lead.send({
        source: payload.source,
        name: payload.firstName,
        phone: payload.mobile,
        postcode: payload.postcode,
        suburb: (pc && pc.dataset.suburb) || '',
        product: payload.upgrade,
        propertyType: payload.propertyType,
        message: payload.selectedServices.length ? 'Services: ' + payload.selectedServices.join(', ') : ''
      }).catch(function () {});
    }
    var dn = $('#done-name'), du = $('#done-upgrade');
    if (dn) dn.textContent = payload.firstName ? ', ' + payload.firstName : '';
    if (du) du.textContent = payload.upgrade ? payload.upgrade.toLowerCase() : 'upgrade';
    goStep(4);
  });
  on('restart', function () {
    ['#pc', '#fn', '#mb'].forEach(function (s) { var el = $(s); if (el) el.value = ''; });
    if (pc) pc.dispatchEvent(new Event('input')); // clears the suburb shown under the postcode
    var up = $('#up'); if (up) up.value = '';
    setPcError(false); goStep(1);
  });

  /* ---------- Savings explainer: selectable cards (tabs) ---------- */
  var savTabs = $$('.sav-tab[role="tab"]');
  function selectSav(tab, focus) {
    savTabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    if (focus) tab.focus();
  }
  savTabs.forEach(function (t, i) {
    t.addEventListener('click', function () {
      selectSav(t);
      // In the stacked layout the details sit below the cards; bring them into view.
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel && panel.getBoundingClientRect().top > window.innerHeight * 0.75) {
        panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    });
    t.addEventListener('keydown', function (e) {
      var n = savTabs.length, j = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % n;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + n) % n;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = n - 1;
      if (j !== null) { e.preventDefault(); selectSav(savTabs[j], true); }
    });
  });

  /* ---------- Google reviews ---------- */
  $$('[data-onclick="r.toggle"]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.parentElement.querySelector('.rv-text');
      var open = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', open ? 'false' : 'true');
      b.textContent = open ? 'Read more' : 'Show less';
      if (text) text.classList.toggle('full', !open);
    });
  });
  var track = $('.rv-track');
  function scrollReviews(dir) {
    if (!track) return;
    var card = $('.rv', track);
    var stepW = card ? card.getBoundingClientRect().width + 20 : track.clientWidth;
    track.scrollBy({ left: dir * stepW, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  on('rvPrev', function () { scrollReviews(-1); });
  on('rvNext', function () { scrollReviews(1); });

  /* ---------- FAQs ---------- */
  var faqBtns = $$('[data-onclick="f.toggle"]');
  faqBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var willOpen = b.getAttribute('aria-expanded') !== 'true';
      // one open answer per list, so pages with several FAQ groups keep each group independent
      var list = b.closest('.faq-list');
      (list ? $$('[data-onclick="f.toggle"]', list) : faqBtns).forEach(function (o) {
        var open = o === b && willOpen;
        o.setAttribute('aria-expanded', open ? 'true' : 'false');
        var ans = o.closest('div').querySelector('.faq-a'); if (ans) ans.hidden = !open;
        var i = $('.faq-i', o); if (i) i.classList.toggle('on', open);
        var p = $('.faq-i path', o);
        if (p) p.setAttribute('d', open ? 'M4 10h12' : 'M10 4v12M4 10h12');
      });
    });
  });

  /* ---------- Partner logos ---------- */
  var mq = $('.marquee-inner');
  var parBtn = $('[data-onclick="toggleParPause"]');
  function setParPaused(p) {
    if (mq) mq.classList.toggle('paused', p);
    if (parBtn) {
      parBtn.setAttribute('aria-label', p ? 'Play partner logos' : 'Pause partner logos');
      var play = $('.i-play', parBtn), pause = $('.i-pause', parBtn);
      if (play) play.toggleAttribute('hidden', !p);
      if (pause) pause.toggleAttribute('hidden', p);
    }
  }
  if (parBtn) parBtn.addEventListener('click', function () { setParPaused(!mq.classList.contains('paused')); });
  setParPaused(reduceMotion);

  /* ---------- Floating chat button ----------
     With CHAT IDs set, the first click loads Tawk.to (nothing loads before that) and opens
     the chat; its own bubble stays hidden so there is only one chat button. Without IDs,
     or if the chat script fails to load, the button opens the contact panel. */
  var chatBtn = $('.fab-chat'); // the floating button; other Chat buttons (e.g. in the FAQ) share its handler
  var chatOpener = null;
  var chatPanel = $('#chat-panel');
  var liveChat = !!(CHAT.tawkPropertyId && CHAT.tawkWidgetId);
  var tawkState = 'idle'; // idle | loading | ready | failed
  function setPanel(open, focusBack) {
    if (!chatPanel || !chatBtn) return;
    chatPanel.hidden = !open;
    chatBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { var first = chatPanel.querySelector('.ca-chips button, .ca-form input, .cp-list a'); if (first) first.focus({ preventScroll: true }); }
    else if (focusBack) (chatOpener || chatBtn).focus();
  }
  function openTawk() {
    var T = window.Tawk_API;
    if (tawkState === 'ready' && T) { T.showWidget(); T.maximize(); return; }
    if (tawkState === 'loading') return;
    tawkState = 'loading';
    chatBtn.classList.add('is-loading');
    chatBtn.setAttribute('aria-busy', 'true');
    window.Tawk_API = T = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();
    var done = function () { chatBtn.classList.remove('is-loading'); chatBtn.removeAttribute('aria-busy'); };
    T.onLoad = function () { tawkState = 'ready'; done(); T.showWidget(); T.maximize(); };
    T.onChatMinimized = function () { T.hideWidget(); };
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://embed.tawk.to/' + encodeURIComponent(CHAT.tawkPropertyId) + '/' + encodeURIComponent(CHAT.tawkWidgetId);
    s.charset = 'UTF-8';
    s.setAttribute('crossorigin', '*');
    s.onerror = function () { tawkState = 'failed'; done(); setPanel(true); };
    document.head.appendChild(s);
  }
  on('chatToggle', function (e) {
    if (e) { e.stopPropagation(); chatOpener = e.currentTarget; } // stop the outside-click handler closing it straight away
    if (liveChat && tawkState !== 'failed') { openTawk(); return; }
    setPanel(chatPanel.hidden);
  });
  on('chatClose', function () { setPanel(false, true); });
  if (chatPanel) {
    $$('[data-chat-close]', chatPanel).forEach(function (a) { a.addEventListener('click', function () { setPanel(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !chatPanel.hidden) setPanel(false, true); });
    document.addEventListener('click', function (e) { if (!chatPanel.hidden && !e.target.closest('#fab')) setPanel(false); });
  }

  /* ---------- Top bar: dismiss and remember for 14 days ---------- */
  var topbar = $('#topbar');
  on('dismissTopbar', function () {
    if (!topbar) return;
    try { localStorage.setItem('auzbright-topbar-dismissed', String(Date.now())); } catch (e) {}
    var logo = $('#site-nav a');
    if (reduceMotion) { topbar.hidden = true; if (logo) logo.focus(); return; }
    topbar.style.maxHeight = topbar.offsetHeight + 'px';
    void topbar.offsetHeight;
    topbar.classList.add('closing');
    topbar.style.maxHeight = '0px';
    setTimeout(function () { topbar.hidden = true; if (logo) logo.focus({ preventScroll: true }); }, 320);
  });

  /* ---------- Scroll reveal ----------
     Blocks below the fold fade up as they enter the screen; cards in a grid stagger.
     Content already on screen at load is left alone (no flash), nothing is hidden
     without JS, and "reduce motion" turns it off. Classes are removed once the
     animation ends so each element's own hover transitions come back. */
  (function () {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    var GRID = '.g-2,.g-3,.g-4,.g-sav,.g-split,.g-half,.ev-grid,.g-foot,.faq-list,.post-side,.pager';
    var groups = [];
    function kids(el) { return Array.prototype.slice.call(el.children); }
    function sameTagList(el) {
      var c = kids(el);
      return c.length >= 4 && c.every(function (x) { return x.tagName === c[0].tagName; });
    }
    function addBlock(el) {
      if (el.matches('script,style')) return;
      if (el.matches(GRID)) {
        // grid cells reveal as one staggered group; a column holding a list
        // of like items (e.g. the FAQ questions) staggers those items instead
        var cells = [];
        kids(el).forEach(function (c) { if (sameTagList(c)) groups.push(kids(c)); else cells.push(c); });
        if (cells.length) groups.push(cells);
      } else if (el.children.length === 1 && el.firstElementChild.matches(GRID)) {
        groups.push(kids(el.firstElementChild));
      } else if (el.matches('.post-main')) {
        // a whole article is far taller than the screen: reveal only its cover image
        var cover = el.querySelector(':scope > .post-cover');
        if (cover) groups.push([cover]);
      } else {
        // text blocks that hold a list of specs or tick points: the list items stagger
        var inner = el.querySelector(':scope > .pg-specs, :scope > .pg-ticks');
        if (inner && inner.children.length > 1) {
          groups.push(kids(el).filter(function (c) { return c !== inner; }));
          groups.push(kids(inner));
        } else groups.push([el]);
      }
    }
    $$('main > section, main > .post-sec, footer').forEach(function (root) {
      var wrap = root.querySelector(':scope > .wrap');
      if (!wrap) { addBlock(root); return; }
      if (wrap.matches(GRID)) addBlock(wrap); else kids(wrap).forEach(addBlock);
      kids(root).forEach(function (c) { if (c !== wrap) addBlock(c); }); // e.g. the partner marquee
    });

    var fold = window.innerHeight * 0.92;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        // blocks taller than the screen never reach the ratio, so also accept a good slice of the screen
        if (!en.isIntersecting || (en.intersectionRatio < 0.08 && en.intersectionRect.height < window.innerHeight * 0.2)) return;
        var el = en.target;
        io.unobserve(el);
        el.classList.add('in');
        var delay = parseFloat(el.style.transitionDelay) || 0;
        setTimeout(function () {
          el.classList.remove('reveal', 'in');
          el.style.transitionDelay = '';
        }, delay * 1000 + 900);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: [0, 0.02, 0.08] });

    groups.forEach(function (g) {
      g.forEach(function (el, i) {
        if (getComputedStyle(el).display === 'contents') return; // no box of its own to animate
        if (el.getBoundingClientRect().top < fold) return; // already visible: leave it
        el.classList.add('reveal');
        if (el.matches('.photo') || el.querySelector(':scope > img')) el.classList.add('reveal-img');
        if (i) el.style.transitionDelay = Math.min(i * 0.08, 0.48) + 's';
        io.observe(el);
      });
    });
    // Anything jumped past (anchor links, fast scrolling) appears at once, so
    // scrolling back up never shows blank space.
    var passTicking = false;
    window.addEventListener('scroll', function () {
      if (passTicking) return;
      passTicking = true;
      requestAnimationFrame(function () {
        passTicking = false;
        $$('.reveal:not(.in)').forEach(function (el) {
          if (el.getBoundingClientRect().bottom < 0) {
            io.unobserve(el);
            el.style.transition = 'none';
            el.classList.remove('reveal');
            el.style.transitionDelay = '';
            requestAnimationFrame(function () { el.style.transition = ''; });
          }
        });
      });
    }, { passive: true });
    window.addEventListener('beforeprint', function () {
      $$('.reveal').forEach(function (el) { el.classList.add('in'); });
    });
  })();

  /* ---------- Count-up numbers ----------
     Elements with data-count-to count from 0 when they come into view (ease-out, 1.6s).
     The real number stays in the HTML (and in an .sr-only copy for screen readers), so
     without JS, with reduced motion, or if already on screen at load, it simply shows. */
  $$('[data-count-to]').forEach(function (el) {
    var to = parseInt(el.getAttribute('data-count-to'), 10);
    if (isNaN(to) || reduceMotion || !('IntersectionObserver' in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    el.textContent = '0';
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      setTimeout(function () { // let the stat's reveal fade begin first
        var start = null, dur = 1600;
        (function step(t) {
          if (t === undefined) { requestAnimationFrame(step); return; }
          if (start === null) start = t;
          var p = Math.min(1, (t - start) / dur);
          el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en-AU');
          if (p < 1) requestAnimationFrame(step);
        })();
      }, 250);
    }, { threshold: 0.6 });
    io.observe(el);
  });

  /* ---------- Contact page form ----------
     Validates in the page, then either sends the lead with window.auzLead (success is only
     shown when the server answers OK) or, with no lead URL set, opens an email to
     CONTACT_EMAIL with the details filled in and says so. */
  var cform = $('#contact-form');
  if (cform) {
    var cstatus = $('#ct-status');
    var cbtn = $('.ct-submit', cform);
    var fld = function (id) { return document.getElementById(id); };
    var setErr = function (input, errId, bad) {
      var err = fld(errId);
      if (err) err.hidden = !bad;
      if (input) {
        input.setAttribute('aria-invalid', bad ? 'true' : 'false');
        var desc = (input.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== errId; });
        if (bad) desc.push(errId);
        if (desc.length) input.setAttribute('aria-describedby', desc.join(' ')); else input.removeAttribute('aria-describedby');
      }
      return bad;
    };
    var showStatus = function (kind, html) {
      cstatus.className = 'ct-status ' + kind;
      cstatus.innerHTML = html;
      cstatus.hidden = false;
    };
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var validate = function () {
      var name = fld('ct-name'), email = fld('ct-email'), phone = fld('ct-phone'), pc = fld('ct-postcode'),
          type = fld('ct-type'), msg = fld('ct-message'), consent = fld('ct-consent');
      var ev = email.value.trim(), pv = phone.value.replace(/[\s()+-]/g, '');
      var bad = [];
      if (setErr(name, 'ct-name-err', name.value.trim().length < 2)) bad.push(name);
      if (setErr(email, 'ct-email-err', ev !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev))) bad.push(email);
      if (setErr(phone, 'ct-phone-err', pv !== '' && !/^(61|0)?[2-478]\d{8}$/.test(pv))) bad.push(phone);
      var none = ev === '' && pv === '';
      setErr(null, 'ct-contact-err', none);
      if (none) { email.setAttribute('aria-invalid', 'true'); bad.push(email); }
      if (setErr(pc, 'ct-postcode-err', pc.value.trim() !== '' && !/^\d{4}$/.test(pc.value.trim()))) bad.push(pc);
      if (setErr(type, 'ct-type-err', !type.value)) bad.push(type);
      if (setErr(msg, 'ct-message-err', msg.value.trim().length < 10)) bad.push(msg);
      if (setErr(consent, 'ct-consent-err', !consent.checked)) bad.push(consent);
      return bad;
    };
    // Clear a field's error as soon as it's fixed
    $$('input, select, textarea', cform).forEach(function (el) {
      el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', function () {
        if (el.getAttribute('aria-invalid') === 'true') validate();
      });
    });
    // ?enquiry=warranty (e.g. from "Claim Warranty") preselects the topic
    var topic = { warranty: 'Existing installation or warranty', quote: 'Get a quote', eligibility: 'Check incentive eligibility' }[new URLSearchParams(location.search).get('enquiry')];
    if (topic) fld('ct-type').value = topic;
    fld('ct-postcode').addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });

    cform.addEventListener('submit', function (e) {
      e.preventDefault();
      cstatus.hidden = true;
      var bad = validate();
      if (bad.length) {
        bad[0].focus();
        showStatus('bad', 'Please check the highlighted fields.');
        return;
      }
      var data = {
        name: fld('ct-name').value.trim(),
        email: fld('ct-email').value.trim(),
        phone: fld('ct-phone').value.trim(),
        postcode: fld('ct-postcode').value.trim(),
        suburb: fld('ct-postcode').dataset.suburb || '',
        enquiryType: fld('ct-type').value,
        upgrade: fld('ct-upgrade').value,
        message: fld('ct-message').value.trim(),
        consent: true,
        // The same form is on several pages; say which one in Zoho
        source: /\/claim-warranty\/$/.test(location.pathname) ? 'Warranty claim page'
          : /\/enquire-now\/$/.test(location.pathname) ? 'Enquire now page'
          : /\/contact\/$/.test(location.pathname) ? 'Contact page' : 'Enquiry form'
      };
      var first = esc(data.name.split(' ')[0]);
      if (fld('ct-website').value) { showStatus('ok', 'Thanks, ' + first + '. Your message has been sent.'); cform.reset(); return; } // likely a bot

      if (!lead.enabled) {
        var lines = [
          'Name: ' + data.name,
          data.email ? 'Email: ' + data.email : '',
          data.phone ? 'Phone: ' + data.phone : '',
          data.postcode ? 'Postcode: ' + data.postcode : '',
          'Enquiry: ' + data.enquiryType,
          data.upgrade ? 'Upgrade: ' + data.upgrade : '',
          '',
          data.message
        ].filter(function (l, i) { return l !== '' || i === 6; });
        var href = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent('Website enquiry: ' + data.enquiryType) + '&body=' + encodeURIComponent(lines.join('\n'));
        window.location.href = href;
        showStatus('info', 'Your email app should now open with your message ready to send to <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>. If nothing opens, email us directly or call <a href="tel:0386095195">03 8609 5195</a>.');
        return;
      }

      cbtn.setAttribute('aria-busy', 'true');
      cbtn.disabled = true;
      lead.send({
        source: data.source,
        name: data.name,
        email: data.email,
        phone: data.phone,
        postcode: data.postcode,
        suburb: data.suburb,
        enquiryType: data.enquiryType,
        product: data.upgrade,
        message: data.message
      })
        .then(function () {
          showStatus('ok', 'Thanks, ' + first + '. Your message has been sent and our team will be in touch.');
          cform.reset();
        })
        .catch(function () {
          showStatus('bad', 'Sorry, your message couldn’t be sent. Please call <a href="tel:0386095195">03 8609 5195</a> or email <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>.');
        })
        .then(function () { cbtn.removeAttribute('aria-busy'); cbtn.disabled = false; });
    });
  }

  /* ---------- Our Team: department filter ----------
     Buttons with data-team-filter show only the .tm-card items whose data-dept matches
     ("all" shows every card). Shown cards rise in, staggered; a live region announces the count. */
  var teamBtns = $$('[data-team-filter]');
  if (teamBtns.length) {
    var teamCards = $$('.tm-grid > .tm-card');
    var teamCount = $('#tm-count');
    teamBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.getAttribute('aria-pressed') === 'true') return;
        var key = btn.getAttribute('data-team-filter');
        teamBtns.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        var shown = 0;
        teamCards.forEach(function (card) {
          var match = key === 'all' || card.getAttribute('data-dept') === key;
          card.classList.remove('tm-pop', 'reveal', 'in');
          card.hidden = !match;
          if (match) {
            card.style.setProperty('--d', Math.min(shown * 0.06, 0.42) + 's');
            void card.offsetWidth; // restart the animation
            card.classList.add('tm-pop');
            shown++;
          }
        });
        if (teamCount) {
          var label = btn.firstChild ? btn.firstChild.textContent.trim() : '';
          teamCount.textContent = key === 'all' ? 'Showing all ' + shown + ' team members' : 'Showing ' + shown + ' ' + label + ' team members';
        }
      });
    });
  }

  /* ---------- Card spotlight (mouse only; CSS shows it on hover) ---------- */
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var card = e.target.closest && e.target.closest('.svc,.why-card,.ct-way,.sav-tab,.ab-state,.pg-prod,.post-card,.pg-rv,.pg-specs > div,.tm-card');
    if (!card) return;
    var r = card.getBoundingClientRect();
    card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    card.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ---------- Footer year ---------- */
  $$('footer span').forEach(function (s) { if (/^© \d{4} Auzbright/.test(s.textContent)) s.textContent = s.textContent.replace(/\d{4}/, String(new Date().getFullYear())); });
})();
