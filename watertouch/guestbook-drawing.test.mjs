import test from 'node:test';
import assert from 'node:assert/strict';
import {validDrawing,paintDrawing,MAX_POINTS} from './guestbook-drawing.js';
const stroke = () => ({color:'#443a4f',size:5,points:[[0,0],[640,360]]});
const drawing = () => ({version:1,strokes:[stroke()]});
test('pen, eraser and single-dot strokes survive JSON storage',() => {
  const value = drawing();value.strokes.push({color:'#ffffff',size:24,points:[[40,50]]});
  assert.equal(validDrawing(JSON.parse(JSON.stringify(value))),true);
});
test('malformed colors, coordinates, widths and unbounded payloads cannot be rendered',() => {
  for (const bad of [{color:'url(javascript:alert(1))'},{size:Infinity},{size:-3},{points:[[641,0]]},{points:[[0,361]]},{points:[[NaN,0]]},{points:[]},{points:[[0,0,3]]},{points:Array(MAX_POINTS+1).fill([1,1])}]) {
    assert.equal(validDrawing({version:1,strokes:[{...stroke(),...bad}]}),false);
  }
  assert.equal(validDrawing({version:2,strokes:[stroke()]}),false);
  assert.equal(validDrawing({version:1,strokes:Array(401).fill(stroke())}),false);
  assert.equal(validDrawing({version:1,strokes:[]}),false);
});
test('invalid stored drawings are rejected before a canvas context is touched',() => {
  assert.equal(paintDrawing({getContext(){throw Error('must not execute');}}, {version:1,strokes:[{...stroke(),color:'red;script'}]}),false);
});
