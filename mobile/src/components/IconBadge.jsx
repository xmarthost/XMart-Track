import { View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { badgeColors } from './badgeImages';

// A flat, solid round button icon (no shine): white icon on the colour.
export default function IconBadge({ icon, color = 'teal', size = 52 }) {
  const background = badgeColors[color] || badgeColors.teal;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: background, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialIcons name={icon} size={Math.round(size * 0.46)} color="#FFF" />
    </View>
  );
}
