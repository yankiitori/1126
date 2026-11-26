// A real lit 3D mesh, built from the supplied cap's colored panels and propeller.
export function createCap(T){
 const hat=new T.Group(),rotor=new T.Group();
 const fabric=color=>new T.MeshStandardMaterial({color,roughness:.88,metalness:0,side:T.DoubleSide});
 const colors=['#f2cc26','#e84039','#39a855','#edc729','#e84039','#269d4c'];
 for(let i=0;i<6;i++){
  const panel=new T.Mesh(new T.SphereGeometry(1,24,20,i*Math.PI/3,Math.PI/3,0,Math.PI/2),fabric(colors[i]));panel.scale.set(1,.82,.87);hat.add(panel);
  const points=[];for(let j=0;j<=30;j++){const t=j/30*Math.PI/2,phi=i*Math.PI/3;points.push(new T.Vector3(-Math.cos(phi)*Math.sin(t)*1.006,Math.cos(t)*.827,Math.sin(phi)*Math.sin(t)*.876));}
  const seam=new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineDashedMaterial({color:'#fff4d3',dashSize:.025,gapSize:.018,transparent:true,opacity:.45}));seam.computeLineDistances();hat.add(seam);
 }
 const band=new T.Mesh(new T.TorusGeometry(.98,.035,8,80),fabric('#2454ae'));band.rotation.x=Math.PI/2;band.scale.y=.89;hat.add(band);
 const brimShape=new T.Shape();brimShape.moveTo(-.92,.28);brimShape.bezierCurveTo(-1.35,1.75,1.35,1.75,.92,.28);brimShape.quadraticCurveTo(0,.76,-.92,.28);
 const brim=new T.Mesh(new T.ExtrudeGeometry(brimShape,{depth:.035,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.025,bevelThickness:.015,curveSegments:40}),fabric('#2455c3'));brim.rotation.x=Math.PI/2+.16;brim.position.y=.12;hat.add(brim);
 for(const inset of [.1,.2,.3]){const path=new T.CubicBezierCurve3(new T.Vector3(-.91+inset,.05,.43),new T.Vector3(-1.15+inset,.11-.16*(1.57-inset),1.57-inset),new T.Vector3(1.15-inset,.11-.16*(1.57-inset),1.57-inset),new T.Vector3(.91-inset,.05,.43));hat.add(new T.Line(new T.BufferGeometry().setFromPoints(path.getPoints(60)),new T.LineBasicMaterial({color:'#83a3df',transparent:true,opacity:.24})));}
 const stem=new T.Mesh(new T.CylinderGeometry(.025,.032,.47,12),new T.MeshStandardMaterial({color:'#e5e0cf',roughness:.4}));stem.position.y=1.02;hat.add(stem);
 for(const [y,color]of [[.87,'#f6c7e9'],[.98,'#3f44bf'],[1.09,'#ff9228'],[1.20,'#f0de27'],[1.34,'#dd3c33']]){const bead=new T.Mesh(new T.SphereGeometry(y===1.34?.095:.066,18,12),new T.MeshStandardMaterial({color,roughness:.3}));bead.position.y=y;hat.add(bead);}
 rotor.name='cap-rotor';rotor.position.y=1.25;rotor.rotation.x=.14;
 const bladeShape=new T.Shape();bladeShape.moveTo(0,-.04);bladeShape.bezierCurveTo(.30,-.09,1.25,-.28,1.42,-.12);bladeShape.bezierCurveTo(1.60,.15,.55,.19,0,.04);bladeShape.closePath();
 for(const angle of [0,Math.PI]){const blade=new T.Mesh(new T.ExtrudeGeometry(bladeShape,{depth:.025,bevelEnabled:true,bevelSize:.018,bevelThickness:.012,bevelSegments:2,curveSegments:32}),new T.MeshStandardMaterial({color:'#2685c9',roughness:.35,metalness:.15,side:T.DoubleSide}));blade.rotation.x=-Math.PI/2;const pivot=new T.Group();pivot.rotation.y=angle;pivot.add(blade);rotor.add(pivot);}
 hat.add(rotor);return{hat,rotor};
}
