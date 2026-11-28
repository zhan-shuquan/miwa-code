// Display context only. Business dates continue to use the ERP Asia/Tokyo rules.
const countries = { JP: '日本', Japan: '日本', 日本: '日本', CN: '中国', China: '中国', 中国: '中国' };
const regions = {
  东京: ['日本', '東京', 'Asia/Tokyo'], 東京: ['日本', '東京', 'Asia/Tokyo'],
  千叶: ['日本', '千葉', 'Asia/Tokyo'], 千葉: ['日本', '千葉', 'Asia/Tokyo'],
  福建: ['中国', '福建', 'Asia/Shanghai'], 上海: ['中国', '上海', 'Asia/Shanghai']
};
function validZone(value) {
  try { if (!value) return null; new Intl.DateTimeFormat('en', {timeZone:value}); return value; } catch { return null; }
}
export function resolveLocalEnvironment(user = {}, defaults = {}) {
  const region = String(user.cityName || user.locationName || '').trim();
  const known = regions[region];
  const zone = known?.[2] || validZone(user.timeZone) || validZone(Intl.DateTimeFormat().resolvedOptions().timeZone) || 'UTC';
  const country = known?.[0] || countries[user.countryName || user.country] || ({'Asia/Tokyo':'日本','Asia/Shanghai':'中国'}[zone]) || '';
  const city = known?.[1] || region;
  const defaultRegion = regions[defaults.cityName || defaults.locationName]?.[1] || defaults.cityName || defaults.locationName;
  // Default coordinates belong to a place, not to every employee.
  const matchingDefaults = city && city === defaultRegion && zone === defaults.timeZone ? defaults : {};
  const coordinate = (value, limit) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= limit ? Number(value) : null;
  return {
    ...user, countryName:country, locationName:city, cityName:city, timeZone:zone,
    locationLabel: city ? (country ? `${country}・${city}` : city) : '地区未确认',
    latitude:coordinate(user.latitude ?? matchingDefaults.latitude,90), longitude:coordinate(user.longitude ?? matchingDefaults.longitude,180)
  };
}
