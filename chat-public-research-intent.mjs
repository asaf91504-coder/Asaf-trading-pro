import {cryptoNewsIntent} from './chat-crypto-news-intent.mjs';
import {currentUSMarketIntent} from './chat-market-intent.mjs';
import {questionAsset} from './chat-asset-intent.mjs';
import {parseChartCommand} from './chat-chart-actions.mjs';
import {requestsChartAnalysis} from './chart-analysis-request.mjs';

export const PUBLIC_WEB_NEEDED='ASAF_NEEDS_PUBLIC_WEB';
const sensitive=/(?:https?:\/\/|[\p{L}\p{N}_.+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|\b(?:sk-|AKIA)[\w-]{10}|\b(?:password|secret|bearer|api[ _-]?key|account number|my portfolio|my holdings|my brokerage)\b|סיסמ[ההת]|התיק שלי|החשבון שלי|תיק ההשקעות שלי|כמה (?:עולה|שווה|נסחר)|מחיר (?:חי|עדכני|נוכחי|עכשיו|זמן אמת)|\b(?:share price|stock price|current price|live price|price quote|trade for me|submit an order)\b|(?:\+?\d[ ().-]*){8,})/iu;
const technical=/(?:גרף|נרות|סטופ|נקודת כניסה|מחיר יעד|תמיכ(?:ה|ות)|התנגדו(?:ת|יות)|שינוי באחוזים|(?:מה|כמה) (?:ה[ -]?)?(?:RSI|ATR|VWAP|MACD) (?:של|ב)|\b(?:chart|candles?|ohlcv|price target|stop.loss|entry level|trade setup|support and resistance|percentage changes|RSI of|ATR of|VWAP of|MACD of)\b)/iu;
const finance=/(?:\b(?:financial markets?|stock markets?|stocks?|equities|securities|earnings|filings?|revenue|SEC|FOMC|Fed|CPI|inflation|GDP|bonds?|treasur(?:y|ies)|interest rates?|central bank|ETFs?|mutual funds?|crypto(?:currency)?|bitcoin|ethereum|forex|invest(?:ment|ing)|short interest|ATR|RSI|VWAP|MACD|dividends?|split-adjusted)\b|שוק ההון|שוק המניות|(?:מה (?:קרה|קורה|המצב) בשוק|מה מצב השוק)|שוק הקריפטו|מני(?:יה|ה|ות)|קריפטו|ביטקוין|אתריום|דוחות?|דו[״"׳']ח|רווח למניה|אינפלציה|הפד|ריבית|אג[״"׳']ח|קרן סל|דיבידנד|מסחר|bolsa de valores|mercados financieros|marché boursier|Aktienmarkt|mercado de ações|фондов(?:ый|ого) рын|سوق الأسهم|股市|株式市場)/iu;
const timely=/(?:\b(?:today|yesterday|latest|recent(?:ly)?|breaking|right now|this (?:week|month|quarter)|what happened|what caused|why (?:did|is|are|has|have)|just announced)\b|מה (?:קרה|קורה|חדש)|למה (?:.{0,55})(?:ירד|קרס|קורס|זינק|עלה|נפל|צנח|עולה)|היום|אתמול|העדכני|האחרו|השבוע|החודש|פרסם עכשיו|חדשות|dernièr|heute|noticias|últim[oa]|сегодня|اليوم|今日|今天)/iu;
export function publicMarketResearchEligible(value){
 if(typeof value!=='string'||!value.trim()||value.length>500||sensitive.test(value)||technical.test(value))return false;
 const command=parseChartCommand(value);
 if(command?.actions?.length||requestsChartAnalysis(value,{command}))return false;
 return finance.test(value)||!!questionAsset(value)||currentUSMarketIntent(value)||cryptoNewsIntent(value);
}
export function publicMarketFreshIntent(value){
 return publicMarketResearchEligible(value)&&(cryptoNewsIntent(value)||currentUSMarketIntent(value)||timely.test(value));
}
export const PUBLIC_WEB_DECISION_POLICY='\nIf a public financial or crypto question genuinely cannot be answered reliably with the supplied evidence and stable general knowledge, return exactly '+PUBLIC_WEB_NEEDED+' with no quotes, tools or explanation. This is not for chart actions, unavailable licensed prices, personal information or off-topic requests. If the evidence suffices, answer normally. Never claim to have searched.';
