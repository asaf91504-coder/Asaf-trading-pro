// Filtering conditions only: sorting and hiding non-matches do not change eligibility.
export function activeAdvancedCriteria(settings){
 const result=[];
 const checkbox=['scanBreakout20','scanMACDSignal','scanMACDPositive','scanStochastic','scanOBVRising','scanPatternCrossed'];
 for(const id of checkbox)if(settings[id]===true)result.push({id});
 if(settings.scanRSIEnabled===true)result.push({id:'scanRSIEnabled',value:settings.scanMinRSI+'–'+settings.scanMaxRSI});
 if(settings.scanADXEnabled===true)result.push({id:'scanADXEnabled',value:'≥ '+settings.scanMinADX});
 for(const id of ['scanMinATR','scanMinScenarioRR'])if(Number(settings[id])>0)result.push({id,value:'≥ '+settings[id]});
 for(const id of ['scanDIDirection','scanSupertrend','scanPattern'])if(settings[id]&&settings[id]!=='any')result.push({id,option:settings[id]});
 return result;
}
