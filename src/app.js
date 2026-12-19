import './theme.js';

// Laat dit leeg voor de demoplanner. Gebruik alleen een eigen, geverifieerde boekingslink.
const bookingUrl = '';
const $ = (selector, root = document) => root.querySelector(selector);
const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const menu = $('.hamburger');
const nav = $('#navigation');
const toggle = $('.nav-toggle');
const serviceMenu = $('#service-menu');
const info = $('#info');
const planner = $('#planner');

function showServices(open) {
  toggle.setAttribute('aria-expanded', String(open));
  serviceMenu.hidden = !open;
}
function showMenu(open) {
  if (!open && !nav.classList.contains('open')) {showServices(false);return;}
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
  menu.innerHTML = icon(open ? 'close' : 'menu');
  nav.classList.toggle('open', open);
  if (!open) showServices(false);
}
menu.addEventListener('click', () => showMenu(!nav.classList.contains('open')));
toggle.addEventListener('click', () => showServices(serviceMenu.hidden));
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!serviceMenu.hidden) {
    showServices(false);
    toggle.focus();
  } else if (nav.classList.contains('open')) {
    showMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', (event) => {
  if (!event.target.closest('.services-nav')) showServices(false);
  if (!event.target.closest('nav,.hamburger')) showMenu(false);
});
window.matchMedia('(max-width:1140px)').addEventListener('change', () => showMenu(false));
for (const modal of [info, planner]) {
  $('.close', modal).addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });
}
document.addEventListener('click', (event) => {
  const target = event.target.closest('button,a');
  if (!event.target.closest('.services-nav')) showServices(false);
  if (!event.target.closest('nav,.hamburger') || target?.matches('a,[data-info]')) {
    if (target?.closest('.nav-popup') && target.matches('button')) {
      (nav.classList.contains('open') ? menu : toggle).focus();
    }
    showMenu(false);
  }
  if (target?.hasAttribute('data-plan')) {
    info.close();
    openPlanner(target.dataset.plan);
  } else if (target?.hasAttribute('data-info')) {
    showInfo(target.dataset.info);
  } else if (target?.hasAttribute('data-dismiss')) {
    planner.close();
  }
});

const uwv = 'https://www.uwv.nl/nl/ziek/';
const sources = {
  stappen: [uwv + 're-integratie/stappenplan-zieke-werknemer', 'UWV · Stappenplan bij ziekte'],
  wet: ['https://www.rijksoverheid.nl/themas/werk/ziekteverzuim-van-het-werk/regels-en-verplichtingen-bij-ziekte', 'Rijksoverheid · Regels bij ziekte'],
  melding: ['https://www.arboportaal.nl/onderwerpen/verzuim-en-re-integratie/verzuim/richtlijnen-werkgever-en-werknemer-bij-ziekteverzuim','Arboportaal · Ziekmelding en privacy'],
  arts: ['https://www.arboportaal.nl/onderwerpen/ondersteuning-bij-arbowet/bedrijfsarts/rol-van-de-bedrijfsarts-bij-ziekte-en-re-integratie', 'Arboportaal · De rol van de bedrijfsarts'],
  analyse: [uwv + 'loondoorbetaling/probleemanalyse', 'UWV · Probleemanalyse'],
  plan: [uwv + 'loondoorbetaling/plan-van-aanpak', 'UWV · Plan van aanpak en evaluaties'],
  visie: ['https://zoek.officielebekendmakingen.nl/stcrt-2023-13931.html', 'Staatscourant · Visie op de re-integratie'],
  week42: [uwv + 're-integratie/42e-weeksmelding', 'UWV · De 42e-weeksmelding'],
  spoor: [uwv + 'werkwijzer-poortwachter', 'UWV · Werkwijzer Poortwachter, zie hoofdstuk 4.3 over spoor 2'],
  verslag: [uwv + 're-integratie/verslag', 'UWV · Het re-integratieverslag'],
  toets: [uwv + 're-integratie/beoordeling-re-integratieverslag', 'UWV · Beoordeling re-integratie'],
  machtigen: ['https://www.uwv.nl/nl/inloggen/werkgeversportaal', 'UWV · Werkgeversportaal en machtigingen'],
  registratie: ['https://autoriteitpersoonsgegevens.nl/themas/werk-en-uitkering/zieke-werknemers/registratie-in-een-verzuimsysteem', 'Autoriteit Persoonsgegevens · Verzuimregistratie'],
  deskundigenoordeel: [uwv + 're-integratie/deskundigenoordeel', 'UWV · Bij een verschil van mening'],
  samen: [uwv + 'ziekteperiodes-optellen', 'UWV · Ziekteperiodes optellen']
};
function sourceLink(key) {
  const [url, name] = sources[key];
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`;
}

const milestones = [
  {
    title: 'De ziekmelding',
    task: 'Vraag hoe je contact kunt houden, hoe lang de afwezigheid naar verwachting duurt en wat er op het werk moet worden overgenomen. Vraag niet naar medische details.',
    action: 'Meld je medewerker binnen een week ziek bij de arbodienst of bedrijfsarts. Check of in jouw situatie ook een eerdere melding bij UWV nodig is.',
    source: 'melding'
  },
  {
    title: 'Probleemanalyse',
    task: 'Dreigt langdurig verzuim? Dan stelt de bedrijfsarts of arbodienst uiterlijk in week 6 een probleemanalyse op. Daarin staat wat je medewerker nog kan en welke aanpassingen kunnen helpen.',
    action: 'Plan alvast een gesprek met je medewerker om het advies te vertalen naar concrete afspraken over werk. Houd medische gegevens buiten je eigen dossier.',
    source: 'analyse'
  },
  {
    title: 'Plan van aanpak',
    task: 'Maak samen binnen twee weken na de probleemanalyse een plan van aanpak, doorgaans uiterlijk in week 8. Beschrijf welke taken en uren haalbaar zijn en wie welke actie oppakt.',
    action: 'Leg vast hoe jullie allebei tegen het plan aankijken. Wijs samen een casemanager aan die de uitvoering volgt en spreek een evaluatiedatum af.',
    source: 'plan'
  },
  {
    title: 'Voortgang bespreken',
    task: 'Bespreek minstens één keer per zes weken hoe de re-integratie verloopt. Welke taken lukken? Wat vraagt om aanpassing? Leg de uitkomst en de volgende acties vast.',
    action: 'Pas het plan van aanpak zo nodig aan en noteer beide visies. Vraag om een nieuw advies van de bedrijfsarts als de mogelijkheden veranderen.',
    source: 'plan'
  },
  {
    title: '42e-weeksmelding bij UWV',
    task: 'Is je medewerker na 42 weken nog niet volledig aan het werk? Doe de melding bij UWV uiterlijk op de eerste werkdag na de 42e ziekteweek. Dit kan via de Verzuimmelder in het werkgeversportaal.',
    action: 'Controleer vooraf of de juiste machtiging is geregeld. Bewaar de ontvangstbevestiging en ga door met de re-integratie.',
    source: 'week42'
  },
  {
    title: 'Eerstejaarsevaluatie',
    task: 'Evalueer rond het einde van het eerste ziektejaar samen de resultaten. Leg beide visies vast en bepaal welke aanpassingen in het plan nodig zijn.',
    action: 'Is structureel passend werk binnen de organisatie uit beeld? Onderzoek dan tijdig werk bij een andere werkgever (spoor 2). Dat kan al eerder nodig zijn. Blijf ook intern naar mogelijkheden kijken.',
    source: 'spoor'
  },
  {
    title: 'Voorbereiden op de WIA',
    task: 'In week 88 stuurt UWV je medewerker doorgaans een brief over de WIA-aanvraag. Als werkgever ontvang je een kopie. Bespreek de uiterste aanvraagdatum uit de brief.',
    action: 'Loop de probleemanalyse, het plan van aanpak, bijstellingen en evaluaties na. Vraag de bedrijfsarts of arbodienst op tijd om een actueel oordeel voor de eindevaluatie.',
    source: 'stappen'
  },
  {
    title: 'Eindevaluatie',
    task: 'Beschrijf samen wat jullie hebben gedaan en wat op dit moment lukt. Gebruik daarvoor het actuele oordeel van de bedrijfsarts of arbodienst.',
    action: 'Geef je medewerker kopieën van alle documenten van het re-integratieverslag. Spreek af wie de niet-medische stukken bij UWV aanlevert.',
    source: 'verslag'
  },
  {
    title: 'WIA-aanvraag indienen',
    task: 'Je medewerker vraagt de WIA-uitkering uiterlijk in week 93 aan. Volg de datum in de UWV-brief. Verstuur het re-integratieverslag uiterlijk één dag na de aanvraag.',
    action: 'Na onderlinge afspraak mag je als werkgever de niet-medische stukken uploaden. De medewerker stuurt medische informatie altijd zelf naar UWV en blijft verantwoordelijk voor het volledige verslag.',
    source: 'stappen'
  },
  {
    title: 'Na twee jaar ziekte',
    task: 'De gebruikelijke loondoorbetalingsperiode loopt af. UWV beoordeelt de re-integratie-inspanningen en, bij een WIA-aanvraag, het mogelijke recht op een uitkering.',
    action: 'Controleer de beslissing en eventuele verlenging voordat je de loonbetaling aanpast. Bij onvoldoende inspanningen kan UWV maximaal een extra jaar loondoorbetaling opleggen.',
    source: 'toets'
  }
];
const momentSelect = $('#moment');
const last = milestones.length - 1;
const progress = $('#steps');
milestones.forEach((stage, index) => {
  const button = document.createElement('button');
  button.title = momentSelect.options[index].text + ' · ' + stage.title;
  button.setAttribute('aria-label', button.title);
  button.addEventListener('click', () => displayMoment(index));
  progress.append(button);
});
function displayMoment(index) {
  if (index < 0 || index > last) return;
  const {title, task, action, source} = milestones[index];
  momentSelect.selectedIndex = index;
  $('#previous').disabled = index === 0;
  $('#following').disabled = index === last;
  Array.from(progress.children).forEach((item, i) => {
    item.classList.toggle('passed', i < index);
    if (i === index) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  $('#milestone').innerHTML = `<h3>${title}</h3><p>${task}</p><p>${action}</p>${sourceLink(source)}`;
}
momentSelect.addEventListener('change', () => displayMoment(momentSelect.selectedIndex));
$('#previous').addEventListener('click', () => displayMoment(momentSelect.selectedIndex - 1));
$('#following').addEventListener('click', () => displayMoment(momentSelect.selectedIndex + 1));
displayMoment(0);

const pages = {
  abonnementen: `
    <p class="eyebrow">Verzuimabonnementen</p>
    <h2 id="info-title">Advies of <em>regie?</em></h2>
    <p>Kies hoeveel je zelf wilt doen. Bij beide abonnementen heb je rechtstreeks contact met mij en werk ik samen met je eigen arbodienst.</p>
    <div class="compare">
      <div class="price-block">
        <h3>Advies</h3>
        <p>Jij voert de gesprekken en houdt het dossier bij. Ik kijk mee en adviseer je.</p>
        <p class="price"><strong>€ 149</strong> per maand</p>
        <ul class="ticks"><li>Persoonlijk advies bij ziekmeldingen</li><li>Overzicht van komende termijnen</li><li>Maandelijkse dossiercheck</li></ul>
        <button class="btn" data-plan="Advies">Bespreek Advies</button>
      </div>
      <div class="price-block">
        <h3>Regie</h3>
        <p>Ik begeleid het traject en houd de afspraken met alle betrokkenen bij.</p>
        <p class="price"><strong>€ 349</strong> per maand</p>
        <ul class="ticks"><li>Alles uit Advies</li><li>Voorbereiding en opvolging van gesprekken</li><li>Dossieropbouw en afstemming met UWV</li></ul>
        <button class="btn" data-plan="Regie">Bespreek Regie</button>
      </div>
    </div>
    <p class="small">Voorbeeldpakketten en tarieven per organisatie, exclusief btw en kosten van de arbodienst of andere specialisten. In een voorstel leggen we het aantal dossiers, de inzet en de looptijd vast.</p>`,
  samenwerking: `
    <p class="eyebrow">Langdurige samenwerking</p>
    <h2 id="info-title">Een verzuimexpert <em>op zzp-basis.</em></h2>
    <p>Zijn er meer dossiers dan je team aankan? Of zijn er langdurige trajecten waarbij de volgende stap onduidelijk is? Als zelfstandig casemanager begeleid ik een afgesproken groep dossiers voor een langere periode.</p>
    <h3>Zo kan een opdracht eruitzien</h3>
    <p>Je hebt tien lopende dossiers die aandacht vragen. Gedurende zes maanden breng ik per dossier de voortgang in kaart en begeleid ik de gesprekken en vervolgacties.</p>
    <ul class="ticks"><li>Bij de start een overzicht van prioriteiten en risico’s</li><li>Vast overleg met HR, leidinggevenden en arbodienst</li><li>Overdracht met acties en een planning per dossier</li></ul>
    <p class="price"><strong>€ 95</strong> per uur</p>
    <p class="small">Voorbeeldopdracht en indicatief tarief, exclusief btw. We bespreken vooraf het resultaat, de inzet, de looptijd en de zelfstandige uitvoering van de opdracht.</p>
    <button class="btn" data-plan="Zzp-samenwerking">Bespreek je opdracht</button>`,
  bronnen: `
    <p class="eyebrow">Poortwachtercheck</p>
    <h2 id="info-title">Bronnen en <em>uitzonderingen.</em></h2>
    <p>De check gaat uit van één doorlopende ziekteperiode bij een werknemer in loondienst. De precieze stappen hangen af van de situatie en het advies van de bedrijfsarts.</p>
    <p>Bijvoorbeeld bij ziek uit dienst gaan, een Ziektewet-uitkering of herstel gevolgd door een nieuwe ziekmelding binnen vier weken kunnen andere regels gelden. Gebruik dan het stappenplan van UWV en controleer de termijnen in je correspondentie.</p>
    <h3>Officiële bronnen</h3>
    <ul class="sources">${Object.keys(sources).map(key => `<li>${sourceLink(key)}</li>`).join('')}</ul>
    <p class="small">Geraadpleegd op 19 december 2026. De check geeft algemene informatie. Voor een individueel dossier is een aparte beoordeling nodig.</p>`,
  privacy: `
    <p class="eyebrow">Verzuimproof</p>
    <h2 id="info-title">Je <em>privacy.</em></h2>
    <p>De Poortwachtercheck en de demonstratie van de afspraakplanner werken lokaal in je browser. Je keuzes en formuliergegevens worden niet door de site opgeslagen of verzonden. Gebruik in de demo alleen fictieve contactgegevens.</p>
    <h3>Geen medische gegevens</h3>
    <p>Deel geen namen, diagnoses of andere gegevens van medewerkers via deze website. Voor een kennismaking is een algemene omschrijving van je vraag genoeg.</p>
    <h3>Bezoek en externe links</h3>
    <p>Je themakeuze blijft op dit apparaat bewaard, als je browser dat toestaat. De pagina gebruikt geen eigen advertentie- of analysecookies. De hostingdienst kan technische gegevens verwerken om de pagina te tonen en te beveiligen. Open je een externe bron, dan geldt de privacyverklaring van die website.</p>`
};
function showInfo(key) {
  if (!Object.hasOwn(pages,key)) return;
  info.classList.toggle('wide', key === 'abonnementen');
  $('#info-content').innerHTML = pages[key];
  info.showModal();
  info.scrollTop = 0;
}

// De demo blijft in het browsergeheugen. Er worden geen afspraken of contactgegevens bewaard.
const booking = $('#booking');
const interests = ['Ik wil eerst overleggen', 'Advies', 'Regie', 'Zzp-samenwerking'];
const slots = ['09:00', '10:30', '13:00', '15:30'];
const monthLabel = new Intl.DateTimeFormat('nl-NL', {month:'long',year:'numeric'});
const dateLabel = new Intl.DateTimeFormat('nl-NL', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
const demoNotice = '<p class="demo"><strong>Demoplanner.</strong> Gebruik fictieve gegevens. Er wordt niets verzonden of gereserveerd.</p>';
let firstDay, viewMonth, selected, time, interest;
const draft = {name:'',company:'',email:''};
function dutchToday() {
  const nl = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  return new Date(nl + 'T12:00:00');
}
function shiftMonth(date, n) {
  return new Date(date.getFullYear(),date.getMonth()+n,1,12);
}
function available(date) {
  const holiday = ['1-1','4-27','5-5','12-25','12-26'].includes((date.getMonth()+1) + '-' + date.getDate());
  return date > firstDay && !holiday && ![0,6].includes(date.getDay());
}
function openPlanner(plan) {
  if (bookingUrl) {
    window.location.assign(bookingUrl);
    return;
  }
  firstDay = dutchToday();
  selected = new Date(firstDay);
  do {selected.setDate(selected.getDate() + 1);} while (!available(selected));
  viewMonth = shiftMonth(selected,0);
  time = '';
  interest = interests.includes(plan) ? plan : interests[0];
  renderDates();
  planner.showModal();
  planner.scrollTop = 0;
}
planner.addEventListener('close', () => {
  booking.replaceChildren();
  draft.name = draft.company = draft.email = '';
  time = interest = '';
  selected = null;
});
function bookingHeader(title) {
  return `<p class="eyebrow">Kennismaking</p>
  <h2 id="booking-title" tabindex="-1">${title}</h2>
  <div class="booking-meta"><span>${icon('time')}30 minuten</span><span>${icon('video')}Online</span><span>${icon('check')}Vrijblijvend</span></div>`;
}
function focusBooking() {
  $('#booking-title').focus({preventScroll:true});
  planner.scrollTop = 0;
}
function renderDates() {
  booking.innerHTML = bookingHeader('Kies een <em>moment.</em>') + demoNotice + `
    <div class="month">
      <button class="circle prev" id="prev-month" aria-label="Vorige maand">${icon('next')}</button>
      <h3 id="month-label" aria-live="polite"></h3>
      <button class="circle" id="next-month" aria-label="Volgende maand">${icon('next')}</button>
    </div>
    <div class="days" aria-labelledby="month-label"></div>
    <span class="time-label" aria-live="polite"></span>
    <div class="times">${slots.map(slot => `<button type="button" aria-pressed="false">${slot}</button>`).join('')}</div>
    <button class="btn" id="to-details" disabled>Verder naar je gegevens</button>`;
  $('#prev-month').onclick = () => moveMonth(-1);
  $('#next-month').onclick = () => moveMonth(1);
  $('.times').onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    time = button.textContent;
    refreshTime();
  };
  $('#to-details').onclick = renderDetails;
  renderMonth();
}
function moveMonth(n) {
  viewMonth = shiftMonth(viewMonth,n);
  selected = new Date(viewMonth);
  while (!available(selected)) selected.setDate(selected.getDate()+1);
  time = '';
  renderMonth();
}
function renderMonth() {
  const firstPossible = new Date(firstDay);
  do {firstPossible.setDate(firstPossible.getDate()+1);} while (!available(firstPossible));
  $('#prev-month').disabled = viewMonth <= shiftMonth(firstPossible,0);
  $('#next-month').disabled = viewMonth >= shiftMonth(firstDay,3);
  $('#month-label').textContent = monthLabel.format(viewMonth);
  const days = $('.days');
  days.innerHTML = ['Ma','Di','Wo','Do','Vr','Za','Zo'].map(d => `<span>${d}</span>`).join('');
  const count = new Date(viewMonth.getFullYear(),viewMonth.getMonth()+1,0).getDate();
  for (let day=1;day<=count;day++) {
    const date = new Date(viewMonth);
    date.setDate(day);
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = !available(date);
    button.textContent = day;
    button.setAttribute('aria-label',dateLabel.format(date));
    button.setAttribute('aria-pressed',String(+selected === +date));
    if (day === 1) button.classList.add('first-day-' + ((date.getDay()+6)%7 + 1));
    button.addEventListener('click', () => {
      if (+date !== +selected) time = '';
      selected = date;
      $('.days [aria-pressed=true]')?.setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
      refreshTime();
    });
    days.append(button);
  }
  refreshTime();
}
function refreshTime() {
  $('.time-label').textContent = selected.toLocaleDateString('nl-NL', {weekday:'long',day:'numeric',month:'long'}) + ' · Nederlandse tijd';
  for (const b of $('.times').children) b.setAttribute('aria-pressed',String(b.textContent === time));
  $('#to-details').disabled = !time;
}
function renderDetails() {
  booking.innerHTML = bookingHeader('Jouw <em>gegevens.</em>') + `
    <p class="summary">${dateLabel.format(selected)} om ${time} <button type="button" class="text-btn" id="change">Wijzig</button></p>
    ${demoNotice}
    <form autocomplete="off">
      <label>Naam<input name="name" required maxlength="80" placeholder="Voor- en achternaam" pattern=".*[^ ].*"></label>
      <label>Organisatie<input name="company" required maxlength="100" placeholder="Bedrijfsnaam" pattern=".*[^ ].*"></label>
      <label>Zakelijk e-mailadres<input name="email" type="email" required maxlength="200" placeholder="naam@voorbeeld.nl"></label>
      <label>Ik heb interesse in<select name="plan">${interests.map(plan => `<option>${plan}</option>`).join('')}</select></label>
      <button type="submit" class="btn">Bekijk voorbeeldbevestiging</button>
    </form>`;
  const form = $('form', booking);
  for (const key of Object.keys(draft)) {
    const field = form.elements.namedItem(key);
    field.value = draft[key];
    field.addEventListener('input', () => { draft[key] = field.value; });
  }
  form.elements.plan.value = interest;
  form.elements.plan.onchange = () => {interest = form.elements.plan.value;};
  $('#change').onclick = () => {renderDates(); focusBooking();};
  form.onsubmit = event => {
    event.preventDefault();
    booking.innerHTML = `<div class="done">${icon('check')}</div>
      <p class="eyebrow">Voorbeeldbevestiging</p>
      <h2 id="booking-title" tabindex="-1">Je <em>kennismaking.</em></h2>
      <p class="summary"><strong>${dateLabel.format(selected)} om ${time}</strong><br>30 minuten online · ${interest}</p>
      <p>We bespreken waar je als werkgever tegenaan loopt en welke begeleiding daarbij past. Je hoeft geen verzuimdossiers te delen.</p>
      <p class="demo"><strong>Dit was een demo.</strong> Er is geen afspraak gemaakt. Je gegevens zijn niet verzonden of opgeslagen.</p>
      <button class="btn" data-dismiss>Terug naar de website</button>
      <button class="text-btn restart">Ander moment kiezen</button>`;
    $('.restart').onclick = () => {renderDates();focusBooking();};
    focusBooking();
  };
  focusBooking();
}
