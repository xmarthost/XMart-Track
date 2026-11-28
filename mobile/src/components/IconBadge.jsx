import { Image, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { badgeImages } from './badgeImages';

// A glossy round 3D badge (a picture drawn by scripts/gen-badges.py) with a white icon on it.
export default function IconBadge({ icon, color = 'teal', size = 52 }) {
  const source = badgeImages[color] || badgeImages.teal;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={source} style={{ position: 'absolute', width: size, height: size }} />
      <MaterialIcons
        name={icon}
        size={Math.round(size * 0.44)}
        color="#FFF"
        style={{ marginTop: -Math.round(size * 0.04), textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}
      />
    </View>
  );
}
