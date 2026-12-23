// Only an Analytics destination or a Google tag container ID can reach the tag URL.
export function validMeasurementId(value) {
  return typeof value==='string' && /^(?:G|GTM)-[A-Z0-9]{6,20}$/.test(value);
}

export function readGoogleTag(input) {
  const value=input.trim().toUpperCase();
  if (validMeasurementId(value)) return value;
  // Accept a pasted installation snippet as plain text. Never parse it as HTML.
  if (!/GOOGLETAGMANAGER\.COM\/(?:GTAG\/JS|GTM\.JS)\?/.test(value) && !/GTAG\s*\(\s*['"]CONFIG['"]/.test(value)) return '';
  const ids=new Set(value.match(/\b(?:GTM|G)-[A-Z0-9]+\b/g));
  const [id]=ids;
  return ids.size===1 && validMeasurementId(id) ? id : '';
}

export function measurementFor(settings,location) {
  if (!validMeasurementId(settings.measurementId)) return '';
  if (settings.preview) return settings.measurementId; // Banner simulation only.
  if (!settings.production || !['https://www.verzuimproof.nl','https://verzuimproof.nl'].includes(location.origin)) return '';
  return settings.measurementId;
}

export function analyticsVisit(text) {
  return text.replace('We gebruiken geen advertentie- of analysecookies.','We gebruiken geen advertentiecookies.')
    .replace('We do not use advertising or analytics cookies.','We do not use advertising cookies.');
}

// Keep the editor and public site in sync without changing the saved language-only copy.
export function analyticsCopy(single) {
  return {
    '#cookie-copy span':[
    single?'Mogen we met Google Analytics meten welke pagina’s je bezoekt?':
      'Mogen we je taal onthouden en met Google Analytics meten welke pagina’s je bezoekt?',
    single?'May we use Google Analytics to measure which pages you visit?':
      'May we remember your language and use Google Analytics to measure which pages you visit?'],
    '#cookie-details p':[
    'We bewaren je cookiekeuze 180 dagen. '+(single?'':'Met je toestemming onthouden we ook je taal. ')+
    'Alleen als je statistieken toestaat, deelt deze site bezoekgegevens zoals de bezochte pagina en je apparaattype met Google Analytics. Google gebruikt cookies om bezoeken te onderscheiden. We gebruiken deze gegevens om de site te verbeteren. Via Cookiekeuze onderaan de pagina kun je je toestemming intrekken.',
    'We store your cookie preferences for 180 days. '+(single?'':'With your permission we also remember your language. ')+
    'Only if you allow statistics will this site share visit data such as the page you visit and your device type with Google Analytics. Google uses cookies to distinguish visits. We use these insights to improve the site. You can withdraw consent in Cookie settings at the bottom of the page.']
  };
}

export function analyticsController(win,doc,id,{testVisit=false}={}) {
  let loaded=false, active=false;
  const disabled='ga-disable-'+id;
  const container=id.startsWith('GTM-');
  const adConsent={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  function clearCookies() {
    try {
      for (const pair of doc.cookie.split(/;\s*/)) {
        const name=pair.split('=')[0];
        if (/^_ga(?:_[A-Za-z0-9]+)?$/.test(name)) {
          doc.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax; Secure';
          doc.cookie=name+'=; Max-Age=0; Path=/; Domain=verzuimproof.nl; SameSite=Lax; Secure';
        }
      }
    } catch { /* Cookie access may be blocked. */ }
  }
  function gtag(){win.dataLayer.push(arguments);}
  return function sync(allowed) {
    if (!validMeasurementId(id)) return;
    if (!allowed) {
      const unload=container && active;
      win[disabled]=true;
      if (active) gtag('consent','update',{...adConsent,analytics_storage:'denied'});
      active=false;
      clearCookies();
      // GTM may manage several measurement IDs. Unload the container on withdrawal.
      if (unload) win.location.reload();
      return;
    }
    if (active) return;
    active=true;
    win[disabled]=false;
    win.dataLayer ||= [];
    if (!loaded) {
      if (container) win.dataLayer.push({'gtm.blocklist':[
        'customScripts','customPixels','nonGoogleScripts','nonGooglePixels','nonGoogleIframes',
        'sandboxedScripts','awct','sp','flc','fls','gclidw'
      ]});
      win.gtag=gtag;
      gtag('consent','default',{...adConsent,analytics_storage:'denied'});
    }
    gtag('consent','update',{...adConsent,analytics_storage:'granted'});
    if (loaded) return;
    loaded=true;
    // Avoid forwarding query strings, fragments, form contents or full referrer URLs.
    let referrer='';
    try {referrer=new URL(doc.referrer).origin;} catch { /* Direct visit. */ }
    gtag('set',{
      allow_google_signals:false,allow_ad_personalization_signals:false,
      cookie_domain:'none',cookie_expires:15552000,cookie_update:false,
      page_location:win.location.origin+win.location.pathname,page_referrer:referrer,
      ...(testVisit?{page_title:doc.title,page_referrer:'',cookie_prefix:'vp_test',cookie_expires:0}:{})
    });
    gtag('js',new Date());
    // The container already selects its destinations. A second config could count a visit twice.
    if (!container) gtag('config',id);
    const script=doc.createElement('script');
    script.async=true;
    script.src='https://www.googletagmanager.com/'+(container?'gtm.js':'gtag/js')+'?id='+id;
    script.referrerPolicy='no-referrer';
    doc.head.append(script);
    return script;
  };
}
