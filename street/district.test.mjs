import test from 'node:test'
import assert from 'node:assert/strict'
import {height, inside, search, atStreet, roofY} from './app/villeray/geo.ts'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const path = 'public/district/district.bin'
const point = [4,3], square = [[0,0],[5,0],[5,5],[0,5]]
test('bilinear heights in metres, safe on boundary',()=>{
 const a = Array(513*449).fill(0); a[0]=400
 assert.equal(height(a,-2044,-1788),1)
 assert.equal(height(a,2048,1792),0)
})
test('footprint collision including courtyards',()=>{
 assert.equal(inside(point,[square]),true)
 assert.equal(inside(point,[square,[[3,2],[5,2],[5,4],[3,4]]]),false)
})
test('street side follows winding',()=>{
 const [x,z]=atStreet([0,0],[10,0],5)
 assert.deepEqual([x,z],[5,-5])
})
test('pitch evaluated at ridge and both sides',()=>{
 const b={h:8,pitch:{ridge:10,eave:6,axis:[1,0],center:[1,2],slope:.5}}
 assert.equal(roofY(b,[1,2]),10)
 assert.equal(roofY(b,[-3,2]),8)
 assert.equal(roofY(b,[11,2]),6)
})
test('local address finder matches accents and civic ranges',()=>{
 const rows=[{name:'7473–7477 rue Drolet'},{name:'2200 rue Bélanger'}]
 assert.equal(search(rows,'7475 drolet')[0],rows[0])
 assert.equal(search(rows,'belanger')[0],rows[1])
})
test('district bundle includes the street pilot when generated',{skip:!process.getBuiltinModule('fs').existsSync(path)},()=>{
 const data=JSON.parse(gunzipSync(readFileSync(path)))
 const b=data.buildings.find(r=>r.addresses.some(a=>a.startsWith('7473–7477 rue Drolet')))
 assert.equal(b.id,50)
 assert.ok(data.buildings.every(r=>Number.isFinite(height(data.heights,...r.center))))
})
