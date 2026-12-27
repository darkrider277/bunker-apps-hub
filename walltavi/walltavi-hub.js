'use strict';
const $ = id => document.getElementById(id);
const t = (en, vi) => document.documentElement.lang === 'vi' ? vi : en;
function download(blob, name) {
  if (!blob) return alert(t('Export failed','Không thể xuất'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const canvas = $('photo'), ctx = canvas.getContext('2d');
let source, draft, marks = [], generation = 0;
function paint() {
  const {width:w,height:h} = canvas;
  ctx.drawImage(source,0,0);
  const s = Math.min(w,h)/600;
  for (const {a,b,label} of draft ? [...marks,draft] : marks) {
    const dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy);
    if (length < 5*s) continue;
    ctx.save();
    ctx.translate(a.x,a.y);
    const angle=Math.atan2(dy,dx);
    ctx.rotate(angle);
    ctx.lineCap='round';
    for (const [color,weight] of [['#0f172a',8],['#ffbf49',4]]) {
      ctx.strokeStyle=color;
      ctx.lineWidth=weight*s;
      ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(length,0);
      for (const x of [0,length]) {
        const d=Math.min(18*s,length/3)*(x ? -1 : 1);
        ctx.moveTo(x+d,d/2); ctx.lineTo(x,0); ctx.lineTo(x+d,-d/2);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.font='bold '+22*s+'px sans-serif';
    const width=Math.min(w,ctx.measureText(label).width+24*s);
    const x=Math.min(w-width/2,Math.max(width/2,(a.x+b.x)/2));
    const y=Math.max(19*s,Math.min(h-19*s,(a.y+b.y)/2-30*s));
    ctx.fillStyle='#0f172a'; ctx.fillRect(x-width/2,y-18*s,width,36*s);
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='white';
    ctx.fillText(label,x,y,width-16*s);
  }
}
function load(image) {
  source?.close?.();
  source=image;
  canvas.width=image.width; canvas.height=image.height;
  marks=[]; draft=null; paint();
}
$('sample').onclick=()=>{
  generation++;
  const room=document.createElement('canvas');
  room.width=1440; room.height=800;
  const p=room.getContext('2d');
  function box(x,y,w,h,color) { p.fillStyle=color; p.fillRect(x,y,w,h); }
  box(0,0,1440,800,'#e6dfd2');
  for(let i=0;i<1440;i+=120) for(let j=0;j<520;j+=60)
    box(i,j,117,57,'#f8f6ef');
  box(466,44,508,366,'#fff');
  for(const x of [480,726]) {
    box(x,58,234,338,'#b7d9ea'); box(x,300,234,96,'#a1bdac');
  }
  for(let x=0;x<1440;x+=144) {
    for(const y of [0,540]) {
      if(!y && x>=432 && x<1008) continue;
      box(x,y,141,316,'#264457');
      box(x+12,y+12,117,292,'#355667');
      box(x+43,y+(y?28:268),56,7,'#edb963');
    }
  }
  box(0,510,1440,30,'#ac784b');
  box(556,502,328,10,'#475569');
  p.strokeStyle='#475569'; p.lineWidth=14;
  p.beginPath(); p.moveTo(680,506); p.lineTo(680,444);
  p.arc(718,444,38,Math.PI,2*Math.PI); p.stroke();
  box(1120,392,48,68,'white'); box(1132,416,8,19,'#334155'); box(1146,416,8,19,'#334155');
  load(room);
};
$('sample').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];
  if(!file) return;
  e.target.value='';
  const request=++generation;
  try {
    const bitmap=await createImageBitmap(file);
    if(request===generation) load(bitmap); else bitmap.close();
  } catch { alert(t('Cannot open image','Không thể mở ảnh')); }
};
function point(e) {
  const r=canvas.getBoundingClientRect();
  return {x:canvas.width*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),
          y:canvas.height*Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};
}
canvas.onpointerdown=e=>{
  if(draft || e.button!==0) return;
  const label=$('label').value.trim();
  if(!label) return $('label').reportValidity();
  canvas.setPointerCapture(e.pointerId);
  draft={id:e.pointerId,a:point(e),b:point(e),label:label+' '+$('photoUnit').value};
};
canvas.onpointermove=e=>{
  if(draft?.id===e.pointerId) {draft.b=point(e); paint();}
};
canvas.onpointerup=e=>{
  if(draft?.id!==e.pointerId) return;
  draft.b=point(e);
  const {a,b}=draft;
  if(Math.hypot(b.x-a.x,b.y-a.y)>=Math.min(canvas.width,canvas.height)/120) marks.push(draft);
  draft=null; paint();
};
canvas.onlostpointercapture=e=>{if(draft?.id===e.pointerId){draft=null;paint();}};
$('undo').onclick=()=>{marks.pop(); paint();};
$('clear').onclick=()=>{marks=[]; paint();};
$('png').onclick=()=>canvas.toBlob(blob=>download(blob,'walltavi.png'));

const fields=[...document.querySelectorAll('#wall input')];
let unit='mm', geometry=[];
function parse(raw) {
  const v=raw.trim().replace(',','.');
  const f=unit==='in' && v.match(/^(?:(\d+)\s+)?(\d+)\/(2|4|8|16)$/);
  if(f) return Number(f[1]||0)+Number(f[2])/Number(f[3]);
  return /^\d*\.?\d+$/.test(v) ? Number(v) : NaN;
}
const tidy=x=>Number(x.toFixed(9));
function check() {
  const svg=$('view'), status=$('status');
  $('dxf').disabled=true;
  svg.replaceChildren();
  status.className='bad';
  const values=fields.map(el=>parse(el.value));
  const [W,H,L,w,R,sill,height,left,right,aff]=values;
  if(values.some(n=>!Number.isFinite(n)||n>1e7) || !W || !H || !w || !height) {
    status.textContent=t('Check dimensions','Kiểm tra kích thước'); return;
  }
  const delta=tidy(W-L-w-R), outlet=tidy(W-left-right);
  const outside=tidy(L+w-W)>0 || tidy(sill+height-H)>0 || left>W || aff>H;
  status.textContent='Δ = W − (L + w + R) = '+delta+' '+unit+' · '+t('Outlet','Ổ cắm')+' Δ = '+outlet+' '+unit;
  if(outside) {status.textContent+=t(' · Outside wall',' · Ngoài tường');return;}
  if(delta || outlet) status.textContent+=t(' · Re-measure',' · Đo lại');
  else {status.className='ok'; $('dxf').disabled=false;}
  const r=Math.min(W,H)/60;
  svg.setAttribute('viewBox',[-3*r,-3*r,W+6*r,H+6*r].join(' '));
  geometry=[];
  function line(x,y,X,Y,color) {
    geometry.push([x,y,X,Y]);
    const node=document.createElementNS('http://www.w3.org/2000/svg','line');
    for(const [key,value] of Object.entries({x1:x,y1:H-y,x2:X,y2:H-Y,stroke:color,'stroke-width':r/3}))
      node.setAttribute(key,value);
    svg.append(node);
  }
  function rect(x,y,a,b,c) {
    line(x,y,x+a,y,c); line(x+a,y,x+a,y+b,c);
    line(x+a,y+b,x,y+b,c); line(x,y+b,x,y,c);
  }
  rect(0,0,W,H,'#f8fafc'); rect(L,sill,w,height,'#60a5fa');
  line(left-r,aff,left+r,aff,'#ffbd47'); line(left,aff-r,left,aff+r,'#ffbd47');
}
fields.forEach(el=>el.oninput=check);
$('unit').onchange=e=>{
  const next=e.target.value;
  for(const field of fields) {
    const value=parse(field.value);
    if(Number.isFinite(value)) field.value=Number((next==='in'?value/25.4:value*25.4).toFixed(12));
  }
  unit=next; check();
};
function drawing(lines) {
  const tags=[];
  const put=(...pairs)=>tags.push(...pairs);
  put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,unit==='mm'?4:1,
      9,'$HANDSEED',5,'100',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  lines.forEach(([x,y,X,Y],i)=>put(0,'LINE',5,(32+i).toString(16).toUpperCase(),
    100,'AcDbEntity',8,'0',100,'AcDbLine',10,tidy(x),20,tidy(y),30,0,11,tidy(X),21,tidy(Y),31,0));
  put(0,'ENDSEC',0,'EOF');
  return tags.join('\r\n')+'\r\n';
}
$('dxf').onclick=()=>download(new Blob([drawing(geometry)],{type:'application/dxf'}),'walltavi.dxf');
check();
