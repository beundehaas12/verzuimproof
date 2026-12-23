// The Dutch name identifies a shared category in existing Supabase revisions.
export const categoryKey=name=>'category.'+name.normalize('NFC').trim().toLowerCase();
const clean=name=>name.normalize('NFC').trim().replace(/\s+/gu,' ');

// Keep saved categories available even after the last document switches away.
// Include newly chosen names from the editor, without changing other documents.
export function categoryOptions(data) {
  const options=new Map();
  function add(pair) {
    if(!pair[0].trim()) return;
    const key=categoryKey(pair[0]);
    const previous=options.get(key);
    if(!previous) options.set(key,pair);
    else if(!previous[1].trim() && pair[1].trim()) options.set(key,[previous[0],pair[1]]);
  }
  for(const pair of data.categories||[]) add(pair);
  for(const doc of data.docs) add(doc.category);
  return options;
}

export function categoryChoice(options,nl,en) {
  const name=clean(nl),english=clean(en);
  if(!name) return {field:'nl',error:'Vul de Nederlandse naam in.'};
  const existing=[...options.values()].find(pair=>categoryKey(clean(pair[0]))===categoryKey(name));
  if(existing?.[1].trim()) return {existing};
  if(!english) return {field:'en',error:'Vul de Engelse naam in.'};
  return {pair:[existing?.[0]||name,english]};
}
