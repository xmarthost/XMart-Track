import { useEffect, useState } from 'react';
import {
  Linking,
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { getBase, login, publicServer, register } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { brand, isDealerBrand } from '../state/brand';

export default function Login() {
  const { setUser } = useApp();
  const [server, setServer] = useState(getBase());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [canRegister, setCanRegister] = useState(false);
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState('');

  useEffect(() => {
    let active = true;
    publicServer(server)
      .then((s) => active && setCanRegister(Boolean(s.registration)))
      .catch(() => active && setCanRegister(false));
    return () => {
      active = false;
    };
  }, [server]);

  const registering = mode === 'register';
  const ready = registering
    ? name.trim() && email.trim() && password.length >= 6 && password === confirm
    : email && password;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const user = registering
        ? await register(server, name.trim(), email.trim().toLowerCase(), password)
        : await login(server, email.trim(), password);
      setUser(user);
      router.replace('/(tabs)');
    } catch (e) {
      const text = String(e?.message || '');
      setError(
        registering
          ? /duplicate|unique|exists/i.test(text)
            ? 'This email / phone already has an account. Log in instead.'
            : 'Could not create the account. Try again.'
          : 'Login failed. Check email / phone and password.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: colors.tealDark }}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.logoTile}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
        </View>
        {isDealerBrand ? (
          <Text style={styles.title}>{brand.name}</Text>
        ) : (
          <Text style={styles.title}>
            XMart <Text style={{ color: '#7DD3DC' }}>Track</Text>
          </Text>
        )}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{registering ? 'Create account' : 'Sign in'}</Text>
          {registering && (
            <TextInput style={styles.input} placeholder="Your name" value={name} onChangeText={setName} placeholderTextColor="#94A3B8" />
          )}
          <TextInput
            style={styles.input}
            placeholder="Username, phone or email"
            autoCapitalize="none"
            keyboardType="default"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={registering ? undefined : submit}
          />
          {registering && (
            <TextInput
              style={styles.input}
              placeholder="Repeat password (at least 6 characters)"
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
              placeholderTextColor="#94A3B8"
            />
          )}
          {showServer && (
            <TextInput
              style={styles.input}
              placeholder="Server"
              autoCapitalize="none"
              value={server}
              onChangeText={setServer}
            />
          )}
          {error && <Text style={styles.error}>{error}</Text>}
          <Pressable
            style={[styles.button, (!ready || busy) && { opacity: 0.6 }]}
            onPress={submit}
            disabled={!ready || busy}
          >
            {busy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>{registering ? 'Create account' : 'Log in'}</Text>}
          </Pressable>
          {(canRegister || registering) && (
            <Pressable onPress={() => { setMode(registering ? 'login' : 'register'); setError(null); }}>
              <Text style={styles.link}>{registering ? 'I already have an account – Log in' : 'New customer? Create an account'}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => setShowServer(!showServer)}>
            <Text style={styles.link}>{showServer ? 'Hide server' : 'Change server'}</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`${(server || getBase()).replace(/\/+$/, '')}/privacy.html`)}>
            <Text style={styles.link}>Privacy policy</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  logoTile: { width: 110, height: 110, borderRadius: 26, overflow: 'hidden', elevation: 8 },
  logo: { width: 110, height: 110 },
  title: { marginTop: 16, marginBottom: 24, fontSize: 28, fontWeight: '800', color: '#FFF' },
  card: { width: '100%', backgroundColor: colors.card, borderRadius: 20, padding: 20, elevation: 6 },
  cardTitle: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
    color: colors.text,
    backgroundColor: colors.background,
  },
  error: { color: colors.offline, marginBottom: 8 },
  button: {
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  link: { textAlign: 'center', color: colors.teal, marginTop: 14, fontWeight: '600' },
});
