// Fictional demo data + localStorage persistence. No live government records.
export const SCHEMES = {
  pmkisan: { name: 'PM-KISAN', docs: 'land ownership papers, bank passbook, ID proof, mobile number', docsHi: 'ज़मीन के कागज़, बैंक पासबुक, पहचान पत्र, मोबाइल नंबर', nameHi: 'पीएम-किसान', benefitHi: 'तीन किस्तों में सालाना 6,000 रुपये (डेमो जानकारी)', whoHi: 'छोटे और सीमांत किसान परिवार', benefit: 'Rs. 6,000 per year in 3 instalments (demo info)', who: 'Small and marginal farmer families' },
  pension: { name: 'Old Age Pension', docs: 'age proof, ID proof, income certificate, bank passbook', docsHi: 'आयु प्रमाण, पहचान पत्र, आय प्रमाण पत्र, बैंक पासबुक', nameHi: 'वृद्धावस्था पेंशन', benefitHi: 'बुज़ुर्गों के लिए मासिक पेंशन, राशि राज्य के अनुसार अलग (डेमो जानकारी)', whoHi: '60 वर्ष या अधिक आयु, कम आय', benefit: 'Monthly pension for senior citizens; amount varies by state (demo info)', who: 'Citizens aged 60+ with low income' },
  awas: { name: 'PM Awas Yojana - Gramin', docs: 'ID proof, bank passbook, land or house-site papers, ration card', docsHi: 'पहचान पत्र, बैंक पासबुक, ज़मीन के कागज़, राशन कार्ड', nameHi: 'पीएम आवास योजना (ग्रामीण)', benefitHi: 'पक्का घर बनाने के लिए सहायता (डेमो जानकारी)', whoHi: 'बिना पक्के घर वाले ग्रामीण परिवार', benefit: 'Assistance to build a pucca house (demo info)', who: 'Rural families without a pucca house' },
  sukanya: { name: 'Sukanya Samriddhi Yojana', docs: 'birth certificate of the girl child, parent ID and address proof, photo', docsHi: 'बेटी का जन्म प्रमाण पत्र, माता-पिता का पहचान व पता प्रमाण, फोटो', nameHi: 'सुकन्या समृद्धि योजना', benefitHi: 'बेटी के लिए तय ब्याज वाला बचत खाता (डेमो जानकारी)', whoHi: '10 वर्ष से कम उम्र की बेटी के माता-पिता', benefit: 'Savings account for a girl child with fixed interest (demo info)', who: 'Parents of a girl child under 10' },
};

export const STATUS = {
  processing: { hi: 'processing mein hai', en: 'is being processed', dv: 'प्रोसेसिंग में है', label: 'Processing' },
  approved: { hi: 'approve ho chuki hai', en: 'has been approved', dv: 'मंज़ूर हो चुकी है', label: 'Approved' },
  rejected: { hi: 'reject ho chuki hai', en: 'has been rejected', dv: 'अस्वीकृत हो चुकी है', label: 'Rejected' },
  additional: { hi: 'ke liye aur jaankari chahiye', en: 'requires additional information', dv: 'के लिए अतिरिक्त जानकारी चाहिए', label: 'Additional Information Required' },
  completed: { hi: 'ka demo process poora ho gaya hai', en: 'is complete', dv: 'की डेमो प्रक्रिया पूरी हो गई है', label: 'Completed' },
  awaiting: { hi: 'mein jaankari baaki hai', en: 'is awaiting information', dv: 'में जानकारी बाकी है', label: 'Awaiting information' },
  draft: { hi: 'draft mein hai', en: 'is a draft', dv: 'ड्राफ़्ट में है', label: 'Draft' },
  confirmed_local: { hi: 'BolSeva mein confirm ho chuki hai', en: 'is confirmed in BolSeva', dv: 'BolSeva में कन्फ़र्म हो चुकी है', label: 'Confirmed locally' },
  ready_official: { hi: 'official submission ke liye taiyaar hai', en: 'is ready for official submission', dv: 'आधिकारिक सबमिशन के लिए तैयार है', label: 'Ready for official submission' },
  review: { hi: 'review mein hai', en: 'is under review', dv: 'समीक्षा में है', label: 'Under review' },
  cancelled: { hi: 'cancel ho chuki hai', en: 'has been cancelled', dv: 'रद्द हो चुकी है', label: 'Cancelled' },
  submitted: { hi: 'submit ho chuki hai', en: 'has been submitted', dv: 'सबमिट हो चुकी है', label: 'Submitted' },
};


import { getAllApplications, findRequest } from './apps.js';
export const loadAll = getAllApplications;
export function findRecord(ref) {
  const r = findRequest(ref);
  if (!r) return null;
  return { ...r, ref: r.id, type: 'local', scheme: r.title, short: r.title, shortHi: r.title, name: r.applicantName, date: r.createdAt.slice(0, 10) };
}
