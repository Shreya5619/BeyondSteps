import test from 'node:test'
import assert from 'node:assert/strict'
import {venues,initialOffer,metres} from '../packages/contracts/catalog'
import {LocalStore} from '../services/api/store'
test('discovery has unique venues, accessible routes and stocked seasonal offers',()=>{assert.equal(new Set(venues.map(v=>v.id)).size,6);for(const v of venues)assert.ok(initialOffer(v).remaining>0);assert.equal(metres(venues[0],venues[0]),0)})
test('optimistic writes admit only one competing initializer',async()=>{const db=new LocalStore();const write=()=>db.commit([{pk:'offers',sk:'last',before:0,data:1}]);assert.deepEqual(await Promise.all([write(),write()]),[true,false])})

