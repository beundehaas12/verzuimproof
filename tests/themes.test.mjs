import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const code = await readFile(new URL('../src/theme.js',import.meta.url),'utf8');

function page({saved,query='',blocked=false,defaultTheme='rust',protocol='file:'}={}) {
  const state={};
  function element(props={}) {
    return {
      events:{},
      addEventListener(type,fn){this.events[type]=fn},
      setAttribute(key,value){this[key]=value},
      focus(){state.focus=this},
      ...props
    };
  }
  const button=element();
  const choices=['rust','studio','horizon'].map(choice=>element({dataset:{choice}}));
  const panel=element({hidden:true,querySelectorAll:()=>choices});
  const picker=element({contains:target=>target===button || choices.includes(target)});
  const favicon=element({dataset:{rust:'rust.svg',studio:'studio.svg',horizon:'horizon.svg'}});
  const root={dataset:{defaultTheme}};
  const meta={};
  const elements={
    '.theme-switch':button,'.theme-picker':picker,'#theme-options':panel,
    'link[rel=icon]':favicon,'.masthead':{getBoundingClientRect:()=>({bottom:80})},
    '#theme-announcement':{},'meta[name="theme-color"]':meta
  };
  const section={id:'diensten',getBoundingClientRect:()=>({
    top:root.dataset.theme==='horizon'?-80:-50,bottom:400
  })};
  const document=element({
    documentElement:root,
    querySelector:key=>elements[key],
    querySelectorAll:()=>[section]
  });
  const storage=new Map([['verzuimproof-thema',saved]]);
  const localStorage={
    getItem:key=>{if(blocked) throw Error();return storage.get(key)},
    setItem:(key,value)=>{if(blocked) throw Error();storage.set(key,value)}
  };
  const history={replaceState(_state,_title,url){state.newUrl=url}};
  const location={search:query,protocol,href:'https://example.org/'+query+'#diensten'};
  const window={scrollBy({top}){state.scroll=top}};
  runInNewContext(code,{document,URL,URLSearchParams,localStorage,location,history,window});
  assert.equal(favicon.href,root.dataset.theme+'.svg');
  document.events.DOMContentLoaded();
  function choose(name){
    button.events.click();
    assert.equal(panel.hidden,false);
    choices.find(option=>option.dataset.choice===name).events.click();
  }
  return {root,button,panel,choices,picker,document,favicon,storage,meta,state,choose};
}

test('Elk thema is direct bereikbaar en heeft een eigen logo en accentkleur',()=>{
  const {root,button,panel,choices,storage,favicon,meta,state,choose}=page();
  assert.equal(root.dataset.theme,'rust');
  for(const [name,color] of [['horizon','#491c35'],['studio','#253cf4'],['rust','#006755']]) {
    choose(name);
    assert.equal(root.dataset.theme,name);
    assert.equal(favicon.href,name+'.svg');
    assert.equal(meta.content,color);
    assert.equal(storage.get('verzuimproof-thema'),name);
    assert.equal(panel.hidden,true);
    assert.equal(button['aria-expanded'],'false');
    assert.equal(state.focus,button);
    for(const choice of choices) assert.equal(choice['aria-pressed'],String(choice.dataset.choice===name));
  }
});

test('Themalink, opgeslagen voorkeur en standaardthema in volgorde van voorrang',()=>{
  assert.equal(page({saved:'studio'}).root.dataset.theme,'studio');
  assert.equal(page({defaultTheme:'horizon'}).root.dataset.theme,'horizon');
  assert.equal(page({saved:'studio',query:'?thema=horizon'}).root.dataset.theme,'horizon');
  assert.equal(page({saved:'horizon',query:'?thema=rust'}).root.dataset.theme,'rust');
  assert.equal(page({saved:'onbekend',query:'?thema=constructor'}).root.dataset.theme,'rust');
});

test('Thema wisselen houdt de positie, overige parameters en het anker vast',()=>{
  const {choose,state}=page({query:'?extra=1&thema=studio',protocol:'https:'});
  choose('horizon');
  assert.equal(state.scroll,-30);
  assert.equal(state.newUrl.href,'https://example.org/?extra=1&thema=horizon#diensten');
});

test('Zonder browseropslag blijft wisselen mogelijk',()=>{
  const {root,choose,state}=page({blocked:true,query:'?thema=studio'});
  choose('horizon');
  assert.equal(root.dataset.theme,'horizon');
  assert.equal(state.newUrl,undefined);
});

test('Pijltjes, Escape, elders klikken en tabben sluiten of bedienen het keuzemenu',()=>{
  const {button,panel,picker,choices,document,state}=page();
  const press=key=>picker.events.keydown({key,target:state.focus,preventDefault(){}});
  button.focus();
  press('ArrowUp');
  assert.equal(panel.hidden,false);
  assert.equal(state.focus,choices[2]);
  press('ArrowDown');
  assert.equal(state.focus,choices[0]);
  press('Escape');
  assert.equal(panel.hidden,true);
  assert.equal(state.focus,button);
  for(const type of ['click','focusin']){
    button.events.click();
    document.events[type]({target:choices[0]});
    assert.equal(panel.hidden,false);
    document.events[type]({target:{}});
    assert.equal(panel.hidden,true);
  }
});
