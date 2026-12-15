"""Import provider reference identities only; no quotes, keys or live coverage claims.
Usage: python scripts/import-chat-stock-catalogue.py us.json israel.json israel-etfs.json YYYY-MM-DD
The US target includes exchange-listed equities first, then OTC equities.
The Israel list contains all eligible named equity references, never filler bonds.
"""
import collections,datetime,json,re,sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
EQUITIES={'Common Stock','American Depositary Receipt','Depositary Receipt','REIT','Limited Partnership'}
EXCHANGES={'NASDAQ':0,'NYSE':0,'IEX':1,'CBOE':1,'OTC':2,'TASE':0}
NON_EQUITY=re.compile(r'\b(?:warrants?|preferred|units?|rights?|bonds?|notes?|debentures?|ETF|ETN|TEST)\b',re.I)
HEBREW={
 'LUMI':['לאומי','בנק לאומי'],'POLI':['הפועלים','בנק הפועלים'],'DSCT':['דיסקונט','בנק דיסקונט'],
 'MZTF':['מזרחי טפחות','מזרחי טפחות בנק'],'FIBI':['הבינלאומי','הבנק הבינלאומי'],
 'TEVA':['טבע'],'NICE':['נייס'],'ESLT':['אלביט מערכות'],'ICL':['איי סי אל','כיל'],
 'AZRG':['עזריאלי','עזריאלי קבוצה'],'DLEKG':['דלק קבוצה','קבוצת דלק'],'DLEA':['דלק רכב'],
 'MLSR':['מליסרון'],'STRS':['שטראוס'],'BEZQ':['בזק'],'RMLI':['רמי לוי'],'SHPG':['שופרסל'],
 'BIG':['ביג','ביג מרכזי קניות'],'OPCE':['או פי סי אנרגיה'],'ENLT':['אנלייט','אנלייט אנרגיה'],
 'ENRG':['אנרגיקס'],'ORL':['בזן','בתי זיקוק'],'NWMD':['ניומד','ניומד אנרגי'],
 'PHOE':['הפניקס'],'HARL':['הראל','הראל השקעות'],'CLIS':['כלל ביטוח'],'MGDL':['מגדל ביטוח'],
 'ARPT':['איירפורט סיטי'],'ALHE':['אלוני חץ'],'SPEN':['שפיר הנדסה'],'SAE':['שופרסל'],'DIMRI':['דמרי'],
 'ELAL':['אל על'],'FTAL':['פתאל','פתאל החזקות'],'ISRO':['ישרוטל'],'ISRA':['ישראמקו'],'YHNF':['יוחננוף'],
 'PTNR':['פרטנר'],'PRTC':['פריורטק'],'CEL':['סלקום'],'TSEM':['טאואר'],'NVMI':['נובה'],'CAMT':['קמטק'],
}

def records(path,country):
 obj=json.loads(Path(path).read_text())
 if obj.get('status')!='ok' or not isinstance(obj.get('data'),list):raise ValueError('Invalid provider reference response')
 accepted={};excluded=collections.Counter()
 for row in obj['data']:
  symbol=str(row.get('symbol','')).strip().upper();name=row.get('name','');name=name.strip() if isinstance(name,str) else ''
  reason=None
  if row.get('country')!=country or row.get('exchange') not in EXCHANGES:reason='market'
  elif row.get('currency') not in ({'USD'} if country=='United States' else {'ILS','ILA'}):reason='currency'
  elif row.get('type') not in EQUITIES:reason='instrument-type'
  elif not re.fullmatch(r'[A-Z][A-Z0-9]{0,19}(?:[.-][A-Z])?',symbol):reason='non-equity-symbol'
  elif not name or name.upper()==symbol or NON_EQUITY.search(name):reason='unnamed-or-non-equity'
  elif row.get('cfi_code') and not row['cfi_code'].startswith(('ES','ED','EU','EP')):reason='non-equity-cfi'
  if reason:excluded[reason]+=1;continue
  exchange=row['exchange'];key=symbol
  if key in accepted and EXCHANGES[exchange]>=EXCHANGES[accepted[key]['exchange']]:continue
  accepted[key]={'symbol':('TASE:'+symbol if country=='Israel' else symbol),'name':name,'type':'stock','market':'IL' if country=='Israel' else 'US','exchange':exchange,'currency':row['currency'],'instrumentType':row['type'],**({'aliases':HEBREW[symbol]} if country=='Israel' and symbol in HEBREW else {})}
 return sorted(accepted.values(),key=lambda r:(EXCHANGES[r['exchange']],r['symbol'])),dict(excluded)

if __name__=='__main__':
 asof=datetime.date.fromisoformat(sys.argv[4]).isoformat()
 us,usExcluded=records(sys.argv[1],'United States');il,ilExcluded=records(sys.argv[2],'Israel')
 if len(us)<7500 or not 400<=len(il)<=800:raise ValueError('Unexpected source coverage; inspect instead of padding')
 us=us[:7500]
 raw=json.loads(Path(sys.argv[2]).read_text())['data']
 bonds=[]
 for row in raw:
  if row.get('country')=='Israel' and row.get('exchange')=='TASE' and row.get('currency') in {'ILA','ILS'} and re.fullmatch(r'[A-Z][A-Z0-9]{0,12}\.B\d{1,3}',row.get('symbol','')) and row.get('name','').strip() and re.search(r'\b(?:bonds?|notes?|debentures?)\b',row['name'],re.I):
   bonds.append({'symbol':'TASE:'+row['symbol'],'name':row['name'],'type':'bond','market':'IL','exchange':'TASE','currency':row['currency'],'instrumentType':'Bond'})
 etfSource=json.loads(Path(sys.argv[3]).read_text())
 if etfSource.get('status')!='ok':raise ValueError('Invalid ETF source')
 funds=[]
 for row in etfSource['data']:
  name=row.get('name','').strip();symbol=row.get('symbol','')
  if row.get('country')=='Israel' and row.get('exchange')=='TASE' and row.get('currency') in {'ILA','ILS'} and name and name!=symbol and not re.fullmatch(r'[A-Z0-9.-]+\.TA',name) and re.fullmatch(r'[A-Z][A-Z0-9]{0,12}(?:\.F\d{1,3})?',symbol):
   funds.append({'symbol':'TASE:'+symbol,'name':name,'type':'stock','market':'IL','exchange':'TASE','currency':row['currency'],'instrumentType':'ETF'})
 il+=sorted(bonds,key=lambda r:r['symbol'])
 needed=1000-len(il)
 if needed<0 or len(funds)<needed:raise ValueError('Insufficient verified named Israeli securities; never pad the catalogue')
 il+=sorted(funds,key=lambda r:r['symbol'])[:needed]
 if len({r['symbol'] for r in il})!=1000:raise ValueError('Duplicate Israeli reference identities')
 metadata={'retrievedAt':asof,'sources':{'US':'https://api.twelvedata.com/stocks?country=United%20States&include_delisted=false','IL':'https://api.twelvedata.com/stocks?exchange=TASE','IL_ETF':'https://api.twelvedata.com/etf?exchange=TASE'},'counts':{'US':len(us),'IL':len(il)},'usExchanges':dict(collections.Counter(r['exchange'] for r in us)),'israelTypes':dict(collections.Counter(r['instrumentType'] for r in il)),'excluded':{'US':usExcluded,'IL':ilExcluded},'basis':'Named provider security references only. Includes US OTC equities. Israeli references include equities, ETFs and bonds. Bond references require a TASE .B series symbol and explicit debt terms in the name; provider stock-type labels alone are not trusted. Not a certification of active listing, current price, chart coverage or a completed scan. Israeli chart data is not enabled by this catalogue.'}
 target=ROOT/'chat-stock-catalogue.mjs'
 pack=lambda rows:[[r['symbol'],r['name'],r['exchange'],r['currency'],r['instrumentType'],r.get('aliases',[])] for r in rows]
 target.write_text('// Generated by scripts/import-chat-stock-catalogue.py. Identities only; no market values.\nexport const chatStockCatalogueMetadata='+json.dumps(metadata,ensure_ascii=False,separators=(',',':'))+';\nconst unpack=(market,rows)=>rows.map(([symbol,name,exchange,currency,instrumentType,aliases])=>({symbol,name,exchange,currency,instrumentType,aliases,type:instrumentType===\'Bond\'?\'bond\':\'stock\',market,groups:[market===\'US\'?\'us\':\'israel\'],...(market===\'IL\'?{researchOnly:true}:{})}));\nexport const usChatStocks=unpack(\'US\','+json.dumps(pack(us),ensure_ascii=False,separators=(',',':'))+');\nexport const israelChatStocks=unpack(\'IL\','+json.dumps(pack(il),ensure_ascii=False,separators=(',',':'))+');\n')
 print(json.dumps(metadata,ensure_ascii=False,indent=2))
