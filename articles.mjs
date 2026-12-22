import {readFile, readdir} from 'node:fs/promises';

const directory = new URL('./src/artikelen/', import.meta.url);
const previewSize = 3;
const pageSize = 9;
const overview = page => page === 1 ? 'overzicht.html' : `overzicht-${page}.html`;

export async function readArticles() {
  const files = (await readdir(directory)).filter(name => name.endsWith('.json'));
  return Promise.all(files.map(async file => {
    const article = JSON.parse(await readFile(new URL(file, directory), 'utf8'));
    // Alleen in de paginakop krijgt het tweede deel van de titel nadruk.
    const heading = article.title.map(text => text.split('\n'));
    const title = heading.map(parts => parts.join(' '));
    return {...article, slug:file.slice(0, -5), heading, title};
  }));
}

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const translated = ([nl,en]) => `data-en="${escape(en)}">${escape(nl)}`;
const arrow = '<svg class="icon" aria-hidden="true"><use href="#lucide-arrow-up"/></svg>';
const back = (href, label) => `<a class="reading-link back" href="${href}">${arrow}<span ${translated(label)}</span></a>`;

function readingTime(article) {
  const [nl,en] = [1,2].map(i => {
    const words = [article.summary[i-1], ...article.body.map(block => block[i])].join(' ').trim().split(/\s+/);
    return Math.ceil(words.length / 210);
  });
  return `<span data-en="${en} min read">${nl} min leestijd</span>`;
}

function cards(articles, home) {
  const tag = home ? 'h3' : 'h2';
  return `<div class="article-grid">${articles.map(article => `
    <a class="article-card" href="${home ? 'artikelen/' : ''}${article.slug}.html" aria-labelledby="card-${article.slug}">
      <img src="assets/${article.image}" width="1140" height="760" alt="" loading="lazy">
      <div class="reading-meta"><span ${translated(article.category)}</span>${readingTime(article)}</div>
      <${tag} id="card-${article.slug}" ${translated(article.title)}</${tag}>
      <p ${translated(article.summary)}</p>
      <span class="reading-link"><span data-en="Read article">Lees artikel</span>${arrow}</span>
    </a>`).join('')}
  </div>`;
}

function archive(articles, page, total) {
  const start = (page - 1) * pageSize;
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

function story(article, returnUrl, next) {
  const heading = article.heading?.every(parts => parts.length === 2)
    ? `<span ${translated(article.heading.map(parts => parts[0]))}</span> <em ${translated(article.heading.map(parts => parts[1]))}</em>`
    : `<span ${translated(article.title)}</span>`;
  const paragraphs = article.body.map(([tag,nl,en]) => {
    if (!['p','h2','blockquote'].includes(tag)) throw Error('Onbekend tekstonderdeel in ' + article.slug);
    return `<${tag} ${translated([nl,en])}</${tag}>`;
  });
  return `<article class="story">
    <header class="story-header">
      <div class="wrap">
        <div class="story-tools">
          ${back(returnUrl, ['Kennisbank', 'Knowledge base'])}
          <div class="story-time">
            <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/></svg>
            ${readingTime(article)}
          </div>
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
      ${next === article ? '' : `<a class="read-next" href="${next.slug}.html">
        <span data-en="Read next">Lees verder</span><strong ${translated(next.title)}</strong>${arrow}
      </a>`}
    </div>
  </article>`;
}

// Alle pagina’s delen de navigatie, het contactblok, de voettekst en de vensters.
function articlePage(template, content, title, description, source) {
  return template
    .replace(/<title .*?<\/title>/, () => `<title ${translated(title.map(t => t + ' | Verzuimproof'))}</title>`)
    .replace(/<meta name="description".*?>/, () => `<meta name="description" content="${escape(description[0])}" data-en-content="${escape(description[1])}">`)
    .replace(/<main id="inhoud">.*?(?=<section class="closing")/s, () => `<main id="inhoud">\n    ${content}\n    `)
    .replace('class="closing" data-source="Kennismaken"', () => `class="closing" data-source="${escape(source)}"`)
    .replaceAll('class="brand" href="#top"', 'class="brand" href="../index.html"')
    .replaceAll(/href="#(diensten|werkwijze|artikelen|vragen)"/g, 'href="../index.html#$1"')
    .replaceAll(/(src|href)="(assets\/|app\.js|style\.css)/g, '$1="../$2');
}

export function renderPages(template, entries) {
  const articles = entries.toSorted((a,b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  const pages = new Map();
  const hasArchive = articles.length > previewSize;
  const more = hasArchive ? `<div class="all-articles"><a class="btn outline" href="artikelen/${overview(1)}"><span data-en="Explore the knowledge base">Bekijk de kennisbank</span>${arrow}</a></div>` : '';
  pages.set('index.html', {
    html: template.replace('<!-- article cards -->', () => cards(articles.slice(0, previewSize), true) + more)
  });
  const total = Math.ceil(articles.length / pageSize);
  for (let page = 1; page <= total; page++) {
    const title = ['Kennisbank', 'Knowledge base'].map(t => total > 1 ? t + ' · ' + page : t);
    const description = ['Praktische tips voor werkgevers over verzuim en werkhervatting.', 'Practical guidance on sickness absence and returning to work for employers.'];
    pages.set('artikelen/' + overview(page), {
      html: articlePage(template, archive(articles, page, total), title, description, 'Kennisbank'),
      title: title[0], description: description[0], image: articles[0].image
    });
  }
  articles.forEach((article, index) => {
    const {slug, image, title, summary, alt} = article;
    if (!/^[a-z0-9-]+$/.test(slug) || /^overzicht(-\d+)?$/.test(slug) || !/^[a-z0-9-]+\.webp$/.test(image)) {
      throw Error('Controleer de bestandsnaam of afbeelding van ' + slug);
    }
    const returnUrl = hasArchive ? overview(Math.floor(index / pageSize) + 1) : '../index.html#artikelen';
    const content = story(article, returnUrl, articles[(index + 1) % articles.length]);
    pages.set('artikelen/' + slug + '.html', {
      html: articlePage(template, content, title, summary, 'Artikel · ' + title[0]),
      title: escape(title[0]), description: escape(summary[0]), image, alt: escape(alt[0]), type: 'article'
    });
  });
  return pages;
}
