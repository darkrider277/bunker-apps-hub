"use strict";
const get = id => document.getElementById(id);
const canvas = get("drawing");
const ctx = canvas.getContext("2d", {willReadFrequently:true});
let gray, edges, revision = 0;

function sample() {
  revision++;
  canvas.width = 1080;
  canvas.height = 900;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#202124";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  const shape = (d, color) => {
    const path = new Path2D(d);
    if (color) {ctx.fillStyle = color; ctx.fill(path);}
    ctx.stroke(path);
  };
  shape("M178 807H902 M270 826H816 M370 846H682");
  shape("M560 590Q500 330 321 261 M494 558Q520 290 602 168 M556 566Q669 371 795 351");
  for (const [x,y,a] of [[439,395,-1],[472,450,0.08],[537,336,-0.7],[560,291,0.96],[636,436,0.2],[609,487,1.15],[455,503,-1.34]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(a);
    shape("M0 0Q-78 -68 0 -164Q69 -50 0 0Z","#7a8078");
    shape("M0 0L-4 -133 M-2 -37l23 -40 M-2 -65l-23 -32");
    ctx.restore();
  }
  for (const [x,y,r,petals] of [[320,251,1.05,11],[614,171,0.86,10],[785,353,0.97,12]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(r,r);
    for (let i=0; i<petals; i++) {
      ctx.rotate(2*Math.PI/petals);
      shape("M0 0C-11 -30 -88 -128 -19 -148Q11 -168 34 -131Q56 -100 0 0Z",
        ["#dfc4a0","#fff1cf","#edb084"][i%3]);
      shape("M0 -19Q-12 -81 -7 -109 M7 -21Q18 -66 11 -86");
    }
    ctx.beginPath();
    ctx.arc(0,0,45,0,Math.PI*2);
    ctx.fillStyle="#524136";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle="white";
    for (let i=0; i<27; i++) {
      ctx.beginPath();
      ctx.arc(7*Math.sqrt(i)*Math.cos(i*2.4),7*Math.sqrt(i)*Math.sin(i*2.4),3,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  shape("M411 515H669C632 613 812 670 660 807H420C268 670 448 613 411 515Z","#d9d9d9");
  shape("M411 515H669V543H411Z M373 672H707L709 714H371Z","#808080");
  for (let x=375; x<695; x+=40) shape(`M${x} 692l18 -13 18 13 -18 14Z`,"white");
  shape("M419 641Q441 612 447 585 M419 744Q427 765 453 785");
  prepare();
}

function prepare() {
  get("error").hidden = true;
  const {width:w,height:h} = canvas;
  const pixels = ctx.getImageData(0,0,w,h).data;
  gray = new Uint8Array(w*h);
  edges = new Uint8ClampedArray(w*h);
  for (let i=0; i<gray.length; i++) {
    gray[i] = Math.round(0.299*pixels[4*i]+0.587*pixels[4*i+1]+0.114*pixels[4*i+2]);
  }
  // Sobel gradients are cached so slider changes only remap intensity.
  for (let y=1; y<h-1; y++) {
    for (let x=1; x<w-1; x++) {
      const i=y*w+x, a=i-w, b=i+w;
      const dx = gray[a+1]-gray[a-1]+2*(gray[i+1]-gray[i-1])+gray[b+1]-gray[b-1];
      const dy = gray[b-1]-gray[a-1]+2*(gray[b]-gray[a])+gray[b+1]-gray[a+1];
      edges[i]=Math.sqrt(dx*dx+dy*dy)/3;
    }
  }
  render();
}

function render() {
  const {width:w,height:h} = canvas;
  const image = ctx.createImageData(w,h);
  const detail = Number(get("detail").value);
  document.querySelector("output").value = detail;
  const mode = get("mode").value;
  for (let i=0; i<gray.length; i++) {
    const g=gray[i], edge=edges[i];
    let v;
    if (mode === "tone") v = g < 36+detail ? 25 : g < 138+detail ? 145 : 255;
    else if (mode === "pencil") {
      const grain = ((i*31 ^ (i>>4)*23) & 31)/100;
      v=255-edge*(0.6+detail/65)-(255-g)*(grain+detail/240);
    } else v=255-4*(edge-1.45*(100-detail));
    image.data[i*4]=image.data[i*4+1]=image.data[i*4+2]=v;
    image.data[i*4+3]=255;
  }
  ctx.putImageData(image,0,0);
  if (get("grid").checked) {
    ctx.strokeStyle = "#13798ecc";
    ctx.lineWidth = Math.max(1,Math.min(w,h)/450);
    ctx.beginPath();
    for (const fraction of [1/3,2/3]) {
      ctx.moveTo(w*fraction,0); ctx.lineTo(w*fraction,h);
      ctx.moveTo(0,h*fraction); ctx.lineTo(w,h*fraction);
    }
    ctx.stroke();
  }
}

get("file").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  const token = ++revision;
  event.target.value = "";
  const url = URL.createObjectURL(file);
  try {
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) throw Error();
    const img = new Image();
    img.src = url;
    await img.decode();
    if (token !== revision) return;
    const scale = Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
    ctx.fillStyle="white";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    prepare();
  } catch {
    if (token === revision) get("error").hidden = false;
  } finally { URL.revokeObjectURL(url); }
};
get("save").onclick = () => canvas.toBlob(blob => {
  const link = document.createElement("a");
  link.download = "paperglow.png";
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),30000);
});
get("sample").onclick = sample;
for (const id of ["mode","detail","grid"]) get(id).oninput = render;
sample();
