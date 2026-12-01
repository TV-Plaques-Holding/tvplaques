import { plaqueMeasurements } from './SVGPlaqueCard';

export const NUM_ROWS = 2;

export function isPlaqueAllowedAtLocation(plaque, location) {
  return (
    location !== 'JMT' ||
    (plaque.eventName || '').trim().toLowerCase() === 'elr 2026'
  );
}

function isPlaqueExpired(currentDate, start, end) {
  const beginDate = new Date(start);
  const endDate = new Date(end);
  const plaqueStarted = isNaN(beginDate) || beginDate <= currentDate;
  const plaqueNotExpired = isNaN(endDate) || currentDate <= endDate;

  return plaqueStarted && plaqueNotExpired;
}

export function CreatePlaquePages(plaques, imagesPerRow, rows, type, pageOffset) {
  const imagesPerPage = imagesPerRow * rows;
  let pages = [];
  let i = 0;
  for (; i < Math.floor(plaques.length / imagesPerPage); i++) {
    const plaqueOnPage = plaques.slice(i * imagesPerPage, (i + 1) * imagesPerPage);
    const page = {
      index: pageOffset + i,
      plaques: plaqueOnPage,
      type: type,
      rows: rows,
      ids: plaqueOnPage.map((p) => p.id),
      searchTerms: plaqueOnPage.map((p) => p.searchTerms).flat(),
    };
    pages.push(page);
  }

  if (plaques.length > i * imagesPerPage) {
    const plaqueOnPage = plaques.slice(i * imagesPerPage);
    const paddingLen = imagesPerPage - plaqueOnPage.length;
    const padding = Array(paddingLen).fill(createPadItem(type));
    const page = {
      index: pageOffset + i,
      plaques: plaqueOnPage.concat(padding),
      type: type,
      rows: rows,
      ids: plaqueOnPage.map((p) => p.id),
      searchTerms: plaqueOnPage.map((p) => p.searchTerms).flat(),
    };
    pages.push(page);
  }

  return pages;
}

const createPadItem = (type) => ({
  id: null,
  beneficiary: '',
  sponsor: '',
  type: type,
  requestDate: '',
  expiryDate: '',
  searchTerms: [],
  mediaFiles: [],
  eventName: '',
  location: [],
  searchable: false,
});

function compareDates(plaque1, plaque2) {
  const date1 = plaque1.requestDate;
  const date2 = plaque2.requestDate;

  const [mm1, dd1, yyyy1] = date1.split('/');
  const [mm2, dd2, yyyy2] = date2.split('/');

  const d1 = new Date(yyyy1, mm1 - 1, dd1);
  const d2 = new Date(yyyy2, mm2 - 1, dd2);

  if (d1 > d2) {
    return -1;
  } else if (d1 < d2) {
    return 1;
  } else {
    return 0;
  }
}

export function preprocessSvgPlaques(
  singleRowImagesPerRow,
  doubleRowImagesPerRow,
  location,
  types,
  plaquesOnFile,
  useConfigOrder = false
) {
  // Produce the current date at 00:00 (without current time).
  const currentDate = new Date(new Date().toDateString());

  // Full-height, mixed-type photo booth rows, including Dharma Assembly plaques.
  if (location?.toLowerCase() === 'photobooth') {
    // Keep the original date rules and ignore temple/show-on-TV restrictions.
    // Event names do not affect eligibility.
    const plaques = plaquesOnFile
      .filter((p) => {
        if (!p.requestDate || !p.expiryDate) return false;
        return (
          p.expiryDate.toLowerCase() === 'permanent' ||
          !(new Date(p.expiryDate) < currentDate)
        );
      })
      .sort((x, y) => new Date(y.requestDate) - new Date(x.requestDate));

    const imagesPerPage = Math.max(1, singleRowImagesPerRow || 1);
    let pages = [];
    // Lightweight page metadata only; fonts and plaque DOM are created on demand.
    // Include the last partial row, without blank plaques or a page limit.
    for (let offset = 0; offset < plaques.length; offset += imagesPerPage) {
      const plaqueOnPage = plaques.slice(offset, offset + imagesPerPage);
      pages.push({
        index: pages.length,
        plaques: plaqueOnPage,
        type: plaqueOnPage[0].type,
        rows: 1,
        ids: plaqueOnPage.map((p) => p.id),
        searchTerms: plaqueOnPage.map((p) => p.searchTerms).flat(),
      });
    }
    return pages;
  }

  // filter out expired plaques, order plaques from newest to oldest, and calculate font sizes
  let plaques = plaquesOnFile
    .filter((p) => {
      if (!isPlaqueAllowedAtLocation(p, location)) {
        return false;
      }
      // do not accept plaques that do not have a request date or expiry date.
      if (
        p.requestDate == null ||
        p.requestDate.length == 0 ||
        p.expiryDate == null ||
        p.expiryDate.length == 0
      ) {
        return false;
      }

      return isPlaqueExpired(currentDate, p.requestDate, p.expiryDate);
    })
    .slice()
    .sort(compareDates)
    .map(addFontSizes);

  let regularPlaquesRowsPerPage = 2;

  // regular plaque view apply temple location filter and show on TV filter.
  plaques = plaques
    .filter((p) => p.locations.includes(location))
    .filter((p) => p.showOnTv == null || p.showOnTv == true);

  let selected = [];

  // Preserve main's v2 config-driven type ordering when enabled
  if (useConfigOrder) {
    for (const typeKey of types) {
      const isWide = typeKey === 'wmmb' || typeKey === 'wrebirth';
      const rows = isWide ? 1 : regularPlaquesRowsPerPage;
      const perRow = isWide
        ? singleRowImagesPerRow
        : rows === 2
        ? doubleRowImagesPerRow
        : singleRowImagesPerRow;
      const filteredByType = plaques.filter((p) => p.type === typeKey);
      selected = selected.concat(
        CreatePlaquePages(filteredByType, perRow, rows, typeKey, selected.length)
      );
    }
    return selected;
  }

  if (types.includes('mmb')) {
    const mmbPlaques = plaques.filter((p) => p.type === 'mmb');
    const existingPagesLen = selected.length;
    selected = selected.concat(
      CreatePlaquePages(
        mmbPlaques,
        regularPlaquesRowsPerPage == 2 ? doubleRowImagesPerRow : singleRowImagesPerRow,
        regularPlaquesRowsPerPage,
        'mmb',
        existingPagesLen
      )
    );
  }

  if (types.includes('rebirth')) {
    const rebirthPlaques = plaques.filter((p) => p.type === 'rebirth');
    const existingPagesLen = selected.length;
    selected = selected.concat(
      CreatePlaquePages(
        rebirthPlaques,
        regularPlaquesRowsPerPage == 2 ? doubleRowImagesPerRow : singleRowImagesPerRow,
        regularPlaquesRowsPerPage,
        'rebirth',
        existingPagesLen
      )
    );
  }

  if (types.includes('ayw')) {
    const wishPlaques = plaques.filter((p) => p.type === 'ayw');
    const existingPagesLen = selected.length;
    selected = selected.concat(
      CreatePlaquePages(
        wishPlaques,
        regularPlaquesRowsPerPage == 2 ? doubleRowImagesPerRow : singleRowImagesPerRow,
        regularPlaquesRowsPerPage,
        'ayw',
        existingPagesLen
      )
    );
  }

  if (types.includes('wmmb')) {
    const wmmbPlaques = plaques.filter((p) => p.type === 'wmmb').map(addFontSizes);
    const existingPagesLen = selected.length;
    selected = selected.concat(
      CreatePlaquePages(wmmbPlaques, singleRowImagesPerRow, 1, 'wmmb', existingPagesLen)
    );
  }

  if (types.includes('wrebirth')) {
    const wRebirthPlaques = plaques.filter((p) => p.type === 'wrebirth').map(addFontSizes);
    const existingPagesLen = selected.length;
    selected = selected.concat(
      CreatePlaquePages(wRebirthPlaques, singleRowImagesPerRow, 1, 'wrebirth', existingPagesLen)
    );
  }

  return selected;
}

export function processSearchResults(singleRowImagesPerRow, doubleRowImagesPerRow, results) {
  const currentDate = new Date(new Date().toDateString());

  let plaques = results
    .filter((p) => {
      if (
        p.requestDate == null ||
        p.requestDate.length == 0 ||
        p.expiryDate == null ||
        p.expiryDate.length == 0
      ) {
        return false;
      }

      return isPlaqueExpired(currentDate, p.requestDate, p.expiryDate);
    })
    .slice()
    .sort(compareDates)
    .map(addFontSizes);

  let regularPlaquesRowsPerPage = 2;
  let selected = [];

  const mmbPlaques = plaques.filter((p) => p.type === 'mmb');
  selected = selected.concat(
    CreatePlaquePages(
      mmbPlaques,
      regularPlaquesRowsPerPage == 2 ? doubleRowImagesPerRow : singleRowImagesPerRow,
      regularPlaquesRowsPerPage,
      'mmb',
      selected.length
    )
  );

  const rebirthPlaques = plaques.filter((p) => p.type === 'rebirth');
  selected = selected.concat(
    CreatePlaquePages(
      rebirthPlaques,
      regularPlaquesRowsPerPage == 2 ? doubleRowImagesPerRow : singleRowImagesPerRow,
      regularPlaquesRowsPerPage,
      'rebirth',
      selected.length
    )
  );

  const wishPlaques = plaques.filter((p) => p.type === 'ayw');
  selected = selected.concat(
    CreatePlaquePages(
      wishPlaques,
      regularPlaquesRowsPerPage == 2 ? doubleRowImagesPerRow : singleRowImagesPerRow,
      regularPlaquesRowsPerPage,
      'ayw',
      selected.length
    )
  );

  const wmmbPlaques = plaques.filter((p) => p.type === 'wmmb').map(addFontSizes);
  selected = selected.concat(
    CreatePlaquePages(wmmbPlaques, singleRowImagesPerRow, 1, 'wmmb', selected.length)
  );

  const wRebirthPlaques = plaques.filter((p) => p.type === 'wrebirth').map(addFontSizes);
  selected = selected.concat(
    CreatePlaquePages(wRebirthPlaques, singleRowImagesPerRow, 1, 'wrebirth', selected.length)
  );

  return selected;
}

let textMeasurementObj = null;

const SENTENCE_WORDS = new Set([
  'i', 'me', 'my', 'we', 'our', 'he', 'him', 'his', 'she', 'her', 'they', 'them', 'their',
  'who', 'whom', 'whose', 'which', 'that', 'what',
  'is', 'am', 'are', 'was', 'were', 'be', 'being', 'been',
  'have', 'has', 'had', 'do', 'does', 'did',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'wish', 'wishes', 'wishing', 'passed', 'away', 'came', 'come', 'went', 'go', 'gone',
  'died', 'killed', 'struck', 'murdered', 'born',
  'get', 'gets', 'getting', 'got', 'allows', 'allowed', 'allowing',
  'preventing', 'obstructing', 'help', 'helping', 'remove', 'removing',
  'meet', 'support', 'protect', 'cure', 'bless', 'improve', 'improving', 'cultivate', 'cultivation',
  'while', 'because', 'since', 'although', 'so', 'where', 'when', 'if',
]);

const NAME_PARTICLES = new Set([
  'de', 'del', 'da', 'di', 'la', 'las', 'los', 'von', 'van', 'den', 'der', 'bin', 'bte', 'al', 'y',
]);

function countCjkCharacters(text) {
  const matches = text.match(/[\u4e00-\u9fff\uac00-\ud7af\u3040-\u30ff]/g);
  return matches ? matches.length : 0;
}

function getBracketRanges(text) {
  const OPEN_BRACKETS = '([（【［{';
  const CLOSE_BRACKETS = ')]）】］}';
  const ranges = [];
  const stack = [];
  for (let idx = 0; idx < text.length; idx++) {
    const ch = text[idx];
    if (OPEN_BRACKETS.includes(ch)) {
      stack.push([ch, idx]);
    } else if (CLOSE_BRACKETS.includes(ch)) {
      if (stack.length > 0) {
        const [, openIdx] = stack.pop();
        ranges.push([openIdx, idx]);
      }
    }
  }
  return ranges;
}

function isInsideBrackets(idx, bracketRanges) {
  for (const [start, end] of bracketRanges) {
    if (start < idx && idx < end) {
      return true;
    }
  }
  return false;
}

function formatCjkText(text) {
  const trimmed = text.trim();
  const totalLen = trimmed.length;
  if (totalLen <= 10) {
    return text;
  }

  // Look for natural punctuation break points: ，, 、。.;；!！?？:： or whitespace
  const puncRegex = /[，,、。.;；!！?？:：\s]/g;
  let match;
  let bestSplit = null;
  let bestDist = Infinity;
  const target = totalLen / 2;

  while ((match = puncRegex.exec(trimmed)) !== null) {
    const idx = match.index + match[0].length;
    const l1 = trimmed.slice(0, idx).trim();
    const l2 = trimmed.slice(idx).trim();
    if (l1.length >= 4 && l2.length >= 4) {
      const dist = Math.abs(l1.length - target);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplit = [l1, l2];
      }
    }
  }

  if (bestSplit) {
    return bestSplit[0] + '\n' + bestSplit[1];
  }

  // If no punctuation found, split at midpoint
  const mid = Math.floor(totalLen / 2);
  return trimmed.slice(0, mid) + '\n' + trimmed.slice(mid);
}

function isLikelyPersonName(text) {
  if (/[.!?]$/.test(text)) {
    return false;
  }
  const words = text.split(/\s+/);
  const tokens = words.map((w) => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
  if (tokens.some((t) => SENTENCE_WORDS.has(t))) {
    return false;
  }
  const nonParticles = words.filter((w) => !NAME_PARTICLES.has(w.toLowerCase()));
  if (nonParticles.length > 5) {
    return false;
  }
  return words.every((w) => {
    const firstChar = w[0];
    return (
      firstChar === firstChar.toUpperCase() ||
      NAME_PARTICLES.has(w.toLowerCase()) ||
      w.includes('-')
    );
  });
}

export function formatBeneficiaryText(text) {
  if (!text || typeof text !== 'string') {
    return text;
  }
  if (text.includes('\n')) {
    return text;
  }

  const trimmed = text.trim();
  const totalLen = trimmed.length;
  const cjkCount = countCjkCharacters(trimmed);

  // 1. CJK Text logic:
  // If text is primarily Chinese/Korean and has > 10 characters, it is a sentence/wish, break it into 2 lines
  if (cjkCount > 10 && cjkCount / totalLen >= 0.5) {
    return formatCjkText(trimmed);
  }

  // 2. Trailing bracket rule:
  const trailingBracketMatch = trimmed.match(/^(.*?)\s*([\(（\[【][^\)）\]】]+[\)）\]】])$/);
  if (trailingBracketMatch) {
    const prefix = trailingBracketMatch[1].trim();
    const bracketPart = trailingBracketMatch[2].trim();
    const prefixBrackets = getBracketRanges(prefix);
    if (prefix.length >= 10 && totalLen >= 22 && prefixBrackets.length === 0) {
      return prefix + '\n' + bracketPart;
    }
  }

  // 3. Person Name Check:
  // Standard proper names without brackets stay on 1 line unless super long (> 42 chars)
  const bracketRanges = getBracketRanges(trimmed);
  if (bracketRanges.length === 0 && isLikelyPersonName(trimmed) && totalLen <= 42) {
    return text;
  }

  if (totalLen < 26) {
    return text;
  }

  // 4. Candidate break positions outside brackets: whitespace or hyphens
  const candidateIndices = [];
  for (let idx = 0; idx < trimmed.length; idx++) {
    const ch = trimmed[idx];
    if (/\s/.test(ch) || (ch === '-' && idx > 0 && idx < trimmed.length - 1)) {
      if (!isInsideBrackets(idx, bracketRanges)) {
        candidateIndices.push(idx);
      }
    }
  }

  if (candidateIndices.length === 0) {
    return text;
  }

  // Best 2-line split outside brackets
  let best2 = null;
  let bestDiff = Infinity;
  for (const idx of candidateIndices) {
    let l1, l2;
    if (/\s/.test(trimmed[idx])) {
      l1 = trimmed.slice(0, idx).trim();
      l2 = trimmed.slice(idx + 1).trim();
    } else {
      l1 = trimmed.slice(0, idx).trim();
      l2 = trimmed.slice(idx).trim();
    }
    const len1 = l1.length;
    const len2 = l2.length;
    const minL = Math.min(len1, len2);
    const maxL = Math.max(len1, len2);
    if (minL < 5 || minL / maxL < 0.4) {
      continue;
    }
    const diff = Math.abs(len1 - len2);
    if (diff < bestDiff) {
      bestDiff = diff;
      best2 = [l1, l2];
    }
  }

  // Best 3-line split if long (> 55 chars)
  let best3 = null;
  if (totalLen > 55 && candidateIndices.length >= 2) {
    let bestVar = Infinity;
    const target3 = totalLen / 3;
    for (let i = 0; i < candidateIndices.length - 1; i++) {
      for (let j = i + 1; j < candidateIndices.length; j++) {
        const idx1 = candidateIndices[i];
        const idx2 = candidateIndices[j];
        const l1 = trimmed.slice(0, idx1).trim();
        const l2 = trimmed.slice(idx1 + 1, idx2).trim();
        const l3 = trimmed.slice(idx2 + 1).trim();
        const lens = [l1.length, l2.length, l3.length];
        const minL = Math.min(...lens);
        const maxL = Math.max(...lens);
        if (minL < 6 || minL / maxL < 0.45) {
          continue;
        }
        const variance = lens.reduce((sum, l) => sum + Math.pow(l - target3, 2), 0);
        if (variance < bestVar) {
          bestVar = variance;
          best3 = [l1, l2, l3];
        }
      }
    }
  }

  if (totalLen > 55 && best3) {
    return best3.join('\n');
  } else if (best2) {
    return best2.join('\n');
  } else if (best3) {
    return best3.join('\n');
  } else {
    return text;
  }
}

export function addFontSizes(plaque) {
  const beneficiaryTextFontFamily = '"Playfair Display", Kaiti, "Gowun Batang"';
  const sponsorTextFontFamily = '"Playfair Display", Kaiti, "Gowun Batang"';
  const dateStringFontFamily = 'Roboto';

  const dateString = genDateString(plaque);
  const measurements = plaqueMeasurements[plaque.type];

  if (measurements == null) {
    return { ...plaque, dateString };
  }

  const beneficiary = formatBeneficiaryText(plaque.beneficiary);

  let beneficiaryTextSize = measurements.beneficiary.defaultFontSize;
  if (beneficiary) {
    beneficiaryTextSize = calculateFontSize(
      beneficiary,
      measurements.beneficiary.width * 0.92,
      measurements.beneficiary.height,
      measurements.beneficiary.defaultFontSize,
      beneficiaryTextFontFamily
    );
  }

  let sponsorTextSize = measurements.sponsor.defaultFontSize;
  if (plaque.sponsor) {
    sponsorTextSize = calculateFontSize(
      plaque.sponsor,
      measurements.sponsor.width,
      measurements.sponsor.height,
      measurements.sponsor.defaultFontSize,
      sponsorTextFontFamily
    );
  }

  let dateStringSize = measurements.dateString.defaultFontSize;
  if (dateString) {
    dateStringSize = calculateFontSize(
      dateString,
      measurements.dateString.width * 0.88,
      measurements.dateString.height,
      measurements.dateString.defaultFontSize,
      dateStringFontFamily
    );
  }

  return {
    ...plaque,
    dateString,
    beneficiary,
    beneficiaryTextSize,
    sponsorTextSize,
    dateStringSize,
  };
}

function calculateFontSize(inStr, maxWidth, maxHeight, startingFontSize, fontFamily) {
  let fontSize = startingFontSize;

  if (textMeasurementObj == null) {
    textMeasurementObj = document.createElement('span');
    textMeasurementObj.style.visibility = 'hidden';
    textMeasurementObj.style.position = 'fixed';
    textMeasurementObj.style.top = '-9999px';
    textMeasurementObj.style.left = '-9999px';
    textMeasurementObj.style.pointerEvents = 'none';
    document.body.appendChild(textMeasurementObj);
  }

  textMeasurementObj.style.fontFamily = fontFamily;
  textMeasurementObj.style.fontSize = `${fontSize}px`;
  textMeasurementObj.innerText = inStr;

  while (
    fontSize > 1 &&
    (textMeasurementObj.offsetWidth >= maxWidth || textMeasurementObj.offsetHeight >= maxHeight)
  ) {
    fontSize--;
    textMeasurementObj.style.fontSize = `${fontSize}px`;
  }
  return fontSize;
}

function genDateString(plaque) {
  if (plaque.eventName) {
    let eventName = plaque.eventName.trim();
    // Shorten Medicine Master Buddha to standard temple abbreviation MMB
    // so the event title fits cleanly in the plaque box at a readable font size.
    if (/medicine master buddha/i.test(eventName)) {
      eventName = eventName.replace(/medicine master buddha/gi, 'MMB');
    }
    return eventName;
  }

  if (plaque.expiryDate && plaque.expiryDate.toLowerCase() === 'permanent') {
    return `P${plaque.id}`;
  }

  if (plaque.requestDate || plaque.expiryDate) {
    return `${plaque.requestDate}-${plaque.expiryDate}`;
  }

  return '';
}

export function getAutocompleteOptions(plaquesOnFile) {
  const forbiddenSearchTerms = [
    /Depression/,
    /Manic/,
    /Gambling/,
    /Paranoia/,
    /Creditor/,
    /Anxiety/,
    /Cancer/,
  ];
  let searchTerms = new Set(plaquesOnFile.map((p) => [p.beneficiary, p.sponsor]).flat());
  console.log(
    `found ${searchTerms.size} search terms from beneficairy and sponsor texts of plaques`
  );

  const options = Array.from(searchTerms).filter((t) => {
    if (t == null) return false;
    for (let i = 0; i < forbiddenSearchTerms.length; i++) {
      if (forbiddenSearchTerms[i].exec(t)) {
        return false;
      }
    }

    return true;
  });

  console.log(`${options.length} filtered search terms, first five are`, options.slice(0, 5));

  return options;
}