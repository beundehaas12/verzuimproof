(function () {
  'use strict';
  const root = document.documentElement;
  const preference = 'verzuimproof-thema';
  const themes = new Map([
    ['rust', {label:'Rust', color:'#006755'}],
    ['studio', {label:'Studio', color:'#253cf4'}],
    ['horizon', {label:'Horizon', color:'#491c35'}]
  ]);
  const query = new URLSearchParams(location.search).get('thema');
  let saved;
  try {saved = localStorage.getItem(preference);} catch {}
  const initial = [query, saved, root.dataset.defaultTheme].find(value => themes.has(value)) || 'rust';

  // Gebruik dezelfde door Vite verwerkte afbeelding voor het logo en de favicon.
  function apply(value) {
    root.dataset.theme = value;
    document.querySelector('meta[name="theme-color"]').content = themes.get(value).color;
    const logo = document.querySelector('link[rel=icon]');
    const brand = document.querySelector('.brand .' + value + '-only');
    logo.setAttribute('href', brand.getAttribute('src'));
  }
  apply(initial);

  document.addEventListener('DOMContentLoaded', () => {
    const trigger = document.querySelector('.theme-switch');
    const panel = document.querySelector('#theme-options');
    const choices = [...panel.querySelectorAll('[data-choice]')];
    const picker = document.querySelector('.theme-picker');

    function updateSelection(value) {
      const label = themes.get(value).label;
      trigger.title = 'Kies een thema';
      trigger.setAttribute('aria-label','Kies een thema, nu ' + label);
      for (const choice of choices) {
        choice.setAttribute('aria-pressed',String(choice.dataset.choice === value));
      }
      document.querySelector('#theme-announcement').textContent = 'Thema ' + label + ' actief';
    }
    function expand(open) {
      panel.hidden = !open;
      trigger.setAttribute('aria-expanded',String(open));
    }
    function closeAndFocus() {
      expand(false);
      trigger.focus({preventScroll:true});
    }
    function choose(next) {
      closeAndFocus();
      if (!themes.has(next) || root.dataset.theme === next) return;
      // Houd bij het vergelijken dezelfde sectie in beeld.
      const offset = document.querySelector('.masthead').getBoundingClientRect().bottom + 8;
      const active = [...document.querySelectorAll('main > section')].find(section => {
        const rect = section.getBoundingClientRect();
        return rect.top <= offset && rect.bottom > offset;
      });
      const top = active?.getBoundingClientRect().top;
      apply(next);
      updateSelection(next);
      if (active?.id) {
        window.scrollBy({top:active.getBoundingClientRect().top-top,behavior:'instant'});
      }
      try {localStorage.setItem(preference,next);} catch {}
      if (query && location.protocol !== 'file:') {
        const url = new URL(location.href);
        url.searchParams.set('thema',next);
        try {history.replaceState(null,'',url);} catch {}
      }
    }

    updateSelection(initial);
    trigger.addEventListener('click', () => expand(panel.hidden));
    for (const choice of choices) {
      choice.addEventListener('click', () => choose(choice.dataset.choice));
    }
    picker.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) {
        event.preventDefault();
        closeAndFocus();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const index = choices.indexOf(event.target);
        expand(true);
        const first = step === 1 ? 0 : choices.length - 1;
        choices[index < 0 ? first : (index + step + choices.length) % choices.length].focus();
      }
    });
    function closeOutside(event) {
      if (!panel.hidden && !picker.contains(event.target)) expand(false);
    }
    document.addEventListener('click',closeOutside);
    document.addEventListener('focusin',closeOutside);
  });
})();
