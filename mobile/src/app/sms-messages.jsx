import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { api, apiJson } from '../api/server';
import { colors } from '../state/status';
import { Button, Card, Chips, ui, useContentStyle } from '../components/ui';

// Admin: the texts customers get for each alert, by SMS and on WhatsApp. An empty box = the default text.
// Saved as server attributes xm.msg.sms.<type> / xm.msg.wa.<type> (the server fills in the {placeholders}).
const key = (channel, type) => `xm.msg.${channel}.${type}`;

export default function SmsMessages() {
  const contentStyle = useContentStyle();
  const [info, setInfo] = useState(null);
  const [texts, setTexts] = useState({});
  const [channel, setChannel] = useState('sms');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('api/xmart/sms-gateway/messages')
      .then((result) => {
        setInfo(result);
        const next = {};
        result.types.forEach((t) => {
          next[key('sms', t.type)] = t.smsCustom || '';
          next[key('wa', t.type)] = t.waCustom || '';
        });
        setTexts(next);
      })
      .catch((e) => Alert.alert('Customer messages', `${e.message || e}\n\nUpdate the server if this page is new.`));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const server = await api('api/server');
      const attributes = { ...server.attributes };
      Object.entries(texts).forEach(([k, v]) => {
        if (v.trim()) attributes[k] = v.trim();
        else delete attributes[k];
      });
      await apiJson('api/server', 'PUT', { ...server, attributes });
      Alert.alert('Saved', 'Customers get the new texts from the next alert.');
    } catch (e) {
      Alert.alert('Save failed', String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
      <Card title="Texts sent to customers" subtitle="Leave a box empty to send the default text (shown in grey). These words are filled in for each alert:">
        <Text style={[ui.help, { fontFamily: 'monospace' }]}>{(info?.placeholders || []).map((p) => `{${p}}`).join('  ')}</Text>
        <View style={{ marginTop: 10 }}>
          <Chips options={[{ value: 'sms', label: 'SMS' }, { value: 'wa', label: 'WhatsApp' }]} value={channel} onChange={setChannel} />
        </View>
        {channel === 'sms' && (
          <Text style={ui.help}>Keep SMS short: 160 letters is one SMS; Urdu or emoji make it 70 letters.</Text>
        )}
      </Card>
      {(info?.types || []).map((t) => {
        const k = key(channel, t.type);
        const value = texts[k] || '';
        const fallback = channel === 'sms' ? t.sms : t.wa;
        return (
          <Card key={k} title={t.label}>
            <TextInput
              style={[ui.input, { minHeight: 70, textAlignVertical: 'top' }]}
              multiline
              value={value}
              onChangeText={(v) => setTexts({ ...texts, [k]: v })}
              placeholder={fallback}
              placeholderTextColor="#94A3B8"
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <Text style={ui.help}>{channel === 'sms' ? `${(value || fallback).length} letters` : ''}</Text>
              {value ? (
                <Pressable onPress={() => setTexts({ ...texts, [k]: '' })} hitSlop={8}>
                  <Text style={{ color: colors.teal, fontWeight: '700' }}>Use the default</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setTexts({ ...texts, [k]: fallback })} hitSlop={8}>
                  <Text style={{ color: colors.teal, fontWeight: '700' }}>Edit the default</Text>
                </Pressable>
              )}
            </View>
          </Card>
        );
      })}
      {info && <Button title="Save texts" icon="check" loading={saving} onPress={save} />}
    </ScrollView>
  );
}
