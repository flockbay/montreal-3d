export type Point=[number,number]
export type Face={a:Point,b:Point,address:string,year:number,floors:number,use:string,setback:number}
export type Roof={
 id:number,center:Point,rings:Point[][],front:number[],faces:Face[],
 h:number,stories:number,year:number,color:string,use:string,confidence:'low'|'medium'|'high',
 addresses:string[],sites:Point[],
 pitch?:{axis:Point,center:Point,ridge:number,eave:number,slope:number}
}
export type District={buildings:Roof[],trees:[number,number,number,number][],benches:Point[],parks:[string,number,number,number][],heights:number[],stats:Record<string,number>,boundary:Point[][]}
export type Place={name:string,x:number,z:number,roof?:Roof,face?:Face,scale?:number}
export function height(a:number[],x:number,z:number){
 const u=Math.min(511.999999,Math.max(0,(x+2048)/8)),v=Math.min(447.999999,Math.max(0,(z+1792)/8))
 const i=Math.floor(u)+513*Math.floor(v), s=u%1,t=v%1
 return ((a[i]*(1-s)+a[i+1]*s)*(1-t)+(a[i+513]*(1-s)+a[i+514]*s)*t)/100
}
export function inside([x,z]:Point,rings:Point[][]){
 let hit=false
 for(const ring of rings){
 let [a,b]=ring[ring.length-1]
 for(const [c,d] of ring){
 if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit
 a=c;b=d
 }}
 return hit
}
export function atStreet([x,z]:Point,[u,v]:Point,d:number):Point{
 const r=d/Math.hypot(u-x,v-z)
 return [(x+u)/2+(v-z)*r,(z+v)/2-(u-x)*r]
}
export function roofY(b:Roof,[x,z]:Point){
 const p=b.pitch
 return p?Math.max(p.eave,p.ridge-p.slope*Math.abs((x-p.center[0])*p.axis[0]+(z-p.center[1])*p.axis[1])):b.h
}
function normalize(text:string){return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[-’']/g,' ')}
export function search<T extends {name:string}>(rows:T[],text:string){
 const keys=normalize(text.trim()).split(/\s+/)
 const results:T[]=[]
 for(const row of rows){
 const s=normalize(row.name)
 const range=s.match(/^(\d+)–(\d+)/)
 if(keys.every(k=>s.includes(k)||(range&&+k>=+range[1]&&+k<=+range[2]&&(+k-+range[1])%2===0)))results.push(row)
 if(results.length===8)break
 }
 return results
}
export function facades(b:Roof):Face[]{
 if(b.faces?.length)return b.faces
 const ring=b.rings[0]
 return b.front.flatMap((setback,i)=>setback<0?[]:[{a:ring[i],b:ring[(i+1)%ring.length],address:'',year:b.year,floors:b.stories,use:b.use,setback}])
}
export function places(data:District):Place[]{
 const rows:Place[]=data.parks.map(([name,x,z,area])=>({name:'Parc '+name,x,z,scale:Math.sqrt(area)*1.35}))
 for(const roof of data.buildings){
 const faces=facades(roof)
 roof.addresses.forEach((name,i)=>{
 const [x,z]=roof.sites?.[i]??roof.center
 const face=faces.find(f=>f.address===name)??faces.slice().sort((f,g)=>distance(f,x,z)-distance(g,x,z))[0]
 rows.push({name,x,z,roof,face})
 })
 }
 return rows
}
export function distance(f:Face,x:number,z:number){
 return Math.hypot((f.a[0]+f.b[0])/2-x,(f.a[1]+f.b[1])/2-z)
}
