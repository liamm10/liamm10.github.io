/* =========================================================
   Liam Mackenzie - portfolio
   Shared behaviour for every page. Loaded with `defer`, so the
   document is parsed before this runs. No framework, no build step.
   ========================================================= */

/* The site used to be one page with #page-<name> links (e.g. /#page-cpq).
   Send those to the real page, so a link shared before the split still
   lands in the right place. */
(function () {
  var routes = {
    home: '/', cpq: '/work/proposify-cpq/', editor: '/work/proposify-editor/',
    ownly: '/work/ownly/', freelance: '/freelance/', sound: '/sound/',
    about: '/about/', contact: '/contact/'
  };
  var m = (location.hash || '').match(/^#page-([a-z]+)$/);
  if (m && routes[m[1]]) location.replace(routes[m[1]]);
})();

document.addEventListener('DOMContentLoaded', () => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const revealAll = () => {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
    document.querySelectorAll('.rw').forEach((el) => el.classList.add('in'));
  };

  // Failsafe: if anything below throws, or an observer never fires,
  // force everything visible rather than leaving a blank page.
  window.addEventListener('error', revealAll);
  setTimeout(() => {
    document.querySelectorAll('.reveal:not(.in)').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('in');
    });
    document.querySelectorAll('.rw:not(.in)').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('in');
    });
  }, 2500);

  try {

  /* ---------- word-by-word reveal ----------
     Walks text nodes so inline children (e.g. a gradient <span>)
     survive the split. Only generated .w spans get animated. */
  const splitWords = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);

    texts.forEach((node) => {
      if (!node.nodeValue.trim()) return;
      const frag = document.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach((chunk) => {
        if (!chunk) return;
        if (/^\s+$/.test(chunk)) {
          frag.appendChild(document.createTextNode(chunk));
        } else {
          const s = document.createElement('span');
          s.className = 'w';
          s.textContent = chunk;
          frag.appendChild(s);
        }
      });
      node.parentNode.replaceChild(frag, node);
    });

    root.querySelectorAll('.w').forEach((w, i) => {
      w.style.setProperty('--wd', `${i * 42}ms`);
    });
  };

  document.querySelectorAll('.rw').forEach((el) => {
    splitWords(el);
    if (reduced || !('IntersectionObserver' in window)) {
      el.classList.add('in');
      return;
    }
    if (el.dataset.rwNow !== undefined) {
      requestAnimationFrame(() => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); }
      });
    }, { threshold: 0.25 });
    io.observe(el);
  });

  /* ---------- spotlight cards ----------
     Pointer position is written to --mx/--my, which drives both the
     radial wash and the bright segment of the top hairline, so the two
     read as one light source rather than two effects.

     The rect is measured once on enter rather than on every move: a
     getBoundingClientRect per pointermove is a layout read per frame,
     and there is nothing about a hover that can change the card's box.
     If this never runs the card is still a perfectly readable bordered
     card, and the hairline simply centres itself. */
  if (!reduced && window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.sc').forEach((card) => {
      let rect = null;
      card.addEventListener('pointerenter', () => {
        rect = card.getBoundingClientRect();
      });
      card.addEventListener('pointerleave', () => {
        rect = null;
      });
      card.addEventListener('pointermove', (e) => {
        if (!rect) rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      });
    });
  }

  /* ---------- the crate: the pointer is a light source ----------
     The lattice itself is CSS. This adds the interaction the Kallax
     lab's crate variant is built around: cubes near the cursor light
     up. Cell centres are computed once per layout and cached, and a
     move only writes one custom property per cube inside a rAF, so
     there is no layout read per frame and no work at all when the
     pointer is elsewhere on the page. */
  if (!reduced && window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.hero-crate').forEach((crate) => {
      const hero = crate.parentElement;
      if (!hero) return;

      const cell = parseInt(getComputedStyle(crate).getPropertyValue('--cell'), 10) || 128;
      let cubes = [], cx = [], cy = [], rect = null, raf = 0;
      let px = -1e5, py = -1e5;

      // Before first layout the crate can measure 0x0, and building at
      // that size yields a single cube stuck in the corner. Only build at
      // a real size; the observer below catches the first real layout
      // and builds then.
      const build = () => {
        const r = crate.getBoundingClientRect();
        if (!r.width || !r.height) {
          cubes = []; cx = []; cy = [];
          crate.textContent = '';
          return;
        }
        const cols = Math.ceil(r.width / cell) + 1;
        const rows = Math.ceil(r.height / cell) + 1;
        const frag = document.createDocumentFragment();
        cubes = []; cx = []; cy = [];
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const c = document.createElement('i');
            c.className = 'cube';
            c.style.left = (x * cell) + 'px';
            c.style.top = (y * cell) + 'px';
            frag.appendChild(c);
            cubes.push(c);
            cx.push(x * cell + cell / 2);
            cy.push(y * cell + cell / 2);
          }
        }
        crate.textContent = '';
        crate.appendChild(frag);
      };

      // Proximity falls off over roughly two cubes, so a handful light
      // at once and the pool moves with the cursor rather than blinking
      // cube to cube.
      const reach = cell * 2.4;
      const paint = () => {
        raf = 0;
        for (let i = 0; i < cubes.length; i++) {
          const dx = cx[i] - px, dy = cy[i] - py;
          const d = Math.sqrt(dx * dx + dy * dy);
          cubes[i].style.setProperty('--p', d > reach ? '0' : (1 - d / reach).toFixed(3));
        }
      };
      const schedule = () => { if (!raf) raf = requestAnimationFrame(paint); };

      hero.addEventListener('pointerenter', () => { rect = crate.getBoundingClientRect(); });
      hero.addEventListener('pointerleave', () => {
        rect = null; px = py = -1e5; schedule();
      });
      hero.addEventListener('pointermove', (e) => {
        if (!rect) rect = crate.getBoundingClientRect();
        px = e.clientX - rect.left;
        py = e.clientY - rect.top;
        schedule();
      });

      // One code path covers both reasons the crate changes size: the
      // window resizing, and the crate going from 0x0 to its real size
      // on first layout. The first real measurement
      // builds immediately, so the cubes are live before the pointer
      // can reach them; every later change debounces as before.
      let resizeTimer = 0;
      const rebuild = () => {
        if (!cubes.length) { build(); rect = null; return; }
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { build(); rect = null; }, 200);
      };
      if ('ResizeObserver' in window) {
        new ResizeObserver(rebuild).observe(crate);
      } else {
        window.addEventListener('resize', rebuild);
      }

      build();
    });
  }

  /* ---------- staggered scroll reveal ---------- */
  const items = document.querySelectorAll('.reveal');
  if (items.length) {
    if (reduced || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in'));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.filter((e) => e.isIntersecting).forEach((entry, i) => {
          entry.target.style.setProperty('--d', `${Math.min(i, 4) * 90}ms`);
          entry.target.classList.add('in');
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      items.forEach((el) => io.observe(el));
    }
  }

  /* ---------- helpers ---------- */
  const money = (n) => '$' + n.toLocaleString('en-US');
  const bump = (el) => {
    if (reduced || !el) return;
    el.classList.remove('bump');
    void el.offsetWidth; // restart the transition
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 320);
  };

  /* ---------- live Build & Price configurator ---------- */
  document.querySelectorAll('.mock-config[data-interactive]').forEach((cfg) => {
    const base = parseInt(cfg.dataset.base, 10) || 0;
    const out = cfg.querySelector('.price-total .num');

    const recalc = () => {
      let total = base;
      cfg.querySelectorAll('.option-row.selected').forEach((row) => {
        total += parseInt(row.dataset.price, 10) || 0;
      });
      out.textContent = money(total);
      bump(out);
    };

    cfg.querySelectorAll('.option-group').forEach((group) => {
      group.querySelectorAll('.option-row').forEach((row) => {
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');
        const choose = () => {
          group.querySelectorAll('.option-row').forEach((r) => r.classList.remove('selected'));
          row.classList.add('selected');
          recalc();
        };
        row.addEventListener('click', choose);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); }
        });
      });
    });

    recalc();
  });

  /* ---------- toggleable optional line items (pricing table) ---------- */
  document.querySelectorAll('table[data-pricing]').forEach((table) => {
    const out = table.parentElement.querySelector('.subtotal-val');
    if (!out) return;
    const discount = parseFloat(table.dataset.discount || '0');

    const recalc = () => {
      let sum = 0;
      table.querySelectorAll('tr[data-price]').forEach((row) => {
        const optional = row.hasAttribute('data-optional');
        if (!optional || row.classList.contains('on')) {
          sum += parseInt(row.dataset.price, 10) || 0;
        }
      });
      out.textContent = 'Subtotal ' + money(Math.round(sum * (1 - discount)));
      bump(out);
    };

    table.querySelectorAll('tr[data-optional]').forEach((row) => {
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      const toggle = () => {
        row.classList.toggle('on');
        const on = row.classList.contains('on');
        // The line always shows what it would cost. Only whether it counts
        // toward the subtotal changes, which the unselected styling carries.
        recalc();
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });

    recalc();
  });

  } catch (err) {
    // Never let a scripting failure hide the content.
    revealAll();
    console.error('portfolio init failed:', err);
  }
});

/* About dropdown: click/tap toggles, Escape or a click elsewhere closes,
   and following any link closes it so it never lingers over a new page. */
(function () {
  var dds = document.querySelectorAll('.site-nav .dd');
  function closeAll(except) {
    dds.forEach(function (dd) {
      if (dd === except) return;
      dd.classList.remove('open');
      dd.querySelector('.dd-btn').setAttribute('aria-expanded', 'false');
    });
  }
  dds.forEach(function (dd) {
    var btn = dd.querySelector('.dd-btn');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !dd.classList.contains('open');
      closeAll(dd);
      dd.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    dd.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { closeAll(); if (document.activeElement) document.activeElement.blur(); });
    });
  });
  document.addEventListener('click', function () { closeAll(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeAll(); }
  });
  window.addEventListener('hashchange', function () { closeAll(); });
})();

/* Phone menu: a hamburger bubble that shows and hides the nav links.
   Added here rather than in each page's markup, so pages without
   scripting keep their links laid out in a row. The CSS only folds the
   links away on narrow screens, so on desktop the button stays hidden. */
(function () {
  var nav = document.querySelector('.site-nav');
  if (!nav) return;
  var wrap = nav.querySelector('.wrap');
  var links = nav.querySelector('.links');
  if (!wrap || !links) return;
  links.id = links.id || 'site-links';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nav-toggle';
  btn.setAttribute('aria-controls', links.id);
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', 'Menu');
  btn.innerHTML = '<span class="bars" aria-hidden="true"></span>';
  wrap.appendChild(btn);
  function set(open) {
    nav.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
  }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    set(!nav.classList.contains('menu-open'));
  });
  links.addEventListener('click', function (e) {
    if (e.target.closest('a')) set(false);
  });
  document.addEventListener('click', function (e) {
    if (!links.contains(e.target)) set(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('menu-open')) { set(false); btn.focus(); }
  });
  window.addEventListener('hashchange', function () { set(false); });
  window.matchMedia('(min-width:561px)').addEventListener('change', function (m) { if (m.matches) set(false); });
})();

/* Mail links. Hosted as its own page, a mailto: link opens the visitor's
   mail app and this stays out of the way apart from also copying the
   address. Inside a sandboxed frame (the Claude preview is one) the frame
   is not allowed to hand off to a mail app, and following the link
   blanks the page instead. There the navigation is cancelled and the
   address is copied, so a click is never a dead end or a blank screen. */
(function () {
  var toast, timer;
  function show(addr, framed) {
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.innerHTML = (framed ? 'Email address copied: ' : 'Opening your mail app. Address copied: ') + '<b></b>';
    toast.querySelector('b').textContent = addr;
    toast.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(function () { toast.classList.remove('show'); }, 3200);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!a) return;
    var addr = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]);
    var framed = false;
    try { framed = window.self !== window.top; } catch (err) { framed = true; }
    if (framed) e.preventDefault();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).catch(function () {});
      }
    } catch (err) {}
    show(addr, framed);
  });
})();

/* Enquiry form. The site is static, so there is nowhere to post to.
   Without scripting the form's own mailto: action still opens a mail
   app. With it, the fields are laid out as a readable email first, then
   handed to the mail-link handler above as a real link click, so the
   form gets the same copy-and-toast behaviour as every other mail link. */
(function () {
  document.querySelectorAll('form[data-mailto]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var field = function (n) { return form.elements.namedItem(n).value.trim(); };
      var body = field('message') + '\n\n' + field('name') + '\n' + field('email');
      var a = document.createElement('a');
      a.href = 'mailto:' + form.dataset.mailto +
        '?subject=' + encodeURIComponent(form.dataset.subject) +
        '&body=' + encodeURIComponent(body);
      a.hidden = true;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  });
})();

/* Chat. A bar at the bottom of the page that opens into a panel where
   visitors can ask about the work.

   Questions go to the chat server (the portfolio-chat Cloudflare Worker),
   which asks Claude and streams the answer back as it's written. A local
   copy of the site uses the server running on this Mac (npm run dev in
   portfolio-chat/chat). The live site only shows the chat once LIVE_URL is
   filled in, so pushing this file before the server is deployed shows no
   chat at all. */
(function () {
  var isLocal = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var LIVE_URL = 'https://portfolio-chat.liamjonese.workers.dev/chat'; // the deployed chat server; '' hides the chat on the live site
  var CHAT_URL = isLocal ? 'http://' + (location.hostname || 'localhost') + ':8787/chat' : LIVE_URL;
  if (!CHAT_URL) return;

  var NOTE = 'AI answers can be wrong. Chats may be saved and go to an outside AI service.';
  var GREETING = 'Hi, I\'m an AI assistant that knows Liam\'s work. Ask about projects, experience or freelancing.';
  var ROLES = 'What roles is Liam looking for?';
  var PROJECT = 'Tell me about a recent project';
  var WRONG = 'What\'s something that didn\'t work?';
  var UNREACHABLE = 'Sorry, the chat can\'t be reached right now. You can reach Liam from the [Contact page](/contact/).';

  // Sends the conversation and calls onText with the answer so far as it
  // streams in. Resolves with the whole answer. Rejects with a message for
  // the visitor: the server's own (a daily limit, say) or UNREACHABLE.
  function reply(messages, onText) {
    function fail(message) {
      var e = new Error(message);
      e.visitor = message;
      throw e;
    }
    return fetch(CHAT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: messages.slice(-7), sessionId: session })
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          fail(typeof data.error === 'string' ? data.error : UNREACHABLE);
        });
      }
      var reader = res.body.getReader(), decoder = new TextDecoder(), text = '';
      return (function read() {
        return reader.read().then(function (chunk) {
          if (chunk.done) return text + decoder.decode();
          text += decoder.decode(chunk.value, { stream: true });
          onText(text);
          return read();
        });
      })();
    }, function () { fail(UNREACHABLE); });
  }

  // The conversation, kept for this browser tab. `session` is a random id
  // that lets the chat log group one visitor's questions together. It says
  // nothing about who they are, and a new tab starts a new one.
  var KEY = 'lm-chat';
  var history = [], open = false, busy = false, session = newSession();
  function newSession() {
    try { return crypto.randomUUID(); } catch (e) {}
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  var root = document.createElement('section');
  root.className = 'chat';
  root.setAttribute('aria-label', 'Chat');
  root.innerHTML =
    '<div class="chat-panel" id="chat-panel" role="dialog" aria-labelledby="chat-title" hidden>' +
      '<div class="chat-head"><h2 id="chat-title">Ask about Liam</h2>' +
        '<button type="button" class="chat-close" aria-label="Close chat"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button></div>' +
      '<div class="chat-log" role="log" tabindex="0" aria-label="Conversation"></div>' +
      '<form class="chat-form"><textarea rows="1" maxlength="500" placeholder="Ask a question" aria-label="Your question"></textarea>' +
        '<button type="submit" class="chat-send" disabled>Send</button></form>' +
      '<div class="chat-foot"><p class="chat-note"></p><span class="chat-count" aria-hidden="true">0/500</span></div>' +
    '</div>' +
    '<div class="chat-bar">' +
      '<button type="button" class="chat-open" aria-expanded="false" aria-controls="chat-panel">Ask about my work</button>' +
      '<button type="button" class="chat-chip">Roles</button>' +
      '<button type="button" class="chat-chip">Projects</button>' +
    '</div>';

  var $ = function (s) { return root.querySelector(s); };
  var panel = $('.chat-panel'), bar = $('.chat-bar'), opener = $('.chat-open'), log = $('.chat-log');
  var form = $('.chat-form'), input = $('textarea'), send = $('.chat-send');
  $('.chat-note').textContent = NOTE;

  // Text is only ever added as text. The one bit of formatting is a link,
  // and only paths on this site become links: [label](/path), or a bare
  // page path like /contact/ that the AI forgot to label. Stray **bold**
  // markers are dropped rather than shown.
  function fill(el, text) {
    text = text.replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, '$1');
    var re = /\[([^\]]+)\]\((\/(?!\/)[^)\s\\]*)\)|(\/(?:contact|about|freelance|websites|sound|work\/[a-z0-9-]+)\/)(?![\w\/])/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m[3] && m.index > 0 && !/[\s(]/.test(text.charAt(m.index - 1))) continue;
      el.appendChild(document.createTextNode(text.slice(last, m.index)));
      var a = document.createElement('a');
      a.href = m[2] || m[3];
      a.textContent = m[1] || m[3];
      el.appendChild(a);
      last = re.lastIndex;
    }
    el.appendChild(document.createTextNode(text.slice(last)));
  }
  function add(role, text) {
    var p = document.createElement('p');
    p.className = 'chat-msg ' + role;
    if (role === 'user') p.textContent = text; else fill(p, text);
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
    return p;
  }
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ open: open, history: history.slice(-20), session: session })); } catch (e) {}
  }
  function set(next) {
    open = next;
    panel.hidden = !open;
    bar.hidden = open;
    opener.setAttribute('aria-expanded', String(open));
    if (open) log.scrollTop = log.scrollHeight;
    save();
  }
  // Closing hands focus back to whatever on the page opened the panel.
  var from = null;
  function close() {
    set(false);
    var back = from && from.offsetParent ? from : opener;
    from = null;
    back.focus({ preventScroll: true });
  }
  var count = $('.chat-count');
  function size() {
    count.textContent = input.value.length + '/500';
    count.classList.toggle('full', input.value.length >= 450);
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    send.disabled = busy || !input.value.trim();
  }
  function ask(text) {
    if (busy || !text) return;
    var s = $('.chat-suggs');
    if (s) s.remove();
    busy = true;
    size();
    add('user', text);
    history.push({ role: 'user', content: text });
    save();
    suggest(text);
    var wait = add('wait', 'Looking through Liam\'s work…');
    var bubble = null, sofar = '';
    // Redraws the answer as it grows. aria-busy asks screen readers to wait
    // for the finished answer instead of reading out every few words.
    function show(t) {
      var atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
      if (!bubble) {
        wait.remove();
        bubble = add('bot', '');
        bubble.setAttribute('aria-busy', 'true');
      }
      bubble.textContent = '';
      fill(bubble, t);
      if (atEnd) log.scrollTop = log.scrollHeight;
    }
    reply(history, function (t) { sofar = t; show(t); }).then(function (answer) {
      show(answer);
      history.push({ role: 'assistant', content: answer });
    }, function (err) {
      var note = (err && err.visitor) || UNREACHABLE;
      if (sofar) {
        show(sofar + '\n\n' + note);
        history.push({ role: 'assistant', content: sofar });
      } else {
        show(note);
        history.pop(); // the question got no answer, so it isn't sent again
      }
    }).then(function () {
      bubble.removeAttribute('aria-busy');
      busy = false;
      size();
      save();
    });
  }

  opener.addEventListener('click', function () { set(true); input.focus({ preventScroll: true }); });
  root.querySelectorAll('.chat-chip').forEach(function (chip, i) {
    chip.addEventListener('click', function () { set(true); log.focus({ preventScroll: true }); ask(i ? PROJECT : ROLES); });
  });
  $('.chat-close').addEventListener('click', close);
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) { e.stopPropagation(); close(); }
  });
  input.addEventListener('input', size);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (busy || !text) return;
    input.value = '';
    ask(text);
  });
  // On a phone the panel covers most of the page, so following a link
  // folds it away to show where the link went.
  log.addEventListener('click', function (e) {
    if (e.target.closest('a') && window.matchMedia('(max-width:560px)').matches) set(false);
  });

  var saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
  if (saved && typeof saved.session === 'string') session = saved.session;
  add('bot', GREETING);
  if (saved && Array.isArray(saved.history) && saved.history.length) {
    history = saved.history;
    history.forEach(function (m) { add(m.role === 'user' ? 'user' : 'bot', String(m.content)); });
  } else {
    var suggs = document.createElement('div');
    suggs.className = 'chat-suggs';
    [ROLES, PROJECT, WRONG].forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chat-sugg';
      b.textContent = q;
      b.addEventListener('click', function () { log.focus({ preventScroll: true }); ask(q); });
      suggs.appendChild(b);
    });
    log.appendChild(suggs);
  }
  document.body.appendChild(root);
  document.documentElement.classList.add('has-chat');

  // Ways into the chat from the page itself. [data-chat-open] is a phrase
  // that becomes a button once there is a chat to open. [data-chat-ask] is
  // a section of suggested questions: three show at a time, and one that
  // has been asked makes way for the next.
  document.querySelectorAll('[data-chat-open]').forEach(function (span) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chat-link';
    b.setAttribute('aria-haspopup', 'dialog');
    b.textContent = span.textContent;
    b.addEventListener('click', function () { from = b; set(true); input.focus({ preventScroll: true }); });
    span.replaceWith(b);
  });
  var asks = [].slice.call(document.querySelectorAll('[data-chat-ask] .chat-sugg'));
  asks.forEach(function (b) {
    b.addEventListener('click', function () {
      var q = b.textContent.trim();
      from = b;
      set(true);
      if (busy) { input.value = q; size(); input.focus({ preventScroll: true }); return; }
      log.focus({ preventScroll: true });
      ask(q);
    });
  });
  function suggest(asked) {
    var left = 3;
    asks.forEach(function (b) {
      var q = b.textContent.trim();
      if (q === asked) b.dataset.asked = '';
      b.parentNode.hidden = 'asked' in b.dataset || left-- <= 0;
    });
  }
  history.forEach(function (m) { if (m.role === 'user') suggest(m.content); });
  suggest();
  document.querySelectorAll('[data-chat-ask]').forEach(function (s) { s.hidden = false; });

  if (saved && saved.open) set(true);
})();
