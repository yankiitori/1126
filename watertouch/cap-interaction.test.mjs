import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SlimeHands} from './cap-interaction.js';
const hand=(size=.2,open=true,grip=false,x=200,y=250)=>({id:'right',owner:'person',size,depthSize:size,open,grip,x,y,width:65});
test('slime is acquired by an open palm before a fist can stretch it',()=>{
 const play=new SlimeHands();assert.equal(play.update([hand(.2,false,true)],100).tethers.length,0);
 play.update([hand()],160);const out=play.update([hand(.2,false,true,340,200)],220);
 assert.equal(out.sources.length,0);assert.equal(out.tethers.length,1);assert.ok(Math.hypot(out.tethers[0].a.x-out.tethers[0].b.x,out.tethers[0].a.y-out.tethers[0].b.y)>100);
 assert.equal(play.update([hand(.2,false,false)],280).tethers.length,0);
});
test('a backward preparation followed by fast approach throws once',()=>{
 const play=new SlimeHands();let time=100,events=0;for(let i=0;i<9;i++)events+=play.update([hand()],time+=60).throws.length;
 for(const size of [.18,.155,.145,.15,.17,.205])events+=play.update([hand(size)],time+=60).throws.length;
 assert.equal(events,1);for(const size of [.14,.13,.19,.22])events+=play.update([hand(size)],time+=60).throws.length;assert.equal(events,1);
});
test('ordinary tracking jitter and an approach without preparation do not throw',()=>{
 const play=new SlimeHands();for(let i=0;i<80;i++)assert.equal(play.update([hand(.2+Math.sin(i)*.008)],i*60+100).throws.length,0);
 const approach=new SlimeHands();for(let i=0;i<10;i++)assert.equal(approach.update([hand(.10+i*.015)],i*60+100).throws.length,0);
});
test('a lost hand releases its acquired slime state',()=>{
 const play=new SlimeHands();play.update([hand()],100);play.update([],500);assert.equal(play.update([hand(.2,false,true)],600).tethers.length,0);
});
test('two-hand bridges stay within the same participant',()=>{
 const play=new SlimeHands(),a=hand(),b={...hand(),id:'left',owner:'other',x:350};play.update([a,b],100);
 assert.equal(play.update([{...a,open:false,grip:true},{...b,open:false,grip:true}],160).tethers.length,2);
 b.owner=a.owner;assert.equal(play.update([{...a,open:false,grip:true},{...b,open:false,grip:true}],220).tethers.length,3);
});
