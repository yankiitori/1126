import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PersonRenderer} from './render.js';
import {FRAME} from './art.js';
function renderer(){const person=Object.create(PersonRenderer.prototype);person.gl=new Proxy({},{get:()=>()=>{}});person.textures=[];return person;}
test('whole landscape, portrait and wide camera frames retain their aspect and headroom',()=>{for(const [w,h] of [[1280,720],[640,480],[720,1280],[1920,540]]){const p=renderer();p.configureView(w,h);const t=p.transform;assert.ok(Math.abs(t.w/t.h-w/h)<1e-9);assert.ok(t.y>=FRAME.h*.04-1e-9);assert.ok(Math.abs(t.y+t.h-FRAME.h)<1e-9);assert.ok(t.x>=0&&t.x+t.w<=FRAME.w);assert.ok(t.h<=FRAME.h*.96+1e-9);assert.ok(t.w<=FRAME.w*.94+1e-9);}});
test('changing segmentation bounds or raising hands never moves or resizes the camera subject',()=>{const p=renderer();p.configureView(1280,720);p.update({width:2,height:2,bytes:new Uint8Array(4),bounds:[.3,.1,.7,1]},0);const fixed={...p.transform},eye=p.project({x:.47,y:.3});for(const bounds of [[.3,.1,.7,.95],[.01,0,.99,1],[.4,.25,.6,.7],null,[.2,.01,.85,1]]){p.update({width:2,height:2,bytes:new Uint8Array(4),bounds},100);assert.deepEqual(p.transform,fixed);assert.deepEqual(p.project({x:.47,y:.3}),eye);}});
test('face and hand projections use the same fixed camera mapping',()=>{const p=renderer();p.configureView(1280,720);const t=p.transform;assert.deepEqual(p.project({x:0,y:0}),{x:t.x+t.w,y:t.y});assert.deepEqual(p.project({x:1,y:1}),{x:t.x,y:t.y+t.h});});

test('the person is enlarged and its lower segmentation edge meets the frame bottom once',()=>{const p=renderer();p.configureView(1280,720);assert.ok(p.transform.h>FRAME.h*.90);p.update({width:2,height:2,bytes:new Uint8Array(4),bounds:[.3,.1,.7,.9]},100);assert.ok(Math.abs(p.project({x:.5,y:.9}).y-(FRAME.h+4))<1e-9);const t={...p.transform};p.update({width:2,height:2,bytes:new Uint8Array(4),bounds:[.1,0,.9,1]},200);assert.deepEqual(p.transform,t);});
