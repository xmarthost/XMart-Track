import usePersistedState from '../common/util/usePersistedState';

// Website look: "new" (the new design) or "classic" (the XMart design used until v2.21). Kept per
// browser, so each person picks once; the phone layout of the website never changes.
export const UI_KEY = 'xmUi';

export const useUiMode = () => usePersistedState(UI_KEY, 'new');
