okay now make the lander page.(kepp it very simple for now. have 2 options as sign in as customer, sign in as restaurant. (no auth page required). 

#CUSTOMER DASHBOARD
1. in the customer dashboard, they should be able to see map with restuarants nearby and also listing of the restuarants. have some prefilled values in dynamodb for now. they should be able to sotrt by distance,rating,etc. also option select vegan, vegetarian, glutern-free,etc.
2. when they click on a restaurnat, restaurant details should be available like distance timings,number of coupons lefts for todayetc. then the 3 coupons as implmeented now.(say that loops and deviations to make up for higher kilometer. also show the recommendation or if some offer not applicable due to route constraint(eg distance to retraunt is 2 km then 1km coupon should be grey))
2. when they select the coupon , it should say valid till 2 hrs or something. and then when they click start journey now, route will be displayed base don km coupon selected. also give an option to preorder food so that restaurant can keep preparing meal while they take time to walk there so they can get instant food when they reach there. also ask permission to share location to restuarant. 
3. then implement the map feautre as i told before using aws service(currently there in project). it should take a persons gps and keep tracking and updating distance covered on the route. use overleaf for map.
4. also in the dashboard display a leaderboard of kms
5. another tab for viewing existing coupons and past coupons and stuff.

#Restaurant Dashboard

1. it should have a dashboard page displaying analytics
2. another tab to set promotional coupon values(the one displayed to user)
3. pre-orders can be seen and tracked

implment this. keep the UI theme currently used. dont waste tokens on the UI. functionality is more important.