/** About when the sun comes up on New Year's Day, in hours, by the city that names the time zone. Nobody is asked where they are. */
const CITIES: [hour: number, cities: string][] = [
  [5.2, 'Johannesburg Maputo Harare Maseru Mbabane Blantyre Recife Maceio Bahia Fortaleza Sao_Paulo Campo_Grande Cuiaba Noumea Tahiti Brisbane'],
  [5.7, 'Buenos_Aires Montevideo Lima Luanda Lusaka Lubumbashi Kinshasa Jakarta Makassar Hobart Reunion Jayapura Mauritius'],
  [6, 'Melbourne Adelaide Auckland Asuncion La_Paz Belem Manaus Bogota Guyana Costa_Rica Tegucigalpa Managua Broken_Hill'],
  [6.5, 'Santiago Panama Bamako Accra Abidjan Cordoba Guatemala El_Salvador Guayaquil Caracas Port_of_Spain Puerto_Rico Barbados Jamaica Port-au-Prince Riyadh Qatar Kuwait Manila Ho_Chi_Minh Saigon Phnom_Penh Colombo Kolkata Calcutta Yangon Dhaka Jerusalem Beirut Kampala Nairobi Addis_Ababa Darwin Guam'],
  [7, 'Lagos Cairo Honolulu Tirane Skopje'],
  [7.5, 'Athens Rome Malta Belgrade Budapest Zagreb Sarajevo Tunis Casablanca Dakar Kuala_Lumpur Singapore Amman Damascus Tashkent Seoul Cancun Mexico_City Monterrey New_York Chicago Denver Phoenix Bucharest'],
  [8, 'Toronto Tripoli Halifax Detroit Indianapolis Louisville St_Johns Algiers Havana Baku Boise'],
  [8.6, 'Paris Madrid Brussels Amsterdam Luxembourg Dublin Istanbul Vilnius Copenhagen Stockholm Tbilisi Yerevan Ulaanbaatar Juneau'],
  [9.1, 'Moscow Oslo Riga Tallinn Helsinki Minsk Vancouver Regina Samara Vladivostok Irkutsk Winnipeg'],
  [9.7, 'Edmonton Yekaterinburg Omsk Novosibirsk Krasnoyarsk Anchorage'],
  [11, 'Reykjavik'],
];
const REGIONS: Record<string, number> = { Europe: 8, Africa: 6.25, Australia: 5.5, Pacific: 6, Indian: 5.8 };

/** When the night ends, in seconds since midnight. A zone we don't know wakes at seven. */
export function dawn(zone = '') {
  const city = zone.split('/').pop()!;
  return (CITIES.find(([, cities]) => cities.split(' ').includes(city))?.[0] ?? REGIONS[zone.split('/')[0]] ?? 7) * 3600;
}
