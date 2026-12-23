// Legacy exports only. The current dashboard keeps private photos in this tab's memory.
const images=new Map();
export const rememberImage=(name,data)=>images.set(name,data);
export const forgetImage=name=>images.delete(name);
export const clearImages=()=>images.clear();
const key = name => 'vp.'+name+'.v1';
export function read(name) {
  return JSON.parse(localStorage.getItem(key(name)) || 'null');
}
export function write(name,value) {
  try {
    localStorage.setItem(key(name),JSON.stringify(value));
  } catch {
    throw Error('Onvoldoende browseropslag. Exporteer je werk of verwijder ongebruikte uploads.');
  }
}
export function save(work,revision,changes) {
  const previous = read('saved');
  if (previous?.revision !== revision) throw Error('Een ander tabblad heeft wijzigingen opgeslagen. Exporteer je werk en herlaad de pagina.');
  const record = {revision:Date.now(),work,changes};
  write('saved',record);
  return record;
}
export function publish(revision) {
  const record = read('saved');
  if (!record || record.revision !== revision) throw Error('De inhoud is gewijzigd. Herlaad voor je publiceert.');
  write('live',record);
}
export function imageUrl(name,assets) {
  return assets[name] || images.get(name) || read('image.'+name) || '';
}
export function storeImage(name,data) {
  write('image.'+name,data);
}
export function removeImage(name) {
  localStorage.removeItem(key('image.'+name));
}

export function restore(revision,reset) {
  if (read('saved')?.revision!==revision) throw Error('Herlaad eerst de pagina. Er is in een ander tabblad gewerkt.');
  const discarded=[read('saved'),read('preview')];
  if(reset) {
    discarded.push(read('live'));
    localStorage.removeItem(key('live'));
  }
  localStorage.removeItem(key('saved'));
  localStorage.removeItem(key('preview'));
  releaseImages(discarded.flatMap(entry=>entry?.work.uploads||[]));
}
// Release only explicitly removed images after their last saved reference is gone.
export function releaseImages(names) {
  if(!names.length) return;
  const keep=new Set(['saved','preview','live'].flatMap(key=>read(key)?.work.uploads||[]));
  for (const name of names) if(!keep.has(name)) removeImage(name);
}
