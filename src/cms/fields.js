import {icon} from './icons.js';
import {assets,destinations} from './content.js';
import {imageUrl} from './repository.js';

export const esc = text => String(text??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const logo = '<span class="brand">Verzuim<span>proof</span></span>';
export const src = name=>esc(imageUrl(name,assets));
export function photoSource(name) {
  const url=src(name);
  return url?`src="${url}" loading="lazy"`:`data-photo="${esc(name)}"`;
}
export const btn=(cmd,label,symbol='',style='soft',args='')=>`<button type="button" class="button ${style}" data-cmd="${cmd}" ${args}>${symbol?icon(symbol,17):''}${label}</button>`;
export const tool=(cmd,title,symbol,disabled=false)=>`<button type="button" class="tool" data-cmd="${cmd}" aria-label="${esc(title)}" title="${esc(title)}" ${disabled?'disabled':''}>${icon(symbol,17)}</button>`;
export const link=(href,label,symbol='',style='soft')=>`<a href="#${href}" class="button ${style}">${symbol?icon(symbol,17):''}${label}</a>`;
export const panel=(name,body,aside='',style='')=>`<section class="panel ${style}">${name?`<div class="panel-head"><h2>${esc(name)}</h2>${aside}</div>`:''}<div class="panel-body">${body}</div></section>`;
export const fold=(title,body,opened=false,aside='')=>`<details class="fold" ${opened?'open':''}><summary><span>${esc(title)}</span>${aside}${icon('down',17)}</summary><div class="stack">${body}</div></details>`;
export const hint=text=>`<p class="hint">${esc(text)}</p>`;
export const languageSwitch=(command,lang,label)=>`<div class="langs" role="group" aria-label="${esc(label)}">${['NL','EN'].map((code,i)=>
  `<button type="button" data-cmd="${command}:${i}" aria-pressed="${i===lang}" title="${i?'Engels':'Nederlands'}">${code}</button>`).join('')}</div>`;
export const pill=(text,quiet=false)=>`<span class="pill ${quiet?'quiet':''}">${esc(text)}</span>`;
export const row=(...items)=>`<div class="row">${items.join('')}</div>`;
export const cols=(left,right)=>`<div class="columns"><div class="stack">${left}</div><aside class="stack side">${right}</aside></div>`;
export const date = value => new Date(value).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'});
export const get = (obj,path) => path.split('.').reduce((entry,k)=>entry[k],obj);
export const set = (obj,path,value) => {
  const keys=path.split('.'),key=keys.pop();
  keys.reduce((entry,k)=>entry[k],obj)[key]=value;
};
export function fields(data,lang) {
  function field(path,label,type='text',attrs='') {
    const current=esc(get(data,path));
    const input=type==='area'||type==='long'?`<textarea data-field="${path}" rows="${type==='long'?5:3}" ${attrs}>${current}</textarea>`:
      `<input type="${type}" data-field="${path}" value="${current}" ${attrs}>`;
    return `<label class="field"><span>${esc(label)}</span>${input}</label>`;
  }
  const bi=(path,label,type='text',attrs='')=>field(path+'.'+lang,label,type,attrs);
  function toggle(path,label,inverted=false) {
    return `<label class="switch"><input type="checkbox" data-field="${path}" ${inverted?'data-invert':''} ${Boolean(get(data,path))!==inverted?'checked':''}><span></span>${esc(label)}</label>`;
  }
  function select(path,label,choices) {
    const current=get(data,path);
    const options=list=>list.map(([id,text])=>`<option value="${esc(id)}" ${id===current?'selected':''}>${esc(text)}</option>`).join('');
    const body=Array.isArray(choices)?options(choices):Object.entries(choices).map(([group,list])=>`<optgroup label="${esc(group)}">${options(list)}</optgroup>`).join('');
    return `<label class="field"><span>${esc(label)}</span><select data-field="${path}">${body}</select></label>`;
  }
  function action(path,options={}) {
    const item=get(data,path);
    let choices=destinations(data,lang);
    if(options.newTopic) {
      choices.Contactformulier=choices.Contactformulier.map(([id,text])=>[id,'Formulier · '+text]);
      choices.Contactformulier.push(['contact:'+options.newTopic,'+ Nieuw onderwerp']);
    }
    if (options.modal) choices={'Contactformulier':choices.Contactformulier,'Direct':[['phone','Bellen'],['external','Externe link']]};
    if (!item.target) choices={'Kies een bestemming':[['','Kies een bestemming']],...choices};
    else if (!Object.values(choices).flat().some(([id])=>id===item.target)) choices['Niet beschikbaar']=[[item.target,'Kies een nieuw doel']];
    return `<div class="action-fields">${options.box?bi(path+'.question','Titel van het blok')+bi(path+'.explanation','Omschrijving','area'):''}
      ${row(bi(path+'.label','Knoptekst'),select(path+'.target','Bestemming',choices))}
      <div id="cta-subject">${options.subject||''}</div>
      <div class="external" ${item.target==='external'?'':'hidden'}>${field(path+'.url','Externe link (HTTPS)','url','placeholder="https://"')}</div>
      ${options.box&&!options.heroOnly?`<div class="inline">${toggle(path+'.phone','Telefoonnummer tonen')}</div>`:''}</div>`;
  }
  const tools=(path,i,length,copy=false)=>`<div class="tools">${tool('up:'+path+':'+i,'Omhoog','up',i===0)}${tool('down:'+path+':'+i,'Omlaag','down',i===length-1)}${copy?tool('copy:'+path+':'+i,'Dupliceren','copy'):''}${tool('remove:'+path+':'+i,'Verwijderen','trash')}</div>`;
  function points(path) {
    const list=get(data,path);
    return `<div class="stack small"><h3>Pluspunten</h3>${list.map((_,i)=>`<div class="line">${bi(path+'.'+i,'Punt '+(i+1))}${tools(path,i,list.length)}</div>`).join('')}${btn('add:'+path+':point','Punt toevoegen','plus','plain')}</div>`;
  }
  function imageField(path) {
    const name=get(data,path);
    return `<div class="picture"><img ${photoSource(name)} alt="">${btn('choose:'+path,'Afbeelding kiezen','image')}</div>`;
  }
  return {field,bi,toggle,select,action,tools,points,imageField};
}
