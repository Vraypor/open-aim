const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function projectDirection(forward,ray) {
  const h=Math.hypot(forward.x,forward.z);
  if(h<1e-6)return null;
  const right={x:-forward.z/h,y:0,z:forward.x/h};
  const up={x:-forward.y*forward.x/h,y:h,z:-forward.y*forward.z/h};
  const depth=dot(ray,forward);
  return depth>0 ? {x:Math.atan2(dot(ray,right),depth)*180/Math.PI,y:Math.atan2(dot(ray,up),depth)*180/Math.PI} : null;
}
export function shotDiagram(row) {
  const canvas=document.createElement('canvas');
  canvas.width=500;canvas.height=200;
  canvas.style.cssText='display:block;width:100%;max-width:500px;background:#101820';
  const ctx=canvas.getContext('2d');
  if(!ctx)return canvas;
  const bullet=projectDirection(row.aimDirection,row.direction);
  const head=row.targetCenter && projectDirection(row.aimDirection,{x:row.targetCenter.x-row.origin.x,y:row.targetCenter.y-row.origin.y,z:row.targetCenter.z-row.origin.z});
  const span=Math.max(.5,row.targetWidthDeg || 0,...[head,bullet].filter(Boolean).map(p=>Math.max(Math.abs(p.x),Math.abs(p.y))));
  const scale=65/span;
  if(head){ctx.strokeStyle='#64d6bc';ctx.beginPath();ctx.arc(250+scale*head.x,80-scale*head.y,Math.max(1,scale*row.targetWidthDeg/2),0,Math.PI*2);ctx.stroke();}
  ctx.strokeStyle='#fff';ctx.beginPath();ctx.moveTo(242,80);ctx.lineTo(258,80);ctx.moveTo(250,72);ctx.lineTo(250,88);ctx.stroke();
  if(bullet){ctx.fillStyle='#ffae6c';ctx.beginPath();ctx.arc(250+scale*bullet.x,80-scale*bullet.y,3,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#e8ebef';ctx.font='13px system-ui';
  ctx.fillText('Cross = aim     Dot = bullet ray     Ring = apparent head width',12,169);
  ctx.fillText('Shot-time angular view   ·   '+(50/scale).toFixed(2)+'° per 50 pixels',12,190);
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Shot-time angular view showing aim, bullet direction and apparent head width.');
  return canvas;
}
