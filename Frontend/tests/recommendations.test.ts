import test from 'node:test'
import assert from 'node:assert/strict'
import {venues,type VenueRecord} from '../packages/contracts/catalog'
import {matchingMenuItems,type RecommendationIntent} from '../services/api/recommendations'

test('dish matching supports hot food plus any/all calorie and protein preferences',()=>{
 const venue:VenueRecord={...venues[0],menuItems:[
  {id:'light-hot',name:'Light soup',description:'Warm vegetable soup',price:100,diet:[],allergens:'',isHot:true,calories:380,proteinGrams:12},
  {id:'protein-hot',name:'Lentil bowl',description:'Hot lentil bowl',price:150,diet:[],allergens:'',isHot:true,calories:650,proteinGrams:28},
  {id:'light-cold',name:'Cold salad',description:'Salad',price:100,diet:[],allergens:'',isHot:false,calories:300,proteinGrams:24},
  {id:'unknown-hot',name:'Hot special',description:'Served hot',price:100,diet:[],allergens:'',isHot:true},
 ]}
 const intent:RecommendationIntent={diet:[],maxKm:5,healthy:false,newOnly:false,minDiscount:0,food:'',hotFood:true,maxCalories:500,minProteinGrams:20,nutritionMatch:'any'}
 assert.deepEqual(matchingMenuItems(venue,intent).map(item=>item.id),['light-hot','protein-hot'])
 assert.deepEqual(matchingMenuItems(venue,{...intent,nutritionMatch:'all'}),[])
 assert.deepEqual(matchingMenuItems(venue,{...intent,maxCalories:null,minProteinGrams:null}).map(item=>item.id),['light-hot','protein-hot','unknown-hot'])
})
