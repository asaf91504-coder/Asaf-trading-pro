// Keep cents for ordinary quotes and preserve precision for low-priced assets.
export function priceDigits(value){
 const x=Math.abs(value);
 return x>0&&x<1?Math.min(20,Math.max(8,3-Math.floor(Math.log10(x)))):2;
}
export const researchPrice=value=>Number(value).toLocaleString('en-US',{maximumFractionDigits:priceDigits(value)});
