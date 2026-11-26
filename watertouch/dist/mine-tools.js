export function buildTools(THREE) {
 const colors = {d:0x164542,t:0x2db39c,l:0xa1ffe3,w:0x714027,o:0xc4854e,f:0xffa42d,s:0xfff0a2,c:0x52382c};
 const cube = new THREE.BoxGeometry(1,1,1);
 const materials = Object.fromEntries(Object.entries(colors).map(([key,color]) => [key,new THREE.MeshStandardMaterial({color,roughness:.75,emissive:key==='f'||key==='s'?color:0,emissiveIntensity:.6})]));
 function blocks(rows, gripX, gripY, depth) {
  const group = new THREE.Group();
  rows.forEach((row,y) => [...row].forEach((key,x) => {
   if (!materials[key]) return;
   const block = new THREE.Mesh(cube,materials[key]);
   block.position.set(x-gripX,gripY-y,0);
   block.scale.z=depth;
   group.add(block);
  }));
  return group;
 }
 const sword=blocks(['..d..','..t..','.dlt.','.dlt.','.dlt.','.dlt.','.dlt.','.dlt.','dtltd','ddtdd','..o..','..w..','..o..','.dtd.'],2,11,1.5);
 const pick=blocks(['.ddttdd.','dtllttdd','...ow.tt','...ow..d','...ow..d','...ow...','...ow...','...ow...','...ow...','...ow...','...ow...','...ow...'],3.5,10,1.7);
 const torch=blocks(['.s.','sfs','fff','coc','.o.','.w.','.o.','.w.','.w.','.o.','.w.'],1,8,2.4);
 const hand = new THREE.Group();
 for (const [x,y,z,sx,sy,sz,color] of [[.9,-3.4,0,3.5,5.4,3.2,0x435d63],[.25,-.6,.5,3,2.6,3.4,0xb47e5e]]) {
  const mesh=new THREE.Mesh(cube,new THREE.MeshStandardMaterial({color}));
  mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);hand.add(mesh);
 }
 return {items:[sword,pick,torch],hand};
}
