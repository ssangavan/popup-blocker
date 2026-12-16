(() => {
  if (window.__popupFixerLoaded) return;
  window.__popupFixerLoaded = true;

  // Each rule is a list of regexes that must ALL match the popup's text (lowercased).
  const RULES = [
    // Anti-adblock walls
    [/ad[\s-]?block/, /detect|disable|turn(ing)? off|pause|whitelist|allow|deactivat|using|enabled/],
    [/(enable|allow|turn on|disable|whitelist).{0,30}\b(ads?|advertis\w+)\b/],
    [/support (us|our (work|journalism|site))/, /(\bads\b|advertis|ad[\s-]?free|whitelist)/],

    // Paywalls / sign-up walls
    [/subscribe (now )?(to|for) (continue|keep|read|see|unlock|get|access)/],
    [/(sign|log) ?(up|in) (to|for) (continue|keep|read|see|view|unlock|access)/],
    [/(create|make|register).{0,20}(free )?account.{0,30}(continue|read|see|view|unlock|access)/],
    [/reached (your|the).{0,25}limit/],
    [/(\d+|one|two|three|four|five) (free )?(articles?|stories) (left|remaining)/],
    [/(unlock|continue reading|read (the )?(full|rest|more)|see (the )?(full|more|rest))/, /subscri|member|sign (up|in)|log in|account|premium|trial/],

    // Newsletter / engagement nags
    [/subscribe (to )?(our )?newsletter|sign up (for|to) (our|the) newsletter|join (our )?(mailing list|newsletter)/],
    [/(don'?t|do not) miss out|stay (up to date|informed)/, /subscribe|sign up|email/],
    [/get the app|download (our|the) app|open in (the )?app/],
    [/(allow|enable) notifications|(wants|would like) to send you notifications|turn on notifications/]
  ];

  const SCROLL_CLASSES = [
    'modal-open', 'no-scroll', 'noscroll', 'overflow-hidden', 'scroll-lock',
    'scroll-locked', 'is-locked', 'body-fixed', 'has-modal', 'tp-modal-open',
    'fancybox-active', 'modal-is-open'
  ];

  let settings = { enabled: true, disabledSites: [] };
  let paused = false;
  let popupCount = 0;
  let timer = null;
  let delay = 400;
  let unlockState = null;
  const hiddenEls = [];

  const siteOff = () =>
    settings.disabledSites.some(
      (s) => location.hostname === s || location.hostname.endsWith('.' + s)
    );
  const active = () => settings.enabled && !siteOff() && !paused;

  const matches = (text) => RULES.some((rule) => rule.every((re) => re.test(text)));

  function isOverlayBox(el, cs) {
    const pos = cs.position;
    if (pos !== 'fixed' && pos !== 'absolute') return false;
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    if (pos === 'absolute' && !(parseInt(cs.zIndex, 10) >= 100)) return false;

    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const visW = Math.min(r.right, vw) - Math.max(r.left, 0);
    const visH = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    if (visW <= 0 || visH <= 0) return false;

    const coverage = (visW * visH) / (vw * vh);
    if (coverage >= 0.15) return true;
    // Thin banner stuck to the top or bottom edge
    return visW >= vw * 0.6 && visH >= 50 && (r.top <= 10 || r.bottom >= vh - 10);
  }

  function hideEl(el, counted) {
    hiddenEls.push({
      el,
      value: el.style.getPropertyValue('display'),
      priority: el.style.getPropertyPriority('display')
    });
    el.style.setProperty('display', 'none', 'important');
    el.setAttribute('data-popup-fixer', '1');
    if (counted) popupCount++;
  }

  // Dark "dimmer" layers left behind after hiding a modal
  function clearBackdrops() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (const el of document.querySelectorAll('div,section,aside')) {
      if (el.hasAttribute('data-popup-fixer')) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width < vw * 0.9 || r.height < vh * 0.9) continue;
      const hasTint = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backdropFilter !== 'none';
      if (!hasTint) continue;
      if ((el.textContent || '').trim().length > 20) continue;
      if (el.querySelector('a,button,input,select,textarea,video,img,canvas,iframe,svg')) continue;
      hideEl(el, false);
    }
  }

  function unlockScroll() {
    if (!unlockState) unlockState = new Map();
    for (const t of [document.documentElement, document.body]) {
      if (!t) continue;
      let st = unlockState.get(t);
      if (!st) {
        st = { props: {}, classes: [] };
        unlockState.set(t, st);
      }
      const save = (prop) => {
        if (!(prop in st.props)) {
          st.props[prop] = {
            value: t.style.getPropertyValue(prop),
            priority: t.style.getPropertyPriority(prop)
          };
        }
      };
      const cs = getComputedStyle(t);
      if (cs.overflowY === 'hidden') {
        save('overflow');
        t.style.setProperty('overflow', 'auto', 'important');
      }
      if (t === document.body && cs.position === 'fixed') {
        save('position');
        t.style.setProperty('position', 'static', 'important');
      }
      for (const c of SCROLL_CLASSES) {
        if (t.classList.contains(c)) {
          t.classList.remove(c);
          st.classes.push(c);
        }
      }
    }
  }

  function report() {
    try {
      chrome.runtime.sendMessage({ type: 'count', count: popupCount });
    } catch (e) {
      /* extension context gone (e.g. extension reloaded) */
    }
  }

  function scan() {
    if (!active() || !document.body) return;
    const t0 = performance.now();
    const nodes = document.querySelectorAll(
      'div,section,aside,dialog,form,[role="dialog"],[role="alertdialog"],[aria-modal="true"]'
    );
    const limit = Math.min(nodes.length, 4000);
    let found = 0;

    for (let i = 0; i < limit; i++) {
      const el = nodes[i];
      const cs = getComputedStyle(el);
      if (!isOverlayBox(el, cs)) continue;
      // Leave real page content and login forms alone
      if (el.querySelector('main, article, input[type="password"]')) continue;
      const text = (el.innerText || '').toLowerCase();
      if (text.length < 15 || text.length > 3500) continue;
      if (!matches(text)) continue;
      hideEl(el, true);
      found++;
    }

    if (found) {
      clearBackdrops();
      unlockScroll();
      report();
    }
    delay = Math.min(3000, Math.max(400, (performance.now() - t0) * 20));
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        scan();
      } catch (e) {
        /* never break the host page */
      }
    }, delay);
  }

  function restoreAll() {
    for (const h of hiddenEls) {
      h.el.removeAttribute('data-popup-fixer');
      if (h.value) h.el.style.setProperty('display', h.value, h.priority);
      else h.el.style.removeProperty('display');
    }
    hiddenEls.length = 0;
    if (unlockState) {
      for (const [t, st] of unlockState) {
        for (const [p, v] of Object.entries(st.props)) {
          if (v.value) t.style.setProperty(p, v.value, v.priority);
          else t.style.removeProperty(p);
        }
        st.classes.forEach((c) => t.classList.add(c));
      }
      unlockState = null;
    }
    popupCount = 0;
    report();
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'getStatus') {
      sendResponse({ count: popupCount, hostname: location.hostname });
    } else if (msg.type === 'restore') {
      paused = true;
      restoreAll();
      sendResponse({ ok: true });
    } else if (msg.type === 'rescan') {
      paused = false;
      scan();
      sendResponse({ count: popupCount });
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (changes.enabled) settings.enabled = changes.enabled.newValue;
    if (changes.disabledSites) settings.disabledSites = changes.disabledSites.newValue || [];
    if (!active()) restoreAll();
    else schedule();
  });

  chrome.storage.sync.get({ enabled: true, disabledSites: [] }, (items) => {
    settings = items;
    scan();
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    });
  });
})();
