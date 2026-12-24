export const MAX_COMMAND_BYTES=32768,MAX_DESIGN_COMMANDS=20;
// The validator and capability report share the same top-level field registry.
export const DESIGN_COMMAND_FIELDS=Object.freeze(Object.fromEntries(Object.entries({
 'add-cabinet':['op','item'],move:['op','id','x','z'],rotate:['op','id','rotation'],rename:['op','id','name'],remove:['op','id'],
 'move-wall':['op','wall','distance'],'replace-wall':['op','wall','segments'],'remove-wall':['op','wall'],
 'add-opening':['op','opening'],'update-opening':['op','opening'],'remove-opening':['op','id'],
 'lock-point':['op','corner'],'unlock-point':['op','corner'],'set-length':['op','wall','length'],'remove-length':['op','wall'],
 'set-angle':['op','wall','other','degrees'],'equal-length':['op','wall','other'],
 'set-relationship':['op','wall','other','relationship'],'remove-relationship':['op','wall','other']
}).map(([op,fields])=>[op,Object.freeze(fields)])));
