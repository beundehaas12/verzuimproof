// One first-party cookie. A refusal stores just the decision, never the language.
export function cookieChoice(doc, protocol, preview = false) {
  const prefix = 'vp_choice_v1=';
  const maxAge = 180 * 24 * 60 * 60;
  const values = ['nl','en','declined'];
  const secure = protocol === 'https:' ? '; Secure' : '';
  const temporary = preview || protocol === 'file:';
  let simulated = null;

  function read() {
    if (temporary) return simulated;
    try {
      const entry = doc.cookie.split(/;\s*/).find(part => part.startsWith(prefix));
      const value = entry?.slice(prefix.length);
      return values.includes(value) ? value : null;
    } catch {
      return null;
    }
  }
  function save(value) {
    if (!values.includes(value)) return false;
    if (temporary) simulated = value;
    else {
      try {
        doc.cookie = prefix+value+'; Max-Age='+maxAge+'; Path=/; SameSite=Lax'+secure;
      } catch {
        return false;
      }
    }
    return read() === value;
  }
  function language() {
    const value = read();
    return value === 'declined' ? null : value;
  }
  function rememberLanguage(lang) {
    const previous = language();
    if (previous && previous !== lang) save(lang);
  }
  return {read,save,language,rememberLanguage};
}

export function setupCookieBanner(doc, settings, choice) {
  const banner = doc.querySelector('#cookie-banner');
  const opener = doc.querySelector('.cookie-settings');
  const close = banner.querySelector('.cookie-close');
  const warning = banner.querySelector('.cookie-warning');
  const actions = banner.querySelectorAll('[data-consent]');
  let fromFooter = false;

  if (settings.single) {
    doc.querySelector('#cookie-details').hidden = true;
    return;
  }
  opener.hidden = false;

  function show(manual) {
    fromFooter = manual;
    const value = choice.read();
    const active = value === 'declined' ? 'decline' : 'allow';
    for (const button of actions) {
      if (!value) button.removeAttribute('aria-pressed');
      else button.setAttribute('aria-pressed',String(button.dataset.consent === active));
    }
    warning.hidden = true;
    banner.hidden = false;
    banner.scrollTop = 0;
    opener.setAttribute('aria-expanded','true');
    if (manual) banner.focus({preventScroll:true});
  }
  function hide() {
    banner.hidden = true;
    opener.setAttribute('aria-expanded','false');
    if (fromFooter) opener.focus({preventScroll:true});
    fromFooter = false;
  }
  opener.addEventListener('click', () => show(true));
  close.addEventListener('click', hide);
  banner.addEventListener('keydown', event => {
    if (event.key === 'Escape') hide();
  });
  for (const button of actions) {
    button.addEventListener('click', () => {
      const value = button.dataset.consent === 'allow' ? doc.documentElement.lang : 'declined';
      if (choice.save(value)) hide();
      else warning.hidden = false;
    });
  }
  if (settings.preview ? settings.previewCookies : !choice.read()) show(false);
  // Een teruggehaalde pagina kan ouder zijn dan de keuze op een andere pagina.
  return () => {
    if (banner.hidden) return;
    if (fromFooter) show(true);
    else if (choice.read()) hide();
  };
}
