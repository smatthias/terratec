export function validWorkshopDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='0001-01-01'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function validateWorkshopCalendar(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['workingDays','closedDates'].includes(k))||!Array.isArray(value.workingDays)||!value.workingDays.length||value.workingDays.length>7||value.workingDays.some(d=>!Number.isInteger(d)||d<1||d>7)||new Set(value.workingDays).size!==value.workingDays.length)throw Error('Choose unique working weekdays from 1 (Monday) to 7 (Sunday)');
 if(!Array.isArray(value.closedDates)||value.closedDates.length>32||value.closedDates.some(d=>!validWorkshopDate(d))||new Set(value.closedDates).size!==value.closedDates.length)throw Error('Choose up to 32 unique closed dates in YYYY-MM-DD format');
 return {workingDays:[...value.workingDays].sort((a,b)=>a-b),closedDates:[...value.closedDates].sort()};
}
export const workshopDateOpen=(date,calendar)=>validWorkshopDate(date)&&calendar.workingDays.includes(new Date(date).getUTCDay()||7)&&!calendar.closedDates.includes(date);
