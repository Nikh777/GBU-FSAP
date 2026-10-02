/**
 * Utility for formatting and obtaining authoritative server timestamps in Indian Standard Time (IST).
 */

export const getISTDate = () => {
  // Current UTC time
  const now = new Date();
  return now;
};

export const formatIST = (date = new Date()) => {
  const d = new Date(date);
  
  // Format options for IST: e.g. "20 September 2026, 20:30:15 IST"
  const options = {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  };

  const formatted = new Intl.DateTimeFormat('en-IN', options).format(d);
  return `${formatted} IST`;
};

export const formatISTShortTime = (date = new Date()) => {
  const d = new Date(date);
  const options = {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  };
  return new Intl.DateTimeFormat('en-IN', options).format(d);
};
