function preference(doc,protocol,preview,prefix,values) {
  const maxAge = 180 * 24 * 60 * 60;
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
  return {read,save};
}

// Keep existing language preferences separate from analytics consent.
export function cookieChoice(doc, protocol, preview = false) {
  const {read,save}=preference(doc,protocol,preview,'vp_choice_v1=',['nl','en','declined']);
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

export function analyticsChoice(doc,protocol,preview,id) {
  const cookie=preference(doc,protocol,preview,'vp_analytics_v1=',[id,'declined']);
  return {
    read(){const value=cookie.read();return value===id?'allow':value;},
    save(allowed){return cookie.save(allowed===true?id:'declined');}
  };
}

export function setupCookieBanner(doc, settings, choice, consent=null, sync=null) {
  const banner = doc.querySelector('#cookie-banner');
  const opener = doc.querySelector('.cookie-settings');
  const close = banner.querySelector('.cookie-close');
  const warning = banner.querySelector('.cookie-warning');
  const actions = banner.querySelectorAll('[data-consent]');
  let fromFooter = false;

  if (settings.single && !consent) {
    doc.querySelector('#cookie-details').hidden = true;
    return;
  }
  opener.hidden = false;
  const custom=banner.querySelector('.cookie-custom');
  const options=banner.querySelector('#cookie-options');
  const language=banner.querySelector('[name=remember-language]');
  const measure=banner.querySelector('[name=measure]');
  const separate=!!consent && !settings.single;
  banner.querySelector('[data-cookie-options]').hidden=!separate;
  const complete=()=> (settings.single || !!choice.read()) && (!consent || !!consent.read());
  function customize(expanded) {
    options.hidden=!expanded;
    custom.hidden=expanded;
    custom.setAttribute('aria-expanded',String(expanded));
    banner.querySelector('.cookie-actions').hidden=expanded;
  }
  custom.addEventListener('click',()=>{customize(true);language.focus();});

  function show(manual) {
    fromFooter = manual;
    language.checked=!!choice.language();
    measure.checked=consent?.read()==='allow';
    customize(manual && separate);
    const active = (consent?measure.checked:language.checked) ? 'allow' : 'decline';
    for (const button of actions) {
      if (!complete() || (separate && language.checked!==measure.checked)) button.removeAttribute('aria-pressed');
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
  function save(remember,allow) {
    const saved=settings.single || choice.save(remember ? doc.documentElement.lang : 'declined');
    const recorded=!consent || consent.save(allow);
    sync?.(recorded && allow);
    if (saved && recorded) hide();
    else warning.hidden = false;
  }
  banner.querySelector('.cookie-save').addEventListener('click',()=>save(language.checked,measure.checked));
  for (const button of actions) {
    const allow=button.dataset.consent==='allow';
    button.addEventListener('click',()=>save(allow,allow));
  }
  sync?.(consent?.read()==='allow');
  if (settings.preview ? settings.previewCookies : !complete()) show(false);
  // Een teruggehaalde pagina kan ouder zijn dan de keuze op een andere pagina.
  return () => {
    sync?.(consent?.read()==='allow');
    if (banner.hidden) return;
    if (fromFooter) show(true);
    else if (complete()) hide();
  };
}
