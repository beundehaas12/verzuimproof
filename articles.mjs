import {renderPages as render} from './src/render.js';
import {withFooter} from './src/cms/footer.js';
import {readFile, readdir} from 'node:fs/promises';

export function renderPages(template,entries,publication) {
  return render(withFooter(template),entries,publication);
}

const directory = new URL('./src/artikelen/', import.meta.url);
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
