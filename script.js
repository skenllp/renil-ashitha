/* Renil & Ashitha — Wedding Invitation
   Vanilla JS. Sections: config · intro (video + CSS fallback) ·
   reveal · countdown · calendar · share · navigation. */
(() => {
  'use strict';

  /* ───────────── CONFIG — safe to edit ───────────── */
  const CONFIG = {
    // Public URL used when guests share. Leave '' to read <meta property="og:url"> from index.html.
    siteUrl: '',
    // Exact Google Maps links. Leave '' to keep the Maps *search* links already in index.html.
    maps: { wedding: 'https://maps.app.goo.gl/WVxvYwBAz1xa7MiY8?g_st=aw', weddingReception: 'https://maps.app.goo.gl/WVxvYwBAz1xa7MiY8?g_st=aw' },
    // Play the opening video's own audio. Off: the background music plays instead.
    videoSound: false,
    // Background music (the <audio id="music"> file in index.html). Starts when the guest
    // taps "Open Invitation" / "Skip Intro"; the round button toggles it. Loops.
    music: { enabled: true, volume: 0.6, fadeMs: 2200 },
    // Optional WhatsApp number (digits with country code, e.g. '919876543210') for guest wishes.
    // Leave '' to open WhatsApp with the wish text so the guest can pick the recipient.
    wishesPhone: '',
    // Seconds to hold on the video's last frame (names on the card) before the invitation appears.
    cardHold: 1.8,

    /* ── WEDDING CEREMONY ── */
    // Monday, 28 December 2026, 11:00 AM India Standard Time (UTC+05:30). Absolute instant → timezone-safe.
    eventStart: '2026-12-28T11:00:00+05:30',
    calendar: {
      title: 'Wedding of Renil Samuel John & Ashitha Reji',
      location: "St. Mary's Syrian Orthodox Church, Kottoor, Kaviyoor, Thiruvalla",
      description: "Wedding Ceremony at 11:00 AM, St. Mary's Syrian Orthodox Church, Kottoor, Kaviyoor, Thiruvalla. Followed by reception at Auditorium of St. Mary's Syrian Orthodox Church, Kottoor, Kaviyoor, Thiruvalla. Location: https://maps.app.goo.gl/WVxvYwBAz1xa7MiY8?g_st=aw"
    }
  };

  const d = document, html = d.documentElement, body = d.body;
  const $ = id => d.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const intro = $('intro'), main = $('invite'), video = $('introVideo'), stage = $('stage');
  const openBtn = $('openBtn'), skipBtn = $('skipBtn');
  const SEEN_KEY = 'ra-intro-seen';
  const store = {
    get() { try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch (e) { return false; } },
    set() { try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) {} }
  };
  let started = false, finished = false, videoBroken = false;

  /* ───────────── background music ───────────── */
  const music = $('music'), musicBtn = $('musicBtn');
  const MUSIC_OFF = 'ra-music-off';
  const Music = (() => {
    const ok = CONFIG.music.enabled && music && musicBtn;
    let fadeRaf = 0, wantPlaying = false, hiddenPause = false;
    const pref = { off() { try { return sessionStorage.getItem(MUSIC_OFF) === '1'; } catch (e) { return false; } },
                   set(v) { try { v ? sessionStorage.setItem(MUSIC_OFF, '1') : sessionStorage.removeItem(MUSIC_OFF); } catch (e) {} } };
    const ui = on => { musicBtn.setAttribute('aria-pressed', on); musicBtn.setAttribute('aria-label', on ? 'Pause music' : 'Play music'); };
    function fade(to, ms, done) {
      cancelAnimationFrame(fadeRaf);
      const from = music.volume, t0 = performance.now();
      const step = t => {
        const k = Math.min(1, (t - t0) / ms);
        try { music.volume = from + (to - from) * k; } catch (e) {}
        if (k < 1) fadeRaf = requestAnimationFrame(step); else if (done) done();
      };
      fadeRaf = requestAnimationFrame(step);
    }
    function play() {                      // call from a tap/click/key handler
      if (!ok) return;
      wantPlaying = true; pref.set(false); ui(true);
      try { music.volume = 0; } catch (e) {}
      const p = music.play();
      const fadeIn = () => fade(CONFIG.music.volume, CONFIG.music.fadeMs);
      if (p && p.then) p.then(fadeIn).catch(() => { wantPlaying = false; ui(false); }); else fadeIn();
    }
    function pause(byUser) {
      if (!ok) return;
      wantPlaying = false; ui(false); if (byUser) pref.set(true);
      fade(0, 500, () => music.pause());
    }
    if (ok) {
      musicBtn.addEventListener('click', () => (music.paused || !wantPlaying) ? play() : pause(true));
      music.addEventListener('pause', () => { if (!hiddenPause && !wantPlaying) ui(false); });
      d.addEventListener('visibilitychange', () => {           // pause in background tabs, resume on return
        if (d.hidden) { if (!music.paused) { hiddenPause = true; music.pause(); } }
        else if (hiddenPause) { hiddenPause = false; if (wantPlaying) music.play().catch(() => ui(false)); }
      });
    }
    return {
      start() { if (ok && !pref.off()) play(); },
      show() {
        if (!ok) return;
        musicBtn.hidden = false;
        if (music.paused && !pref.off()) {
          // returning visit (intro skipped, no tap yet): start on the guest's first tap anywhere
          const first = e => {
            if (e.target.closest && e.target.closest('#musicBtn')) return;
            if (music.paused && !pref.off()) play();
          };
          d.addEventListener('pointerdown', first, { once: true, capture: true });
          d.addEventListener('keydown', first, { once: true, capture: true });
        }
      }
    };
  })();

  const two = n => String(n).padStart(2, '0');
  const shareText = 'You are warmly invited to the wedding of Renil Samuel John & Ashitha Reji.\n' +
    "Wedding Ceremony — Monday, 28 December 2026, 11:00 AM, St. Mary's Syrian Orthodox Church, Kottoor, Kaviyoor, Thiruvalla.\n" +
    "Followed by reception at Auditorium of St. Mary's Syrian Orthodox Church, Kottoor, Kaviyoor, Thiruvalla.";
  if (video) {   // remember early failures (missing file etc.) so Open can fall back instantly
    const mark = () => { videoBroken = true; };
    video.addEventListener('error', mark);
    const s0 = video.querySelector('source'); if (s0) s0.addEventListener('error', mark);
  }

  /* ───────────── scroll reveal ───────────── */
  function reveal() {
    const els = [...d.querySelectorAll('.r')];
    if (reduce || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    els.forEach(e => io.observe(e));
  }

  /* ───────────── 01 · opening intro ───────────── */
  function finish() {
    if (finished) return;
    finished = true;
    store.set();
    intro.classList.add('done');                 // cross-fade: intro opacity → 0 over the (burgundy) page
    body.classList.remove('locked');
    main.removeAttribute('inert');
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
    Music.show();
    reveal();
    setTimeout(() => { try { video.pause(); } catch (e) {} intro.hidden = true; }, 1500);
  }

  /* Resolves true once the MP4 is really playing, false if it is missing / blocked / stalls. */
  function tryVideo() {
    return new Promise(resolve => {
      if (!video || videoBroken || video.error || video.networkState === 3) { resolve(false); return; }
      let settled = false;
      const done = ok => { if (settled) return; settled = true; clearTimeout(timer); resolve(ok); };
      const timer = setTimeout(() => done(false), 6000);
      video.addEventListener('playing', () => {
        done(true);
        intro.classList.add('playing');
        // names fade onto the blank ivory card as it settles (~1.6 s before the end),
        // then the last frame is held briefly before the cross-fade to the invitation
        video.addEventListener('timeupdate', () => {
          if (video.duration && video.duration - video.currentTime < 1.6) intro.classList.add('card-in');
        });
        video.addEventListener('ended', () => { intro.classList.add('card-in'); setTimeout(finish, CONFIG.cardHold * 1000); }, { once: true });
        setTimeout(finish, ((video.duration || 12) + CONFIG.cardHold + 6) * 1000);   // absolute safety net
      }, { once: true });
      const src = video.querySelector('source');
      if (src) src.addEventListener('error', () => done(false), { once: true });
      video.addEventListener('error', () => done(false), { once: true });

      video.muted = !CONFIG.videoSound;
      const p = video.play();
      if (p && p.catch) p.catch(() => {
        // sound blocked? retry muted once; otherwise give up
        if (!video.muted) { video.muted = true; video.play().catch(() => done(false)); } else done(false);
      });
    });
  }

  function cssFallback() {
    stage.hidden = false;
    intro.classList.add('fallback');
    setTimeout(() => intro.classList.add('is-open'), 60);
    setTimeout(finish, 3400);
  }

  async function openInvitation() {
    if (started || finished) return;
    started = true;
    Music.start();                              // inside the tap → allowed to play with sound
    openBtn.disabled = true;
    intro.classList.add('opening');             // hides the opening UI
    if (reduce) { finish(); return; }           // reduced motion: no video, straight to the invitation
    const ok = await tryVideo();
    if (!ok && !finished) cssFallback();        // CSS envelope only when the video is unusable
  }

  if (html.classList.contains('skip-intro') || !intro) {
    // same tab, already seen → straight to the invitation
    if (intro) intro.hidden = true;
    body.classList.remove('locked');
    finished = true;
    Music.show();
    reveal();
  } else {
    body.classList.add('locked');
    main.setAttribute('inert', '');
    openBtn.focus({ preventScroll: true });
    openBtn.addEventListener('click', openInvitation);
    skipBtn.addEventListener('click', () => { Music.start(); finish(); });
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && !finished) { Music.start(); finish(); } });
    if (stage) stage.addEventListener('click', openInvitation);
  }

  /* ───────────── fit text inside the framed cards (never overflow the artwork) ───────────── */
  const FIT_BOXES = '.eng__in,.wcer__in,.rec__in';
  function fitBoxes() {
    d.querySelectorAll(FIT_BOXES).forEach(box => {
      const need = () => {                     // content height, ignoring reveal transforms
        let top = Infinity, bottom = -Infinity;
        for (const k of box.children) {
          if (!k.offsetHeight) continue;
          const cs = getComputedStyle(k);
          top = Math.min(top, k.offsetTop - parseFloat(cs.marginTop));
          bottom = Math.max(bottom, k.offsetTop + k.offsetHeight + parseFloat(cs.marginBottom));
        }
        return bottom - top;
      };
      let f = 1;
      box.style.setProperty('--fit', '1');
      for (let i = 0; i < 14 && need() > box.clientHeight && f > 0.68; i++) {
        f -= 0.03; box.style.setProperty('--fit', f.toFixed(2));
      }
    });
  }
  fitBoxes();
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(fitBoxes);
  addEventListener('load', fitBoxes);
  let fitT = 0;
  addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitBoxes, 150); });

  /* ───────────── venue links ───────────── */
  d.querySelectorAll('a[data-map]').forEach(a => {
    const url = CONFIG.maps[a.dataset.map];
    if (url) a.href = url;
  });

  /* ───────────── 03 · countdown to the next celebration (timezone-aware) ───────────── */
  const events = [
    { name: 'the Wedding', at: Date.parse(CONFIG.eventStart), when: '28 December 2026, 11:00 AM IST' }
  ].filter(e => !isNaN(e.at));
  const cd = { D: $('cdD'), H: $('cdH'), M: $('cdM'), S: $('cdS'), box: $('countdown'), done: $('cdDone'), label: $('cdFor') };
  let timer = null, current = null;
  function tick() {
    const now = Date.now();
    const next = events.find(e => e.at > now);
    if (!next) {
      cd.box.hidden = true; if (cd.label) cd.label.hidden = true; cd.done.hidden = false;
      clearInterval(timer);
      return;
    }
    if (next !== current) {
      current = next;
      if (cd.label) cd.label.textContent = 'Until ' + next.name;
      cd.box.setAttribute('aria-label', 'Time remaining until ' + next.name + ', ' + next.when);
    }
    const s = Math.floor((next.at - now) / 1000);
    cd.D.textContent = Math.floor(s / 86400);
    cd.H.textContent = two(Math.floor(s % 86400 / 3600));
    cd.M.textContent = two(Math.floor(s % 3600 / 60));
    cd.S.textContent = two(s % 60);
  }
  if (cd.box && events.length) { tick(); timer = setInterval(tick, 1000); }

  /* ───────────── 03 · add to calendar (.ics, start time only — no invented end) ───────────── */
  const siteUrl = () => {
    if (CONFIG.siteUrl) return CONFIG.siteUrl;
    const og = d.querySelector('meta[property="og:url"]');
    return (og && og.content) || location.href.split('#')[0];
  };
  const esc = s => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const fold = line => {                        // RFC 5545: max 75 octets per line
    const out = []; let cur = '';
    for (const ch of line) {
      if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
    }
    out.push(cur);
    return out.join('\r\n ');
  };
  const utc = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');   // 20261228T053000Z
  function downloadIcs({ uid, start, title, location, description, file }) {
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Renil and Ashitha//Invitation//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + uid + '@renil-ashitha-invitation',
      'DTSTAMP:' + utc(Date.now()),
      'DTSTART:' + utc(start),                 // start time only; deliberately no DTEND
      'SUMMARY:' + esc(title),
      'LOCATION:' + esc(location),
      'DESCRIPTION:' + esc(description),
      'URL:' + siteUrl(),
      'END:VEVENT', 'END:VCALENDAR'
    ].map(fold).join('\r\n') + '\r\n';
    const a = d.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = file;
    body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  // Wedding ceremony: 11:00 AM IST = 05:30 UTC
  $('cal').addEventListener('click', () => downloadIcs({
    uid: 'wedding-20261228', start: Date.parse(CONFIG.eventStart), ...CONFIG.calendar,
    file: 'renil-ashitha-wedding.ics'
  }));

  /* ───────────── 06 · guest wishes wall + Wishes Box form ───────────── */
  const wishesGrid = $('wishesGrid'), wishForm = $('wishForm');
  if (wishesGrid && wishForm) {
    const WISHES_KEY = 'ra-guest-wishes';
    const wishName = $('wishName'), wishText = $('wishText'), wishStatus = $('wishStatus');
    const STYLE_CYCLE = ['paper', 'wine', 'choc', 'editorial'];
    const STYLES = new Set(STYLE_CYCLE);
    const el = (tag, cls, text) => {
      const node = d.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const loadWishes = () => {
      try {
        const raw = localStorage.getItem(WISHES_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
      } catch (e) { return []; }
    };
    const saveWishes = list => {
      try { localStorage.setItem(WISHES_KEY, JSON.stringify(list.slice(-30))); } catch (e) {}
    };
    function buildWishCard({ name, text, style }) {
      const st = STYLES.has(style) ? style : 'paper';
      const card = el('blockquote', 'qcard qcard--' + st + ' r in');
      if (st === 'paper') {
        const bg = el('div', 'qcard__bg'); bg.setAttribute('aria-hidden', 'true');
        const inner = el('div', 'qcard__in');
        const mark = el('span', 'qcard__mark', '“'); mark.setAttribute('aria-hidden', 'true');
        inner.append(mark, el('p', 'qcard__txt', text), el('footer', 'qcard__by', name));
        card.append(bg, inner);
      } else if (st === 'wine') {
        const inner = el('div', 'qcard__in');
        inner.append(el('p', 'qcard__kicker', 'Guest Blessing'), el('p', 'qcard__txt', text), el('footer', 'qcard__by', name));
        card.append(inner);
      } else if (st === 'choc') {
        const inner = el('div', 'qcard__in');
        const orn = el('div', 'orn orn--xs'); orn.setAttribute('aria-hidden', 'true');
        inner.append(el('p', 'qcard__kicker', 'Warm Wishes'), el('p', 'qcard__txt', text), orn, el('footer', 'qcard__by', name));
        card.append(inner);
      } else {
        const s1 = el('div', 'sep sep--xs'); s1.setAttribute('aria-hidden', 'true');
        const s2 = el('div', 'sep sep--xs'); s2.setAttribute('aria-hidden', 'true');
        card.append(s1, el('p', 'qcard__txt', text), el('footer', 'qcard__by', name), s2);
      }
      return card;
    }
    const showStatus = (msg, err, waItem) => {
      wishStatus.hidden = !msg;
      wishStatus.textContent = msg;
      wishStatus.classList.toggle('is-err', Boolean(err));
      if (waItem) {
        const msgTxt = 'Wedding Wishes for Renil & Ashitha\nFrom: ' + waItem.name + '\n\n"' + waItem.text + '"';
        const phone = String(CONFIG.wishesPhone || '').replace(/\D/g, '');
        const base = phone ? 'https://wa.me/' + phone + '?text=' : 'https://wa.me/?text=';
        const a = el('a', 'wishform__wa', 'Send via WhatsApp');
        a.href = base + encodeURIComponent(msgTxt);
        a.target = '_blank';
        a.rel = 'noopener';
        wishStatus.appendChild(a);
      }
    };
    loadWishes().forEach(item => {
      if (item && item.name && item.text) wishesGrid.appendChild(buildWishCard(item));
    });
    wishForm.addEventListener('submit', e => {
      e.preventDefault();
      const name = wishName.value.trim();
      const text = wishText.value.trim();
      if (!name || !text) {
        showStatus('Please enter both your name and your wishes.', true);
        (!name ? wishName : wishText).focus();
        return;
      }
      const list = loadWishes();
      const item = { name, text, style: STYLE_CYCLE[list.length % STYLE_CYCLE.length] };
      list.push(item);
      saveWishes(list);
      const card = buildWishCard(item);
      wishesGrid.appendChild(card);
      wishForm.reset();
      showStatus('Thank you, ' + name + '! Your wishes have been sent.', false, item);
      card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
    });
  }

  /* ───────────── 07 · share + back to top ───────────── */
  $('share').addEventListener('click', async () => {
    const url = siteUrl();
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.share) {             // phones: native sheet (WhatsApp included)
      try { await navigator.share({ title: 'Renil & Ashitha — Wedding Invitation', text: shareText, url }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(shareText + '\n' + url), '_blank', 'noopener');
  });
  $('top').addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));

  /* ───────────── hero scroll cue ───────────── */
  const scrollCue = $('scrollCue'), heroSec = $('invitation');
  if (scrollCue && heroSec && 'IntersectionObserver' in window) {
    new IntersectionObserver(es => {
      es.forEach(e => scrollCue.classList.toggle('is-off', !e.isIntersecting || e.intersectionRatio < 0.25));
    }, { threshold: [0, 0.25] }).observe(heroSec);
  }

  /* ───────────── page dots (desktop) ───────────── */
  const dots = [...d.querySelectorAll('.dots a')];
  if (dots.length && 'IntersectionObserver' in window) {
    const map = new Map(dots.map(a => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { dots.forEach(a => a.classList.remove('on')); const a = map.get(e.target.id); if (a) a.classList.add('on'); }
    }), { rootMargin: '-45% 0px -45% 0px' });
    map.forEach((_, id) => { const s = d.getElementById(id); if (s) io.observe(s); });
  }
})();
