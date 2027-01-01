import { useEffect, useRef, useState } from 'react';
import { installLogCapture, logError, logInfo } from '../state/log';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useKeepAwake } from 'expo-keep-awake';
import { AppProvider, useApp } from '../state/AppState';
import { checkSession, hasSavedSession, restoreSession } from '../api/server';
import { clearPreload } from '../state/preload';
import { clearSnapshot, loadSnapshot } from '../state/snapshot';
import { colors } from '../state/status';
import EventBanner from '../components/EventBanner';
import UpdatePrompt from '../components/UpdatePrompt';

installLogCapture();
SplashScreen.preventAutoHideAsync().catch(() => {});

// the welcome screen stays this long (the app loads meanwhile)
const WELCOME_MS = 2500;

// Start screen while the app loads: the full logo with soft pulse rings, tagline, three loading dots
function Welcome() {
  const pulse = useRef(new Animated.Value(0)).current;
  const appear = useRef(new Animated.Value(0)).current;
  const dots = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    const loops = [
      Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true })),
      Animated.loop(Animated.timing(dots, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: true })),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [appear, pulse, dots]);

  const ring = (delay) => {
    const t = Animated.modulo(Animated.add(pulse, delay), 1);
    return {
      transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
      opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.35, 0.08, 0] }),
    };
  };

  return (
    <View style={styles.welcome}>
      <View style={[styles.blob, { top: -120, right: -90, width: 320, height: 320 }]} />
      <View style={[styles.blob, { bottom: -150, left: -110, width: 380, height: 380, opacity: 0.06 }]} />
      <View style={styles.center}>
        <Animated.View style={[styles.ring, ring(0)]} />
        <Animated.View style={[styles.ring, ring(0.5)]} />
        <Animated.View
          style={[
            styles.logoTile,
            // starts at the size of the logo on the system splash, so the two screens join smoothly
            { transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.57, 1] }) }] },
          ]}
        >
          <Image source={require('../../assets/logo-full.png')} style={styles.logo} />
        </Animated.View>
      </View>
      <Animated.View style={{ alignItems: 'center', opacity: appear }}>
        <Text style={styles.tagline}>LIVE GPS VEHICLE TRACKING</Text>
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                {
                  opacity: dots.interpolate({
                    inputRange: [0, i, i + 0.5, i + 1, 3],
                    outputRange: [0.3, 0.3, 1, 0.3, 0.3],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            />
          ))}
        </View>
      </Animated.View>
      <Text style={[styles.footer, { bottom: footerBottom }]}>{`Version ${Constants.expoConfig?.version || ''}  •  xmarttrack.com`}</Text>
    </View>
  );
}

function Gate() {
  // the screen stays on while the app is open (like tracking apps); it sleeps normally when closed
  useKeepAwake();
  const { setUser, hydrate } = useApp();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // our animated start screen replaces the system splash right away
    const started = Date.now();
    SplashScreen.hideAsync().catch(() => {});
    (async () => {
      // whatever goes wrong here, the app must leave the start screen (never stay on it)
      let user = null;
      try {
        // opened again: the vehicles saved last time show at once, the server check runs meanwhile
        const [snapshot, hasSession] = await Promise.all([loadSnapshot(), hasSavedSession()]);
        if (snapshot && hasSession) {
          setUser(snapshot.user);
          hydrate(snapshot);
          const wait = WELCOME_MS - (Date.now() - started);
          if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
          router.replace('/(tabs)');
          setReady(true);
          // offline: the saved vehicles stay; the app keeps retrying in the background as usual
          checkSession()
            .then((fresh) => {
              if (fresh) {
                setUser(fresh);
              } else {
                logInfo('session', 'saved session no longer valid');
                clearSnapshot();
                clearPreload();
                setUser(null);
                router.replace('/login');
              }
            })
            .catch((error) => logInfo('session', `could not check the session now: ${error.message || error}`));
          return;
        }
        user = await restoreSession();
        logInfo('session', user ? `restored ${user.email}` : 'no saved session');
        if (user) setUser(user);
      } catch (error) {
        logError('session', 'start failed', error);
      }
      const wait = WELCOME_MS - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      // the layout stays the one in use (Classic by default); it is changed in Me -> Layout & theme
      router.replace(user ? '/(tabs)' : '/login');
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setUser]);

  return (
    <>
      <StatusBar style="light" backgroundColor={colors.tealDark} />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="device/[id]/commands" options={headerOptions('Commands')} />
        <Stack.Screen name="device/[id]/command-logs" options={headerOptions('Command Logs')} />
        <Stack.Screen name="device/[id]/playback" options={headerOptions('Playback')} />
        <Stack.Screen name="device/[id]/video" options={headerOptions('Video')} />
        <Stack.Screen name="diagnostics" options={headerOptions('Diagnostics & Logs')} />
        <Stack.Screen name="notification-setup" options={headerOptions('Notification Settings')} />
        <Stack.Screen name="voice-alerts" options={headerOptions('AI Voice Alerts')} />
        <Stack.Screen name="road-admin" options={headerOptions('Road Data')} />
        <Stack.Screen name="alert-settings" options={headerOptions('WhatsApp & SMS Alerts')} />
        <Stack.Screen name="sms-messages" options={headerOptions('Message Templates')} />
        <Stack.Screen name="account" options={headerOptions('Account & Security')} />
        <Stack.Screen name="devices" options={headerOptions('Vehicles')} />
        <Stack.Screen name="geofences" options={headerOptions('Geofences')} />
        <Stack.Screen name="reports" options={headerOptions('Reports')} />
        <Stack.Screen name="overview" options={headerOptions('Fleet Overview')} />
        <Stack.Screen name="appearance" options={headerOptions('Map & Display')} />
        <Stack.Screen name="device/[id]/trips" options={headerOptions('Trips')} />
        <Stack.Screen name="device/[id]/more" options={headerOptions('More')} />
        <Stack.Screen name="customers" options={headerOptions('My Dealer Portal')} />
        <Stack.Screen name="customer" options={headerOptions('Customer')} />
        <Stack.Screen name="portal-vehicle" options={headerOptions('Vehicle')} />
        <Stack.Screen name="transfer" options={headerOptions('Transfer Device')} />
      </Stack>
      <EventBanner />
      {ready && <UpdatePrompt />}
      {!ready && (
        <View style={StyleSheet.absoluteFill}>
          <Welcome />
        </View>
      )}
    </>
  );
}

const headerOptions = (title) => ({
  headerShown: true,
  title,
  headerTitleAlign: 'center',
  headerTintColor: colors.text,
  headerStyle: { backgroundColor: colors.card },
});

export default function RootLayout() {
  return (
    <AppProvider>
      <Gate />
    </AppProvider>
  );
}

// above the phone's navigation buttons (they covered half of the version line on some phones)
const footerBottom = (initialWindowMetrics?.insets?.bottom || 0) + 56;

const styles = StyleSheet.create({
  welcome: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A4A55', overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 400, backgroundColor: '#FFFFFF', opacity: 0.07 },
  center: { width: 320, height: 320, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 230, height: 230, borderRadius: 115, borderWidth: 3, borderColor: '#5EEAD4' },
  // the full XMart Track logo (its own white rounded tile, 1254 px: sharp on full HD screens)
  logoTile: { width: 250, height: 250, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 250, height: 250, borderRadius: 56 },
  tagline: { marginTop: 8, fontSize: 12, letterSpacing: 3, color: 'rgba(255,255,255,0.75)', fontWeight: '600' },
  dots: { flexDirection: 'row', gap: 10, marginTop: 34 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF' },
  footer: { position: 'absolute', bottom: 40, fontSize: 12, color: 'rgba(255,255,255,0.55)' },
});
