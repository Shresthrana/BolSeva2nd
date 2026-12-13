// Sample catalogue data (NOT live). Jobs/services/schemes are described generically; dates, fees and vacancies are never invented.
export const U = { upsc: 'https://upsc.gov.in/', rail: 'https://indianrailways.gov.in/', sbi: 'https://sbi.co.in/web/careers', ncs: 'https://www.ncs.gov.in/', police: 'https://ssc.gov.in/', army: 'https://joinindianarmy.nic.in/', umang: 'https://web.umang.gov.in/' };
const JOB_VOICE_ALIASES = {
  upsc_cse: ['u p s c', 'यू पी एस सी'],
  rrb_ntpc: ['r r b', 'आरआरबी', 'आर आर बी', 'रेल्वे'],
  sbi: ['sbi bank', 's b i', 's b i bank', 'एस बी आई', 'एसबीआई बैंक', 'एस बी आई बैंक', 'स्टेट बैंक'],
  police: ['पुलिस रिक्रूटमेंट', 'पुलिस नौकरी'],
  defence: ['defense', 'डिफेंस', 'डिफेन्स', 'आर्मी', 'रक्षा भर्ती', 'वायु सेना', 'नौसेना'],
};
const J = (id, title, org, cat, group, minQual, minAge, maxAge, kw, portal, posts, duties, selection, pattern, pay) => ({ id, title, org, cat, group, minQual, minAge, maxAge, kw: [title, ...kw, ...JOB_VOICE_ALIASES[id]], portal, posts, duties, selection, pattern, pay, docs: 'Educational certificates, age proof, photo ID, passport-size photo, category certificate if claimed', fee: 'See the official notification (not verified here)', deadline: 'See the official notification (not verified here)' });
// minQual: 1=10th, 2=12th, 3=graduate, 4=post-graduate. Ages are typical general-category limits; relaxations and notices change — verify.
export const JOBS = [
  J('upsc_cse', 'UPSC Civil Services (IAS/IPS/IFS)', 'UPSC', 'UPSC', 'A', 3, 21, 32, ['upsc', 'यूपीएससी', 'ias', 'ips', 'ifs', 'civil services', 'civil service', 'आईएएस', 'आईपीएस', 'सिविल सर्विस', 'सिविल सेवा'], U.upsc, 'IAS, IPS, IFS and other Group A/B central services', 'Policy, district administration, law and order, foreign service', 'Prelims, Mains, Interview', 'Prelims: 2 objective papers; Mains: descriptive papers; Interview', 'Entry around Pay Level 10 (verify)'),
  J('rrb_ntpc', 'Railway Recruitment', 'Railway Recruitment Boards', 'Railway', 'B/C', 2, 18, 33, ['railway', 'railways', 'rrb', 'ntpc', 'रेलवे'], U.rail, 'Station Master, Goods Guard, Clerk, Accounts and traffic roles', 'Railway operations and office roles', 'Computer-based tests, typing/aptitude test where applicable', 'CBT 1 and CBT 2', 'Varies by post (verify)'),
  J('sbi', 'SBI Bank Jobs', 'State Bank of India', 'Banking', 'B/C', 3, 20, 30, ['sbi', 'state bank', 'एसबीआई'], U.sbi, 'Probationary Officer and Junior Associate', 'Branch banking and customer service', 'Prelims, Mains, Interview/Group exercise', 'Objective and descriptive tests', 'SBI pay scales (verify)'),
  J('police', 'Police recruitment (Constable/Sub-Inspector)', 'State Police recruitment boards', 'Police', 'C/B', 2, 18, 25, ['police constable', 'police bharti', 'sub inspector', 'police recruitment', 'पुलिस भर्ती'], U.police, 'Constable, Head Constable, Sub-Inspector', 'Law and order, investigation, public safety', 'Written exam, physical tests, medical', 'Written test, PET/PST, medical', 'State police pay scales (verify)'),
  J('defence', 'Defence recruitment (Army/Navy/Air Force/Agniveer)', 'Ministry of Defence', 'Defence', 'C', 1, 17, 23, ['army', 'agniveer', 'navy', 'air force', 'defence', 'sena', 'सेना', 'अग्निवीर'], U.army, 'Soldier and tradesman entries, Agniveer, technical entries', 'Military service', 'Rally or online exam, physical, medical', 'Written test, physical fitness test, medical', 'Defence pay (verify)'),
];
export function searchJobs({ qualLevel, age, text = '' }) {
  const t = text.toLowerCase();
  return JOBS.filter((job) => {
    const match = jobEligibility(job, { qualLevel, age });
    return match.age && match.qualification === true;
  })
    .map((j) => ({ j, score: (t && (j.title + j.cat + j.org).toLowerCase().includes(t) ? 2 : 0) + j.minQual })).sort((a, b) => b.score - a.score).map((x) => x.j);
}
export function jobEligibility(job, { age, qualLevel }) {
  return {
    age: age >= job.minAge && age <= job.maxAge,
    qualification: qualLevel == null ? null : qualLevel >= job.minQual,
  };
}
const GRADUATION_HI = 'ग्रेजुएशन|ग्रैजुएशन|ग्रेज्यूएशन|ग्रेजुवेशन|ग्रेजुएट';
export const GRADUATION_NAMES = 'graduation|graduate|' + GRADUATION_HI + '|स्नातक डिग्री|स्नातक';
export const GRADUATE_QUALIFICATION = new RegExp(String.raw`(?<![\p{L}\p{M}])(?:graduat\w*|${GRADUATION_HI}|स्नातक)(?![\p{L}\p{M}])`, 'iu');
export const POSTGRADUATE_QUALIFICATION = new RegExp(String.raw`post[ -]?graduat|पोस्ट[ -]*(?:${GRADUATION_HI})|स्नातकोत्तर|mba|m\.?\s?tech|m\.?\s?sc|\bm\.?\s?a\b`, 'iu');

export function qualLevelOf(qualification = '') {
  const x = qualification.toLowerCase();
  if (POSTGRADUATE_QUALIFICATION.test(x)) return 4;
  if (GRADUATE_QUALIFICATION.test(x) || /b\.?\s?tech|b\.?\s?sc|\bb\.?\s?a\b|b\.?\s?com|\bb\.?\s?e\b|बी\.?\s?टेक/.test(x)) return 3;
  if (/(?:^|\D)12(?:th)?(?:\D|$)|बारहवीं|twelfth/.test(x)) return 2;
  if (/(?:^|\D)10(?:th)?(?:\D|$)|दसवीं|tenth/.test(x)) return 1;
  if (/\b(?:[1-9](?:st|nd|rd|th)|eighth|primary school)\b|आठवीं|नौवीं|आठवी|नौवी/.test(x)) return 0;
  return null;
}


export const SCHEME_GUIDANCE = {
  pmkisan: 'Review the eligibility and exclusion criteria on PM-KISAN. Use New Farmer Registration on the official portal or seek help at a Common Service Centre. Save the official registration reference.',
  pension: 'Ask your gram panchayat or municipal office about the state pension process and eligibility. Submit age, residence and eligibility evidence through the state channel and retain the reference.',
  awas: 'Check PMAY-Gramin with your gram panchayat for the beneficiary list and local verification process. Eligibility and approval depend on official verification.',
  sukanya: 'A parent or guardian can ask a post office or authorised bank to open the account for an eligible girl below age 10. Bring the birth certificate and guardian identity and address evidence. Review deposit and account rules there.',
};
export const SCHEME_PORTAL = { pmkisan: 'https://pmkisan.gov.in/', pension: 'https://nsap.nic.in/', awas: 'https://pmayg.nic.in/', sukanya: 'https://www.indiapost.gov.in/banking-services/savings' };
// Preliminary screening only: never a guarantee. ok: true = may be eligible, null = depends on official records, false = unlikely.
export const RULES = {
  pmkisan: (f) => (f.occupation === 'farmer' ? (f.landOwner === false ? { ok: false, why: 'needs cultivable land in your name' } : { ok: true, why: 'farmer family with land' }) : { ok: false, why: 'meant for farmer families' }),
  pension: (f) => (f.age >= 60 ? { ok: true, why: 'age 60 or above (income rules also apply)' } : { ok: false, why: 'usually needs age 60+' }),
  awas: () => ({ ok: null, why: 'housing and household eligibility are verified through the village and scheme authority' }),
  sukanya: () => ({ ok: null, why: 'ask a post office or authorised bank if the girl is below 10 and the guardian has the required evidence' }),
};
export const OCC = { farmer: ['kisan', 'farmer', 'kheti', 'खेती', 'किसान'], student: ['student', 'vidyarthi', 'छात्र', 'छात्रा', 'विद्यार्थी', 'स्टूडेंट', 'padhai'], artisan: ['karigar', 'artisan', 'कारीगर', 'carpenter', 'darzi', 'kumhar'], worker: ['mazdoor', 'majdoor', 'labour', 'labourer', 'worker', 'मजदूर', 'daily wage'], disabled: ['divyang', 'viklang', 'disabled', 'दिव्यांग', 'विकलांग'], business: ['dukandar', 'shopkeeper', 'vyapari', 'दुकानदार', 'business', 'businessman', 'business man', 'businesswoman', 'entrepreneur', 'बिजनेसमैन', 'बिजनेस मैन', 'बिजनेस', 'व्यापारी', 'व्यापार', 'कारोबारी'] };
