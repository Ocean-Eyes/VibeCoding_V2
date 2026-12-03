const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
// Union of tapered segments with round ends. Tangents across a folded finger
// can reverse; building one outline from those tangents creates bow-ties/spikes.
function tube(path,points,radii){
 for(let i=0;i<points.length;i++){
  const p=points[i],r=radii[i];path.moveTo(p.x+r,p.y);path.arc(p.x,p.y,r,0,Math.PI*2);path.closePath();
  if(!i)continue;
  const a=points[i-1],length=distance(a,p);if(length<.001)continue;
  const nx=-(p.y-a.y)/length,ny=(p.x-a.x)/length,ra=radii[i-1];
  // Same winding as the circular caps, so overlapping folds stay solid.
  path.moveTo(a.x+nx*ra,a.y+ny*ra);path.lineTo(a.x-nx*ra,a.y-ny*ra);
  path.lineTo(p.x-nx*r,p.y-ny*r);path.lineTo(p.x+nx*r,p.y+ny*r);path.closePath();
 }
}
function palmHull(points){
 const sorted=[...points].sort((a,b)=>a.x-b.x||a.y-b.y),cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const half=items=>{const out=[];for(const p of items){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p)}return out};
 return [...half(sorted).slice(0,-1),...half(sorted.toReversed()).slice(0,-1)];
}
function roundedHull(path,points){
 const area=points.reduce((v,p,i)=>{const q=points[(i+1)%points.length];return v+p.x*q.y-p.y*q.x},0);
 if(area<0)points=[...points].reverse();
 const start=mix(points[0],points.at(-1),.18);path.moveTo(start.x,start.y);
 for(let i=0;i<points.length;i++){
  const p=points[i],before=mix(p,points[(i+points.length-1)%points.length],.18),after=mix(p,points[(i+1)%points.length],.18);
  path.lineTo(before.x,before.y);path.quadraticCurveTo(p.x,p.y,after.x,after.y);
 }path.closePath();
}
function handOutline(hand,wrist,size,nx,ny,thumbInside){
 const path=new Path2D(),r=size*.115;
 const cuff=[{x:wrist.x+nx*size*.22,y:wrist.y+ny*size*.22},{x:wrist.x-nx*size*.22,y:wrist.y-ny*size*.22}];
 // Order the wrist edges by proximity to the thumb side; this survives hand rotation.
 if(distance(cuff[0],hand[1])>distance(cuff[1],hand[1]))cuff.reverse();
 roundedHull(path,palmHull(thumbInside?[cuff[0],mix(hand[1],hand[5],.5),hand[5],hand[9],hand[13],hand[17],cuff[1]]:[cuff[0],hand[1],hand[2],hand[5],hand[9],hand[13],hand[17],cuff[1]]));
 // When the thumb folds across the index base, its pad covers the web space.
 // Join that contact area so a closed glove cannot acquire a triangular hole.
 if(!thumbInside&&distance(hand[3],hand[5])<size*.55)roundedHull(path,palmHull([hand[1],hand[2],hand[3],hand[5],hand[9]]));
 for(let digit=thumbInside?1:0;digit<5;digit++){
   const start=1+digit*4,ids=[start,start+1,start+2,start+3],radius=r*(digit===0?1.16:digit===4?.83:1);
   tube(path,ids.map(i=>hand[i]),[radius*1.08,radius,radius*.87,radius*.78]);
 }
 return path;
}

// A single softly shaded silhouette has no drawn joint spheres, nails or knuckle lines.
// All five finger curves come directly from the 21 live landmarks, including partial curls.
function paintGlove(ctx,hand,palm,elbow=null,thumbInside=false){
 if(!hand||hand.length!==21)return;
 const wrist=hand[0],size=Math.max(distance(wrist,hand[9]),distance(hand[5],hand[17]));
 if(size<2)return;
 const axis={x:hand[9].x-wrist.x,y:hand[9].y-wrist.y},len=Math.max(.001,Math.hypot(axis.x,axis.y));
 const nx=-axis.y/len,ny=axis.x/len,path=handOutline(hand,wrist,size,nx,ny,thumbInside);
 // A short, tapering cuff meets the tracked forearm instead of ending in a stick.
 const end=elbow?mix(wrist,elbow,.8):{x:wrist.x-axis.x*.7,y:wrist.y-axis.y*.7};
 const arm=new Path2D();tube(arm,[end,wrist,mix(wrist,hand[9],.25)],[size*.34,size*.23,size*.27]);
 ctx.save();
 const g=ctx.createLinearGradient(wrist.x-nx*size*.65,wrist.y-ny*size*.65,wrist.x+nx*size*.65,wrist.y+ny*size*.65);
 g.addColorStop(0,'#245b9c');g.addColorStop(.32,palm?'#508ed0':'#68a4e8');g.addColorStop(.62,'#99caff');g.addColorStop(1,'#326baa');
 const fade=ctx.createLinearGradient(end.x,end.y,wrist.x,wrist.y);
 fade.addColorStop(0,'#245b9c');fade.addColorStop(.45,'#508ed0');fade.addColorStop(1,'#68a4e8');
 ctx.fillStyle=fade;ctx.fill(arm);
 ctx.fillStyle=g;ctx.shadowColor='#344d6250';ctx.shadowBlur=Math.max(1,size*.06);ctx.fill(path);ctx.shadowBlur=0;
 ctx.clip(path);
 if(palm){
   const center=mix(hand[1],hand[9],.4),pad=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,size*.5);
   pad.addColorStop(0,'#a3b4c140');pad.addColorStop(1,'#bccbd000');ctx.fillStyle=pad;ctx.fillRect(center.x-size,center.y-size,size*2,size*2);
   // One broad palm fold, not per-joint markings.
   const a=mix(hand[5],wrist,.35),b=mix(hand[17],wrist,.35),c=mix(hand[9],wrist,.64);
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(c.x,c.y,b.x,b.y);ctx.strokeStyle='#8097a43a';ctx.lineWidth=Math.max(.7,size*.025);ctx.stroke();
 }
 ctx.restore();
}

let surface;
// Composite the complete glove once so overlapping fingers never become brighter blobs.
export function drawLiveGlove(ctx,hand,palm,elbow=null,thumbInside=false,opacity=1){
 if(!hand)return;
 surface??=Object.assign(document.createElement('canvas'),{width:512,height:512});
 const all=elbow?[...hand,elbow]:hand,pad=Math.max(12,distance(hand[0],hand[9])*.5);
 const x=Math.min(...all.map(p=>p.x))-pad,y=Math.min(...all.map(p=>p.y))-pad;
 const w=Math.max(...all.map(p=>p.x))-x+pad,h=Math.max(...all.map(p=>p.y))-y+pad,s=Math.min(2,512/Math.max(w,h));
 const paint=surface.getContext('2d');paint.setTransform(1,0,0,1,0,0);paint.clearRect(0,0,512,512);
 paint.setTransform(s,0,0,s,-x*s,-y*s);paintGlove(paint,hand,palm,elbow,thumbInside);
 ctx.save();ctx.globalAlpha=opacity;ctx.drawImage(surface,0,0,w*s,h*s,x,y,w,h);ctx.restore();
}

const armColors={
 guide:['#ab9c85','#e4d6bb','#f8ead6','#e8c9a9'],
 matched:['#819f8c','#b1d6be','#d7e9d6','#cce1cc'],
 live:['#426f9c','#77aee6','#a4d1fa','#99c7f3'],
};

export function drawPracticeArm(ctx,{shoulder,elbow,wrist},scale,{left,mirrored=true,tone='guide',curl=false}){
 const length=distance(elbow,wrist);
 if(length<1)return;
 const dx=(wrist.x-elbow.x)/length,dy=(wrist.y-elbow.y)/length;
 const nx=-dy,ny=dx,palm=scale*.093;
 const side=left===mirrored?-1:1;
 const point=(forward,across)=>({
  x:wrist.x+palm*(dx*forward+nx*across*side),
  y:wrist.y+palm*(dy*forward+ny*across*side),
 });
 // Pose tracking supplies the wrist and forearm. These finger shapes are illustrative.
 const thumb=curl?[[.28,.21],[.48,.41],[.68,.39],[.87,.25]]:
  [[.28,.26],[.49,.42],[.70,.59],[.91,.56]];
 const hand=[wrist,...thumb.map(([x,y])=>point(x,y))];
 for(const [offset,spread,length] of [[.30,.07,.68],[.09,.02,.78],[-.13,-.02,.71],[-.34,-.06,.55]]){
  const reach=curl?length*.63:length;
  hand.push(point(.90,offset),point(.90+reach*.46,offset+spread*.4),
   point(.90+reach*.82,offset+spread*.7),point(.90+reach*(curl?.74:1),offset+spread));
 }
 const outline=new Path2D(),forearm=[elbow,mix(elbow,wrist,.28),mix(elbow,wrist,.74),wrist];
 const radii=[.051,.055,.042,.024].map(radius=>radius*scale);
 if(shoulder&&distance(shoulder,elbow)>1){
  forearm.unshift(shoulder,mix(shoulder,elbow,.48));
  radii.unshift(.067*scale,.062*scale);
 }
 tube(outline,forearm,radii);
 const [shadow,middle,light,skin]=armColors[tone];
 const across=scale*.063,mid=mix(elbow,wrist,.35);
 const sleeve=ctx.createLinearGradient(mid.x-nx*across,mid.y-ny*across,mid.x+nx*across,mid.y+ny*across);
 sleeve.addColorStop(0,shadow);sleeve.addColorStop(.38,middle);sleeve.addColorStop(.68,light);sleeve.addColorStop(1,middle);
 const glove=ctx.createLinearGradient(wrist.x-nx*palm*.55,wrist.y-ny*palm*.55,wrist.x+nx*palm*.55,wrist.y+ny*palm*.55);
 glove.addColorStop(0,middle);glove.addColorStop(.48,light);glove.addColorStop(1,skin);
 ctx.save();
 ctx.globalAlpha=tone==='live'?.92:.78;
 ctx.fillStyle=sleeve;ctx.fill(outline);
 ctx.fillStyle=glove;ctx.fill(handOutline(hand,wrist,palm,nx,ny,false));
 ctx.restore();
}
