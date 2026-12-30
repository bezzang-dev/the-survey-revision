/**
 * Replace 'T' from Date format(yyyy-mm-dd'T'hh:MM:ss)
 *
 * @param {string} date yyyy-mm-dd'T'hh:MM:ss
 * @returns {string} yyyy-mm-dd hh:MM
 */
export const dateFormatUpToSecond = (date: string): string => {
  return date.replace('T', ' ').substring(0, 19);
};

/**
 * Replace 'T' and remove seconds from Date format(yyyy-mm-dd'T'hh:MM:ss)
 *
 * @param {string} date yyyy-mm-ddThh:MM:ss
 * @returns {string} yyyy-mm-dd hh:MM
 */
export const dateFormatUpToMinute = (date: string): string => {
  return date.replace('T', ' ').substring(0, 16);
};

/**
 * Replace 'T' and remove hour, minute and seconds from Date format(yyyy-mm-ddThh:MM:ss)
 *
 * @param {string} date yyyy-mm-dd'T'hh:MM:ss
 * @returns {string} yyyy-mm-dd
 */
export const dateFormatUpToDate = (date: string): string => {
  return date.substring(0, 10);
};

/**
 * Parse a date sent by the server. The server sends Korean time without an offset,
 * which `new Date` would read in the time zone of the browser.
 *
 * @param {string | Date} date yyyy-mm-dd'T'hh:MM:ss. A string with an offset and a Date are parsed as they are.
 * @returns {Date} Parsed date
 */
export const parseKstDate = (date: string | Date): Date => {
  const hasNoOffset = typeof date === 'string' && /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(date);
  return new Date(hasNoOffset ? `${date}+09:00` : date);
};

/**
 * Return how many days are left before the dDate from now
 *
 * @param {string | Date} dDate yyyy-mm-dd'T'hh:MM:ss in Korean time
 * @returns {number} date difference
 */
export const getDDay = (dDate: string | Date): number => {
  const dateDiff = parseKstDate(dDate).getTime() - new Date().getTime();

  return Math.floor(dateDiff / (1000 * 60 * 60 * 24));
};

/**
 * Describe how many days are left, as returned by `getDDay`.
 *
 * @param {number} remainDate days left. Negative once the end has passed.
 * @returns {string} '마감됨', '오늘 마감' or 'D-n'
 */
export const formatDDay = (remainDate: number): string => {
  if (remainDate < 0) {
    return '마감됨';
  }
  if (remainDate === 0) {
    return '오늘 마감';
  }
  return `D-${remainDate}`;
};

/**
 * Split remaining time into units. A part of a second counts as a full second,
 * so the result is not all zero while there is time left.
 *
 * @param {number} milliseconds Remaining time
 * @returns Remaining days, hours, minutes, seconds in number type each.
 */
export const getTimeRemaining = (milliseconds: number) => {
  const totalSeconds = Math.ceil(milliseconds / 1000);

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds };
};
