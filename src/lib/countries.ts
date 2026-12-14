export interface Country {
  iso2: string;
  name: string;
  dialCode: string;
  flag: string;
  minDigits: number;
  maxDigits: number;
  stripLeadingZero?: boolean;
}

interface RawCountryDef {
  iso2: string;
  name: string;
  dialCode: string;
  minDigits?: number;
  maxDigits?: number;
  stripLeadingZero?: boolean;
}

function isoToFlagEmoji(iso2: string): string {
  return iso2
    .toUpperCase()
    .split("")
    .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join("");
}

const RAW_COUNTRIES: RawCountryDef[] = [
  { iso2: "AF", name: "Afghanistan", dialCode: "+93", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "AL", name: "Albania", dialCode: "+355", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "DZ", name: "Algeria", dialCode: "+213", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "AS", name: "American Samoa", dialCode: "+1684", minDigits: 7, maxDigits: 7 },
  { iso2: "AD", name: "Andorra", dialCode: "+376", minDigits: 6, maxDigits: 9 },
  { iso2: "AO", name: "Angola", dialCode: "+244", minDigits: 9, maxDigits: 9 },
  { iso2: "AI", name: "Anguilla", dialCode: "+1264", minDigits: 7, maxDigits: 7 },
  { iso2: "AG", name: "Antigua and Barbuda", dialCode: "+1268", minDigits: 7, maxDigits: 7 },
  { iso2: "AR", name: "Argentina", dialCode: "+54", minDigits: 10, maxDigits: 11, stripLeadingZero: true },
  { iso2: "AM", name: "Armenia", dialCode: "+374", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "AW", name: "Aruba", dialCode: "+297", minDigits: 7, maxDigits: 7 },
  { iso2: "AU", name: "Australia", dialCode: "+61", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "AT", name: "Austria", dialCode: "+43", minDigits: 10, maxDigits: 13, stripLeadingZero: true },
  { iso2: "AZ", name: "Azerbaijan", dialCode: "+994", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "BS", name: "Bahamas", dialCode: "+1242", minDigits: 7, maxDigits: 7 },
  { iso2: "BH", name: "Bahrain", dialCode: "+973", minDigits: 8, maxDigits: 8 },
  { iso2: "BD", name: "Bangladesh", dialCode: "+880", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "BB", name: "Barbados", dialCode: "+1246", minDigits: 7, maxDigits: 7 },
  { iso2: "BY", name: "Belarus", dialCode: "+375", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "BE", name: "Belgium", dialCode: "+32", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "BZ", name: "Belize", dialCode: "+501", minDigits: 7, maxDigits: 7 },
  { iso2: "BJ", name: "Benin", dialCode: "+229", minDigits: 8, maxDigits: 10 },
  { iso2: "BM", name: "Bermuda", dialCode: "+1441", minDigits: 7, maxDigits: 7 },
  { iso2: "BT", name: "Bhutan", dialCode: "+975", minDigits: 8, maxDigits: 8 },
  { iso2: "BO", name: "Bolivia", dialCode: "+591", minDigits: 8, maxDigits: 8 },
  { iso2: "BA", name: "Bosnia and Herzegovina", dialCode: "+387", minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso2: "BW", name: "Botswana", dialCode: "+267", minDigits: 7, maxDigits: 8 },
  { iso2: "BR", name: "Brazil", dialCode: "+55", minDigits: 10, maxDigits: 11 },
  { iso2: "VG", name: "British Virgin Islands", dialCode: "+1284", minDigits: 7, maxDigits: 7 },
  { iso2: "BN", name: "Brunei", dialCode: "+673", minDigits: 7, maxDigits: 7 },
  { iso2: "BG", name: "Bulgaria", dialCode: "+359", minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso2: "BF", name: "Burkina Faso", dialCode: "+226", minDigits: 8, maxDigits: 8 },
  { iso2: "BI", name: "Burundi", dialCode: "+257", minDigits: 8, maxDigits: 8 },
  { iso2: "KH", name: "Cambodia", dialCode: "+855", minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso2: "CM", name: "Cameroon", dialCode: "+237", minDigits: 9, maxDigits: 9 },
  { iso2: "CA", name: "Canada", dialCode: "+1", minDigits: 10, maxDigits: 10 },
  { iso2: "CV", name: "Cape Verde", dialCode: "+238", minDigits: 7, maxDigits: 7 },
  { iso2: "KY", name: "Cayman Islands", dialCode: "+1345", minDigits: 7, maxDigits: 7 },
  { iso2: "CF", name: "Central African Republic", dialCode: "+236", minDigits: 8, maxDigits: 8 },
  { iso2: "TD", name: "Chad", dialCode: "+235", minDigits: 8, maxDigits: 8 },
  { iso2: "CL", name: "Chile", dialCode: "+56", minDigits: 9, maxDigits: 9 },
  { iso2: "CN", name: "China", dialCode: "+86", minDigits: 11, maxDigits: 11 },
  { iso2: "CO", name: "Colombia", dialCode: "+57", minDigits: 10, maxDigits: 10 },
  { iso2: "KM", name: "Comoros", dialCode: "+269", minDigits: 7, maxDigits: 7 },
  { iso2: "CG", name: "Congo (Republic)", dialCode: "+242", minDigits: 9, maxDigits: 9 },
  { iso2: "CD", name: "Congo (DRC)", dialCode: "+243", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "CK", name: "Cook Islands", dialCode: "+682", minDigits: 5, maxDigits: 5 },
  { iso2: "CR", name: "Costa Rica", dialCode: "+506", minDigits: 8, maxDigits: 8 },
  { iso2: "CI", name: "Côte d'Ivoire", dialCode: "+225", minDigits: 10, maxDigits: 10 },
  { iso2: "HR", name: "Croatia", dialCode: "+385", minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso2: "CU", name: "Cuba", dialCode: "+53", minDigits: 8, maxDigits: 8 },
  { iso2: "CW", name: "Curaçao", dialCode: "+599", minDigits: 7, maxDigits: 8 },
  { iso2: "CY", name: "Cyprus", dialCode: "+357", minDigits: 8, maxDigits: 8 },
  { iso2: "CZ", name: "Czechia", dialCode: "+420", minDigits: 9, maxDigits: 9 },
  { iso2: "DK", name: "Denmark", dialCode: "+45", minDigits: 8, maxDigits: 8 },
  { iso2: "DJ", name: "Djibouti", dialCode: "+253", minDigits: 8, maxDigits: 8 },
  { iso2: "DM", name: "Dominica", dialCode: "+1767", minDigits: 7, maxDigits: 7 },
  { iso2: "DO", name: "Dominican Republic", dialCode: "+1", minDigits: 10, maxDigits: 10 },
  { iso2: "EC", name: "Ecuador", dialCode: "+593", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "EG", name: "Egypt", dialCode: "+20", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "SV", name: "El Salvador", dialCode: "+503", minDigits: 8, maxDigits: 8 },
  { iso2: "GQ", name: "Equatorial Guinea", dialCode: "+240", minDigits: 9, maxDigits: 9 },
  { iso2: "ER", name: "Eritrea", dialCode: "+291", minDigits: 7, maxDigits: 7, stripLeadingZero: true },
  { iso2: "EE", name: "Estonia", dialCode: "+372", minDigits: 7, maxDigits: 8 },
  { iso2: "SZ", name: "Eswatini", dialCode: "+268", minDigits: 8, maxDigits: 8 },
  { iso2: "ET", name: "Ethiopia", dialCode: "+251", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "FK", name: "Falkland Islands", dialCode: "+500", minDigits: 5, maxDigits: 5 },
  { iso2: "FO", name: "Faroe Islands", dialCode: "+298", minDigits: 6, maxDigits: 6 },
  { iso2: "FJ", name: "Fiji", dialCode: "+679", minDigits: 7, maxDigits: 7 },
  { iso2: "FI", name: "Finland", dialCode: "+358", minDigits: 7, maxDigits: 11, stripLeadingZero: true },
  { iso2: "FR", name: "France", dialCode: "+33", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "GF", name: "French Guiana", dialCode: "+594", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "PF", name: "French Polynesia", dialCode: "+689", minDigits: 8, maxDigits: 8 },
  { iso2: "GA", name: "Gabon", dialCode: "+241", minDigits: 7, maxDigits: 8 },
  { iso2: "GM", name: "Gambia", dialCode: "+220", minDigits: 7, maxDigits: 7 },
  { iso2: "GE", name: "Georgia", dialCode: "+995", minDigits: 9, maxDigits: 9 },
  { iso2: "DE", name: "Germany", dialCode: "+49", minDigits: 10, maxDigits: 12, stripLeadingZero: true },
  { iso2: "GH", name: "Ghana", dialCode: "+233", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "GI", name: "Gibraltar", dialCode: "+350", minDigits: 8, maxDigits: 8 },
  { iso2: "GR", name: "Greece", dialCode: "+30", minDigits: 10, maxDigits: 10 },
  { iso2: "GL", name: "Greenland", dialCode: "+299", minDigits: 6, maxDigits: 6 },
  { iso2: "GD", name: "Grenada", dialCode: "+1473", minDigits: 7, maxDigits: 7 },
  { iso2: "GP", name: "Guadeloupe", dialCode: "+590", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "GU", name: "Guam", dialCode: "+1671", minDigits: 7, maxDigits: 7 },
  { iso2: "GT", name: "Guatemala", dialCode: "+502", minDigits: 8, maxDigits: 8 },
  { iso2: "GN", name: "Guinea", dialCode: "+224", minDigits: 9, maxDigits: 9 },
  { iso2: "GW", name: "Guinea-Bissau", dialCode: "+245", minDigits: 9, maxDigits: 9 },
  { iso2: "GY", name: "Guyana", dialCode: "+592", minDigits: 7, maxDigits: 7 },
  { iso2: "HT", name: "Haiti", dialCode: "+509", minDigits: 8, maxDigits: 8 },
  { iso2: "HN", name: "Honduras", dialCode: "+504", minDigits: 8, maxDigits: 8 },
  { iso2: "HK", name: "Hong Kong", dialCode: "+852", minDigits: 8, maxDigits: 8 },
  { iso2: "HU", name: "Hungary", dialCode: "+36", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "IS", name: "Iceland", dialCode: "+354", minDigits: 7, maxDigits: 7 },
  { iso2: "IN", name: "India", dialCode: "+91", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "ID", name: "Indonesia", dialCode: "+62", minDigits: 9, maxDigits: 12, stripLeadingZero: true },
  { iso2: "IR", name: "Iran", dialCode: "+98", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "IQ", name: "Iraq", dialCode: "+964", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "IE", name: "Ireland", dialCode: "+353", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "IL", name: "Israel", dialCode: "+972", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "IT", name: "Italy", dialCode: "+39", minDigits: 9, maxDigits: 11 },
  { iso2: "JM", name: "Jamaica", dialCode: "+1876", minDigits: 7, maxDigits: 7 },
  { iso2: "JP", name: "Japan", dialCode: "+81", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "JO", name: "Jordan", dialCode: "+962", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "KZ", name: "Kazakhstan", dialCode: "+7", minDigits: 10, maxDigits: 10 },
  { iso2: "KE", name: "Kenya", dialCode: "+254", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "KI", name: "Kiribati", dialCode: "+686", minDigits: 5, maxDigits: 8 },
  { iso2: "KW", name: "Kuwait", dialCode: "+965", minDigits: 8, maxDigits: 8 },
  { iso2: "KG", name: "Kyrgyzstan", dialCode: "+996", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "LA", name: "Laos", dialCode: "+856", minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso2: "LV", name: "Latvia", dialCode: "+371", minDigits: 8, maxDigits: 8 },
  { iso2: "LB", name: "Lebanon", dialCode: "+961", minDigits: 7, maxDigits: 8, stripLeadingZero: true },
  { iso2: "LS", name: "Lesotho", dialCode: "+266", minDigits: 8, maxDigits: 8 },
  { iso2: "LR", name: "Liberia", dialCode: "+231", minDigits: 7, maxDigits: 9, stripLeadingZero: true },
  { iso2: "LY", name: "Libya", dialCode: "+218", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "LI", name: "Liechtenstein", dialCode: "+423", minDigits: 7, maxDigits: 9 },
  { iso2: "LT", name: "Lithuania", dialCode: "+370", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "LU", name: "Luxembourg", dialCode: "+352", minDigits: 8, maxDigits: 11 },
  { iso2: "MO", name: "Macau", dialCode: "+853", minDigits: 8, maxDigits: 8 },
  { iso2: "MG", name: "Madagascar", dialCode: "+261", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "MW", name: "Malawi", dialCode: "+265", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "MY", name: "Malaysia", dialCode: "+60", minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso2: "MV", name: "Maldives", dialCode: "+960", minDigits: 7, maxDigits: 7 },
  { iso2: "ML", name: "Mali", dialCode: "+223", minDigits: 8, maxDigits: 8 },
  { iso2: "MT", name: "Malta", dialCode: "+356", minDigits: 8, maxDigits: 8 },
  { iso2: "MH", name: "Marshall Islands", dialCode: "+692", minDigits: 7, maxDigits: 7 },
  { iso2: "MQ", name: "Martinique", dialCode: "+596", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "MR", name: "Mauritania", dialCode: "+222", minDigits: 8, maxDigits: 8 },
  { iso2: "MU", name: "Mauritius", dialCode: "+230", minDigits: 7, maxDigits: 8 },
  { iso2: "MX", name: "Mexico", dialCode: "+52", minDigits: 10, maxDigits: 10 },
  { iso2: "FM", name: "Micronesia", dialCode: "+691", minDigits: 7, maxDigits: 7 },
  { iso2: "MD", name: "Moldova", dialCode: "+373", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "MC", name: "Monaco", dialCode: "+377", minDigits: 8, maxDigits: 9 },
  { iso2: "MN", name: "Mongolia", dialCode: "+976", minDigits: 8, maxDigits: 8 },
  { iso2: "ME", name: "Montenegro", dialCode: "+382", minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso2: "MS", name: "Montserrat", dialCode: "+1664", minDigits: 7, maxDigits: 7 },
  { iso2: "MA", name: "Morocco", dialCode: "+212", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "MZ", name: "Mozambique", dialCode: "+258", minDigits: 9, maxDigits: 9 },
  { iso2: "MM", name: "Myanmar", dialCode: "+95", minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso2: "NA", name: "Namibia", dialCode: "+264", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "NR", name: "Nauru", dialCode: "+674", minDigits: 7, maxDigits: 7 },
  { iso2: "NP", name: "Nepal", dialCode: "+977", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "NL", name: "Netherlands", dialCode: "+31", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "NC", name: "New Caledonia", dialCode: "+687", minDigits: 6, maxDigits: 6 },
  { iso2: "NZ", name: "New Zealand", dialCode: "+64", minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso2: "NI", name: "Nicaragua", dialCode: "+505", minDigits: 8, maxDigits: 8 },
  { iso2: "NE", name: "Niger", dialCode: "+227", minDigits: 8, maxDigits: 8 },
  { iso2: "NG", name: "Nigeria", dialCode: "+234", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "NU", name: "Niue", dialCode: "+683", minDigits: 4, maxDigits: 4 },
  { iso2: "KP", name: "North Korea", dialCode: "+850", minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso2: "MK", name: "North Macedonia", dialCode: "+389", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "MP", name: "Northern Mariana Islands", dialCode: "+1670", minDigits: 7, maxDigits: 7 },
  { iso2: "NO", name: "Norway", dialCode: "+47", minDigits: 8, maxDigits: 8 },
  { iso2: "OM", name: "Oman", dialCode: "+968", minDigits: 8, maxDigits: 8 },
  { iso2: "PK", name: "Pakistan", dialCode: "+92", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "PW", name: "Palau", dialCode: "+680", minDigits: 7, maxDigits: 7 },
  { iso2: "PS", name: "Palestine", dialCode: "+970", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "PA", name: "Panama", dialCode: "+507", minDigits: 7, maxDigits: 8 },
  { iso2: "PG", name: "Papua New Guinea", dialCode: "+675", minDigits: 7, maxDigits: 8 },
  { iso2: "PY", name: "Paraguay", dialCode: "+595", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "PE", name: "Peru", dialCode: "+51", minDigits: 9, maxDigits: 9 },
  { iso2: "PH", name: "Philippines", dialCode: "+63", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "PL", name: "Poland", dialCode: "+48", minDigits: 9, maxDigits: 9 },
  { iso2: "PT", name: "Portugal", dialCode: "+351", minDigits: 9, maxDigits: 9 },
  { iso2: "PR", name: "Puerto Rico", dialCode: "+1", minDigits: 10, maxDigits: 10 },
  { iso2: "QA", name: "Qatar", dialCode: "+974", minDigits: 8, maxDigits: 8 },
  { iso2: "RE", name: "Réunion", dialCode: "+262", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "RO", name: "Romania", dialCode: "+40", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "RU", name: "Russia", dialCode: "+7", minDigits: 10, maxDigits: 10 },
  { iso2: "RW", name: "Rwanda", dialCode: "+250", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "KN", name: "Saint Kitts and Nevis", dialCode: "+1869", minDigits: 7, maxDigits: 7 },
  { iso2: "LC", name: "Saint Lucia", dialCode: "+1758", minDigits: 7, maxDigits: 7 },
  { iso2: "VC", name: "Saint Vincent and the Grenadines", dialCode: "+1784", minDigits: 7, maxDigits: 7 },
  { iso2: "WS", name: "Samoa", dialCode: "+685", minDigits: 5, maxDigits: 7 },
  { iso2: "SM", name: "San Marino", dialCode: "+378", minDigits: 6, maxDigits: 10 },
  { iso2: "ST", name: "São Tomé and Príncipe", dialCode: "+239", minDigits: 7, maxDigits: 7 },
  { iso2: "SA", name: "Saudi Arabia", dialCode: "+966", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "SN", name: "Senegal", dialCode: "+221", minDigits: 9, maxDigits: 9 },
  { iso2: "RS", name: "Serbia", dialCode: "+381", minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso2: "SC", name: "Seychelles", dialCode: "+248", minDigits: 7, maxDigits: 7 },
  { iso2: "SL", name: "Sierra Leone", dialCode: "+232", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "SG", name: "Singapore", dialCode: "+65", minDigits: 8, maxDigits: 8 },
  { iso2: "SX", name: "Sint Maarten", dialCode: "+1721", minDigits: 7, maxDigits: 7 },
  { iso2: "SK", name: "Slovakia", dialCode: "+421", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "SI", name: "Slovenia", dialCode: "+386", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "SB", name: "Solomon Islands", dialCode: "+677", minDigits: 5, maxDigits: 7 },
  { iso2: "SO", name: "Somalia", dialCode: "+252", minDigits: 7, maxDigits: 9, stripLeadingZero: true },
  { iso2: "ZA", name: "South Africa", dialCode: "+27", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "KR", name: "South Korea", dialCode: "+82", minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso2: "SS", name: "South Sudan", dialCode: "+211", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "ES", name: "Spain", dialCode: "+34", minDigits: 9, maxDigits: 9 },
  { iso2: "LK", name: "Sri Lanka", dialCode: "+94", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "SD", name: "Sudan", dialCode: "+249", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "SR", name: "Suriname", dialCode: "+597", minDigits: 6, maxDigits: 7 },
  { iso2: "SE", name: "Sweden", dialCode: "+46", minDigits: 7, maxDigits: 10, stripLeadingZero: true },
  { iso2: "CH", name: "Switzerland", dialCode: "+41", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "SY", name: "Syria", dialCode: "+963", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "TW", name: "Taiwan", dialCode: "+886", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "TJ", name: "Tajikistan", dialCode: "+992", minDigits: 9, maxDigits: 9 },
  { iso2: "TZ", name: "Tanzania", dialCode: "+255", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "TH", name: "Thailand", dialCode: "+66", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "TL", name: "Timor-Leste", dialCode: "+670", minDigits: 7, maxDigits: 8 },
  { iso2: "TG", name: "Togo", dialCode: "+228", minDigits: 8, maxDigits: 8 },
  { iso2: "TO", name: "Tonga", dialCode: "+676", minDigits: 5, maxDigits: 7 },
  { iso2: "TT", name: "Trinidad and Tobago", dialCode: "+1868", minDigits: 7, maxDigits: 7 },
  { iso2: "TN", name: "Tunisia", dialCode: "+216", minDigits: 8, maxDigits: 8 },
  { iso2: "TR", name: "Turkey", dialCode: "+90", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "TM", name: "Turkmenistan", dialCode: "+993", minDigits: 8, maxDigits: 8 },
  { iso2: "TC", name: "Turks and Caicos Islands", dialCode: "+1649", minDigits: 7, maxDigits: 7 },
  { iso2: "TV", name: "Tuvalu", dialCode: "+688", minDigits: 5, maxDigits: 6 },
  { iso2: "UG", name: "Uganda", dialCode: "+256", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "UA", name: "Ukraine", dialCode: "+380", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "AE", name: "United Arab Emirates", dialCode: "+971", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "GB", name: "United Kingdom", dialCode: "+44", minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso2: "US", name: "United States", dialCode: "+1", minDigits: 10, maxDigits: 10 },
  { iso2: "UY", name: "Uruguay", dialCode: "+598", minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso2: "VI", name: "U.S. Virgin Islands", dialCode: "+1340", minDigits: 7, maxDigits: 7 },
  { iso2: "UZ", name: "Uzbekistan", dialCode: "+998", minDigits: 9, maxDigits: 9 },
  { iso2: "VU", name: "Vanuatu", dialCode: "+678", minDigits: 5, maxDigits: 7 },
  { iso2: "VA", name: "Vatican City", dialCode: "+379", minDigits: 6, maxDigits: 10 },
  { iso2: "VE", name: "Venezuela", dialCode: "+58", minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso2: "VN", name: "Vietnam", dialCode: "+84", minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso2: "YE", name: "Yemen", dialCode: "+967", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "ZM", name: "Zambia", dialCode: "+260", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso2: "ZW", name: "Zimbabwe", dialCode: "+263", minDigits: 9, maxDigits: 9, stripLeadingZero: true },
];

export const COUNTRIES: readonly Country[] = RAW_COUNTRIES.map((entry) => {
  const dialDigits = entry.dialCode.replace(/\D/g, "");
  const fallbackMin = Math.max(4, 7 - dialDigits.length);
  const fallbackMax = Math.min(14, 15 - dialDigits.length);

  return {
    iso2: entry.iso2,
    name: entry.name,
    dialCode: entry.dialCode,
    flag: isoToFlagEmoji(entry.iso2),
    minDigits: entry.minDigits ?? fallbackMin,
    maxDigits: entry.maxDigits ?? fallbackMax,
    stripLeadingZero: entry.stripLeadingZero,
  };
});

export const DEFAULT_COUNTRY: Country =
  COUNTRIES.find((c) => c.iso2 === "IN") || COUNTRIES[0];

export type BuildPhoneResult =
  | { ok: true; e164: string; nationalNumber: string }
  | { ok: false; error: string };

const E164_STRICT_REGEX = /^\+[1-9]\d{6,14}$/;

/**
 * Strips harmless formatting characters, validates national number digits for the
 * selected country, and composes a strict E.164 phone string without throwing.
 */
export function buildE164PhoneNumber(
  country: Country,
  rawLocalInput: string
): BuildPhoneResult {
  if (typeof rawLocalInput !== "string") {
    return { ok: false, error: "Please enter a valid mobile number." };
  }

  const trimmed = rawLocalInput.trim();
  if (!trimmed) {
    return { ok: false, error: "Please enter your mobile number." };
  }

  // Remove only harmless separators (spaces, hyphens, parentheses, dots)
  const withoutFormatting = trimmed.replace(/[\s\-().]/g, "");

  if (withoutFormatting.startsWith("+")) {
    return {
      ok: false,
      error: "Select your country from the list and enter only your local number without +.",
    };
  }

  if (!/^\d+$/.test(withoutFormatting)) {
    return {
      ok: false,
      error: "Please enter digits only for your local mobile number.",
    };
  }

  let nationalDigits = withoutFormatting;
  if (country.stripLeadingZero && nationalDigits.startsWith("0")) {
    nationalDigits = nationalDigits.replace(/^0+/, "");
  }

  if (!nationalDigits || /^0+$/.test(nationalDigits)) {
    return { ok: false, error: "Please enter a valid mobile number." };
  }

  if (nationalDigits.length < country.minDigits || nationalDigits.length > country.maxDigits) {
    const expectedRange =
      country.minDigits === country.maxDigits
        ? `${country.minDigits}-digit`
        : `${country.minDigits}–${country.maxDigits} digit`;

    return {
      ok: false,
      error: `Please enter a valid ${expectedRange} ${country.name} (${country.dialCode}) mobile number.`,
    };
  }

  const dialDigits = country.dialCode.replace(/\D/g, "");
  if (!dialDigits || dialDigits.startsWith("0")) {
    return { ok: false, error: "Selected country code is invalid." };
  }

  const e164 = `+${dialDigits}${nationalDigits}`;
  if (!E164_STRICT_REGEX.test(e164)) {
    return { ok: false, error: "Please enter a valid mobile number." };
  }

  return { ok: true, e164, nationalNumber: nationalDigits };
}
