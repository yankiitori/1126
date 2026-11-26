import {test} from 'node:test';
import assert from 'node:assert/strict';
import {influence,spring,deform,boundedPull} from './rubber-physics.js';
test('pinched material point follows the full displacement while neighboring skin falls off smoothly',()=>{
 const p={ax:.5,ay:.4,radius:.8,x:1.2,y:-.7};
 const q=deform(.5,.4,[p]);assert.ok(Math.abs(q[0]-1.7)<1e-10);assert.ok(Math.abs(q[1]+.3)<1e-10);
 assert.equal(influence(1.4,.4,.5,.4,.8),0);
 assert.ok(influence(.6,.4,.5,.4,.8)>influence(.9,.4,.5,.4,.8));
 const e=1e-4;assert.ok(influence(1.3-e,.4,.5,.4,.8)/e<1e-5);
});
test('release overshoots elastically and settles consistently at different frame rates',()=>{
 for(const fps of [30,60,144]){
  const p={x:1,y:-.6,vx:0,vy:0};let overshot=false;
  for(let i=0;i<fps*3;i++){spring(p,1/fps);if(p.x<0)overshot=true;}
  assert.ok(overshot);assert.ok(Math.hypot(p.x,p.y,p.vx,p.vy)<1e-6);
 }
});
test('two pinches contribute independently to the same continuous material field',()=>{
 const a={ax:.2,ay:.5,radius:.6,x:-.4,y:0},b={ax:.8,ay:.5,radius:.6,x:.4,y:0};
 const q=deform(.5,.5,[a,b]);assert.ok(Math.abs(q[0]-.5)<1e-10);assert.equal(q[1],.5);
});

test('extreme two-hand pulls leave the outline fixed and sample inside it without folding',()=>{
 const outline=[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}];
 const pulls=[boundedPull({ax:.47,ay:.5,x:5,y:0},outline),boundedPull({ax:.53,ay:.5,x:5,y:0},outline)];
 assert.deepEqual(deform(.1,.5,pulls),[.1,.5]);
 assert.deepEqual(deform(.9,.5,pulls),[.9,.5]);
 let previous=.1;
 for(let i=1;i<=200;i++){
  const [x,y]=deform(.1+.8*i/200,.5,pulls);
  assert.ok(x>previous&&x<=.9);
  assert.equal(y,.5);
  previous=x;
 }
});
