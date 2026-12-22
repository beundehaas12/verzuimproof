const previewSize = 3;
const pageSize = 9;
const overview = page => page === 1 ? 'overzicht.html' : `overzicht-${page}.html`;

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const translated = ([nl,en]) => `data-en="${escape(en)}">${escape(nl)}`;
const arrow = '<svg class="icon" aria-hidden="true"><use href="#lucide-arrow-up"/></svg>';
const back = (href, label) => `<a class="reading-link back" href="${href}">${arrow}<span ${translated(label)}</span></a>`;

function readingTime(article) {
  const [nl,en] = [1,2].map(i => {
    const text = article.body.filter(([tag]) => ['h2','p','blockquote'].includes(tag)).map(block => block[i]);
    const words = [article.summary[i-1], ...text].join(' ').trim().split(/\s+/);
    return Math.ceil(words.length / 210);
  });
  return `<span data-en="${en} min read">${nl} min leestijd</span>`;
}

function cards(articles, home) {
  const tag = home ? 'h3' : 'h2';
  return `<div class="article-grid">${articles.map(article => `
    <a class="article-card" href="${home ? 'artikelen/' : ''}${article.slug}.html" aria-labelledby="card-${article.slug}">
      <img src="assets/${article.image}" width="1140" height="760" alt="${escape(article.alt[0])}" data-en-alt="${escape(article.alt[1])}" loading="lazy">
      <div class="reading-meta"><span ${translated(article.category)}</span>${readingTime(article)}</div>
      <${tag} id="card-${article.slug}" ${translated(article.title)}</${tag}>
      <p ${translated(article.summary)}</p>
      <span class="reading-link"><span data-en="Read article">Lees artikel</span>${arrow}</span>
    </a>`).join('')}
  </div>`;
}

function archive(articles, page, total, sliced=false) {
  const start = sliced?0:(page - 1) * pageSize;
  return `<section class="articles archive">
    <div class="wrap">
      ${back('../index.html#artikelen', ['Terug naar de startpagina', 'Back to home'])}
      <h1 data-en="Knowledge base">Kennisbank</h1>
      ${cards(articles.slice(start, start + pageSize), false)}
      ${total === 1 ? '' : `<nav class="archive-nav" aria-label="Kennisbank" data-en-label="Knowledge base">
        ${page > 1 ? back(overview(page - 1), ['Vorige','Previous']) : ''}
        <span data-en="Page ${page} of ${total}">Pagina ${page} van ${total}</span>
        ${page < total ? `<a class="reading-link" href="${overview(page+1)}"><span data-en="Next">Volgende</span>${arrow}</a>` : ''}
      </nav>`}
    </div>
  </section>`;
}

const services = {
  verzuim: 'data-info="dossier" data-option="verzuim"',
  wia: 'data-info="dossier" data-option="wia"',
  abonnementen: 'data-info="abonnementen"',
  samenwerking: 'data-info="samenwerking"'
};

function serviceLink(key, label) {
  const content = `<span ${translated(label)}</span>${arrow}`;
  if (key === 'trainingen') return `<a class="reading-link" href="#trainingen">${content}</a>`;
  if (!Object.hasOwn(services, key)) throw Error('Onbekende dienst: ' + key);
  return `<button type="button" class="reading-link" ${services[key]} aria-haspopup="dialog">${content}</button>`;
}

function references(sources = []) {
  if (!sources.length) return '';
  const links = sources.map(([url, nl, en]) => {
    if (new URL(url).protocol !== 'https:') throw Error('Gebruik een HTTPS-bron');
    return `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer" ${translated([nl,en])}</a>`;
  });
  return `<div class="story-sources"><strong data-en="Sources in Dutch">Bronnen</strong>${links.join('')}</div>`;
}

function contactBox(box, id) {
  if (box.hidden) return '';
  if (box.type==='link') return `<button class="reading-link" data-target="${escape(box.target)}"><span ${translated(box.label)}</span>${arrow}</button>`;
  const destination = box.target ? `data-target="${escape(box.target)}"` : `data-contact="${escape(box.topic)}"`;
  return `<aside class="story-contact" aria-labelledby="${id}">
    <h2 id="${id}" ${translated(box.question)}</h2>
    <p ${translated(box.explanation)}</p>
    <div class="contact-options">
      <button type="button" class="btn" ${destination} aria-haspopup="dialog" ${translated(box.label)}</button>
      ${box.phone === false ? '' : '<span data-call></span>'}
    </div>
  </aside>`;
}

function story(article, returnUrl, next) {
  const heading = article.heading?.every(parts => parts.length === 2)
    ? `<span ${translated(article.heading.map(parts => parts[0]))}</span> <em ${translated(article.heading.map(parts => parts[1]))}</em>`
    : `<span ${translated(article.title)}</span>`;
  const paragraphs = article.body.map(([tag,...text], index) => {
    if (tag === 'cta') return contactBox(text[0], 'cta-' + index);
    if (tag === 'link') return `<button class="reading-link" data-target="${escape(text[0])}"><span ${translated(text.slice(1))}</span>${arrow}</button>`;
    if (tag === 'service') return serviceLink(text[0], text.slice(1));
    if (!['p','h2','blockquote'].includes(tag)) throw Error('Onbekend tekstonderdeel in ' + article.slug);
    return `<${tag} ${translated(text)}</${tag}>`;
  });
  const page = article.kind === 'page';
  return `<article class="story" data-source="${page ? 'Pagina' : 'Artikel'} · ${escape(article.title[0])}">
    <header class="story-header">
      <div class="wrap">
        <div class="story-tools">
          ${page ? back('../index.html', ['Startpagina','Home']) : back(returnUrl, ['Kennisbank', 'Knowledge base'])}
          ${page ? '' : `<div class="story-time">
            <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/></svg>
            ${readingTime(article)}
          </div>`}
        </div>
        <div class="story-intro center">
          <p class="eyebrow" ${translated(article.category)}</p>
          <h1>${heading}</h1>
          <p class="story-summary" ${translated(article.summary)}</p>
        </div>
      </div>
    </header>
    <div class="wrap story-body">
      ${paragraphs.join('\n      ')}
      ${references(article.sources)}
      ${contactBox(article.contact, 'story-question')}
      ${next === article ? '' : `<a class="read-next" href="${next.slug}.html">
        <span data-en="Read next">Lees verder</span><strong ${translated(next.title)}</strong>${arrow}
      </a>`}
    </div>
  </article>`;
}

// Alle pagina’s delen de navigatie, het contactblok, de voettekst en de vensters.
function articlePage(template, content, title, description, archivePage = false) {
  // De leespagina heeft al een eigen contactblok voor het onderwerp.
  const closing = archivePage ? template.match(/<section class="closing".*?<\/section>/s)[0]
    .replace('data-source="Kennismaken"', 'data-source="Kennisbank"') : '';
  return template
    .replace(/<title .*?<\/title>/, () => `<title ${translated(title.map(t => t + ' | Verzuimproof'))}</title>`)
    .replace(/<meta name="description".*?>/, () => `<meta name="description" content="${escape(description[0])}" data-en-content="${escape(description[1])}">`)
    .replace(/<main id="inhoud">.*?<\/main>/s, () => `<main id="inhoud">\n    ${content}\n    ${closing}\n  </main>`)
    .replaceAll('class="brand" href="#top"', 'class="brand" href="../index.html"')
    .replaceAll(/href="#(diensten|werkwijze|trainingen|artikelen|vragen)"/g, 'href="../index.html#$1"')
    .replaceAll(/(src|href)="(assets\/|app\.js|style\.css)/g, '$1="../$2');
}

export function renderPages(template, entries, publication) {
  const articles = entries.filter(e=>e.kind!=='page' && (!publication||e.rank>=0))
    .toSorted((a,b) => publication?a.rank-b.rank:b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  const pages = new Map();
  const count=publication?.total??articles.length;
  const hasArchive = count > previewSize;
  const more = hasArchive ? `<div class="all-articles"><a class="btn outline" href="artikelen/${overview(1)}"><span data-en="Explore the knowledge base">Bekijk de kennisbank</span>${arrow}</a></div>` : '';
  pages.set('index.html', {
    html: template.replace('<!-- article cards -->', () => cards(articles.slice(0, previewSize), true) + more)
  });
  const total = Math.max(1,Math.ceil(count/pageSize));
  for (let page = publication?.number||1; page <= (publication?.number||total); page++) {
    const title = ['Kennisbank', 'Knowledge base'].map(t => total > 1 ? t + ' · ' + page : t);
    const description = ['Praktische tips voor werkgevers over verzuim en werkhervatting.', 'Practical guidance on sickness absence and returning to work for employers.'];
    pages.set('artikelen/' + overview(page), {
      html: articlePage(template, archive(articles, page, total, !!publication), title, description, true),
      title: title[0], description: description[0], image: articles[0]?.image
    });
  }
  for (const page of entries.filter(entry => entry.kind === 'page')) {
    if (!/^[a-z0-9-]+$/.test(page.slug)) throw Error('Ongeldig paginapad');
    pages.set('paginas/' + page.slug + '.html', {
      html:articlePage(template, story(page, '', page), page.title, page.summary)
    });
  }
  articles.forEach((article, index) => {
    if(publication && publication.slug!==article.slug) return;
    const {slug, image, title, summary, alt} = article;
    if (!/^[a-z0-9-]+$/.test(slug) || /^overzicht(-\d+)?$/.test(slug) || !/^[a-z0-9-]+\.webp$/.test(image)) {
      throw Error('Controleer de bestandsnaam of afbeelding van ' + slug);
    }
    const returnUrl = hasArchive ? overview(Math.floor(index / pageSize) + 1) : '../index.html#artikelen';
    const content = story(article, returnUrl, articles[(index + 1) % articles.length]);
    pages.set('artikelen/' + slug + '.html', {
      html: articlePage(template, content, title, summary),
      title: escape(title[0]), description: escape(summary[0]), image, alt: escape(alt[0]), type: 'article'
    });
  });
  return pages;
}
