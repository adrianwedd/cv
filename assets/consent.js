/**
 * Cross-property consent for cv.adrianwedd.com.
 *
 * One documented state model shared with adrianwedd.com:
 *   cookie  adrianwedd_consent
 *   value   v1.a{0|1}.d{0|1}.p{0|1}.t{unix seconds}
 *   domain  .adrianwedd.com   path /   SameSite=Lax   Secure   max-age 180 days
 *
 * The CV only ever uses the analytics category: advertising and personalisation
 * are recorded (so a decision made here is honoured on the main site) but never
 * applied here. Nothing third-party loads until analytics consent is granted —
 * no gtag.js, no LinkedIn tag, no measurement requests.
 *
 * Absent, malformed or expired state means denied. Withdrawal clears the cookie
 * and reloads so the withdrawn session stops measuring immediately.
 */
(function() {
  'use strict';

  var COOKIE_NAME = 'adrianwedd_consent';
  var COOKIE_DOMAIN = '.adrianwedd.com';
  var COOKIE_MAX_AGE = 15552000; // 180 days
  var GA_ID = 'G-ET0FJJS7C7';
  var GA_SRC = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  var PRIVACY_URL = 'https://adrianwedd.com/privacy/';
  var analyticsLoaded = false;

  function nowSeconds() {
    return Math.floor(Date.now() / 1000);
  }

  // The same decision can exist twice on this host: the shared .adrianwedd.com
  // cookie written by either property, and a host-only fallback written here
  // when the shared one cannot be set. Read every copy and take the newest, so
  // a stale local copy can never shadow a fresher shared decision.
  function readCookieStates() {
    var pairs = document.cookie ? document.cookie.split('; ') : [];
    var states = [];
    for (var i = 0; i < pairs.length; i++) {
      var index = pairs[i].indexOf('=');
      if (index === -1) continue;
      if (pairs[i].slice(0, index) !== COOKIE_NAME) continue;
      var parsed = decodeState(pairs[i].slice(index + 1));
      if (parsed) states.push(parsed);
    }
    return states;
  }

  function newestOf(states) {
    var best = null;
    for (var i = 0; i < states.length; i++) {
      if (!best || states[i].timestamp > best.timestamp) best = states[i];
    }
    return best;
  }

  function encodeState(state) {
    return 'v1.a' + (state.analytics ? 1 : 0) +
      '.d' + (state.advertising ? 1 : 0) +
      '.p' + (state.personalisation ? 1 : 0) +
      '.t' + nowSeconds();
  }

  function decodeState(raw) {
    if (!raw) return null;
    var versioned = /^v1\.a([01])\.d([01])\.p([01])\.t(\d+)$/.exec(raw);
    if (versioned) {
      var decided = parseInt(versioned[4], 10) * 1000;
      if (!decided || Date.now() - decided > COOKIE_MAX_AGE * 1000) return null;
      return {
        analytics: versioned[1] === '1',
        advertising: versioned[2] === '1',
        personalisation: versioned[3] === '1',
        timestamp: decided,
        legacy: false
      };
    }
    // Legacy main-site cookie: letters for the granted categories, no version
    // and no date. Undated, so it always loses to a dated decision.
    var legacy = /^[adp]{0,3}$/.exec(raw);
    if (legacy) {
      return {
        analytics: raw.indexOf('a') !== -1,
        advertising: raw.indexOf('d') !== -1,
        personalisation: raw.indexOf('p') !== -1,
        timestamp: 0,
        legacy: true
      };
    }
    return null;
  }

  function state() {
    return newestOf(readCookieStates());
  }

  function writeCookie(value) {
    var secure = location.protocol === 'https:' ? '; Secure' : '';
    var hostOnly = COOKIE_NAME + '=' + value + '; path=/; max-age=' + COOKIE_MAX_AGE +
      '; SameSite=Lax' + secure;
    document.cookie = COOKIE_NAME + '=' + value + '; path=/; domain=' + COOKIE_DOMAIN +
      '; max-age=' + COOKIE_MAX_AGE + '; SameSite=Lax' + secure;

    // Fall back to a host-only cookie only when the shared one did not stick
    // (e.g. domain mismatch on a preview host). Writing both unconditionally
    // would leave two copies of one decision on this host.
    var written = document.cookie.indexOf(COOKIE_NAME + '=' + value) !== -1;
    if (!written) document.cookie = hostOnly;
  }

  function clearCookie() {
    var secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = COOKIE_NAME + '=; path=/; domain=' + COOKIE_DOMAIN +
      '; max-age=0; SameSite=Lax' + secure;
    document.cookie = COOKIE_NAME + '=; path=/; max-age=0; SameSite=Lax' + secure;
  }

  function gtag() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  }

  function loadAnalytics() {
    if (analyticsLoaded) return;
    analyticsLoaded = true;
    gtag('js', new Date());
    var script = document.createElement('script');
    script.async = true;
    script.src = GA_SRC;
    document.head.appendChild(script);
    if (typeof window.__cvInitAnalytics === 'function') window.__cvInitAnalytics();
    document.dispatchEvent(new CustomEvent('cv-analytics-ready'));
  }

  function applyConsent(next) {
    if (next && next.analytics) loadAnalytics();
    document.documentElement.setAttribute(
      'data-analytics-consent',
      next && next.analytics ? 'granted' : 'denied'
    );
  }

  function save(next) {
    writeCookie(encodeState(next));
    applyConsent(next);
    hideBanner();
  }

  // ── Banner ────────────────────────────────────────────────────────────────
  var banner = null;

  function button(label, className) {
    var element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    element.textContent = label;
    return element;
  }

  function buildBanner() {
    banner = document.createElement('div');
    banner.className = 'consent-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Analytics consent');

    var text = document.createElement('p');
    text.className = 'consent-banner__text';
    text.appendChild(document.createTextNode(
      'This CV uses Google Analytics only if you allow it. No tracking before consent. '
    ));
    var link = document.createElement('a');
    link.href = PRIVACY_URL;
    link.rel = 'noopener noreferrer';
    link.textContent = 'Privacy details';
    text.appendChild(link);
    text.appendChild(document.createTextNode('.'));

    var actions = document.createElement('div');
    actions.className = 'consent-banner__actions';

    var allow = button('Allow analytics', 'consent-banner__button consent-banner__button--primary');
    allow.addEventListener('click', function() {
      var current = state() || {};
      save({
        analytics: true,
        advertising: !!current.advertising,
        personalisation: !!current.personalisation
      });
    });

    var decline = button('Decline', 'consent-banner__button');
    decline.addEventListener('click', function() {
      save({ analytics: false, advertising: false, personalisation: false });
    });

    actions.appendChild(decline);
    actions.appendChild(allow);
    banner.appendChild(text);
    banner.appendChild(actions);
    document.body.appendChild(banner);
  }

  function showBanner() {
    if (!banner) buildBanner();
    banner.classList.remove('is-hidden');
  }

  function hideBanner() {
    if (banner) banner.classList.add('is-hidden');
  }

  function openSettings() {
    if (!banner) buildBanner();
    var current = state();

    var actions = banner.querySelector('.consent-banner__actions');
    while (actions.firstChild) actions.removeChild(actions.firstChild);

    var allow = button('Allow analytics', 'consent-banner__button consent-banner__button--primary');
    allow.addEventListener('click', function() {
      var existing = state() || {};
      save({
        analytics: true,
        advertising: !!existing.advertising,
        personalisation: !!existing.personalisation
      });
    });

    var decline = button('Decline', 'consent-banner__button');
    decline.addEventListener('click', function() {
      save({ analytics: false, advertising: false, personalisation: false });
    });

    actions.appendChild(decline);
    actions.appendChild(allow);

    if (current) {
      var withdraw = button('Withdraw and reload', 'consent-banner__button');
      withdraw.addEventListener('click', function() {
        clearCookie();
        // Reload so no already-loaded analytics keeps measuring after withdrawal.
        location.reload();
      });
      actions.appendChild(withdraw);
    }

    showBanner();
    banner.focus && banner.focus();
  }

  function init() {
    var decided = state();
    applyConsent(decided);

    var dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1';
    if (!decided && !dnt) showBanner();

    document.addEventListener('click', function(event) {
      var trigger = event.target.closest ? event.target.closest('[data-consent-settings]') : null;
      if (!trigger) return;
      event.preventDefault();
      openSettings();
    });
  }

  window.__cvConsent = {
    state: state,
    openSettings: openSettings,
    isGranted: function() {
      var current = state();
      return !!(current && current.analytics);
    },
    // Exposed for the browser tests: the decision rules are arithmetic, not UI.
    decode: decodeState,
    newest: newestOf
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
