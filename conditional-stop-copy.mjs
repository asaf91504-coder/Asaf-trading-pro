const copy={
 he:'הסטופ מחושב מהכניסה המותנית בלבד. הוא אינו סטופ לפוזיציה קיימת.',
 en:'This stop applies only after the conditional entry. It is not a stop for an existing position.',
 es:'Este stop solo se aplica tras la entrada condicional. No sirve para una posición abierta.',
 ar:'ينطبق وقف الخسارة فقط بعد الدخول المشروط، وليس على صفقة قائمة.',
 fr:'Ce stop concerne uniquement l’entrée conditionnelle, pas une position déjà ouverte.',
 de:'Dieser Stopp gilt erst nach dem bedingten Einstieg und nicht für bestehende Positionen.',
 pt:'Este stop só vale após a entrada condicional. Não se aplica a posições abertas.',
 ru:'Этот стоп относится только к условному входу, а не к уже открытой позиции.',
 zh:'该止损仅适用于满足条件后的入场，不适用于现有持仓。',
 ja:'このストップは条件付きの新規エントリー専用です。既存のポジションには適用されません。'
};
export const conditionalStopCopy=lang=>copy[String(lang).toLowerCase().split('-')[0]]||copy.en;
