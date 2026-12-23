import {languageCode} from './interface-language.mjs';
export const legacyCommunityPath=pathname=>/^\/community(?:\.html)?\/?$/i.test(pathname);
const notices={
 he:'אזור הקהילה אינו זמין כרגע. הועברת לסביבת המסחר.',
 en:'The community is currently unavailable. You have been redirected to the trading workspace.',
 es:'La comunidad no está disponible por el momento. Te hemos redirigido al espacio de trading.',
 ar:'قسم المجتمع غير متاح حاليًا. تم تحويلك إلى مساحة التداول.',
 fr:'La communauté est momentanément indisponible. Vous avez été redirigé vers l’espace de trading.',
 de:'Die Community ist derzeit nicht verfügbar. Sie wurden zum Handelsbereich weitergeleitet.',
 pt:'A comunidade está indisponível no momento. Você foi redirecionado ao ambiente de negociação.',
 ru:'Сообщество временно недоступно. Вы перенаправлены в торговую среду.',
 zh:'社区暂时不可用。您已被转至交易工作区。',
 ja:'コミュニティは現在ご利用いただけません。取引ワークスペースに移動しました。'
};
export const legacyCommunityNotice=language=>notices[languageCode(language)];
