"use strict";
// Geometry stays in inches. Display units only affect input and formatting.
const colors=["#a7c5cd","#dfa27b","#c2caa3","#f2ce80","#d2b7cd","#bebcc9","#e5d5bd"];
const catalog={
  Bed:[60,80,0], Sofa:[82,35,2], Chair:[24,23,1], Desk:[54,26,6],
  Table:[48,28,6], Rug:[72,96,4], Dresser:[52,20,1], Shelf:[36,13,6],
  Piano:[56,18,5], Plant:[22,22,2], Lamp:[15,15,3], Door:[34,34,6],
  Window:[48,3,0], Custom:[30,30,5]
};
function piece(type,x,y,r=0){
  const [w,h,color]=catalog[type];
  return {type,x,y,w:r%2?h:w,h:r%2?w:h,r,color,label:type};
}
function blank(title){return {title,w:168,h:144,units:"ft",items:[]};}
function sample(){
  const items=[piece("Rug",8,21),piece("Bed",15,0),piece("Table",78,0),
    piece("Window",123,0),piece("Desk",129,3),piece("Chair",144,34),
    piece("Plant",101,8),piece("Dresser",55,136),piece("Sofa",157,74,1),
    piece("Lamp",174,57),piece("Door",0,122,3)];
  Object.assign(items[0],{w:92,h:78,color:6});
  Object.assign(items[2],{w:19,h:19,label:"Nightstand"});
  return {title:"Studio apartment",w:192,h:156,units:"ft",items};
}
function furniture(c,item,w,h,icon=false){
  const ink="#384653", fill=colors[item.color], cream="#fffbef";
  c.save();c.translate(w/2,h/2);c.rotate(item.r*Math.PI/2);
  if(item.r%2)[w,h]=[h,w];
  c.translate(-w/2,-h/2);
  c.lineWidth=icon?1.1:1.25;c.lineJoin="round";c.lineCap="round";c.strokeStyle=ink;
  function box(x,y,a,b,f,r=0,stroke=true){
    c.beginPath();c.roundRect(x*w,y*h,a*w,b*h,r*Math.min(w,h));
    if(f){c.fillStyle=f;c.fill();}if(stroke)c.stroke();
  }
  function line(x,y,a,b){
    c.beginPath();c.moveTo(w*x,h*y);c.lineTo(w*a,h*b);c.stroke();
  }
  function oval(x,y,a,b,f,rot=0){
    c.beginPath();c.ellipse(w*x,h*y,w*a,h*b,rot,0,Math.PI*2);c.fillStyle=f;c.fill();c.stroke();
  }
  switch(item.type){
    case "Bed":
      box(0,0,1,1,cream,.045);box(0,0,1,.055,fill,.015);
      for(const x of [.055,.53]){box(x,.09,.414,.18,"#fffefb",.045);line(x+.04,.12,x+.04,.22);}
      box(0,.31,1,.69,fill,.04);box(0,.29,1,.105,"#deebe9",.025);
      line(.055,.43,.055,.94);line(.944,.43,.944,.94);
      break;
    case "Sofa":
      box(0,0,1,1,fill,.13);for(let i=0;i<3;i++)box(.1+.267*i,.24,.263,.68,fill,.07);
      box(.055,.035,.89,.23,fill,.08);
      for(const x of [.015,.9])box(x,.17,.085,.77,fill,.05);
      for(const x of [.13,.71])box(x,.21,.16,.31,cream,.065);
      break;
    case "Rug":
      box(0,0,1,1,fill,.015);box(.04,.04,.92,.92,null);
      c.save();c.globalAlpha=.28;
      for(let i=1;i<10;i++){line(.04,i*.09+.04,.96,i*.09+.04);}
      c.restore();box(.11,.11,.78,.78,null);break;
    case "Chair":
      box(.05,.05,.9,.95,fill,.28);box(.08,0,.84,.21,fill,.07);
      box(0,.2,.1,.5,cream,.04);box(.9,.2,.1,.5,cream,.04);break;
    case "Desk":
      box(0,0,1,1,fill,.04);box(.27,.24,.46,.12,ink,.02);box(.32,.54,.36,.23,cream,.02);
      oval(.77,.645,.04,.105,cream);box(.06,.15,.13,.39,"#fbf4e5");line(.09,.18,.09,.5);break;
    case "Dresser":case "Shelf":
      box(0,0,1,1,fill,.025);
      for(let i=0;i<3;i++){
        box(i/3+.02,.08,.292,.84,fill,.01);line(i/3+.12,.8,i/3+.205,.8);
      }break;
    case "Piano":
      box(0,0,1,1,fill,.06);box(.04,.25,.92,.68,cream);
      for(let i=1;i<21;i++){const x=.04+.92*i/21;line(x,.25,x,.93);if(![0,3].includes(i%7))box(x-.013,.25,.026,.39,ink,0,false);}break;
    case "Plant":
      oval(.5,.5,.29,.29,"#e4a277");
      for(let i=0;i<9;i++){
        c.save();c.translate(w/2,h/2);c.rotate(i*2.4);c.translate(-w/2,-h/2);
        oval(.5,.29,.105,i<6?.265:.19,i%2?fill:"#7ea186");line(.5,.14,.5,.47);c.restore();
      }break;
    case "Lamp":
      oval(.5,.5,.48,.48,fill);oval(.5,.5,.28,.28,cream);oval(.5,.5,.09,.09,fill);break;
    case "Door":
      c.save();c.setLineDash([4,3]);c.beginPath();c.ellipse(0,0,w,h,0,0,Math.PI/2);c.stroke();c.restore();
      box(0,0,.06,1,fill);line(0,0,1,0);break;
    case "Window":box(0,0,1,1,fill);line(0,.5,1,.5);line(.5,0,.5,1);break;
    default:box(0,0,1,1,fill,.05);box(.065,.08,.87,.84,null,.04);
  }
  c.restore();
}
const floor=$("floor"),view=$("viewport");
let selected=1,zoom=1,drag=null,map;
const book=projectBook({key:"roomline.book.1",noun:"plan",sample,blank,render,leave(){drag=null;selected=-1;zoom=1;}});
const room=book.current, active=()=>room().items[selected];
const unit=()=>({ft:12,in:1,cm:1/2.54}[room().units]);
const show=n=>+((n/unit()).toFixed(3));
const fmt=n=>+show(n).toFixed(2)+" "+room().units;
const step=()=>room().units==="cm"?5/2.54:room().units==="ft"?3:1;
function contain(p,r=room()){
  p.x=bound(p.x,0,r.w-p.w);p.y=bound(p.y,0,r.h-p.h);
}
function hits(p,q){return p!==q&&![p,q].some(o=>["Rug","Window"].includes(o.type))&&
  p.x<q.x+q.w-.001&&q.x<p.x+p.w-.001&&p.y<q.y+q.h-.001&&q.y<p.y+p.h-.001;}
function draw(canvas=floor,exporting=false){
  const r=room(),W=exporting?1800:Math.max(1,view.clientWidth*zoom),H=exporting?1400:Math.max(1,view.clientHeight*zoom);
  const ratio=exporting?1.6:Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
  if(!exporting){canvas.style.width=W+"px";canvas.style.height=H+"px";}
  const c=canvas.getContext("2d");c.scale(ratio,ratio);
  const gap=exporting?105:W<430?36:48, head=exporting?110:0;
  const s=Math.min((W-gap*2)/r.w,(H-2*gap-head)/r.h);
  if(s<=0)return;
  const w=r.w*s,h=r.h*s,ox=(W-w)/2,oy=(H+head-h)/2;
  if(!exporting) map={s,ox,oy};
  if(exporting){
    c.fillStyle="#fffefa";c.fillRect(0,0,W,H);c.fillStyle="#1c334b";c.font="bold 38px sans-serif";
    c.fillText(r.title,60,74,1260);c.font="25px sans-serif";c.textAlign="right";
    c.fillText("ROOMLINE   /   "+$("area").textContent,W-60,74);
  }
  c.translate(ox,oy);c.fillStyle="#f9f7f0";c.fillRect(0,0,w,h);
  if($("grid").checked){
    const grid=(r.units==="cm"?50/2.54:12)*s;
    c.strokeStyle="#cdd7dc";c.lineWidth=exporting?1:.72;c.beginPath();
    for(let x=grid;x<w;x+=grid){c.moveTo(x,0);c.lineTo(x,h);}
    for(let y=grid;y<h;y+=grid){c.moveTo(0,y);c.lineTo(w,y);}
    c.stroke();
  }
  c.strokeStyle="#273d53";c.lineWidth=exporting?13:6;c.strokeRect(-c.lineWidth/2,-c.lineWidth/2,w+c.lineWidth,h+c.lineWidth);
  function dimension(length,value){
    c.strokeStyle="#576f87";c.fillStyle="#223c53";c.textAlign="center";
    c.lineWidth=exporting?2:1;c.font=(exporting?25:12)+"px sans-serif";
    const y=-gap*.54,k=exporting?10:4,half=c.measureText(value).width/2+7;
    c.beginPath();for(const x of [0,length]){c.moveTo(x,y-k);c.lineTo(x,y+k);c.moveTo(x,y);c.lineTo(x?Math.min(length,length/2+half):Math.max(0,length/2-half),y);}
    c.stroke();c.fillText(value,length/2,y+k);
  }
  dimension(w,fmt(r.w));c.save();c.translate(0,h);c.rotate(-Math.PI/2);dimension(h,fmt(r.h));c.restore();
  for(const p of r.items){
    c.save();c.translate(p.x*s,p.y*s);furniture(c,p,p.w*s,p.h*s);
    if($("labels").checked){
      const size=exporting?21:11;c.font="600 "+size+"px sans-serif";c.textAlign="center";
      const width=Math.min(p.w*s,c.measureText(p.label).width+10);
      c.fillStyle="#fffffff0";c.fillRect((p.w*s-width)/2,(p.h*s-size-5)/2,width,size+5);
      c.fillStyle="#1c334b";c.fillText(p.label,p.w*s/2,(p.h*s)/2+size*.34,Math.max(1,width-4));
    }
    c.restore();
  }
  const p=active();
  if(p&&!exporting){
    const x=p.x*s,y=p.y*s,a=p.w*s,b=p.h*s;
    c.strokeStyle=r.items.some(q=>hits(p,q))?"#c54a1a":"#1d59d1";
    c.lineWidth=2;c.strokeRect(x,y,a,b);
    c.fillStyle="white";
    for(const i of [x,x+a])for(const j of [y,y+b]){
      c.fillRect(i-3,j-3,6,6);c.strokeRect(i-3,j-3,6,6);
    }
  }
}
function inspector(){
  const p=active(),r=room();
  $("empty").hidden=!!p;$("details").hidden=!p;
  $("unitTag").textContent=r.units;
  if(p){
    $("label").value=p.label;
    for(const id of ["w","h","x","y"])$(id).value=show(p[id]);
    [...$("paint").children].forEach((b,i)=>b.classList.toggle("chosen",p.color===i));
    $("clearance").replaceChildren(...Object.entries({Left:p.x,Top:p.y,Right:r.w-p.x-p.w,Bottom:r.h-p.y-p.h})
      .map(([key,n])=>el("span",{},key+" "+fmt(n))));
  }
  const overlaps=p?r.items.filter(q=>hits(p,q)):[];
  $("report").textContent=overlaps.length?"Overlaps "+overlaps.map(q=>q.label).join(", ")+".":"";
  $("guide").textContent=p?p.label+" · "+fmt(p.w)+" × "+fmt(p.h):"Drag to move · R to rotate";
}
function render(){
  const r=room();
  $("rw").value=show(r.w);$("rh").value=show(r.h);$("units").value=r.units;
  const metric=r.units==="cm";
  $("area").textContent=+(r.w*r.h*(metric ? .0254**2:1/144)).toFixed(2)+(metric?" m²":" ft²");
  $("count").textContent=r.items.length+(r.items.length===1?" piece":" pieces");
  $("scale").textContent="Grid "+(metric?"50 cm":"1 ft")+($("snap").checked?" · Snap "+(metric?"5 cm":step()+" in"):"");
  $("pieces").replaceChildren(el("option",{value:-1},"Select a piece…"),...r.items.map((p,i)=>el("option",{value:i},(i+1)+". "+p.label)));
  $("pieces").value=selected;
  floor.style.touchAction=zoom>1&&!active()?"auto":"none";
  inspector();draw();
}
function add(p){
  const r=room();
  if(p.w>r.w||p.h>r.h)return toast("This piece is too large for the room.");
  if(r.items.length>=120)return toast("This plan has reached 120 pieces.");
  // Prefer open space, starting near the center of the room.
  p.x=(r.w-p.w)/2;p.y=(r.h-p.h)/2;
  let best=Infinity;
  const dx=Math.ceil(r.w/45/step())*step(),dy=Math.ceil(r.h/45/step())*step();
  for(let x=0;x<=r.w-p.w;x+=dx)for(let y=0;y<=r.h-p.h;y+=dy){
    const d=(x+p.w/2-r.w/2)**2+(y+p.h/2-r.h/2)**2;
    if(d<best&&!r.items.some(q=>hits({...p,x,y},q))){p.x=x;p.y=y;best=d;}
  }
  if($("snap").checked){p.x=Math.round(p.x/step())*step();p.y=Math.round(p.y/step())*step();contain(p);}
  book.edit(r=>{
    if(p.type==="Rug"){r.items.unshift(p);selected=0;}
    else selected=r.items.push(p)-1;
  });
}
for(const type of Object.keys(catalog)){
  const btn=el("button",{"aria-label":"Add "+type,"data-testid":"add-"+type.toLowerCase()});
  const canvas=el("canvas",{width:116,height:80,"aria-hidden":"true"});
  const p=piece(type,0,0),c=canvas.getContext("2d"),s=Math.min(50/p.w,34/p.h);
  c.scale(2,2);c.translate((58-p.w*s)/2,(40-p.h*s)/2);furniture(c,p,p.w*s,p.h*s,true);
  btn.append(canvas,type);btn.onclick=()=>add(piece(type,0,0));$("catalog").append(btn);
}
colors.forEach((color,i)=>{
  const btn=el("button",{"aria-label":["Sky","Clay","Sage","Gold","Lilac","Slate","Linen"][i]});
  btn.style.backgroundColor=color;btn.onclick=()=>book.edit(()=>active().color=i);$("paint").append(btn);
});
$("units").onchange=e=>book.edit(r=>r.units=e.target.value);
for(const k of ["w","h"]){
  $("r"+k).onchange=e=>{
    const n=e.target.valueAsNumber*unit();
    if(!(n>=36&&n<=1200)){toast("Room dimensions must be between "+fmt(36)+" and "+fmt(1200)+".");return render();}
    if(room().items.some(p=>p[k]>n+.00001)){toast("Resize the largest piece first.");return render();}
    book.edit(r=>{r[k]=n;r.items.forEach(p=>contain(p));});
  };
}
for(const k of ["x","y","w","h"]){
  $(k).onchange=e=>{
    const n=e.target.valueAsNumber*unit(),p=active();
    if(!p||!Number.isFinite(n))return render();
    const max=k==="w"||k==="x"?room().w:room().h;
    if(n<(["w","h"].includes(k)?1:0)||n>max+.0001){toast("Use a value that fits inside the room.");return render();}
    book.edit(()=>{p[k]=Math.min(max,n);contain(p);});
  };
}
$("label").onchange=e=>book.edit(()=>active().label=e.target.value.trim()||active().type);
$("pieces").onchange=e=>{selected=+e.target.value;render();};
$("rotate").onclick=()=>{
  const p=active();if(!p)return;
  if(p.h>room().w||p.w>room().h)return toast("There isn’t enough room to turn this piece.");
  book.edit(()=>{
    p.x+=(p.w-p.h)/2;p.y+=(p.h-p.w)/2;[p.w,p.h]=[p.h,p.w];p.r=(p.r+1)%4;contain(p);
  });
};
$("del").onclick=()=>{if(active())book.edit(r=>{r.items.splice(selected,1);selected=-1;});};
$("clone").onclick=()=>{if(active())add(copy(active()));};
$("back").onclick=()=>book.edit(r=>{r.items.unshift(...r.items.splice(selected,1));selected=0;});
$("blank").onclick=()=>$("new").click();
for(const id of ["snap","grid","labels"]) $(id).onchange=render;
for(const id of ["minus","plus","fit"]) $(id).onclick=()=>{
  zoom=id==="fit"?1:bound(zoom+(id==="minus"?-.5:.5),1,3);
  render();view.scrollLeft=(view.scrollWidth-view.clientWidth)/2;view.scrollTop=(view.scrollHeight-view.clientHeight)/2;
};
function point(e){
  const rect=floor.getBoundingClientRect();
  return [(e.clientX-rect.left-map.ox)/map.s,(e.clientY-rect.top-map.oy)/map.s];
}
floor.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  const [x,y]=point(e);
  const hit=p=>p&&x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h;
  const idx=room().items.findLastIndex(hit);
  const prev=active(),margin=(e.pointerType==="touch"?12:7)/map.s;
  let corner;
  if(prev&&Math.min(prev.w,prev.h)*map.s>25){
    for(const i of [0,1])for(const j of [0,1]){
      if(Math.abs(prev.x+i*prev.w-x)<=margin&&Math.abs(prev.y+j*prev.h-y)<=margin)
        corner={i,j,otherX:prev.x+(1-i)*prev.w,otherY:prev.y+(1-j)*prev.h};
    }
  }
  if(!corner)selected=hit(active())&&active().type!=="Rug"&&idx!==selected&&active().w*active().h<room().items[idx].w*room().items[idx].h?selected:idx;
  const p=active();
  if(p){
    floor.setPointerCapture(e.pointerId);
    drag={corner,id:e.pointerId,dx:x-p.x,dy:y-p.y,before:copy(room()),sx:e.clientX,sy:e.clientY};
  }
  render();
};
floor.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<3)return;
  const [x,y]=point(e),p=active(),snap=$("snap").checked?step():.1;
  if(drag.corner){
    const {i,j,otherX,otherY}=drag.corner;
    const nextX=bound(Math.round(x/snap)*snap,i?otherX+1:0,i?room().w:otherX-1);
    const nextY=bound(Math.round(y/snap)*snap,j?otherY+1:0,j?room().h:otherY-1);
    p.x=Math.min(nextX,otherX);p.y=Math.min(nextY,otherY);
    p.w=Math.abs(nextX-otherX);p.h=Math.abs(nextY-otherY);
  }else{
    p.x=Math.round((x-drag.dx)/snap)*snap;p.y=Math.round((y-drag.dy)/snap)*snap;
  }
  contain(p);inspector();draw();
};
floor.onlostpointercapture=floor.onpointerup=floor.onpointercancel=e=>{
  if(drag&&drag.id===e.pointerId){
    const before=drag.before;drag=null;
    if(JSON.stringify(room())!==JSON.stringify(before))book.checkpoint(before);
  }
};
document.addEventListener("keydown",e=>{
  if(e.target.matches("input,select,textarea")||$("book").open||!active()||drag||e.ctrlKey||e.metaKey)return;
  if(e.key==="Delete"||e.key==="Backspace"){$("del").click();e.preventDefault();}
  if(e.key.toLowerCase()==="r")$("rotate").click();
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(d){
    e.preventDefault();const delta=(e.shiftKey?10:1)*(room().units==="cm"?1/2.54:1);
    book.edit(()=>{const p=active();p.x+=d[0]*delta;p.y+=d[1]*delta;contain(p);});
  }
});
$("export").onclick=()=>{
  const canvas=document.createElement("canvas"),file=room().title+".png";
  draw(canvas,true);canvas.toBlob(blob=>download(blob,file),"image/png");
};
new ResizeObserver(()=>draw()).observe(view);
if(!active())selected=-1;
render();
if("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(()=>toast("Offline setup unavailable."));
