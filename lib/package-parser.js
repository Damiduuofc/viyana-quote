// Format straightforward package quotes without waiting for the AI provider.
const priceLine = /^(?:(?:package\s+price|price|rate|per\s+person)\s*[:=]?\s*)?(?:lkr\s*|rs\.?\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s*(?:\/=|\/-|lkr|rupees))?(?:\s*(?:per\s+(?:person|head|pax)|\/\s*(?:person|head|pax)))?$/i;
const otherPrice = /\b(?:lkr|rs\.?)\s*\d|\d\s*(?:\/=|\/-|\b(?:lkr|rupees)\b)|(?:price|cost|total|rate)\s*[:=]\s*\d/i;
const aliases = [
  [/^egg\s+(?:fried\s+rice|ෆ්‍රයිඩ්\s+රයිස්)\s+(?:srinhoppers|string\s*hoppers)$/iu, 'Egg Fried Rice & String Hoppers'],
  [/^egg\s+ෆ්‍රයිඩ්\s+රයිස්$/iu, 'Egg Fried Rice'],
  [/^devil(?:l)?ed\s+chicken$/i, 'Devilled Chicken'],
  [/^fish\s+(?:ඇඹුල්\s*තියල්|ambul\s+thiyal)$/iu, 'Fish Ambul Thiyal'],
  [/^brinjal\s+moju$/i, 'Brinjal Moju'],
  [/^potato\s+milk\s+gravy$/i, 'Potato Milk Gravy'],
  [/^coconut\s+kunisso\s+sambal$/i, 'Coconut & Kunisso Sambol'],
  [/^watalap(?:p)?am$|^watalappan$/i, 'Watalappan'],
];
const headings = /^(main course|salads(?:\s*&\s*accompaniments)?|accompaniments|desserts?|beverages|drinks|soup|traditional items)\s*:?$/i;
const menuHeading = /^(?:buffet|lunch|dinner|breakfast)\s+menu\s*:?$/i;
const title = (s) => s.replace(/\b[a-z][a-z'-]*/gi, (w, offset) =>
  offset && /^(a|an|and|in|of|or|the|with)$/i.test(w) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1));

function category(line) {
  if (/\b(?:dessert|watalap\w+|pudding|ice cream|jelly|cake|fruit salad)\b/i.test(line)) return 'Dessert';
  if (/\b(?:tea|coffee|juice|beverage)\b/i.test(line)) return 'Beverages';
  if (/\bsoup\b/i.test(line)) return 'Soup';
  if (/\b(?:samb[oa]l|salad|chutney|papadam)\b/i.test(line)) return 'Salads & Accompaniments';
  return 'Main Course';
}

export function parsePackage(text) {
  const lines = text.split(/\r?\n/).map((s) => s.trim().replace(/^[-*•]\s+/, '')).filter(Boolean);
  const match = (lines.at(-1) || '').match(priceLine);
  if (!match || lines.length < 2) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  if (!(amount > 0) || !Number.isFinite(amount)) return null;
  lines.pop();
  if (lines.some((s) => priceLine.test(s) || otherPrice.test(s))) return null;

  const client = {}, sections = [], includes = [], notes = [];
  let heading = '', menuTitle = 'Buffet Menu';
  for (const line of lines) {
    const field = line.match(/^(prepared for|client|event date|event|occasion|venue|contact(?: no\.?)?|(?:no\.? of )?guests|pax|notes?)\s*:\s*(.+)$/i);
    if (field) {
      const label = field[1].toLowerCase();
      const key = ({'prepared for':'prepared_for', client:'prepared_for', 'event date':'event_date', event:'event', occasion:'event', venue:'venue'})[label];
      if (key) client[key] = field[2];
      else if (label.startsWith('contact')) client.contact = field[2];
      else if (label.startsWith('note')) notes.push(field[2]);
      else client.guests = field[2];
      continue;
    }
    if (menuHeading.test(line)) { menuTitle = title(line.replace(/:$/, '')); continue; }
    const section = line.match(headings);
    if (section) { heading = title(section[1]); continue; }
    if (/^(?:includes?|included|package includes)\s*:/i.test(line)) { includes.push(line.replace(/^[^:]+:\s*/, '')); continue; }
    if (/\b(?:cutlery|crockery|stewards?|serving staff)\b/i.test(line)) {
      includes.push(/^plate\s+glass\s+with\s+all\s+cutlery\s+with\s+stuart$/i.test(line)
        ? 'Plates, Glasses, All Cutlery and Steward Service' : title(line));
      continue;
    }
    const alias = aliases.find(([pattern]) => pattern.test(line));
    if (!alias && (!/\b(?:rice|hoppers?|curry|gravy|chicken|fish|moju|brinjal|potato|samb[oa]l|soup|salad|beef|pork|prawns?|dhal|noodles?|pudding|cake|tea|dessert|juice|kiribath|sweets?)\b|[඀-෿]/i.test(line) || /\d/.test(line))) return null;
    const name = alias?.[1] || title(line);
    const sectionName = heading || category(name);
    if (sections.at(-1)?.title !== sectionName) sections.push({ title: sectionName, items: [] });
    sections.at(-1).items.push({ name });
  }
  if (!sections.length) return null;
  return { client, menu_title: menuTitle, sections, pricing: { type: 'per_person', per_person_price: amount }, includes, notes };
}
