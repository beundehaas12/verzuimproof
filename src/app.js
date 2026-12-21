'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const menu = $('.hamburger');
const mobileMenu = $('#mobile-menu');
const toggle = $('.nav-toggle');
const serviceMenu = $('#service-menu');
const info = $('#info');
const contact = $('#contact');
const compact = window.matchMedia('(max-width:760px)');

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

// De URL onthoudt de taal, ook bij delen. Zonder taalkeuze is de site Nederlands.
const languageToggle = $('.language-toggle');
const languageMenu = $('#language-menu');
const languages = [...languageMenu.querySelectorAll('button')];
const mobileLanguages = document.querySelectorAll('.mobile-languages button');
const translations = [];
for (const [source, attribute] of [['data-en', null], ['data-en-label', 'aria-label'], ['data-en-alt', 'alt'], ['data-en-content', 'content']]) {
  for (const element of document.querySelectorAll('[' + source + ']')) {
    const nl = attribute ? element.getAttribute(attribute) : element.textContent;
    translations.push({element, attribute, nl, en: element.getAttribute(source)});
  }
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
  setLanguage(new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'nl');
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
  // Een los geopend HTML-bestand kan de taal wisselen zonder de bestands-URL te wijzigen.
  if (location.protocol === 'file:') return;
  const url = new URL(location.href);
  if (lang === 'en') url.searchParams.set('lang', 'en');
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

function showServices(open) {
  toggle.setAttribute('aria-expanded', String(open));
  serviceMenu.hidden = !open;
}
menu.addEventListener('click', () => {
  // Ook bij een tik in Safari keert de focus na sluiten terug naar de menuknop.
  menu.focus({preventScroll:true});
  menu.setAttribute('aria-expanded', 'true');
  mobileMenu.showModal();
  $('.menu-scroll', mobileMenu).scrollTop = 0;
});
mobileMenu.addEventListener('close', () => menu.setAttribute('aria-expanded', 'false'));
mobileMenu.addEventListener('click', (event) => {
  // Sluit eerst het menu, zodat de gekozen link of dialoog de focus kan overnemen.
  if (event.target.closest('a,.menu-close,[data-info],[data-contact]')) mobileMenu.close();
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
window.matchMedia('(max-width:1140px)').addEventListener('change', () => {
  mobileMenu.close();
  showServices(false);
  showLanguages(false);
});
compact.addEventListener('change', () => showLanguages(false));
for (const modal of [info, contact]) {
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
    if (target.matches('button')) toggle.focus();
    showServices(false);
  }
  if (target?.hasAttribute('data-contact')) {
    if (info.open) info.close();
    openContact(target.dataset.contact);
  } else if (target?.hasAttribute('data-info')) {
    showInfo(target.dataset.info);
  } else if (target?.hasAttribute('data-dismiss')) {
    contact.close();
  }
});

function showInfo(key) {
  for (const section of info.querySelectorAll('section')) section.hidden = section.id !== key;
  info.setAttribute('aria-labelledby', key + '-title');
  info.classList.toggle('wide', key === 'abonnementen' || key === 'dossier');
  info.showModal();
  info.scrollTop = 0;
}

// Elke vergelijking onthoudt op mobiel haar eigen selectie.
function initComparison(tabList) {
  const tabs = Array.from(tabList.querySelectorAll('[role=tab]'));
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  let selectedPlan = 0;

  function showPlan(index) {
    selectedPlan = index;
    tabList.hidden = !compact.matches;
    tabs.forEach((tab, i) => {
      const selected = index === i;
      const panel = panels[i];
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      // Alle panelen bepalen de hoogte zodat de tabs niet verspringen.
      panel.toggleAttribute('inert', compact.matches && !selected);
      if (compact.matches) {
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.tabIndex = 0;
      } else {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-labelledby');
        panel.removeAttribute('tabindex');
      }
    });
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => showPlan(i)));
  tabList.addEventListener('keydown', (event) => {
    const next = {
      ArrowLeft: (selectedPlan + tabs.length - 1) % tabs.length,
      ArrowRight: (selectedPlan + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    showPlan(next[event.key]);
    tabs[selectedPlan].focus({preventScroll:true});
  });
  compact.addEventListener('change', () => showPlan(selectedPlan));
  showPlan(selectedPlan);
}
for (const tabList of info.querySelectorAll('.plan-tabs')) initComparison(tabList);

// Demo. Alleen het gekozen contactkanaal is actief, ook voor de ingebouwde validatie.
const form = $('form', contact);
const result = $('#contact-result');
function updateChannel() {
  for (const name of ['email', 'phone']) {
    const input = form.elements.namedItem(name);
    input.disabled = form.elements.channel.value !== name;
    input.closest('label').hidden = input.disabled;
  }
}
function openContact(topic) {
  form.hidden = false;
  result.hidden = true;
  form.elements.topic.value = topic;
  updateChannel();
  contact.showModal();
  contact.scrollTop = 0;
}
form.addEventListener('change', (event) => {
  if (event.target.name === 'channel') updateChannel();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  form.reset();
  form.hidden = true;
  result.hidden = false;
  $('[data-dismiss]', result).focus();
});
contact.addEventListener('close', () => form.reset());
