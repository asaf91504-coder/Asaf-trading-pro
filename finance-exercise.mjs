// Offline word problems with supplied figures. Never use a chart as an input
// just because it happens to be open in the same conversation.
export function financeExercise(q){
 if(typeof q!=='string'||q.length>1600||!/\d/.test(q)||/סנן|תסרוק|חפש לי|מצא לי|הצג גרף|נתח את|חדשות|פורסם|בזמן אמת|https?:/iu.test(q))return false;
 if(/הנח שהממוצע קבוע|בהנחה שהממוצע קבוע/u.test(q)&&/חשב לפי/u.test(q)&&/\d+%/.test(q))return true;
 if(/סטופ מקורי/.test(q)&&/נמכרו/.test(q)&&/עלויות כוללות/.test(q))return true;
 if(/הפקדה|משיכה/.test(q)&&/משוקללת (?:הזמן|הכסף)|תזרימי המשקיע/.test(q)&&(q.match(/\d+/g)||[]).length>=2)return true;
 const numbers=q.match(/\d+(?:[.,]\d+)?/g)||[];
 return numbers.length>=2&&/(?:דרישת תחזוקה|מחיר הגבול לביטחונות|שיעור היוון|צמיחה נצחית|שוויון קול|אופציות אירופיות|באותו מרווח|פרמיה.{0,70}פקיעה|גידור.{0,120}(?:מדד|בטא)|maintenance margin|put.call parity|perpetual growth)/iu.test(q);
}
