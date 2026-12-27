import React from 'react';
const host = (tag) => ({ children, testID, accessibilityLabel, onPress, disabled }) =>
  React.createElement(tag, { 'data-label': accessibilityLabel, 'data-test': testID, onClick: onPress, disabled }, children);
export const View = host('div');
export const ScrollView = host('div');
export const Text = ({ children }) => React.createElement('span', null, children);
export const Pressable = ({ children, onPress, accessibilityLabel, disabled }) =>
  React.createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel, disabled }, typeof children === 'function' ? children({ pressed: false }) : children);
export const TextInput = ({ value, onChangeText, placeholder }) =>
  React.createElement('input', { value: value ?? '', placeholder, onChange: (e) => onChangeText?.(e.target.value) });
export const Switch = ({ value, onValueChange, disabled }) =>
  React.createElement('input', { type: 'checkbox', checked: Boolean(value), disabled, onChange: (e) => onValueChange?.(e.target.checked) });
export const ActivityIndicator = () => null;
export const KeyboardAvoidingView = host('div');
export const StyleSheet = { create: (s) => s, flatten: (s) => s, hairlineWidth: 1 };
export const Platform = { OS: 'android', select: (o) => o.android ?? o.default };
export const AppState = { currentState: 'active', addEventListener: () => ({ remove() {} }) };
