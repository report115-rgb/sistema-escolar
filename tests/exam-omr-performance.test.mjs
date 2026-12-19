import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
test('localiza quadrados e preserva a leitura na resolução de câmera',()=>{
 const context={window:{}};vm.runInNewContext(readFileSync(new URL('../assets/se7-exam-omr.js',import.meta.url),'utf8'),context);const omr=context.window.SE7OMR;
 const width=1131,height=1600,data=new Uint8ClampedArray(width*height*4);data.fill(255);
 const rect=(x,y,w,h)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){const k=(j*width+i)*4;data[k]=data[k+1]=data[k+2]=0;}};
 const corners=[[45,45],[1086,45],[1086,1555],[45,1555]];
 for(const [x,y] of corners)rect(x-17,y-17,35,35);
 rect(0,0,1131,15);rect(0,500,120,800);
 const H=omr.homography(omr.layout.markers,corners);
 const answers=[0,4,undefined,2];
 for(let i=0;i<answers.length;i++){if(answers[i]===undefined)continue;const [x,y]=H(omr.layout.bubbles(4)[i][answers[i]]);rect(Math.round(x)-9,Math.round(y)-9,19,19);}
 const im={width,height,data},qr={location:{topLeftCorner:{x:800,y:100},topRightCorner:{x:900,y:100},bottomLeftCorner:{x:800,y:200}}};
 const detected=omr.markers(im,qr).corners;assert.equal(JSON.stringify(detected),JSON.stringify(corners));
 const read=omr.read(im,4,detected);
 assert.equal(JSON.stringify(read.answers.map(a=>[a.type,a.choice])),JSON.stringify([['single',0],['single',4],['blank',null],['single',2]]));
});
