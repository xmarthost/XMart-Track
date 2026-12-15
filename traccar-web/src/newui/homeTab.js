// what opens after login: the dashboard or the live map (kept per browser)
export const HOME_KEY = 'xmHomeTab';

export const homeTab = () => {
  try {
    return window.localStorage.getItem(HOME_KEY) || 'dashboard';
  } catch {
    return 'dashboard';
  }
};
