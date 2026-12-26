import { useEffect, useRef } from "react";
import { Tabs } from "expo-router/tabs";
import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { colors } from "../../state/status";
import { useApp } from "../../state/AppState";
import { isManager } from "../../state/role";
import { loadPrefs, saveBusinessCache } from "../../state/snapshot";
import { api } from "../../api/server";
import VoiceIntro from "../../components/VoiceIntro";

export default function TabsLayout() {
  const { user } = useApp();
  // Business is for accounts that have customers (dealers, sub-dealers and the administrator)
  const business = isManager(user);
  // "Set as homepage" in Business: open the app there once, at start
  const opened = useRef(false);
  useEffect(() => {
    if (!business || opened.current) return;
    opened.current = true;
    // load the Business counters in the background when the app opens, so the tab shows them at once
    api("api/xmart/dealer", { timeout: 30000 })
      .then((summary) => saveBusinessCache(user?.id, summary))
      .catch(() => {});
    loadPrefs().then((p) => {
      if (p.homeTab === "business") router.navigate("/(tabs)/business");
    });
  }, [business]);
  return (
    <>
      <VoiceIntro user={user} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.teal,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
          },
          tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Monitor",
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="desktop-windows" color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="alerts"
          options={{
            title: "Alerts",
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="notifications" color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="business"
          options={{
            title: "Business",
            href: business ? undefined : null,
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="business-center" color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="me"
          options={{
            title: "Me",
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="person" color={color} size={size} />
            ),
          }}
        />
      </Tabs>
    </>
  );
}
