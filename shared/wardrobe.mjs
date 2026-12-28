export const wardrobeNames=['Double wardrobe','Wardrobe with drawers','Open dressing unit'];
export function wardrobe(recipe,index){
  const bay=(kind,count,weight=1,opening=0)=>({kind,count,weight,opening});
  const layouts=[
    [bay('single',1,1,1600),bay('single',4)],
    [bay('double',1,2,1600),bay('drawers',6)],
    [bay('open',5),bay('open',1,2,1550),bay('open',5)]
  ];
  if(!Number.isInteger(index)||!layouts[index])throw Error('Choose a wardrobe layout');
  return {...recipe,name:wardrobeNames[index],width:[1100,1200,1200][index],height:2100,depth:600,
    bays:layouts[index]};
}
