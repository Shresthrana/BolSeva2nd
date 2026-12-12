import { clean } from './nlu.js';

// Match concepts rather than whole sentences. Scores are rule weights, not probabilities.
const concepts = {
  senior: /senior citizen|retired|retiree|elderly|बुजुर्ग|वरिष्ठ नागरिक|सिनियर सिटिजन|सीनियर सिटिजन|रिटायर्ड|buzurg|vridh/,
  relative: /(?:^| )(?:mother|father|mom|dad|grandmother|grandfather|मम्मि|ममि|मां|पिता|दादि|नानि|mata|mummy|papa)(?: |$)/,
  benefit: /scheme|benefit|\bhelp\b|pension|yojana|योजना|स्किम|पेंशन|लाभ|सहायता/,
  jobs: /(?:^| )(?:job|jobs|work|employment|नौकरि|नौकरियों|रोजगार|naukri|काम)(?: |$)/,
  qualifying: /qualif|eligib|options|entitled|available|पात्र|योग्य|उपलब्ध|मिल सक|कोई|layak|laayak|aply/,
  reference: /(?:^| )(?:she|he|her|his|them|उनके|उनकि|उसकि|उनको|उनसे|वो|वह|unke|unka)(?: |$)/,
  identity: /proof of identity|identity proof|पहचान का प्रमाण|पहचान का सबुत/,
  residence: /proof of residence|proof of where i live|proof of my address|पते का प्रमाण|रहने का प्रमाण/,
  income: /proof of income|proof of earnings|proof of (?:what|how much) i earn|आमदनि का प्रमाण|कमाइ का प्रमाण/,
  documents: /paperwork|documents|certificates|कागजात|दस्तावेज|प्रमाणपत्र|प्रमाण पत्र/,
  publicSector: /public sector|government|govt|सरकारि|sarkari/,
  openings: /openings|vacanc|career opportunit|रिक्ति|रोजगार के अवसर/,
  taken: /(?:someone|somebody|a person|किसि ने|किसी ने).*(?:took|snatched|उठा लिया|छिन लिया|ले गया)/,
  property: /phone|wallet|purse|bike|bicycle|bag|मोबाइल|फोन|पर्स|बाइक|बैग/,
};

const AGE_MENTION = /(?:^| )(?:(?:aged?|is|are) (\d{1,3})|(\d{1,3})\s*(?:years?(?: old)?|साल|वर्ष|saal|sal))(?: |$)/u;
export function statedNumericAge(text) {
  const match = clean(text).match(AGE_MENTION);
  return match ? Number(match[1] ?? match[2]) : undefined;
}

export function matchSemanticIntent(raw, seniorContext) {
  const text = clean(raw);
  const has = (key) => concepts[key].test(text);
  const age = statedNumericAge(raw);
  const topic = has('benefit') || has('jobs');
  const candidates = [
    { service: has('jobs') ? 'senior:jobs' : 'senior:guidance', score: topic ? (has('senior') ? 3 : 0) + (has('relative') && age >= 55 && age <= 120 ? 3 : 0) + (has('qualifying') ? 1 : 0) : 0 },
    { service: has('jobs') ? 'senior:jobs:followup' : 'senior:guidance:followup', score: seniorContext && !has('relative') && has('reference') && (topic || age != null) ? 3 : 0 },
    { service: 'doc:menu:aadhaar', score: has('identity') && has('documents') ? 3 : 0 },
    { service: 'doc:menu:residence', score: has('residence') ? 3 : 0 },
    { service: 'doc:menu:income', score: has('income') ? 3 : 0 },
    { service: 'job_search', score: has('publicSector') && has('openings') ? 3 : 0 },
    { service: 'complaint:theft', score: has('taken') && has('property') ? 3 : 0 },
  ].sort((a, b) => b.score - a.score);
  const [best, next] = candidates;
  return best.score >= 3 && best.score > next.score ? best.service : null;
}
