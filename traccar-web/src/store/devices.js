import { createSlice } from '@reduxjs/toolkit';

const { reducer, actions } = createSlice({
  name: 'devices',
  initialState: {
    items: {},
    selectedId: null,
    loaded: false,
    customer: null,
    portal: {}, // vehicles opened from the dealer / admin portal that are not on this account
  },
  reducers: {
    refresh(state, action) {
      const portal = Object.keys(state.portal || {})
        .map((id) => state.items[id])
        .filter(Boolean);
      state.items = {};
      portal.forEach((item) => (state.items[item.id] = item));
      action.payload.forEach((item) => (state.items[item.id] = item));
      state.loaded = true;
    },
    addPortal(state, action) {
      state.items[action.payload.id] = action.payload;
      state.portal = { ...(state.portal || {}), [action.payload.id]: true };
    },
    update(state, action) {
      action.payload.forEach((item) => (state.items[item.id] = item));
    },
    selectId(state, action) {
      state.selectTime = Date.now();
      state.selectedId = action.payload;
    },
    setCustomer(state, action) {
      state.customer = action.payload;
    },
    remove(state, action) {
      delete state.items[action.payload];
    },
  },
});

export { actions as devicesActions };
export { reducer as devicesReducer };
