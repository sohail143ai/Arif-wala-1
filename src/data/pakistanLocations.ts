import { CityId } from '../types/ride';

export type PakistanProvince =
  | 'Punjab'
  | 'Sindh'
  | 'KPK'
  | 'Balochistan'
  | 'Islamabad'
  | 'AJK'
  | 'GB';

export interface PakistanLocationEntry {
  id: string;
  name: string;
  province: PakistanProvince;
  note?: string;
  lat: number;
  lng: number;
  presetId?: string;
  cityId?: CityId;
}

export const PAKISTAN_PROVINCES: Array<{ id: 'All' | PakistanProvince; label: string }> = [
  { id: 'All', label: 'All PK' },
  { id: 'Punjab', label: 'Punjab' },
  { id: 'Sindh', label: 'Sindh' },
  { id: 'KPK', label: 'KPK' },
  { id: 'Balochistan', label: 'Balochistan' },
  { id: 'Islamabad', label: 'Islamabad' },
  { id: 'AJK', label: 'AJK' },
  { id: 'GB', label: 'GB' },
];

/**
 * Comprehensive directory of Pakistan cities, districts, tehsils, and notable towns.
 * Used exclusively inside the Pakistan Cities & Areas menu (never cluttered on home screen).
 * For any village, gaon, chak, mohalla, colony, sector, or gali, live Google Maps Places
 * search runs inside the same menu restricted to country: 'pk'.
 */
export const PAKISTAN_LOCATIONS: PakistanLocationEntry[] = [
  // ── PUNJAB ──
  { id: 'lhr', name: 'Lahore', province: 'Punjab', note: 'Provincial Capital', lat: 31.5204, lng: 74.3587, presetId: 'lahore', cityId: 'lahore' },
  { id: 'fsd', name: 'Faisalabad', province: 'Punjab', note: 'Industrial Hub', lat: 31.4187, lng: 73.0791, presetId: 'faisalabad', cityId: 'faisalabad' },
  { id: 'rwp', name: 'Rawalpindi', province: 'Punjab', note: 'Twin City', lat: 33.5973, lng: 73.0479, presetId: 'rawalpindi' },
  { id: 'mux', name: 'Multan', province: 'Punjab', note: 'South Punjab', lat: 30.1984, lng: 71.4687, presetId: 'multan', cityId: 'multan' },
  { id: 'guj', name: 'Gujranwala', province: 'Punjab', note: 'District', lat: 32.1877, lng: 74.1945, presetId: 'gujranwala' },
  { id: 'skt', name: 'Sialkot', province: 'Punjab', note: 'District', lat: 32.4945, lng: 74.5229, presetId: 'sialkot' },
  { id: 'bwp', name: 'Bahawalpur', province: 'Punjab', note: 'District', lat: 29.3956, lng: 71.6836, presetId: 'bahawalpur' },
  { id: 'sgd', name: 'Sargodha', province: 'Punjab', note: 'District', lat: 32.0836, lng: 72.6711 },
  { id: 'arf', name: 'Arifwala', province: 'Punjab', note: 'Pakpattan District', lat: 30.2906, lng: 73.0657, presetId: 'arifwala', cityId: 'arifwala' },
  { id: 'swl', name: 'Sahiwal', province: 'Punjab', note: 'District', lat: 30.6682, lng: 73.1114 },
  { id: 'pkp', name: 'Pakpattan', province: 'Punjab', note: 'District', lat: 30.341, lng: 73.3866 },
  { id: 'okr', name: 'Okara', province: 'Punjab', note: 'District', lat: 30.8138, lng: 73.4534 },
  { id: 'dpl', name: 'Depalpur', province: 'Punjab', note: 'Okara District', lat: 30.67, lng: 73.6533 },
  { id: 'rkh', name: 'Renala Khurd', province: 'Punjab', note: 'Okara District', lat: 30.8783, lng: 73.5972 },
  { id: 'brw', name: 'Burewala', province: 'Punjab', note: 'Vehari District', lat: 30.1667, lng: 72.65 },
  { id: 'vhr', name: 'Vehari', province: 'Punjab', note: 'District', lat: 30.0442, lng: 72.3441 },
  { id: 'mls', name: 'Mailsi', province: 'Punjab', note: 'Vehari District', lat: 29.8003, lng: 72.1753 },
  { id: 'ryk', name: 'Rahim Yar Khan', province: 'Punjab', note: 'District', lat: 28.4212, lng: 70.2989 },
  { id: 'sdk', name: 'Sadiqabad', province: 'Punjab', note: 'RYK District', lat: 28.3089, lng: 70.1261 },
  { id: 'kpr', name: 'Khanpur', province: 'Punjab', note: 'RYK District', lat: 28.647, lng: 70.6567 },
  { id: 'dgk', name: 'Dera Ghazi Khan', province: 'Punjab', note: 'District', lat: 30.0489, lng: 70.6455 },
  { id: 'jhg', name: 'Jhang', province: 'Punjab', note: 'District', lat: 31.2681, lng: 72.3181 },
  { id: 'skp', name: 'Sheikhupura', province: 'Punjab', note: 'District', lat: 31.7167, lng: 73.985 },
  { id: 'grt', name: 'Gujrat', province: 'Punjab', note: 'District', lat: 32.5731, lng: 74.075 },
  { id: 'ksr', name: 'Kasur', province: 'Punjab', note: 'District', lat: 31.1179, lng: 74.4408 },
  { id: 'ptk', name: 'Pattoki', province: 'Punjab', note: 'Kasur District', lat: 31.0214, lng: 73.8533 },
  { id: 'jhl', name: 'Jhelum', province: 'Punjab', note: 'District', lat: 32.9425, lng: 73.7257 },
  { id: 'ckw', name: 'Chakwal', province: 'Punjab', note: 'District', lat: 32.9328, lng: 72.863 },
  { id: 'atk', name: 'Attock', province: 'Punjab', note: 'District', lat: 33.766, lng: 72.3609 },
  { id: 'mnw', name: 'Mianwali', province: 'Punjab', note: 'District', lat: 32.5839, lng: 71.537 },
  { id: 'khs', name: 'Khushab', province: 'Punjab', note: 'District', lat: 32.2967, lng: 72.3525 },
  { id: 'bwn', name: 'Bahawalnagar', province: 'Punjab', note: 'District', lat: 29.9987, lng: 73.2536 },
  { id: 'chs', name: 'Chishtian', province: 'Punjab', note: 'Bahawalnagar District', lat: 29.7958, lng: 72.8578 },
  { id: 'hrn', name: 'Haroonabad', province: 'Punjab', note: 'Bahawalnagar District', lat: 29.61, lng: 73.1361 },
  { id: 'hsp', name: 'Hasilpur', province: 'Punjab', note: 'Bahawalpur District', lat: 29.6967, lng: 72.5517 },
  { id: 'knw', name: 'Khanewal', province: 'Punjab', note: 'District', lat: 30.3017, lng: 71.9321 },
  { id: 'mch', name: 'Mian Channu', province: 'Punjab', note: 'Khanewal District', lat: 30.4406, lng: 72.3567 },
  { id: 'kbw', name: 'Kabirwala', province: 'Punjab', note: 'Khanewal District', lat: 30.4047, lng: 71.8628 },
  { id: 'lyh', name: 'Layyah', province: 'Punjab', note: 'District', lat: 30.9693, lng: 70.9428 },
  { id: 'ldr', name: 'Lodhran', province: 'Punjab', note: 'District', lat: 29.5405, lng: 71.6336 },
  { id: 'mzg', name: 'Muzaffargarh', province: 'Punjab', note: 'District', lat: 30.0703, lng: 71.1933 },
  { id: 'kad', name: 'Kot Addu', province: 'Punjab', note: 'District', lat: 30.4691, lng: 70.9669 },
  { id: 'rjp', name: 'Rajanpur', province: 'Punjab', note: 'District', lat: 29.1041, lng: 70.3297 },
  { id: 'tts', name: 'Toba Tek Singh', province: 'Punjab', note: 'District', lat: 30.9709, lng: 72.4826 },
  { id: 'gjm', name: 'Gojra', province: 'Punjab', note: 'Toba Tek Singh District', lat: 31.1492, lng: 72.6836 },
  { id: 'kml', name: 'Kamalia', province: 'Punjab', note: 'Toba Tek Singh District', lat: 30.7271, lng: 72.6461 },
  { id: 'nrw', name: 'Narowal', province: 'Punjab', note: 'District', lat: 32.1014, lng: 74.873 },
  { id: 'mbd', name: 'Mandi Bahauddin', province: 'Punjab', note: 'District', lat: 32.587, lng: 73.4912 },
  { id: 'hfz', name: 'Hafizabad', province: 'Punjab', note: 'District', lat: 32.0709, lng: 73.688 },
  { id: 'nks', name: 'Nankana Sahib', province: 'Punjab', note: 'District', lat: 31.4492, lng: 73.7125 },
  { id: 'chn', name: 'Chiniot', province: 'Punjab', note: 'District', lat: 31.72, lng: 72.9789 },
  { id: 'bhk', name: 'Bhakkar', province: 'Punjab', note: 'District', lat: 31.6253, lng: 71.0657 },
  { id: 'mre', name: 'Murree', province: 'Punjab', note: 'Hill Station', lat: 33.907, lng: 73.3943 },
  { id: 'txl', name: 'Taxila', province: 'Punjab', note: 'Rawalpindi District', lat: 33.7463, lng: 72.8397 },
  { id: 'wah', name: 'Wah Cantt', province: 'Punjab', note: 'Rawalpindi District', lat: 33.7968, lng: 72.7297 },
  { id: 'shj', name: 'Shujabad', province: 'Punjab', note: 'Multan District', lat: 29.8809, lng: 71.2934 },
  { id: 'cck', name: 'Chichawatni', province: 'Punjab', note: 'Sahiwal District', lat: 30.5301, lng: 72.6916 },
  { id: 'dsk', name: 'Daska', province: 'Punjab', note: 'Sialkot District', lat: 32.3242, lng: 74.3504 },
  { id: 'wzd', name: 'Wazirabad', province: 'Punjab', note: 'District', lat: 32.4426, lng: 74.12 },
  { id: 'krk_lhr', name: 'Muridke', province: 'Punjab', note: 'Sheikhupura District', lat: 31.802, lng: 74.255 },
  { id: 'jrn', name: 'Jaranwala', province: 'Punjab', note: 'Faisalabad District', lat: 31.3342, lng: 73.4194 },
  { id: 'smn', name: 'Samundri', province: 'Punjab', note: 'Faisalabad District', lat: 31.0639, lng: 72.9611 },
  { id: 'twn', name: 'Talagang', province: 'Punjab', note: 'District', lat: 32.9297, lng: 72.4158 },

  // ── SINDH ──
  { id: 'khi', name: 'Karachi', province: 'Sindh', note: 'Provincial Capital', lat: 24.8607, lng: 67.0011, presetId: 'karachi', cityId: 'karachi' },
  { id: 'hyd', name: 'Hyderabad', province: 'Sindh', note: 'District', lat: 25.396, lng: 68.3578, presetId: 'hyderabad' },
  { id: 'skz', name: 'Sukkur', province: 'Sindh', note: 'District', lat: 27.7052, lng: 68.8574, presetId: 'sukkur' },
  { id: 'lrk', name: 'Larkana', province: 'Sindh', note: 'District', lat: 27.559, lng: 68.212 },
  { id: 'nws', name: 'Nawabshah (Shaheed Benazirabad)', province: 'Sindh', note: 'District', lat: 26.2442, lng: 68.41 },
  { id: 'mpk', name: 'Mirpurkhas', province: 'Sindh', note: 'District', lat: 25.5276, lng: 69.0159 },
  { id: 'jcb', name: 'Jacobabad', province: 'Sindh', note: 'District', lat: 28.2819, lng: 68.4375 },
  { id: 'shk', name: 'Shikarpur', province: 'Sindh', note: 'District', lat: 27.9571, lng: 68.6379 },
  { id: 'khp', name: 'Khairpur', province: 'Sindh', note: 'District', lat: 27.5295, lng: 68.7592 },
  { id: 'ddu', name: 'Dadu', province: 'Sindh', note: 'District', lat: 26.7329, lng: 67.7763 },
  { id: 'tht', name: 'Thatta', province: 'Sindh', note: 'District', lat: 24.7475, lng: 67.9235 },
  { id: 'bdn', name: 'Badin', province: 'Sindh', note: 'District', lat: 24.656, lng: 68.8384 },
  { id: 'umk', name: 'Umerkot', province: 'Sindh', note: 'District', lat: 25.3616, lng: 69.7362 },
  { id: 'mth', name: 'Mithi (Tharparkar)', province: 'Sindh', note: 'District', lat: 24.737, lng: 69.797 },
  { id: 'tay', name: 'Tando Allahyar', province: 'Sindh', note: 'District', lat: 25.4605, lng: 68.7175 },
  { id: 'tda', name: 'Tando Adam', province: 'Sindh', note: 'Sanghar District', lat: 25.7682, lng: 68.662 },
  { id: 'tdm', name: 'Tando Muhammad Khan', province: 'Sindh', note: 'District', lat: 25.123, lng: 68.5368 },
  { id: 'ghk', name: 'Ghotki', province: 'Sindh', note: 'District', lat: 28.0064, lng: 69.315 },
  { id: 'ksm', name: 'Kashmore', province: 'Sindh', note: 'District', lat: 28.4326, lng: 69.5836 },
  { id: 'knd', name: 'Kandhkot', province: 'Sindh', note: 'Kashmore District', lat: 28.2439, lng: 69.1823 },
  { id: 'sng', name: 'Sanghar', province: 'Sindh', note: 'District', lat: 26.0466, lng: 68.9481 },
  { id: 'mtr', name: 'Matiari', province: 'Sindh', note: 'District', lat: 25.5971, lng: 68.4467 },
  { id: 'jms', name: 'Jamshoro', province: 'Sindh', note: 'District', lat: 25.4361, lng: 68.2802 },
  { id: 'ktr', name: 'Kotri', province: 'Sindh', note: 'Jamshoro District', lat: 25.3657, lng: 68.3083 },
  { id: 'shw', name: 'Sehwan Sharif', province: 'Sindh', note: 'Jamshoro District', lat: 26.425, lng: 67.8614 },
  { id: 'mro', name: 'Moro', province: 'Sindh', note: 'Naushahro Feroze', lat: 26.6632, lng: 68.0002 },
  { id: 'nsf', name: 'Naushahro Feroze', province: 'Sindh', note: 'District', lat: 26.8401, lng: 68.1227 },

  // ── KHYBER PAKHTUNKHWA (KPK) ──
  { id: 'pew', name: 'Peshawar', province: 'KPK', note: 'Provincial Capital', lat: 34.0151, lng: 71.5249, presetId: 'peshawar', cityId: 'peshawar' },
  { id: 'mrd', name: 'Mardan', province: 'KPK', note: 'District', lat: 34.1986, lng: 72.0404 },
  { id: 'atd', name: 'Abbottabad', province: 'KPK', note: 'District', lat: 34.1688, lng: 73.2215, presetId: 'abbottabad' },
  { id: 'swt', name: 'Mingora (Swat)', province: 'KPK', note: 'Swat District', lat: 34.7717, lng: 72.36 },
  { id: 'kht', name: 'Kohat', province: 'KPK', note: 'District', lat: 33.5889, lng: 71.4429 },
  { id: 'dik', name: 'Dera Ismail Khan', province: 'KPK', note: 'District', lat: 31.832, lng: 70.9024 },
  { id: 'bnu', name: 'Bannu', province: 'KPK', note: 'District', lat: 32.9889, lng: 70.6056 },
  { id: 'mns', name: 'Mansehra', province: 'KPK', note: 'District', lat: 34.3313, lng: 73.198 },
  { id: 'hrp', name: 'Haripur', province: 'KPK', note: 'District', lat: 33.9946, lng: 72.9341 },
  { id: 'nsh', name: 'Nowshera', province: 'KPK', note: 'District', lat: 34.0153, lng: 71.9747 },
  { id: 'crs', name: 'Charsadda', province: 'KPK', note: 'District', lat: 34.1482, lng: 71.7406 },
  { id: 'swb', name: 'Swabi', province: 'KPK', note: 'District', lat: 34.1202, lng: 72.4698 },
  { id: 'mlk', name: 'Malakand', province: 'KPK', note: 'District', lat: 34.5656, lng: 71.9304 },
  { id: 'tmg', name: 'Timergara (Lower Dir)', province: 'KPK', note: 'District', lat: 34.828, lng: 71.8423 },
  { id: 'dir', name: 'Upper Dir', province: 'KPK', note: 'District', lat: 35.2074, lng: 71.8768 },
  { id: 'ctl', name: 'Chitral', province: 'KPK', note: 'District', lat: 35.8518, lng: 71.7864 },
  { id: 'btg', name: 'Battagram', province: 'KPK', note: 'District', lat: 34.6772, lng: 73.0233 },
  { id: 'krk', name: 'Karak', province: 'KPK', note: 'District', lat: 33.1163, lng: 71.0935 },
  { id: 'lkm', name: 'Lakki Marwat', province: 'KPK', note: 'District', lat: 32.6079, lng: 70.9114 },
  { id: 'tnk', name: 'Tank', province: 'KPK', note: 'District', lat: 32.2217, lng: 70.3793 },
  { id: 'hng', name: 'Hangu', province: 'KPK', note: 'District', lat: 33.5281, lng: 71.0572 },
  { id: 'bnr', name: 'Buner (Daggar)', province: 'KPK', note: 'District', lat: 34.5117, lng: 72.4847 },
  { id: 'shg', name: 'Shangla (Alpuri)', province: 'KPK', note: 'District', lat: 34.9206, lng: 72.6347 },
  { id: 'krm', name: 'Parachinar (Kurram)', province: 'KPK', note: 'District', lat: 33.8957, lng: 70.1008 },
  { id: 'bjd', name: 'Khar (Bajaur)', province: 'KPK', note: 'District', lat: 34.7376, lng: 71.525 },
  { id: 'lnd', name: 'Landi Kotal (Khyber)', province: 'KPK', note: 'District', lat: 34.0988, lng: 71.1411 },

  // ── BALOCHISTAN ──
  { id: 'uet', name: 'Quetta', province: 'Balochistan', note: 'Provincial Capital', lat: 30.1833, lng: 66.9987, presetId: 'quetta', cityId: 'quetta' },
  { id: 'gwd', name: 'Gwadar', province: 'Balochistan', note: 'Port City', lat: 25.1264, lng: 62.3225, presetId: 'gwadar' },
  { id: 'trb', name: 'Turbat (Kech)', province: 'Balochistan', note: 'District', lat: 26.0031, lng: 63.044 },
  { id: 'khz', name: 'Khuzdar', province: 'Balochistan', note: 'District', lat: 27.8119, lng: 66.6109 },
  { id: 'chm', name: 'Chaman', province: 'Balochistan', note: 'Border City', lat: 30.921, lng: 66.4597 },
  { id: 'sbi', name: 'Sibi', province: 'Balochistan', note: 'District', lat: 29.543, lng: 67.8773 },
  { id: 'hub', name: 'Hub', province: 'Balochistan', note: 'Industrial Hub', lat: 25.0243, lng: 66.8904 },
  { id: 'zhb', name: 'Zhob', province: 'Balochistan', note: 'District', lat: 31.3417, lng: 69.4486 },
  { id: 'lrl', name: 'Loralai', province: 'Balochistan', note: 'District', lat: 30.3705, lng: 68.598 },
  { id: 'dmj', name: 'Dera Murad Jamali', province: 'Balochistan', note: 'Nasirabad District', lat: 28.5466, lng: 68.2231 },
  { id: 'day', name: 'Dera Allah Yar', province: 'Balochistan', note: 'Jaffarabad District', lat: 28.3735, lng: 68.3508 },
  { id: 'klt', name: 'Kalat', province: 'Balochistan', note: 'District', lat: 29.0266, lng: 66.5936 },
  { id: 'mst', name: 'Mastung', province: 'Balochistan', note: 'District', lat: 29.7997, lng: 66.8455 },
  { id: 'nsk', name: 'Nushki', province: 'Balochistan', note: 'District', lat: 29.5522, lng: 66.0229 },
  { id: 'pnj', name: 'Panjgur', province: 'Balochistan', note: 'District', lat: 26.9719, lng: 64.0946 },
  { id: 'psn', name: 'Pasni', province: 'Balochistan', note: 'Coastal Town', lat: 25.2631, lng: 63.471 },
  { id: 'orm', name: 'Ormara', province: 'Balochistan', note: 'Coastal Town', lat: 25.2088, lng: 64.6357 },
  { id: 'uth', name: 'Uthal (Lasbela)', province: 'Balochistan', note: 'District', lat: 25.8072, lng: 66.6219 },
  { id: 'zrt', name: 'Ziarat', province: 'Balochistan', note: 'Hill Station', lat: 30.3824, lng: 67.7256 },
  { id: 'psh', name: 'Pishin', province: 'Balochistan', note: 'District', lat: 30.5818, lng: 66.9941 },
  { id: 'ksf', name: 'Killa Saifullah', province: 'Balochistan', note: 'District', lat: 30.7008, lng: 68.3598 },
  { id: 'khr', name: 'Kharan', province: 'Balochistan', note: 'District', lat: 28.5833, lng: 65.4167 },
  { id: 'khl', name: 'Kohlu', province: 'Balochistan', note: 'District', lat: 29.8965, lng: 69.2532 },
  { id: 'dbg', name: 'Dera Bugti', province: 'Balochistan', note: 'District', lat: 29.0362, lng: 69.1585 },

  // ── ISLAMABAD CAPITAL TERRITORY ──
  { id: 'isb', name: 'Islamabad', province: 'Islamabad', note: 'Federal Capital', lat: 33.6844, lng: 73.0479, presetId: 'islamabad', cityId: 'islamabad' },
  { id: 'isb_bhr', name: 'Bahria Town Islamabad', province: 'Islamabad', note: 'Housing Society', lat: 33.5245, lng: 73.0952 },
  { id: 'isb_dha', name: 'DHA Islamabad', province: 'Islamabad', note: 'Phase 1–5', lat: 33.5276, lng: 73.153 },
  { id: 'isb_glb', name: 'Gulberg Greens', province: 'Islamabad', note: 'Islamabad Expressway', lat: 33.6004, lng: 73.1518 },
  { id: 'isb_bhk', name: 'Bhara Kahu', province: 'Islamabad', note: 'Murree Road', lat: 33.7393, lng: 73.1755 },
  { id: 'isb_trn', name: 'Tarnol', province: 'Islamabad', note: 'GT Road', lat: 33.6553, lng: 72.9056 },
  { id: 'isb_rwt', name: 'Rawat', province: 'Islamabad', note: 'GT Road', lat: 33.4959, lng: 73.195 },

  // ── AZAD JAMMU & KASHMIR (AJK) ──
  { id: 'mzd', name: 'Muzaffarabad', province: 'AJK', note: 'Capital', lat: 34.37, lng: 73.4711 },
  { id: 'mir', name: 'Mirpur', province: 'AJK', note: 'District', lat: 33.148, lng: 73.7518 },
  { id: 'rwk', name: 'Rawalakot', province: 'AJK', note: 'Poonch District', lat: 33.8578, lng: 73.7604 },
  { id: 'ktl', name: 'Kotli', province: 'AJK', note: 'District', lat: 33.5184, lng: 73.9022 },
  { id: 'bgh', name: 'Bagh', province: 'AJK', note: 'District', lat: 33.9803, lng: 73.7747 },
  { id: 'bmb', name: 'Bhimber', province: 'AJK', note: 'District', lat: 32.9747, lng: 74.0785 },
  { id: 'pld', name: 'Pallandri', province: 'AJK', note: 'Sudhnuti District', lat: 33.7145, lng: 73.686 },
  { id: 'htb', name: 'Hattian Bala', province: 'AJK', note: 'Jhelum Valley', lat: 34.1691, lng: 73.7432 },
  { id: 'nlm', name: 'Neelum Valley (Athmuqam)', province: 'AJK', note: 'District', lat: 34.5875, lng: 73.9058 },
  { id: 'ddy', name: 'Dadyal', province: 'AJK', note: 'Mirpur District', lat: 33.3474, lng: 73.6946 },

  // ── GILGIT-BALTISTAN (GB) ──
  { id: 'gil', name: 'Gilgit', province: 'GB', note: 'Capital', lat: 35.9208, lng: 74.3144, presetId: 'gilgit' },
  { id: 'kdu', name: 'Skardu', province: 'GB', note: 'Baltistan', lat: 35.2971, lng: 75.6333, presetId: 'skardu' },
  { id: 'hnz', name: 'Hunza (Karimabad)', province: 'GB', note: 'District', lat: 36.3167, lng: 74.65 },
  { id: 'chl', name: 'Chilas (Diamer)', province: 'GB', note: 'District', lat: 35.4206, lng: 74.0967 },
  { id: 'ghk_gb', name: 'Gahkuch (Ghizer)', province: 'GB', note: 'District', lat: 36.1765, lng: 73.7638 },
  { id: 'ngr', name: 'Nagar', province: 'GB', note: 'District', lat: 36.2775, lng: 74.5117 },
  { id: 'ast', name: 'Astore', province: 'GB', note: 'District', lat: 35.3667, lng: 74.85 },
  { id: 'khp_gb', name: 'Khaplu (Ghanche)', province: 'GB', note: 'District', lat: 35.1578, lng: 76.3372 },
  { id: 'shg_gb', name: 'Shigar', province: 'GB', note: 'District', lat: 35.4253, lng: 75.7364 },
  { id: 'sst', name: 'Sost', province: 'GB', note: 'Upper Hunza', lat: 36.6873, lng: 74.8226 },
];
