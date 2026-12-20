import test from 'node:test'
import assert from 'node:assert/strict'
import {parseMapLocation} from '../apps/web/src/location'

test('parses typed coordinate pairs and Google Maps coordinate URLs',()=>{
 assert.deepEqual(parseMapLocation('12.9717, 77.6412'),{lat:12.9717,lon:77.6412})
 assert.deepEqual(parseMapLocation('https://www.google.com/maps/search/?api=1&query=12.9717%2C77.6412'),{lat:12.9717,lon:77.6412})
 assert.deepEqual(parseMapLocation('https://www.google.com/maps/@12.9717,77.6412,15z'),{lat:12.9717,lon:77.6412})
 assert.deepEqual(parseMapLocation('https://maps.google.com/maps/place/Cafe/data=!3d12.9717!4d77.6412'),{lat:12.9717,lon:77.6412})
 assert.deepEqual(parseMapLocation('https://www.google.com/maps/place/Cafe/@12.9674,77.6372,15z/data=!3m1!4b1!4m6!3m5!1sCafe!8m2!3d12.9717!4d77.6412?query=12.9674%2C77.6372'),{lat:12.9717,lon:77.6412})
 assert.deepEqual(parseMapLocation('https://www.google.com/maps/place/Cafe/data=!1d77.6412!2d12.9717'),{lat:12.9717,lon:77.6412})
 assert.deepEqual(parseMapLocation('https://www.google.com/maps/place/Cafe/@12.9717%2C77.6412%2C15z'),{lat:12.9717,lon:77.6412})
})

test('rejects invalid coordinates and links that are not Google Maps URLs',()=>{
 assert.equal(parseMapLocation('91, 77'),undefined)
 assert.equal(parseMapLocation('12, 181'),undefined)
 assert.equal(parseMapLocation('place near 12.9717, 77.6412'),undefined)
 assert.equal(parseMapLocation('https://example.com/maps/@12.9717,77.6412,15z'),undefined)
 assert.equal(parseMapLocation('https://maps.app.goo.gl/example'),undefined)
})
