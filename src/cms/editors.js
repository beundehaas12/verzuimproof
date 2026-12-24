import {slotEditor} from './cta-ui.js';
import {isHeroCard} from './ctas.js';
import {groups,bindings,template,serviceTypes} from './content.js';
import {fields,esc,btn,tool,link,panel,fold,hint,pill,row,cols,get,languageSwitch} from './fields.js';
import {icon} from './icons.js';
import {analyticsCopy,analyticsVisit} from './analytics.js';
import {categoryKey,categoryOptions} from './categories.js';
import {companyFields,businessGroups,privacyGroups,privacyDefaults} from './legal.js';

const original=new DOMParser().parseFromString(template,'text/html');
// A legacy button still uses the section's quick_subtitle. A CTA block owns all its text.
const replacedSubtitle=(id,section,index)=>id==='hero' && index===4 && section.actions[3]?.type==='cta';
export const blockTypes={p:['Alinea','text'],h2:['Tussenkop','text'],blockquote:['Citaat','quote'],link:['CTA-knop','link'],cta:['CTA-blok','pointer']};
export const archiveLabels={name:'Titel van het overzicht',description:'Metabeschrijving',more:'Knop naar overzicht',read:'Knop op artikelkaarten',next:'Volgend artikel',back:'Terug naar startpagina',sources:'Bronvermelding'};
function dragGrip(index,length,label) {
  return `<button type="button" class="block-grip" data-index="${index}" aria-label="${label} ${index+1} verplaatsen" aria-keyshortcuts="ArrowUp ArrowDown" title="Versleep of gebruik de pijltjestoetsen" ${length<2?'disabled':''}>${icon('grip',22)}</button>`;
}
export function categoryPicker(data,doc,lang) {
  const article=doc.kind==='article';
  const options=categoryOptions(data);
  const selected=categoryKey(doc.category[0]);
  const label=pair=>pair[lang]||pair[0];
  const choices=[...options].sort((a,b)=>label(a[1]).localeCompare(label(b[1]),lang?'en':'nl'));
  const other=doc.category[1-lang];
  const missing=doc.category[0]&&!doc.category[1].trim();
  return `<div class="category-picker">
    <label class="field"><span>${article?'Categorie (verplicht)':'Boventitel (optioneel)'}</span>
      <select id="category" aria-describedby="category-note category-error" ${article?'required':''}>
        <option value="">${article?'Kies een categorie':'Geen boventitel'}</option>
        ${choices.map(([key,pair])=>`<option value="${esc(key)}" ${key===selected?'selected':''}>${esc(label(pair))}</option>`).join('')}
      </select>
    </label>
    <small id="category-note">${other?(lang?'Nederlands':'Engels')+' · '+esc(other):''}</small>
    <p class="category-error" id="category-error" role="alert"></p>
    ${missing?btn('category-complete','Engels aanvullen','edit','plain'):''}
    ${btn('category-new','Nieuwe categorie','plus','plain')}
  </div>`;
}

export function categoryForm(name='') {
  const explanation=name?'Vul de Engelse naam aan voor alle onderdelen met deze categorie.':
    'Geef de categorie een naam in beide talen. Zodra je dit onderdeel opslaat, kun je de categorie ook elders gebruiken.';
  return `<form id="category-form" class="stack small" novalidate>
    ${hint(explanation)}
    <label class="field"><span>Nederlandse naam</span>
      <input lang="nl" name="nl" required value="${esc(name)}" ${name?'readonly':''} aria-describedby="category-feedback">
    </label>
    <label class="field"><span>Engelse naam</span>
      <input lang="en" name="en" required aria-describedby="category-feedback">
    </label>
    <p id="category-feedback" class="hint" role="status"></p>
    <div class="inline">${btn('close','Annuleren','','plain')}<button class="button primary" type="submit">${name?'Aanvullen':'Toevoegen en kiezen'}</button></div>
  </form>`;
}
export function editors(data,lang,blockLanguage=()=>lang,analytics=false) {
  const {field,bi,toggle,select,tools,points,imageField}=fields(data,lang);
  // Switching a text block shouldn't rebuild the CTA usage index.
  let slots;
  const action=(path,language)=>(slots??=slotEditor(data,lang))(path,language);
  const cta=path=>panel('CTA',action(path));
  const controls=(path,i,length)=>`<div class="tools">${tool('up:'+path+':'+i,'Omhoog','up',i===0)}${tool('down:'+path+':'+i,'Omlaag','down',i===length-1)}</div>`;
  function section(id,stacked=false) {
    const section=data.sections[id], path='sections.'+id;
    const showAnalytics=analytics && (id==='cookies'||id==='privacy');
    const automatic=showAnalytics?Object.entries(analyticsCopy(data.single)):[];
    const {texts}=bindings(original,id);
    const copy=texts.map(({el,label},i)=>{
      if(replacedSubtitle(id,section,i)) return '';
      const notice=automatic.find(([selector])=>el.matches(selector));
      if(notice) {
        return `<div class="field"><span>${esc(label)} · Automatisch bij Google Analytics</span>
          <strong>${esc(notice[1][lang])}</strong></div>`;
      }
      if(showAnalytics && el.matches('#privacy > p:last-child')) {
        const value=analyticsVisit(section.texts[i][lang]);
        return `<label class="field"><span>${esc(label)}</span><textarea rows="4" data-field="${path}.texts.${i}.${lang}">${esc(value)}</textarea></label>`;
      }
      const text=section.texts[i][0];
      const name=['Label','Link of knop'].includes(label)?text:label;
      return bi(path+'.texts.'+i,name,text.length>68?'area':'text');
    }).join('');
    const actions=section.actions.map((a,i)=>{
      const title=isHeroCard(id,i)?'Gele kaart bij de foto':section.actions.length>1?'CTA '+(i+1):'CTA';
      return panel(title,action(path+'.actions.'+i),icon('pointer'));
    }).join('');
    const body=(id==='privacy'?noticeEditor('privacy',privacyGroups):'')+
      panel(id==='privacy'?'Bestaande teksten en koppen':groups[id][0],copy)+actions;
    const settings=(section.image?panel('Afbeelding',imageField(path+'.image')):'')+
      (data.order.includes(id)||'phone' in section?panel('Weergave',
        (data.order.includes(id)?toggle(path+'.visible','Toon op de startpagina'):'')+
        ('phone' in section?toggle(path+'.phone','Telefoonnummer tonen'):'')
      ):'')+
      (id==='diensten'?panel('Dienstkaarten',hint('Namen, prijzen en knoppen beheer je bij de diensten.')+link('diensten','Naar diensten','layers')):'')+
      (id==='artikelen'?panel('Artikelen',hint('Hier verschijnen de drie nieuwste gepubliceerde artikelen.')+link('kennisbank','Naar kennisbank','book')):'')+
      (id==='cookies'?panel('Cookiekeuze',
        hint('De keuze blijft 180 dagen geldig. Bij een gekoppelde GA4-tag krijgen bezoekers automatisch aangepaste uitleg in de banner en privacyverklaring. Via Voorbeeld kun je de keuze testen zonder je eigen voorkeur te wijzigen.')+
        link('analytics','Google Analytics','chart')+
        link('paginas/privacy','Privacyverklaring','page')+link('talen','Talen','globe')):'')+
      (id==='privacy'?panel('Contact en privacy',hint('Naam, adres, privacycontact en datum komen uit Bedrijfsgegevens. De korte uitleg bij contact en nieuwsbrief verschijnt ook bij het formulier.')+
        link('contact/bedrijf','Bedrijfsgegevens','page')+link('contact','Contactformulier','phone')+
        hint('De toestemmingszin in het aanmeldformulier en de maximale bewaartermijn van één jaar voor de expertpool staan vast. Deze teksten wijzigen geen bewaartermijnen in de database.')+
        btn('preview-maintenance','Voorbeeld onderhoud','eye')):'')+
      (id==='footer'?panel('Gegevens in de voettekst',
        hint('Het telefoonnummer, de openbare e-mail, het KVK-nummer, het btw-id en de link naar de algemene voorwaarden worden automatisch overgenomen.')+
        link('contact','Contactgegevens','phone')+link('contact/bedrijf','Bedrijfsgegevens','page')+
        link('paginas/privacy','Privacyverklaring','edit')):'')+
      (id==='footer'||id==='privacy'?panel('Cookiekeuze',link('paginas/cookies','Cookiebanner bewerken','edit')):'')+
      (id==='vragen'?panel('Antwoorden',link('vragen','Vragen beheren','message')):'');
    if(stacked) return body+settings;
    return settings ? cols(body,settings):`<div class="stack readable">${body}</div>`;
  }
  function homeEditor(){
    const gap='<div class="block-gap" aria-hidden="true"></div>';
    const rows=data.order.map((id,i)=>`<div class="line sort" data-sort-item>
      ${dragGrip(i,data.order.length,'Sectie')}<span class="index">${String(i+1).padStart(2,'0')}</span>
      <a href="#${id==='trainingen'?'diensten':'paginas'}/${id}">${groups[id][0]}${icon('right',16)}</a>
      ${toggle('sections.'+id+'.visible','Zichtbaar')}</div>`);
    return cols(panel('Secties',`<div class="section-order" data-sort-list>${gap}${rows.join(gap)}${gap}</div>`,'','flush'),section('meta',true));
  }
  function archive(){
    return cols(panel('Overzicht',Object.entries(archiveLabels).map(([id,label])=>bi('archive.'+id,label,id==='description'?'area':'text')).join('')),
      panel('Kennisbank',hint('Het overzicht toont negen artikelen per pagina. Bij meer artikelen verschijnen automatisch extra pagina’s.')+link('kennisbank','Beheer artikelen','book')));
  }
  function faq() {
    const gap='<div class="block-gap" aria-hidden="true"></div>';
    const rows=data.faq.map((item,i)=>{
      const path='faq.'+i;
      const question=fold((i+1)+'. '+(item.question[lang]||item.question[0]||'Nieuwe vraag'),
        tools('faq',i,data.faq.length,true)+bi(path+'.question','Vraag')+bi(path+'.answer','Antwoord','long')+
        action(path+'.action')+row(field(path+'.source.0','Bronlink (optioneel)','url'),field(path+'.source.'+(lang+1),'Linktekst')),false);
      return `<div class="faq-row" data-sort-item data-faq-id="${esc(item.id)}">
        ${dragGrip(i,data.faq.length,'Vraag')}${question}</div>`;
    });
    return `<div class="readable"><div class="faq-list" data-sort-list>${gap}${rows.join(gap)}${gap}</div>
      ${btn('add:faq:faq','Vraag toevoegen','plus','soft')}</div>`;
  }
  function serviceEditor(index,tab) {
    const s=data.services[index],p='services.'+index;
    const tabs=[['kaart','Dienstkaart'],...s.plans.map(t=>[t.id,t.tab[0]])];
    if (s.detail) tabs.push(['detail','Venster']);
    const nav=`<nav class="tabs">${tabs.map(([id,text])=>`<a href="#diensten/${s.id}/${id}" class="${id===(tab||'kaart')?'active':''}">${esc(text)}</a>`).join('')}</nav>`;
    const packages=s.detail?'':panel('Pakketten',s.plans.map((plan,i)=>
      `<div class="package"><a href="#diensten/${s.id}/${plan.id}">${esc(plan.tab[0])}</a>
        ${controls(p+'.plans',i,s.plans.length)}${tool('deletePlan:'+index+':'+i,'Pakket verwijderen','trash',s.plans.length<2)}</div>`).join('')+
      btn('plan:'+index,'Pakket toevoegen','plus','plain'));
    const side=packages+panel('Instellingen',toggle(p+'.visible','Dienst zichtbaar')+hint('De naam geldt ook voor het menu en de titel van het venster.')+
        bi(p+'.section','Sectienaam in venster')+(!s.detail?bi(p+'.note','Toelichting bij vergelijking','area'):'')+
        (!serviceTypes[s.id]?btn('deleteService:'+index,'Dienst verwijderen','trash','danger plain'):''));
    let body;
    if (tab==='detail'&&s.detail) {
      body=panel('Inhoud van het venster',bi(p+'.detail.description','Introductie','area')+points(p+'.detail.points')+
          bi(p+'.detail.rate','Tarief')+bi(p+'.note','Toelichting','area'))+
        panel('CTA',action(p+'.detail.action')+toggle(p+'.detail.phone','Telefoonnummer tonen'));
    } else if (s.plans.some(plan=>plan.id===tab)) {
      const plan=p+'.plans.'+s.plans.findIndex(plan=>plan.id===tab);
      body=panel('Pakket',row(bi(plan+'.name','Naam'),bi(plan+'.tab','Korte naam op mobiel'))+
        row(field(plan+'.price','Prijs in euro’s','number','min="0" step="1"'),bi(plan+'.unit','Eenheid'))+
        row(select(plan+'.period','Periode',[['file','Per dossier'],['month','Per maand'],['year','Per jaar'],['hour','Per uur'],['session','Per sessie'],['once','Eenmalig']]),
          select(plan+'.vat','Btw',[['excluded','Exclusief'],['included','Inclusief'],['exempt','Vrijgesteld']]))+
        hint('Het laagste bedrag wordt de vanafprijs. De tekst bij Eenheid verschijnt naast de prijs.')+
        bi(plan+'.description','Beschrijving','area')+points(plan+'.points'))+cta(plan+'.action');
    } else {
      body=panel('Dienstkaart',bi(p+'.name','Dienstnaam')+bi(p+'.description','Korte beschrijving','area')+
        row(s.detail?bi(p+'.rate','Tarief'):`<div class="field"><span>Vanafprijs</span><strong>€ ${Math.min(...s.plans.map(t=>Number(t.price)))}</strong></div>`,bi(p+'.unit','Toelichting bij prijs'))+
        (s.detail?'':hint('Wijzig de prijzen in de pakketten bovenaan.'))+points(p+'.points'))+cta(p+'.action');
    }
    return nav+cols(body,side);
  }
  function blockField(path,block) {
    const language=blockLanguage(block);
    if(!block.text) return action(path,language);
    const [name]=blockTypes[block.type];
    return field(path+'.text.'+language,name,block.type==='h2'?'text':block.type==='p'?'long':'area',
      `lang="${language?'en':'nl'}" aria-label="${name} · ${language?'Engels':'Nederlands'}"`);
  }
  function article(index) {
    const doc=data.docs[index],p='docs.'+index,article=doc.kind==='article';
    const templates=article && doc.body.length===1 && doc.body[0].type==='p' && !doc.body[0].text.some(t=>t.trim()) ?
      panel('Artikelsjabloon',hint('Schrijf vrij of begin met een indeling met tussenkoppen en een CTA. Je kunt elk blok aanpassen.')+
        '<div class="inline">'+btn('template:guide','Praktische gids','book')+btn('template:case','Praktijkvoorbeeld','quote')+'</div>'):'';
    const intro=panel(article?'Artikelkop':'Paginakop',
      bi(p+'.title','Titel','text','class="title-field" placeholder="Voer een titel in"')+
      bi(p+'.accent','Cursief deel van de titel (optioneel)','text','class="accent-field"')+
      bi(p+'.summary','Inleiding en metabeschrijving','area'));
    const addButtons=position=>{
      const suffix=position===undefined?'':':'+position;
      const path=p+'.body';
      const text=['p','h2','blockquote'].map(type=>btn('add:'+path+':'+type+suffix,blockTypes[type][0],'plus','plain'));
      return text.join('')+btn('cta-choose:'+path+suffix,'CTA kiezen','book')+btn('cta-new:'+path+suffix,'Nieuwe CTA','plus','primary');
    };
    const gap=i=>{
      const label=i===0?'Blok toevoegen aan het begin':'Blok toevoegen na blok '+i;
      return `<div class="block-gap"><button class="block-plus" type="button" aria-label="${label}" title="Blok toevoegen" aria-expanded="false" aria-controls="insert-${i}">
        ${icon('plus',17)}</button></div><div class="block-add insert-options" id="insert-${i}" role="group" aria-label="${label}" hidden>${addButtons(i)}</div>`;
    };
    const blocks=doc.body.map((block,i)=>{
      const base=p+'.body.'+i;
      const [name]=blockTypes[block.type];
      const languages=languageSwitch('block-lang:'+i,blockLanguage(block),'Taal van blok '+(i+1)+' · '+name);
      const grip=dragGrip(i,doc.body.length,'Blok');
      return gap(i)+`<section class="block" data-sort-item id="block-${i}"><div class="block-head"><div class="block-label">${grip}<h3>${name}</h3></div>
        ${languages}${tools(p+'.body',i,doc.body.length,true)}</div>${blockField(base,block)}</section>`;
    }).join('');
    const body=`<div class="block-list" data-sort-list>${blocks}<div class="block-gap end-gap"></div></div>
      <div class="block-add">${addButtons()}</div>`;
    const refs=doc.sources.map((_,i)=>`<div class="line">${row(field(p+'.sources.'+i+'.0','HTTPS-link','url'),field(p+'.sources.'+i+'.'+(lang+1),'Linktekst'))}${tools(p+'.sources',i,doc.sources.length)}</div>`).join('');
    const sourceEditor=panel('Bronnen',refs+btn('add:'+p+'.sources:source','Bron toevoegen','plus','plain'));
    const final=panel('Afsluitende CTA',blockField(p+'.contact',doc.contact),doc.contact.ctaId?
      languageSwitch('block-lang:contact',blockLanguage(doc.contact),'Taal van de afsluitende CTA'):icon('pointer'));
    const settings=panel('Publicatie',
      field(p+'.slug','Webadres','text','spellcheck="false" placeholder="korte-titel"')+
      (article?field(p+'.date','Artikeldatum','date'):toggle(p+'.footer','Link in voettekst'))+
      categoryPicker(data,doc,lang)+
      btn('plan-item','Publicatie inplannen','','soft'));
    const media=article?panel('Artikelkaart',imageField(p+'.image')+bi(p+'.alt','Alternatieve tekst')+hint('De foto verschijnt alleen op de kaart.')):'';
    const manage=panel('Beheer',btn('duplicate:'+index,'Dupliceren','copy','plain')+
      (doc.status==='published'?btn('offline','Offline halen','','plain'):'')+btn('delete:'+index,'Verwijderen','trash','danger plain'));
    const chapters=[['intro','Kop'],['blocks','Inhoud'],['sources','Bronnen'],['final','Afsluitende CTA'],['settings','Publicatie']];
    const shortcuts='<nav class="tabs shortcuts">'+chapters.map(([id,label])=>btn('scroll:'+id,label,'','plain')).join('')+'</nav>';
    const part=(id,html)=>'<div id="part-'+id+'">'+html+'</div>';
    return shortcuts+cols(part('intro',intro)+templates+part('blocks',panel('Inhoud',body,pill(doc.body.length===1?'1 blok':doc.body.length+' blokken',true),'blocks'))+
      part('sources',sourceEditor)+part('final',final),part('settings',settings)+media+manage);
  }
  function noticeEditor(group,groups) {
    const introduction=group==='privacy'?
      'Vul de verklaring per onderwerp aan. Beschrijf alleen hoe je werkelijk met gegevens omgaat. De uitleg voor onderhoud verschijnt alleen op de onderhoudspagina.':
      'Leg uit wat klanten mogen verwachten. Vul informatie over beroep en toezicht alleen in als die van toepassing is.';
    return panel(group==='privacy'?'Privacy per onderwerp':'Voorwaarden en beroep',
      hint(introduction)+hint('Wissel bovenaan tussen NL en EN. Als één vertaling ontbreekt, tonen we de beschikbare taal. Lege velden blijven verborgen.')+
      groups.map(([title,rows],i)=>{
        const count=rows.filter(([key])=>data[group][key][lang].trim()).length;
        return fold(title,rows.map(([key,label])=>{
          const sample=privacyDefaults[key]&&original.querySelector(privacyDefaults[key]);
          const fallback=sample&&(lang?sample.dataset.en:sample.textContent);
          return bi(group+'.'+key,label,'long','maxlength="3000"')+
            (fallback?hint('Standaardtekst als beide talen leeg zijn • '+fallback):'');
        }).join(''),
          i===0,pill(count+' / '+rows.length,count!==rows.length));
      }).join(''));
  }
  function company() {
    const input=(key,type='text',attrs='maxlength="254"')=>field('company.'+key,companyFields[key][0],type,attrs);
    const identity=panel('Onderneming',
      hint('Deze informatie wordt na opslaan openbaar, ook tijdens onderhoud.')+
      input('legal_name')+input('trade_name')+row(input('legal_form'),input('registered_seat'))+
      row(input('kvk_number','text','inputmode="numeric" maxlength="8" placeholder="8 cijfers"'),
        input('vat_id','text','maxlength="14" placeholder="NL123456789B01"'))+
      hint('Controleer de naam in het Handelsregister. Vul het openbare btw-id in als dit van toepassing is. Houd het omzetbelastingnummer en BSN privé.'));
    const address=panel('Vestigingsadres',
      row(input('street'),input('house_number'))+row(input('postal_code'),input('city'))+input('country'));
    const channels=panel('Klachten en voorwaarden',input('complaints_email','email')+
      input('terms_url','url','maxlength="2048" placeholder="https://"')+
      hint('Link naar een openbare pagina of pdf met je voorwaarden.'));
    const extra=panel('Openbare gegevens',hint('Controleer het vestigingsadres en gebruik alleen openbare e-mailadressen. Bewaar wijzigingen per scherm.')+
      link('contact','Telefoon en openbare e-mail','phone')+link('paginas/crov','CROV-tekst bewerken','edit')+
      btn('preview-maintenance','Voorbeeld onderhoud','eye'));
    const privacy=panel('Privacycontact',input('privacy_email','email')+input('dpo_email','email')+
      hint('Vul de functionaris alleen in als je er een hebt. Bij de expertpool gebruiken we eerst het privacyadres, daarna de openbare e-mail en anders het telefoonnummer.')+
      input('privacy_date','date','')+link('paginas/privacy','Privacyverklaring','page'));
    return cols(identity+address+channels+noticeEditor('business',businessGroups),extra+privacy);
  }
  function contact(recipient,configured) {
    const ready=configured && !!recipient;
    const status=!recipient?'Geen ontvanger':configured?'Ingesteld':'Verzending uit';
    const mail=panel('Contactaanvragen',
      field('recipient','Ontvanger van alle contactformulieren','email','maxlength="254" autocomplete="off" required')+
      hint('Alleen voor de bezorging van aanvragen. Je kiest hieronder apart welk adres bezoekers zien. Inschrijvingen staan onder Nieuwsbrief.')+
      `<div class="mail-route">
        <div>${icon('mail',20)}<div><small>Opgeslagen ontvanger</small><strong>${esc(recipient||'Nog geen adres')}</strong></div></div>
        ${ready?btn('test-mail','Testmail sturen','mail','soft',data.recipient===recipient?'':'disabled')+
          '<p id="test-mail-status" class="hint" role="status"></p>':hint(!recipient?'Vul een adres in en sla het op.':
          'De mailserver is hier nog niet ingesteld. Bezoekers zien de openbare contactgegevens als alternatief.')}
      </div>`+fold('STRATO koppelen',hint('Kopieer de koppelsleutel naar VP_CONTACT_KEY in Vercel. Stel daar ook VP_SMTP_USER en VP_SMTP_PASSWORD in voor Production. Bewaar de sleutel en het wachtwoord als geheim. Maak daarna een nieuwe deployment en stuur een testmail.')+
        btn('contact-key','Koppelsleutel kopiëren','copy','soft')),pill(status,!ready));
    const empty=['legal_name','legal_form','kvk_number','vat_id'].filter(key=>!data.company[key].trim())
      .map(key=>companyFields[key][0].toLowerCase());
    if(['street','house_number','postal_code','city'].some(key=>!data.company[key].trim())) empty.push('volledig vestigingsadres');
    if(!data.email) empty.push('openbare e-mail');
    const legal=panel('Bedrijf en privacy',
      hint('Beheer je registratie, vestigingsadres, klachten, voorwaarden en privacycontact.')+
      (empty.length?hint('Nog in te vullen indien van toepassing · '+empty.join(', ')+'.'):'')+
      '<div class="inline">'+link('contact/bedrijf','Bedrijfsgegevens','page')+link('paginas/privacy','Privacyverklaring','edit')+'</div>');
    return cols(legal+panel('Openbare contactgegevens',
      field('phone','Telefoonnummer','tel')+field('email','Openbaar e-mailadres','email','maxlength="254" autocomplete="off"')+
      hint('Dit adres verschijnt in de footer en bij je bedrijfsgegevens, ook tijdens onderhoud. Gebruik een adres waarop je bereikbaar bent.'))+mail+
      panel('Formulieronderwerpen',hint('Deze teksten gelden voor alle CTA’s met hetzelfde onderwerp. Je kunt ook een nieuw onderwerp aanmaken bij het bewerken van een CTA.')+
        Object.keys(data.topics).sort((a,b)=>data.topics[a][0].localeCompare(data.topics[b][0],'nl'))
          .map(key=>bi('topics.'+key,data.topics[key][0]||key)).join(''))+
      panel('Foutmeldingen',Object.entries({name:'Naam ontbreekt',email:'E-mail ontbreekt',invalidEmail:'Ongeldig e-mailadres',
        phone:'Telefoonnummer ontbreekt',invalidPhone:'Ongeldig telefoonnummer',channel:'Contactvoorkeur ontbreekt'})
        .map(([key,label])=>bi('errors.'+key,label)).join(''))+
      panel('Na verzenden',bi('responses.phone','Telefonisch contact')+bi('responses.email','Contact per e-mail')),section('contact',true));
  }
  function languages() {
    return cols(panel('Talen',select('language','Standaardtaal',[['nl','Nederlands'],['en','Engels']])+toggle('single','Alleen de standaardtaal tonen')+
      hint('Gebruik de taalknop boven elke editor om de Nederlandse en Engelse tekst te beheren. Vul voor publicatie de verplichte teksten in voor elke actieve taal.'))+
      panel('Vertalingen van de website',Object.entries(data.sections).map(([id,section])=>fold(groups[id][0],section.texts.map((t,i)=>{
        if(replacedSubtitle(id,section,i)) return '';
        const p='sections.'+id+'.texts.'+i;
        const size=t[0].length>52?'area':'text';
        return row(field(p+'.0','Nederlands',size),field(p+'.1','Engels',size));
      }).join(''))).join('')),panel('Content in twee talen',link('kennisbank','Artikelen','book')+link('diensten','Diensten','layers')+link('ctas','CTA’s','pointer')));
  }
  return {section,homeEditor,archive,faq,serviceEditor,article,blockField,contact,company,languages};
}
