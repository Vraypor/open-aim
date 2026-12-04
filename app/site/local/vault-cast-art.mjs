// Artwork is painted in a fixed 800 × 450 view. Only active casts schedule a frame.
import {drawDashRays} from './dash-screen-rays.mjs';

const tau=2*Math.PI;
const paints={
  Hush:'#84fbd7', Iso:'#b294ff', Neon:'#48d9ff', Phoenix:'#ff963b',
  Raze:'#ffbd38', Reyna:'#e679f8', Waylay:'#ffe7a0', Yoru:'#588cff'
};
const line=(c,points,close=false)=>{
  c.beginPath();c.moveTo(...points[0]);
  for(const pt of points.slice(1))c.lineTo(...pt);
  if(close)c.closePath();
  c.stroke();
};
function ring(c,x,y,r,scale=1){
  c.beginPath();c.ellipse(x,y,Math.max(.1,r),Math.max(.1,r*scale),0,0,tau);c.stroke();
}
function burst(c,x,y,r,n,t){
  for(let i=0;i<n;i++){
    const a=i*tau/n+.25,dx=Math.cos(a)*r,dy=Math.sin(a)*r;
    line(c,[[x+dx*.55,y+dy*.55],[x+dx*(1+.15*Math.sin(i*7+t)),y+dy]]);
  }
}
function polygon(c,x,y,r,n,rot=0){
  line(c,Array.from({length:n},(_,i)=>[x+r*Math.cos(rot+i*tau/n),y+r*Math.sin(rot+i*tau/n)]),true);
}
function texture(c,name,x,y,size,progress,cols=1,rows=1){
  const img=images.get(name);if(!img?.naturalWidth)return;
  const cell=Math.min(cols*rows-1,Math.floor(progress*cols*rows)),w=img.naturalWidth/cols,h=img.naturalHeight/rows;
  c.save();c.globalAlpha*=.42;c.globalCompositeOperation='screen';
  c.drawImage(img,(cell%cols)*w,Math.floor(cell/cols)*h,w,h,x-size/2,y-size/2,size,size);c.restore();
}
const images=new Map();
const fire='Phoenix_FirePan_TFX',flare='Vampire_Orb_Flare',electric='Radianite_Electrity_4x3';
const textures={Phoenix:[fire],Reyna:[flare],Neon:[electric]};
export function warmArt(agent){
  for(const name of textures[agent]||[]){
    if(images.has(name))continue;
    const img=new Image();images.set(name,img);img.src='/aim-viewmodel/flashfx.tex.'+name+'.png';
  }
}

function walls(c,t,kind){
  const end=400,spread=100+95*t,top=160-68*t,foot=305+145*t;
  const sides=kind==='lane'?[-1,1]:[kind==='firewall'?-1:0];
  for(const side of sides){
    const x=end+side*spread;
    if(side===0){
      c.fillRect(400-spread/2,top,spread,115);c.strokeRect(400-spread/2,top,spread,115);
      for(let i=1;i<4;i++)line(c,[[400-spread/2+spread*i/4,top],[400-spread/2+spread*i/4,top+115]]);
      continue;
    }
    const path=[[end+side*14,221],[x,top],[x+side*76,foot],[end+side*14,242]];
    line(c,path,true);c.fill();
    for(let i=1;i<10;i++){
      const f=i/10,xx=end+(x-end)*f,yy=222+(top-222)*f;
      line(c,[[xx+side*35*f,240+(foot-240)*f],[xx,yy-(kind==='firewall'?14*Math.abs(Math.sin(i*2+8*t)):0)]]);
      if(kind==='firewall')texture(c,fire,xx,yy,22*f,t);
    }
  }
}
function portal(c,t,kind){
  const incoming=['arrival','recall','return','exit'].includes(kind);
  const r=incoming?195*(1-t)+9:8+t*95;
  const x=kind==='beacon'||kind==='tether'?400+65*(1-t):400;
  const y=kind==='beacon'||kind==='tether'?287:225;
  for(let i=0;i<3;i++){
    c.save();c.translate(x,y);c.scale(1,kind==='beacon'||kind==='tether'?.35:.85);
    if(['recall','beacon','contract'].includes(kind))polygon(c,0,0,r*(1-i*.18),kind==='contract'?6:3,t+i*.45);
    else ring(c,0,0,r*(1-i*.18));
    c.restore();
  }
  if(kind==='return'||kind==='anchor')burst(c,x,y,r*1.12,10,t);
}
function aura(c,t,kind){
  const count=kind==='shield'?6:12;
  for(let i=0;i<count;i++){
    const a=tau*i/count,rad=kind==='drain'?190-140*t:98+86*t;
    const x=400+rad*Math.cos(a),y=225+rad*.67*Math.sin(a);
    if(kind==='shield')polygon(c,x,y,27,6,Math.PI/6);
    else{
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+30*Math.sin(a+t*3),y-22,x+Math.cos(a+.4)*42,y+Math.sin(a+.4)*42);c.stroke();
    }
  }
  if(kind==='empress')texture(c,flare,400,225,145,t);
}
function missile(c,t,kind){
  const f=Math.min(1,t/.68),arc=Math.sin(f*Math.PI),x=555-153*f+(kind==='curve'?72*arc:0);
  const y=348-124*f-60*arc,r=15-6*f;
  if(t>.68){
    const end=(t-.68)/.32;
    if(kind==='shells'||kind==='rocket')burst(c,x,y,16+70*end,kind==='shells'?6:15,t);
    else if(kind==='eye'){
      c.beginPath();c.ellipse(x,y,22,10,0,0,tau);c.stroke();ring(c,x,y,5);texture(c,flare,x,y,54,t);
    }else {ring(c,x,y,4+34*end);burst(c,x,y,8+35*end,kind==='shard'?3:8,t);}
    return;
  }
  if(kind==='rocket'||kind==='slash'){
    line(c,[[x+52,y+32],[x,y],[x+32,y+33]]);return;
  }
  if(kind==='bolt'){
    line(c,[[x+36,y+18],[x+11,y+6],[x+17,y-4],[x,y]]);texture(c,electric,x,y,55,t,4,3);return;
  }
  if(kind==='flame'||kind==='curve')texture(c,fire,x,y,49,t);
  if(kind==='shard'||kind==='blindside'||kind==='satchel')polygon(c,x,y,r*1.5,kind==='shard'?3:4,3*t);
  else ring(c,x,y,r);
  if(kind==='shells')polygon(c,x,y,r*1.45,6,3*t);
  if(kind==='eye')texture(c,flare,x,y,r*4,t);
}
function ground(c,t,kind){
  const x=494-91*t,y=350-110*t,s=1-.63*t;
  c.save();c.translate(x,y);c.scale(s,s);
  if(kind==='bot'){
    c.strokeRect(-22,-24,44,24);ring(c,-13,1,8);ring(c,14,1,8);line(c,[[-15,-17],[9,-17],[14,-10]]);
  }else{
    ring(c,0,-60,9);line(c,[[0,-50],[-4,-28],[9+7*Math.sin(t*17),0]]);
    line(c,[[-4,-28],[-16-7*Math.sin(t*17),0]]);line(c,[[-18,-33],[0,-47],[17,-34]]);
  }
  c.restore();
}
export function paintCast(c,cast,t){
  const {agent,shape}=cast;
  c.save();c.globalAlpha=.88*Math.min(1,(1-t)*5);
  c.strokeStyle=paints[agent]||'#aefbea';c.fillStyle=c.strokeStyle+'25';c.lineWidth=2.5;c.lineJoin='round';c.lineCap='round';
  switch(shape){
    case 'rush':case 'prism':
      drawDashRays(c,800,450,.49,t*.55,'N');
      if(shape==='prism')for(let i=0;i<6;i++)polygon(c,400+Math.cos(i)*(.55+t)*250,225+Math.sin(i)*(.55+t)*145,14,3,i+t);
      break;
    case 'lane':case 'firewall':case 'panel':walls(c,t,shape);break;
    case 'shield':case 'drain':case 'dismiss':case 'empress':aura(c,t,shape);break;
    case 'anchor':case 'return':case 'beacon':case 'recall':case 'arrival':case 'tether':case 'drift':case 'exit':case 'contract':
      portal(c,t,shape);break;
    case 'bot':case 'clone':ground(c,t,shape);break;
    case 'detonate':burst(c,400,315,20+145*t,16,t);ring(c,400,315,20+110*t,.4);break;
    case 'paths':
      for(let i=-2;i<=2;i++)line(c,[[400+i*9,215],[400+i*110*(1+t),280+185*t]]);
      polygon(c,400,218,16+35*t,3,t);break;
    case 'pull':for(let i=0;i<4;i++)ring(c,400,225,5+(1-t)*(24+17*i),.68);break;
    case 'suspend': for(let i=0;i<5;i++)ring(c,400,284-i*(7+12*t),47-i*5,.35);break;
    case 'charge': polygon(c,525,325-15*t,7+13*t,6,2*t);ring(c,525,325-15*t,20+5*Math.sin(t*5));break;
    default:missile(c,t,shape);
  }
  c.restore();
}
