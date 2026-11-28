import { preprocessSvgPlaques } from './plaques';

jest.mock('./SVGPlaqueCard', () => ({ plaqueMeasurements: {} }));

const plaque = (id, eventName, expiryDate = 'Permanent', type = 'mmb') => ({
  id, eventName, expiryDate, type,
  beneficiary: 'Beneficiary', sponsor: 'Sponsor',
  requestDate: '01/01/2026', locations: ['JMT', 'DTT'], showOnTv: true,
  beneficiaryTextSize: 30, sponsorTextSize: 20, dateStringSize: 10,
  searchTerms: [],
});

const displayedIds = (location, plaques) =>
  preprocessSvgPlaques(2, 2, location, ['mmb', 'rebirth'], plaques)
    .flatMap(page => page.ids);

describe('JMT assembly plaques', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 8, 29));
  });

  afterEach(() => jest.useRealTimers());

  test('excludes permanent, temporary, and other assembly plaques', () => {
    const plaques = [
      plaque(1, 'ELR 2026'),
      plaque(2, ''),
      plaque(3, '', '01/01/9999'),
      plaque(4, 'ELR 2025'),
      plaque(5, ' elr 2026 ', '01/01/9999', 'rebirth'),
    ];
    expect(displayedIds('JMT', plaques)).toEqual([1, 5]);
    expect(displayedIds('DTT', plaques)).toEqual([1, 2, 3, 4, 5]);
  });

  test('does not fall back to ordinary plaques when no ELR 2026 plaques exist', () => {
    expect(displayedIds('JMT', [plaque(1, ''), plaque(2, 'ELR 2025')]))
      .toEqual([]);
  });
});
