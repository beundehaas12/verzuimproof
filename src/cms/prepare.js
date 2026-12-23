import {imageData,maxStored,MediaError} from './media.js';

export const uploadTypes=['image/jpeg','image/png','image/webp'];
const maxUpload=12*1024*1024;
const maxSide=1800;
const preferredSize=450*1024;

async function fallbackEncoder() {
  const {encode}=await import('@stacksjs/ts-webp').catch(()=>{
    throw new MediaError('De beeldbewerking kon niet laden. Controleer je verbinding en probeer het opnieuw.');
  });
  return (canvas,quality)=>{
    const {width,height}=canvas;
    const pixels=canvas.getContext('2d').getImageData(0,0,width,height);
    const data=new Uint8Array(pixels.data.buffer);
    // The fallback's lossy encoder drops transparency.
    let lossless=false;
    for(let i=3;i<data.length;i+=4) if(data[i]!==255) {lossless=true;break;}
    const bytes=encode({width,height,data},{lossless,quality});
    return {blob:new Blob([bytes],{type:'image/webp'}),lossless};
  };
}

export async function prepareImage(file) {
  if(!uploadTypes.includes(file.type)) throw new MediaError('Kies een JPG-, PNG- of WebP-afbeelding.');
  if(file.size>maxUpload) throw new MediaError('Deze foto is groter dan 12 MB. Kies een kleinere versie.');
  let img,fallback;
  try {
    img=await createImageBitmap(file);
    const canvas=document.createElement('canvas');
    let scale=Math.min(1,maxSide/Math.max(img.width,img.height));
    for(let attempt=0;attempt<5;attempt++) {
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const quality=attempt?76:84;
      let blob,lossless;
      if(!fallback) {
        blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality/100)).catch(()=>null);
        // Some browsers silently produce PNG. Only then load the local encoder.
        if(blob?.type!=='image/webp'||!blob.size) fallback=await fallbackEncoder();
      }
      if(fallback) ({blob,lossless}=fallback(canvas,quality));
      if(blob.size<=preferredSize || ((attempt>=2||lossless) && blob.size<=maxStored))
        return {image:await imageData(blob),width:canvas.width,height:canvas.height};
      if(attempt||lossless) scale*=Math.max(0.6,0.95*Math.sqrt(preferredSize/blob.size));
    }
    throw new MediaError('De foto blijft te groot na verkleinen. Probeer een lagere resolutie.');
  } catch(error) {
    if(error instanceof MediaError) throw error;
    throw new MediaError('Deze afbeelding kan niet worden gelezen. Exporteer de foto opnieuw als JPG, PNG of WebP.');
  } finally {img?.close();}
}
