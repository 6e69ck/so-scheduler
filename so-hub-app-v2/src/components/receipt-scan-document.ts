// Perspective correction stays on the device. The original image never leaves this document.
export function receiptScanDocument(base64: string) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;background:#121416;color:white;font:14px sans-serif;height:100%;overflow:hidden}body{display:flex;align-items:center;justify-content:center}canvas{max-width:100%;max-height:100%;object-fit:contain;touch-action:none}#error{position:fixed;top:8px;background:#711;padding:8px;display:none}</style></head><body><canvas id="scan" aria-label="Drag the four corners to the edges of your receipt"></canvas><div id="error"></div><script>
  const canvas=document.getElementById('scan'),ctx=canvas.getContext('2d'),image=new Image();
  const corners=[{x:.04,y:.04},{x:.96,y:.04},{x:.96,y:.96},{x:.04,y:.96}];let active=-1;
  image.onerror=()=>window.ReactNativeWebView.postMessage(JSON.stringify({error:'Could not load this image. Choose another receipt photo.'}));
  image.onload=()=>{canvas.width=image.width;canvas.height=image.height;draw();};image.src='data:image/jpeg;base64,'+${JSON.stringify(base64)};
  function draw(){if(!image.naturalWidth)return;const fit=Math.min(innerWidth/image.width,innerHeight/image.height);canvas.style.width=(image.width*fit)+'px';canvas.style.height=(image.height*fit)+'px';const scale=canvas.width/canvas.getBoundingClientRect().width;ctx.drawImage(image,0,0);ctx.fillStyle='#0007';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.save();ctx.beginPath();corners.forEach((p,i)=>{const x=p.x*canvas.width,y=p.y*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.clip();ctx.drawImage(image,0,0);ctx.restore();ctx.strokeStyle='#f5b942';ctx.lineWidth=2*scale;ctx.beginPath();corners.forEach((p,i)=>i?ctx.lineTo(p.x*canvas.width,p.y*canvas.height):ctx.moveTo(p.x*canvas.width,p.y*canvas.height));ctx.closePath();ctx.stroke();for(const p of corners){ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,11*scale,0,2*Math.PI);ctx.fillStyle='#f5b942';ctx.fill();ctx.strokeStyle='#111';ctx.stroke();}}
  function point(event){const r=canvas.getBoundingClientRect();return {x:(event.clientX-r.left)/r.width,y:(event.clientY-r.top)/r.height};}
  canvas.onpointerdown=event=>{const p=point(event),r=canvas.getBoundingClientRect();let distance=45;active=-1;corners.forEach((c,i)=>{const d=Math.hypot((p.x-c.x)*r.width,(p.y-c.y)*r.height);if(d<distance){distance=d;active=i;}});if(active>=0)canvas.setPointerCapture(event.pointerId);};
  canvas.onpointermove=event=>{if(active<0)return;const p=point(event);corners[active]={x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))};draw();};
  canvas.onpointerup=canvas.onpointercancel=()=>{active=-1;};window.onresize=draw;
  function solve(matrix){for(let col=0;col<8;col++){let row=col;for(let i=col+1;i<8;i++)if(Math.abs(matrix[i][col])>Math.abs(matrix[row][col]))row=i;if(Math.abs(matrix[row][col])<1e-9)throw Error('Move the handles to form a rectangle around the receipt.');[matrix[col],matrix[row]]=[matrix[row],matrix[col]];const pivot=matrix[col][col];for(let j=col;j<=8;j++)matrix[col][j]/=pivot;for(let i=0;i<8;i++){if(i===col)continue;const factor=matrix[i][col];for(let j=col;j<=8;j++)matrix[i][j]-=factor*matrix[col][j];}}return matrix.map(row=>row[8]);}
  window.scanReceipt=()=>{try{
    if(!image.complete||!image.naturalWidth)throw Error('Wait for the receipt image to load.');
    for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4],c=corners[(i+2)%4];if((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<.002)throw Error('Keep the four handles in clockwise order around the receipt.');}
    const source=document.createElement('canvas');source.width=image.width;source.height=image.height;const sourceCtx=source.getContext('2d');sourceCtx.drawImage(image,0,0);const input=sourceCtx.getImageData(0,0,image.width,image.height).data;
    const points=corners.map(p=>({x:p.x*(image.width-1),y:p.y*(image.height-1)}));const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const width=Math.max(1,Math.round((distance(points[0],points[1])+distance(points[3],points[2]))/2)),height=Math.max(1,Math.round((distance(points[0],points[3])+distance(points[1],points[2]))/2));
    const matrix=[];[[0,0],[1,0],[1,1],[0,1]].forEach(([u,v],i)=>{const {x,y}=points[i];matrix.push([u,v,1,0,0,0,-u*x,-v*x,x],[0,0,0,u,v,1,-u*y,-v*y,y]);});const h=solve(matrix);
    const output=document.createElement('canvas');output.width=width;output.height=height;const target=output.getContext('2d'),pixels=target.createImageData(width,height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const u=x/Math.max(1,width-1),v=y/Math.max(1,height-1),div=h[6]*u+h[7]*v+1;
      const sx=Math.max(0,Math.min(image.width-1,(h[0]*u+h[1]*v+h[2])/div)),sy=Math.max(0,Math.min(image.height-1,(h[3]*u+h[4]*v+h[5])/div));
      const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(x0+1,image.width-1),y1=Math.min(y0+1,image.height-1),dx=sx-x0,dy=sy-y0,index=(y*width+x)*4;
      for(let channel=0;channel<3;channel++){const a=input[(y0*image.width+x0)*4+channel],b=input[(y0*image.width+x1)*4+channel],c=input[(y1*image.width+x0)*4+channel],d=input[(y1*image.width+x1)*4+channel];pixels.data[index+channel]=a*(1-dx)*(1-dy)+b*dx*(1-dy)+c*(1-dx)*dy+d*dx*dy;}pixels.data[index+3]=255;
    }
    target.putImageData(pixels,0,0);window.ReactNativeWebView.postMessage(JSON.stringify({image:output.toDataURL('image/jpeg',.9)}));
  }catch(error){window.ReactNativeWebView.postMessage(JSON.stringify({error:error.message}));}};
  </script></body></html>`;
}
