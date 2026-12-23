import {destinations} from './content.js';
import {typeName,usage,canPlace,selectedSubject} from './ctas.js';
import {fields,esc,btn,tool,link,hint,get} from './fields.js';
import {icon} from './icons.js';

function destinationNames(data,lang) {
  return new Map(Object.entries(destinations(data,lang)).flatMap(([group,options])=>options.map(
    ([key,name])=>[key,(group==='Contactformulier'?'Contact · ':'')+name]
  )));
}
const destination=(item,names)=>item.target==='external'?item.url:names.get(item.target)||'Kies een bestemming';
const count=n=>n===0?'Ongebruikt':n===1?'1 plek':n+' plekken';
const symbol=item=>item.type==='cta'?'pointer':'link';
const newButton=(path,position)=>btn('cta-new:'+path+(position===undefined?'':':'+position),'Nieuwe CTA','plus',path?'soft':'primary');

export function previewCard(item,lang,hero=false) {
  const local=(text,placeholder)=>esc(text[lang]?.trim()||text[0]?.trim()||placeholder);
  const box=item.type==='cta';
  return `<div class="cta-sample ${box?'box':''}${hero?' hero-sample':''}">
    ${box?`<h3>${local(item.question,'Titel van het blok')}</h3><p>${local(item.explanation,'')}</p>`:''}
    <div><span>${local(item.label,'Knoptekst')}${box&&!hero?'':icon('arrow',16)}</span>
    ${box&&!hero&&item.phone?`<b>${icon('phone',15)}${lang?'Call':'Bellen'}</b>`:''}</div>
  </div>`;
}

export function slotEditor(data,lang) {
  const {toggle}=fields(data,lang),index=usage(data),names=[destinationNames(data,0),destinationNames(data,1)];
  return (path,language=lang)=>{
    const ref=get(data,path);
    const item=data.ctas.find(entry=>entry.id===ref.ctaId);
    const choose=btn('cta-choose:'+path,item?'Vervangen':'CTA kiezen','book','soft');
    if (!item) return `<div class="cta-slot" data-slot="${path}">${hint('Kies een CTA uit de bibliotheek of maak er hier een aan.')}<div class="inline">${choose}${newButton(path)}</div></div>`;
    const uses=index.get(item.id);
    return `<div class="cta-slot" data-slot="${path}">
      <div class="cta-meta"><div><b>${esc(item.name)}</b><small>${esc(destination(item,names[language]))}</small></div>
        ${btn('cta-uses:'+item.id,count(uses.length),'link','plain')}</div>
      ${previewCard(item,language,uses.some(s=>s.path===path&&s.heroCard))}
      <div class="inline">${btn('cta-edit:'+item.id+':'+language,'Bewerken','edit','soft')}${choose}${newButton(path)}</div>
      <div class="cta-meta">${toggle(path+'.hidden','Hier tonen',true)}
        ${path.endsWith('.contact')?btn('cta-clear:'+path,'Loskoppelen','','plain'):''}</div>
      ${uses.length>1?hint('Bewerk je deze CTA, dan verandert hij op alle gekoppelde plekken.'):''}
    </div>`;
  };
}

export function ctaRows(data,lang,filter,{path,slot,position}={}) {
  const index=usage(data), names=destinationNames(data,lang);
  const entries=data.ctas.filter(item=>canPlace(item,slot));
  const choosing=Boolean(path);
  const tabs=[['all','Alle',entries],['cta','Blokken',entries.filter(i=>i.type==='cta')],['link','Knoppen',entries.filter(i=>i.type==='link')]];
  if(!choosing) tabs.push(['free','Ongebruikt',entries.filter(i=>!index.get(i.id).length)]);
  const rows=entries.map(item=>{
    const places=index.get(item.id);
    const dest=destination(item,names);
    const label=item.label[lang]||item.label[0];
    const buttonName=item.name!==label?' · '+esc(label):'';
    const description=choosing&&item.type==='cta'?
      '<small class="cta-description">'+esc(item.explanation[lang]||item.explanation[0])+'</small>':'';
    const search=[item.name,...item.label,...(item.question||[]),...(item.explanation||[]),dest,...places.map(s=>s.place)].join(' ');
    const selected=slot?.ref.ctaId===item.id;
    const title=`<span class="square">${icon(symbol(item))}</span><span><b>${esc(item.name)}</b><small>${typeName(item.type)}${buttonName}</small>${description}</span>`;
    return `<div class="cta-line" id="${choosing?'pick':'cta'}-${item.id}" data-cta-search="${esc(search)}" data-kind="${item.type}" data-uses="${places.length}">
      <button class="cta-title" data-cmd="${choosing?'cta-pick:':'cta-edit:'}${item.id}">${title}</button>
      <span class="cta-dest">${esc(dest)}</span>
      ${choosing?btn('cta-pick:'+item.id,selected?'Gekozen':'Kiezen',selected?'check':'',selected?'plain':'soft'):
        `<div class="cta-controls">${btn('cta-uses:'+item.id,count(places.length),'link','plain')}
          <div class="tools">${tool('cta-edit:'+item.id,'Bewerken','edit')}${tool('cta-copy:'+item.id,'Dupliceren','copy')}${tool('cta-delete:'+item.id,'Verwijderen','trash')}</div>
        </div>`}
    </div>`;
  }).join('');
  return `<section class="cta-list ${choosing?'picking':'panel'}">
    ${choosing?`<div class="cta-meta">${hint(slot?.heroCard?'Kies een CTA-blok voor de gele kaart. Hier tonen we alleen de tekst en de knop.':slot?.buttonOnly?'Kies een knop voor deze plek.':'Kies een blok met tekst of een losse knop.')}${newButton(path,position)}</div>`:''}
    <div class="filters">
      ${slot?.buttonOnly||slot?.heroCard?'':`<div class="tabs">${tabs.map(([id,text,list])=>`<button data-cmd="cta-filter:${id}" aria-pressed="${filter===id}" class="${filter===id?'active':''}">${text} <small>${list.length}</small></button>`).join('')}</div>`}
      <label class="search">${icon('search',17)}<input type="search" data-cta-query placeholder="Zoek een CTA…" aria-label="Zoek een CTA"></label>
    </div>
    ${rows}<p class="cta-empty" ${entries.length?'hidden':''}>Geen CTA’s gevonden.</p>
  </section>`;
}

export function usesList(slots) {
  if (!slots.length) return hint('Deze CTA staat in de bibliotheek. Je kunt hem vanuit een artikel of pagina invoegen.');
  return `<div class="cta-places">${slots.map(slot=>link(slot.href,esc(slot.place)+(slot.draft?' · Concept':'')+(slot.ref.hidden?' · Verborgen':''),'arrow','plain reverse')).join('')}</div>`;
}

export function subjectField(data,state) {
  const subject=selectedSubject(state);
  if(!subject) return '';
  const {draft,lang,newTopic}=state;
  const others=data.ctas.filter(c=>c.id!==draft.id && c.target===draft.target);
  const shared=others.map(c=>'‘'+c.name+'’').join(', ');
  const help=others.length?'Dit onderwerp verandert ook bij '+shared+'. Kies ‘+ Nieuw onderwerp’ bij Bestemming om alleen deze CTA te wijzigen.':
    subject.key===newTopic?'Je kunt dit onderwerp straks ook bij andere CTA’s kiezen.':'Bezoekers zien dit onderwerp en kunnen het niet wijzigen.';
  return fields(state,lang).bi('subjects.'+subject.key,'Onderwerp op het contactformulier','text',
    'aria-describedby="subject-help" placeholder="'+(lang?'Case file review · WIA':'Dossiercheck · WIA')+'"')+
    '<p class="hint" id="subject-help">'+esc(help)+'</p>';
}

const heroOnly=({slot,uses=[]})=>slot?.heroCard || (uses.length>0 && uses.every(s=>s.heroCard));
export function ctaPreview(data,state) {
  const {draft,lang}=state;
  const subject=selectedSubject(state);
  const title=subject?.text[lang].trim()||subject?.text[0].trim();
  const caption=data.sections.contact.texts[4];
  return previewCard(draft,lang,heroOnly(state))+(subject?`<div class="subject-sample">
    <span>${esc(caption[lang]||caption[0])}</span><strong>${esc(title||'…')}</strong>
  </div>`:'');
}

export function ctaForm(data,state) {
  const {draft,lang,slot,path,editing,uses}=state;
  const {field,action}=fields({...data,draft},lang);
  const title=editing?'Opslaan':path?'Opslaan en invoegen':'Opslaan in bibliotheek';
  const options={modal:slot?.modal||uses.some(s=>s.modal),box:draft.type==='cta',
    heroOnly:heroOnly(state),newTopic:state.newTopic,subject:subjectField(data,state)};
  const choices=(cmd,choices,selected)=>`<div class="langs">${choices.map(([id,text])=>`<button type="button" data-cmd="${cmd}:${id}" aria-pressed="${selected===id}">${text}</button>`).join('')}</div>`;
  const type=slot?.buttonOnly||slot?.heroCard||editing?`<strong>${typeName(draft.type)}</strong>`:choices('cta-type',[['cta','CTA-blok'],['link','Knop']],draft.type);
  return `<form id="cta-form" novalidate>
    <div class="cta-edit-grid">
      <div class="stack small">
        <div class="cta-meta">${type}${choices('cta-lang',[[0,'NL'],[1,'EN']],lang)}</div>
        ${field('draft.name','Naam in de bibliotheek (optioneel)','text','placeholder="Bijvoorbeeld Dossier Check voor werkgevers"')}
        ${action('draft',options)}
        ${hint('Bij opslaan vullen we lege Engelse velden met de Nederlandse tekst.')}
      </div>
      <aside class="stack small">
        <h3>Voorbeeld</h3><div id="cta-example">${ctaPreview(data,state)}</div>
        ${editing?`<h3>${uses.length?'Gekoppeld aan '+count(uses.length):'Nog niet gebruikt'}</h3>
          ${uses.length?hint('Bij opslaan verandert deze CTA direct op alle gekoppelde plekken.'):''}${usesList(uses)}`:
          hint(path?'Je voegt deze CTA hier in en bewaart hem in de bibliotheek.':'Je kunt deze CTA straks in meerdere artikelen en pagina’s gebruiken.')}
      </aside>
    </div>
    <div class="cta-submit"><p class="cta-error" role="alert"></p>
      ${btn('close','Annuleren','','plain')}<button class="button primary" type="submit">${title}</button>
    </div>
  </form>`;
}
