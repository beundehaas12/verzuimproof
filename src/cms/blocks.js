// Keep editor choices outside the document, including blocks without a database ID.
export function createBlockLanguages() {
  let choices=new WeakMap();
  return {
    get:(block,fallback)=>choices.get(block)??fallback,
    set:(block,language)=>choices.set(block,language),
    clear(){choices=new WeakMap();},
    // A clone or a freshly saved document has new objects in the submitted order.
    transfer(from,to) {
      if(!from || !to || from===to || from.id!==to.id || from.body.length!==to.body.length) return;
      function copy(a,b) {
        if(choices.has(a) && b && (!a.blockId || a.blockId===b.blockId)) choices.set(b,choices.get(a));
      }
      from.body.forEach((block,i)=>copy(block,to.body[i]));
      copy(from.contact,to.contact);
    }
  };
}

// An insertion point is a gap in the original sequence, including both ends.
export function insertAt(list,item,index=list.length) {
  if (!Number.isInteger(index)||index<0||index>list.length) throw Error('Deze plek bestaat niet meer.');
  list.splice(index,0,item);
  return index;
}

export function moveBlock(list,from,gap) {
  if (!Number.isInteger(from)||from<0||from>=list.length||
      !Number.isInteger(gap)||gap<0||gap>list.length) return -1;
  const to=gap>from?gap-1:gap;
  if (to===from) return -1;
  list.splice(to,0,list.splice(from,1)[0]);
  return to;
}

export function gapAt(blocks,y) {
  const next=blocks.findIndex(block=>{
    const rect=block.getBoundingClientRect();
    return y<rect.top+rect.height/2;
  });
  return next<0?blocks.length:next;
}

export function enableBlockDrag(move) {
  let drag=null;

  function stop(commit=false) {
    if (!drag) return;
    const {handle,from,gap,block,frame,ghost,gaps,pointerId}=drag;
    drag=null;
    if (frame) cancelAnimationFrame(frame);
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
    ghost?.remove();
    block.classList.remove('drag-source');
    gaps[gap]?.classList.remove('drop-here');
    document.body.classList.remove('moving-block');
    if (commit && ghost && handle.isConnected && gap>=0) move(from,gap);
  }

  function paint() {
    const {x,y,blocks,gaps,ghost,container,gap}=drag;
    const rect=container.getBoundingClientRect();
    const inside=x>=rect.left-20 && x<=rect.right+20 &&
      y>=rect.top-24 && y<=rect.bottom+24;
    const next=inside?gapAt(blocks,y):-1;
    if (next!==gap) {
      gaps[gap]?.classList.remove('drop-here');
      gaps[next]?.classList.add('drop-here');
      drag.gap=next;
    }
    ghost.style.left=Math.max(8,Math.min(x+15,window.innerWidth-ghost.offsetWidth-8))+'px';
    ghost.style.top=Math.max(8,Math.min(y+15,window.innerHeight-ghost.offsetHeight-8))+'px';
    ghost.classList.toggle('outside',!inside);
  }

  // Keep the drop marker in sync when the page moves under a stationary finger.
  function tick(time) {
    if (!drag?.handle.isConnected) return stop();
    const top=document.querySelector('.bar').getBoundingClientRect().bottom;
    const bottom=window.innerHeight;
    const edge=Math.min(84,(bottom-top)/4);
    const y=drag.y;
    const velocity=y<top+edge?Math.max(-1,(y-top-edge)/edge):
      y>bottom-edge?Math.min(1,(y-bottom+edge)/edge):0;
    const elapsed=Math.min(32,time-(drag.lastTime??time));
    if (velocity && drag.gap!==-1) window.scrollBy(0,velocity*elapsed*0.85);
    drag.lastTime=time;
    paint();
    drag.frame=requestAnimationFrame(tick);
  }

  document.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('.block-grip');
    if (!handle || handle.disabled || drag || event.button!==0 || !event.isPrimary) return;
    const container=handle.closest('[data-sort-list]');
    const blocks=[...container.querySelectorAll('[data-sort-item]')];
    if (blocks.length<2) return;
    const block=handle.closest('[data-sort-item]');
    handle.setPointerCapture(event.pointerId);
    drag={handle,container,block,blocks,from:blocks.indexOf(block),
      gaps:[...container.querySelectorAll('.block-gap')],gap:-1,
      pointerId:event.pointerId,x:event.clientX,y:event.clientY};
  });
  document.addEventListener('pointermove',event=>{
    if (event.pointerId!==drag?.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5) return;
      const ghost=document.createElement('div');
      ghost.className='block-ghost';
      ghost.setAttribute('aria-hidden','true');
      const summary=drag.block.querySelector('summary, .sort a');
      const text=drag.block.querySelector('textarea,input[type=text]')?.value ||
        drag.block.querySelector('.cta-meta b')?.textContent;
      ghost.textContent=summary?summary.textContent:drag.block.querySelector('h3').textContent+(text?' · '+text:'');
      document.body.append(ghost);
      document.body.classList.add('moving-block');
      drag.block.classList.add('drag-source');
      drag.ghost=ghost;
      drag.frame=requestAnimationFrame(tick);
    }
    drag.x=event.clientX;
    drag.y=event.clientY;
    paint();
  });
  document.addEventListener('pointerup',event=>{
    if (drag?.pointerId!==event.pointerId) return;
    if (drag.ghost) {
      drag.x=event.clientX;
      drag.y=event.clientY;
      paint();
    }
    stop(true);
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    document.addEventListener(type,event=>{if (drag?.pointerId===event.pointerId) stop();});
  }
  window.addEventListener('blur',()=>stop());
  document.addEventListener('keydown',event=>{
    if (drag) {
      if (event.key==='Escape') stop();
      return;
    }
    const handle=event.target.closest?.('.block-grip');
    if (!handle||handle.disabled||!['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const from=Number(handle.dataset.index);
    move(from,event.key==='ArrowUp'?from-1:from+2);
  });
  return ()=>stop();
}
