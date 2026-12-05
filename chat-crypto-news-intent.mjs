// Current-event questions are text research, not requests for candle analysis.
export function cryptoNewsIntent(value){
 if(typeof value!=='string'||value.length>500)return false;
 const q=value.normalize('NFKC').trim();
 const asset=/(?:ביטקוין|ביטקון|אתריום|אית׳ריום|שוק הקריפטו|\b(?:bitcoin|ethereum|BTC(?:[-:/]?USD)?|ETH(?:[-:/]?USD)?|crypto(?:currency)? market)\b)/iu;
 const event=/(?:מה (?:קרה|קורה|חדש)|למה|מדוע|מה גרם|חדשות|\b(?:why|what happened|what is happening|what caused|latest news|news|catalysts?)\b)/iu;
 const move=/(?:מה (?:קרה|קורה|חדש)|חדשות|ירד|יריד|עלה|עליי|עולה|יורד|קרס|קור[סש]|קריס|נפל|נופל|נפיל|זינק|מזנק|זינוק|צנח|צונח|צניח|קפץ|קופץ|\b(?:news|happened|happening|drop\w*|fall\w*|fell|crash\w*|sell[- ]?off|rall\w*|rose|ris\w*|surge\w*|pump\w*|dump\w*|catalysts?)\b)/iu;
 const chartOrQuote=/(?:גרף|נרות|נר יומי|תמיכ(?:ה|ות)|התנגדו(?:ת|יות)|סטופ|נקודת כניסה|מחיר יעד|מחיר (?:חי|נוכחי|עדכני|עכשיו|זמן אמת)|כמה (?:עולה|שווה|נסחר|ירד|עלה)|[\d]\s*%|\b(?:chart|candles?|ohlcv|RSI|MACD|ATR|VWAP|support|resistance|trendlines?|price target|stop.loss|current price|live price|price quote|how much)\b)/iu;
 return asset.test(q)&&event.test(q)&&move.test(q)&&!chartOrQuote.test(q);
}
