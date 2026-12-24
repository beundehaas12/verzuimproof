'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const menu = $('.hamburger');
const mobileMenu = $('#mobile-menu');
const toggle = $('.nav-toggle');
const serviceMenu = $('#service-menu');
const info = $('#info');
const contact = $('#contact');
const compact = window.matchMedia('(max-width:940px)');

// Safari kan bij herstel van de focus na dialog.close() toch :focus-visible
// toepassen. Houd de toetsenbordindicatie beschikbaar zodra iemand gaat tabben.
document.addEventListener('pointerdown', () => {
  document.documentElement.setAttribute('data-pointer', '');
}, true);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') document.documentElement.removeAttribute('data-pointer');
}, true);

// Laat Safari na een systeemwissel opnieuw wit meten, zonder de header te verplaatsen.
const statusColor = $('.ios-status-color');
if (statusColor?.offsetHeight) {
  let frame = 0;
  function refreshStatusColor() {
    if (document.hidden) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      statusColor.classList.add('refresh');
      frame = requestAnimationFrame(() => statusColor.classList.remove('refresh'));
    });
  }
  for (const query of ['(prefers-color-scheme: dark)', '(orientation: portrait)']) {
    window.matchMedia(query).addEventListener('change', refreshStatusColor);
  }
  window.addEventListener('pageshow', refreshStatusColor);
  window.addEventListener('focus', refreshStatusColor);
  document.addEventListener('visibilitychange', refreshStatusColor);
  for (const modal of [mobileMenu, info, contact]) modal.addEventListener('close', refreshStatusColor);
}

// Alle belopties gebruiken dezelfde link en toegankelijke naam als de bovenbalk.
const callLink = $('.head-actions .call-link');
for (const slot of document.querySelectorAll('[data-call]')) {
  slot.replaceWith(callLink.cloneNode(true));
}

// Een gedeelde link gaat voor de onthouden taal, daarna volgt de standaardtaal.
const cookieSettings = cookieChoice(document, location.protocol, settings.preview);
const measurementId=measurementFor(settings,location);
if (measurementId) {
  for(const [selector,[nl,en]] of Object.entries(analyticsCopy(settings.single))) {
    const el=$(selector);
    el.textContent=nl;
    el.dataset.en=en;
  }
  const visit=$('#privacy > p:last-child');
  visit.textContent=analyticsVisit(visit.textContent);
  visit.dataset.en=analyticsVisit(visit.dataset.en);
}
const clearSignupNotice=startNewsletter($('#newsletter-form'),settings.preview);
startNewsletter($('#unsubscribe-form'),settings.preview,clearSignupNotice);
startExperts(settings);
const languageToggle = $('.language-toggle');
const languageMenu = $('#language-menu');
const languages = [...languageMenu.querySelectorAll('button')];
const mobileLanguages = document.querySelectorAll('.mobile-languages button');
const defaultLanguage = settings.language || 'nl';
const translations = [];
for (const [source, attribute] of [['data-en', null], ['data-en-label', 'aria-label'], ['data-en-placeholder', 'placeholder'], ['data-en-alt', 'alt'], ['data-en-content', 'content']]) {
  for (const element of document.querySelectorAll('[' + source + ']')) {
    const nl = attribute ? element.getAttribute(attribute) : element.textContent;
    translations.push({element, attribute, nl, en: element.getAttribute(source)});
  }
}
// De taal gaat mee naar een ander document. Lokale ankers houden de huidige URL.
const explicitDutch = defaultLanguage === 'en' || (!settings.single && cookieSettings.language() === 'en');
for (const element of document.querySelectorAll('a[href]')) {
  const nl = element.getAttribute('href');
  if (nl.startsWith('#') || nl.includes(':')) continue;
  const url = new URL(nl, location.href);
  if(settings.translatePath) {
    const path=language=>settings.translatePath(url.pathname,language)+url.search+url.hash;
    element.setAttribute('href',path('nl'));
    translations.push({element,attribute:'href',nl:path('nl'),en:path('en')});
    continue;
  }
  if (explicitDutch) {
    url.searchParams.set('lang', 'nl');
    element.setAttribute('href', url.href);
  }
  url.searchParams.set('lang', 'en');
  translations.push({element, attribute:'href', nl:element.getAttribute('href'), en:url.href});
}
function setLanguage(lang) {
  if (document.documentElement.lang === lang) return;
  document.documentElement.lang = lang;
  for (const button of languages) button.setAttribute('aria-checked', String(button.lang === lang));
  for (const button of mobileLanguages) button.setAttribute('aria-pressed', String(button.lang === lang));
  const english = lang === 'en';
  for (const {element, attribute, nl, en} of translations) {
    if (attribute) element.setAttribute(attribute, english ? en : nl);
    else element.textContent = english ? en : nl;
  }
}
function readLanguage() {
  if (settings.single) return setLanguage(defaultLanguage);
  const requested = new URLSearchParams(location.search).get('lang');
  const preferred = ['nl','en'].includes(requested) ? requested :
    settings.translatePath && location.pathname!=='/' ? (/^\/en(?:\/|$)/.test(location.pathname)?'en':'nl') : cookieSettings.language();
  setLanguage(preferred || defaultLanguage);
}
function showLanguages(open, option) {
  languageToggle.setAttribute('aria-expanded', String(open));
  languageMenu.hidden = !open;
  if (open) (option || $('[aria-checked=true]', languageMenu)).focus({preventScroll:true});
}
languageToggle.addEventListener('click', () => showLanguages(languageMenu.hidden));
languageToggle.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  showLanguages(true, event.key === 'ArrowDown' ? languages[0] : languages.at(-1));
});
languageMenu.addEventListener('keydown', (event) => {
  if (event.key === 'Tab') {
    showLanguages(false);
    languageToggle.focus();
    return;
  }
  const index = languages.indexOf(event.target);
  const next = {
    ArrowDown: (index + 1) % languages.length,
    ArrowUp: (index + languages.length - 1) % languages.length,
    Home: 0,
    End: languages.length - 1
  };
  if (!Object.hasOwn(next, event.key)) return;
  event.preventDefault();
  languages[next[event.key]].focus();
});
function selectLanguage(lang) {
  setLanguage(lang);
  if (!settings.single) cookieSettings.rememberLanguage(lang);
  // Een los geopend HTML-bestand kan de taal wisselen zonder de bestands-URL te wijzigen.
  if (location.protocol === 'file:') return;
  const url = new URL(location.href);
  if(settings.translatePath) {
    url.pathname=settings.translatePath(url.pathname,lang);
    url.searchParams.delete('lang');
  } else if (lang !== defaultLanguage) url.searchParams.set('lang', lang);
  else url.searchParams.delete('lang');
  history.replaceState(history.state, '', url);
}
for (const language of languages) language.addEventListener('click', () => {
  selectLanguage(language.lang);
  showLanguages(false);
  languageToggle.focus({preventScroll:true});
});
for (const language of mobileLanguages) {
  language.addEventListener('click', () => selectLanguage(language.lang));
}
window.addEventListener('popstate', readLanguage);
readLanguage();
const consent=measurementId ? analyticsChoice(document,location.protocol,settings.preview,measurementId) : null;
const syncAnalytics=measurementId && !settings.preview ? analyticsController(window,document,measurementId) : null;
const refreshCookies = setupCookieBanner(document, settings, cookieSettings, consent, syncAnalytics);
if (syncAnalytics) document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) syncAnalytics(consent.read()==='allow');
});
window.addEventListener('pageshow', event => {
  if (!event.persisted || settings.preview) return;
  readLanguage();
  refreshCookies?.();
});

function showServices(open) {
  toggle.setAttribute('aria-expanded', String(open));
  serviceMenu.hidden = !open;
}
// Houd slechts één venster open. De vorige stap blijft beschikbaar via de kop.
const previousDialogs = [];
function rememberStep(trigger) {
  const parent = trigger.closest('dialog');
  if (!parent) {
    previousDialogs.length = 0;
    return;
  }
  const scroller = $('.dialog-body, .menu-scroll', parent);
  previousDialogs.push({dialog:parent, trigger, scrollTop:scroller.scrollTop});
  parent.close();
}
function updateBackButton(dialog) {
  const button = $('.dialog-back', dialog);
  const previous = previousDialogs.at(-1);
  button.hidden = !previous;
  if (!previous) return;
  const label = previous.dialog === mobileMenu
    ? mobileMenu.getAttribute('aria-label')
    : $('.dialog-head h2:not([hidden]) span:last-child', previous.dialog).textContent;
  $('span', button).textContent = label;
  button.setAttribute('aria-label', translate('Terug naar ', 'Back to ') + label);
}
function openDialog(dialog, scrollTop = 0) {
  if (dialog === mobileMenu) menu.setAttribute('aria-expanded', 'true');
  else updateBackButton(dialog);
  dialog.showModal();
  if (document.activeElement !== dialog) dialog.focus({preventScroll:true});
  $('.dialog-body, .menu-scroll', dialog).scrollTop = scrollTop;
}
menu.addEventListener('click', () => {
  // Ook bij een tik in Safari keert de focus na sluiten terug naar de menuknop.
  menu.focus({preventScroll:true});
  previousDialogs.length = 0;
  openDialog(mobileMenu);
});
mobileMenu.addEventListener('close', () => menu.setAttribute('aria-expanded', String(mobileMenu.open)));
mobileMenu.addEventListener('click', (event) => {
  if (event.target.closest('a[href],.menu-close')) mobileMenu.close();
});
toggle.addEventListener('click', () => showServices(serviceMenu.hidden));
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!languageMenu.hidden) {
    showLanguages(false);
    languageToggle.focus();
  } else if (!serviceMenu.hidden) {
    showServices(false);
    toggle.focus();
  }
});
document.addEventListener('focusin', (event) => {
  if (!languageMenu.hidden && !event.target.closest('#language')) showLanguages(false);
  if (!event.target.closest('.services-nav')) showServices(false);
});
window.matchMedia('(max-width:1140px)').addEventListener('change', (event) => {
  mobileMenu.close();
  if (!event.matches && previousDialogs[0]?.dialog === mobileMenu) {
    previousDialogs.shift();
    if (info.open) updateBackButton(info);
    if (contact.open) updateBackButton(contact);
  }
  showServices(false);
  showLanguages(false);
});
window.matchMedia('(max-width:760px)').addEventListener('change', () => showLanguages(false));
for (const modal of [info, contact]) {
  $('.dialog-back', modal).addEventListener('click', () => {
    const previous = previousDialogs.pop();
    if (!previous) return;
    modal.close();
    openDialog(previous.dialog, previous.scrollTop);
    previous.trigger.focus({preventScroll:true});
  });
  $('.close', modal).addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });
}
document.addEventListener('click', (event) => {
  const target = event.target.closest('button,a');
  if (!languageMenu.hidden && !event.target.closest('#language')) showLanguages(false);
  if (!event.target.closest('.services-nav')) showServices(false);
  if (target?.closest('.nav-popup')) {
    if (target.matches('button')) toggle.focus({preventScroll:true});
    showServices(false);
  } else if (target?.matches('[data-info],[data-contact]') && !target.closest('dialog')) {
    // Safari focust een aangeklikte knop niet altijd. Bewaar zo het juiste terugkeerpunt.
    target.focus({preventScroll:true});
  }
  if (!target?.matches('[data-contact],[data-info]')) return;
  const source = target.closest('[data-source]').dataset.source;
  rememberStep(target);
  if (target.hasAttribute('data-contact')) {
    openContact(target.dataset.contact, source);
  } else {
    info.dataset.source = source;
    showInfo(target.dataset.info, target.dataset.option);
  }
});

function setDialogHeading(dialog, id) {
  for (const heading of dialog.querySelectorAll('.dialog-head h2')) {
    heading.hidden = heading.id !== id;
  }
  dialog.setAttribute('aria-labelledby', id);
}

const comparisons = Array.from(info.querySelectorAll('.plan-tabs'), initComparison);

function showInfo(key, option) {
  for (const section of info.querySelectorAll('section')) {
    section.hidden = section.id !== key;
  }
  setDialogHeading(info, key + '-title');
  const comparing = comparisons.some(({section}) => !section.hidden);
  info.classList.toggle('wide', comparing);
  $('.call-alternative', info).hidden = !comparing;
  for (const comparison of comparisons) comparison.render(option);
  openDialog(info);
}

// Iedere vergelijking heeft een vaste tabrij, een scrollgebied en één actieve
// knop onderaan. Op brede schermen keert elke knop terug naar haar eigen kaart.
function initComparison(tabList) {
  const section = document.getElementById(tabList.dataset.section);
  const tabs = Array.from(tabList.querySelectorAll('[role=tab]'));
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const actions = panels.map(panel => $('.plan-action', panel));
  let selectedPlan = 0;

  function render(option) {
    if (option && !section.hidden) {
      const index = panels.findIndex(panel => panel.id === option + '-panel');
      if (index >= 0) selectedPlan = index;
    }
    tabList.hidden = !compact.matches || section.hidden;
    tabs.forEach((tab, i) => {
      const selected = selectedPlan === i;
      const panel = panels[i];
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panel.hidden = compact.matches && !selected;
      if (compact.matches) {
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.tabIndex = 0;
      } else {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-labelledby');
        panel.removeAttribute('tabindex');
      }
      const action = actions[i];
      const destination = !tabList.hidden && selected ? info : panel;
      if (action.parentElement !== destination) {
        const focused = document.activeElement;
        destination.append(action);
        if (action.contains(focused)) focused.focus({preventScroll:true});
      }
    });
  }
  function select(index) {
    selectedPlan = index;
    render();
    $('.dialog-body', info).scrollTop = 0;
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));
  tabList.addEventListener('keydown', (event) => {
    const next = {
      ArrowLeft: (selectedPlan + tabs.length - 1) % tabs.length,
      ArrowRight: (selectedPlan + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    select(next[event.key]);
    tabs[selectedPlan].focus({preventScroll:true});
  });
  compact.addEventListener('change', () => {
    const active = panels.findIndex(panel => panel.contains(document.activeElement));
    const tabFocused = tabList.contains(document.activeElement);
    if (active >= 0) selectedPlan = active;
    render();
    if (tabFocused && !compact.matches) $('.plan-action > *', panels[selectedPlan]).focus();
  });
  render();
  return {section, render};
}

// Het onderwerp is zichtbaar als tekst. De herkomst blijft behouden bij een tussenstap
// via een dienst, bijvoorbeeld van de veelgestelde vragen naar de WIA-dossiercheck.
const topics = settings.topics || defaults.topics;
const responses = settings.responses || defaults.responses;
const errors = settings.errors || defaults.errors;
const form = $('form', contact);
const formPanel = form.closest('.dialog-body');
const result = $('#contact-result');
const submit = $('button[type=submit]', form);
const formError = $('.form-error', form);
const fields = [...form.querySelectorAll('.field input')];
const channels = [...form.querySelectorAll('[name=channel]')];
const translate = (nl, en) => document.documentElement.lang === 'en' ? en : nl;
let pendingRequest;
const unavailable=settings.delivery==='off';
if (unavailable) {
  const notice=document.createElement('p');
  notice.className='contact-notice';
  notice.setAttribute('role','status');
  const message=document.createElement('span');
  notice.append(message);
  if(settings.email) {
    const link=document.createElement('a');
    link.href='mailto:'+settings.email;
    link.textContent=settings.email;
    notice.append(' ',link);
  }
  $('.contact-subject',form).after(notice);
  if(!settings.email) $('.call-alternative > span:first-child',form).hidden=true;
  for(const el of form.querySelectorAll('.field,.contact-details,fieldset,button[type=submit]')) el.hidden=true;
}

function showConfirmation(channel) {
  const message = $('#sent-message');
  const copy = settings.delivery==='send' && !settings.preview ? translate(...(responses[channel] || defaults.responses[channel])) :
    translate('Voorbeeld van de bevestiging. Er is geen e-mail verstuurd.','Preview of the confirmation. No email was sent.');
  // Een korte aanhef zoals ‘Bedankt!’ krijgt een eigen regel. De hele tekst blijft bewerkbaar.
  const greeting = copy.match(/^([^!\n.]{1,32}!)(?:\s+|$)/u);
  message.textContent = copy;
  if (greeting) {
    const emphasis = document.createElement('em');
    emphasis.textContent = greeting[1];
    message.replaceChildren(emphasis, copy.slice(greeting[1].length));
  }
  $('#sent-subject-label').textContent = $('#subject-label').textContent;
  $('#sent-subject').textContent = $('#subject').textContent;
  $('#sent-channel-label').textContent = translate('Contactvoorkeur','Contact preference');
  const choice = channels.find(input=>input.value===channel).closest('label');
  $('#sent-channel').replaceChildren($('.icon',choice).cloneNode(true),$('span',choice).textContent);
  $('#sent-close').textContent = $('.close',contact).getAttribute('aria-label');
  // Behoud de afmetingen en de terugknop van de oorspronkelijke aanvraag.
  formPanel.setAttribute('inert','');
  setDialogHeading(contact,'sent-title');
  result.hidden = false;
  result.scrollTop = 0;
  $('#sent-title').focus({preventScroll:true});
}
$('#sent-close').addEventListener('click',()=>contact.close());

function openContact(topic, source) {
  result.hidden = true;
  formPanel.removeAttribute('inert');
  setDialogHeading(contact,'contact-title');
  $('#subject').textContent = translate(...topics[topic]);
  form.elements.topic.value = topic;
  form.elements.source.value = source;
  if(unavailable) {
    $('#contact-title span:last-child').textContent=translate(settings.email?'Mail of bel ons':'Bel ons',settings.email?'Get in touch':'Call us');
    $('.contact-notice span',form).textContent=settings.email
      ? translate('Het formulier is tijdelijk niet beschikbaar. Mail ons op','The form is temporarily unavailable. Email us at')
      : translate('Het formulier is tijdelijk niet beschikbaar. We helpen je graag telefonisch.','The form is temporarily unavailable. We’re happy to help by phone.');
  }
  const fallback=$('.contact-notice a',form);
  if(fallback) fallback.href='mailto:'+settings.email+'?subject='+encodeURIComponent(topics[topic][0]+' · '+source);
  openDialog(contact);
}

function validationMessage(input) {
  const value = input.value.trim();
  if (input.name === 'name') {
    return value ? '' : translate(...errors.name);
  }
  if (input.name === 'email') {
    if (!value) return translate(...errors.email);
    if (input.validity.typeMismatch || !emailAddress(value)) {
      return translate(...errors.invalidEmail);
    }
  }
  if (input.name === 'phone') {
    if (!value) return translate(...errors.phone);
    const digits = value.replace(/\D/g, '');
    if (!/^\+?[\d\s().-]+$/.test(value) || digits.length < 7 || digits.length > 15) {
      return translate(...errors.invalidPhone);
    }
  }
  return '';
}

function setError(input, message) {
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  const error = document.getElementById(input.getAttribute('aria-describedby'));
  if (error.textContent !== message) error.textContent = message;
}
function setChannelError(message) {
  $('#channel-error').textContent = message;
  for (const radio of channels) {
    if (message) radio.setAttribute('aria-invalid', 'true');
    else radio.removeAttribute('aria-invalid');
  }
}
form.addEventListener('change', (event) => {
  if (event.target.name === 'channel') setChannelError('');
});
form.addEventListener('input', () => { formError.hidden = true; });
for (const input of fields) {
  input.addEventListener('blur', () => {
    if (contact.open && !input.disabled && input.value) setError(input, validationMessage(input));
  });
  input.addEventListener('input', () => {
    if (input.hasAttribute('aria-invalid')) setError(input, validationMessage(input));
  });
}
function setSending(sending) {
  form.setAttribute('aria-busy', String(sending));
  submit.disabled = sending;
  submit.firstElementChild.hidden = sending;
  submit.lastElementChild.hidden = !sending;
  for (const input of fields) input.readOnly = sending;
  form.elements.message.readOnly = sending;
  form.querySelector('fieldset').disabled = sending;
}
function clearContact() {
  pendingRequest = null;
  form.reset();
  setSending(false);
  formError.hidden = true;
  for (const input of fields) setError(input, '');
  setChannelError('');
  form.elements.topic.value = '';
  form.elements.source.value = '';
}

async function sendRequest(request) {
  // Only a published page with a configured mail server can submit personal data.
  if(settings.delivery==='send' && !settings.preview) {
    const response=await fetch('/api/contact',{
      method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
      body:JSON.stringify({...Object.fromEntries(request),language:document.documentElement.lang})
    });
    if(!response.ok || (await response.json()).status!=='sent') throw Error('contact.unavailable');
  }
  return request.get('channel');
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pendingRequest || unavailable) return;
  let firstInvalid;
  for (const input of fields) {
    input.value = input.value.trim();
    const message = validationMessage(input);
    setError(input, message);
    if (message && !firstInvalid) firstInvalid = input;
  }
  if (!form.elements.channel.value) {
    setChannelError(translate(...errors.channel));
    firstInvalid ??= channels[0];
  }
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }
  const request = new FormData(form);
  pendingRequest = request;
  formError.hidden = true;
  setSending(true);
  try {
    const channel = await sendRequest(request);
    if (!contact.open || pendingRequest !== request) return;
    clearContact();
    showConfirmation(channel);
  } catch {
    if (!contact.open || pendingRequest !== request) return;
    pendingRequest = null;
    setSending(false);
    formError.hidden = false;
    submit.focus();
  }
});
contact.addEventListener('close', () => {
  if (!contact.open) clearContact();
});

// Open a preview without firing a configurable CTA (which might be a phone link).
if (settings.open === 'contact') openContact('algemeen', 'Voorbeeld');
else if (settings.open) {
  info.dataset.source='Voorbeeld';
  showInfo(settings.open,settings.option);
}
