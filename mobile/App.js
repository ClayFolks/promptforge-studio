// Made by Farbod Yekta.
/* PromptForge Studio - React Native (Expo) companion.
 * Type an app idea, parse it into a structured spec with the shared engine,
 * browse the 14 archetypes, preview the generated app's design summary,
 * and unlock Pro with a ClayFolks license key (offline checksum check). */
import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";

import catalog from "./data/archetypes.json";
import { parsePrompt, generateHtml, FREE_ARCHETYPES } from "./src/engine";
import { loadJSON, saveJSON } from "./src/storage";
import ProGate from "./src/pro-gate";

const Pro = ProGate.ClayFolksPro || ProGate;
const C = { bg: "#0b0a1f", panel: "#161533", panel2: "#1d1b42", line: "rgba(165,160,255,0.18)", fg: "#ecebff", muted: "#a19fce", accent: "#8b5cf6", accent2: "#ec4899" };
const TABS = [["build", "Build"], ["archetypes", "Archetypes"], ["spec", "Spec"], ["pro", "Pro"]];

export default function App() {
  const [tab, setTab] = useState("build");
  const [prompt, setPrompt] = useState("a habit tracker with streaks and dark mode");
  const [override, setOverride] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const ctl = useMemo(() => Pro.createController({ app: "promptforge-studio", storage: {
    getItem: (k) => { const v = loadJSON(k, null); return v == null ? null : String(v); },
    setItem: (k, v) => saveJSON(k, v),
    removeItem: (k) => saveJSON(k, null),
  } }), []);

  useEffect(() => { setUnlocked(ctl.isUnlocked()); }, [ctl]);

  const spec = useMemo(() => {
    let s = parsePrompt(prompt, catalog, override ? { archetypeId: override } : {});
    if (!unlocked && !FREE_ARCHETYPES.includes(s.archetype)) s = parsePrompt(prompt, catalog, { archetypeId: FREE_ARCHETYPES[0] });
    return s;
  }, [prompt, override, unlocked]);
  const html = useMemo(() => generateHtml(spec, catalog), [spec]);

  const pick = (id) => {
    if (!unlocked && !FREE_ARCHETYPES.includes(id)) { setTab("pro"); setMsg("That archetype is part of Pro."); return; }
    setOverride(id);
    setTab("spec");
  };

  const activate = () => {
    const r = ctl.activate(key);
    setMsg(r.message);
    setUnlocked(ctl.isUnlocked());
    if (r.ok) setKey("");
  };

  return (
    <SafeAreaView style={st.safe}>
      <StatusBar style="light" />
      <View style={st.header}>
        <Text style={st.h1}>PromptForge <Text style={{ color: C.accent2 }}>Studio</Text></Text>
        <Text style={st.sub}>{unlocked ? "Pro unlocked" : "Free tier · 3 starter archetypes"}</Text>
      </View>
      <View style={st.tabs}>
        {TABS.map(([id, label]) => (
          <TouchableOpacity key={id} onPress={() => setTab(id)} style={[st.tab, tab === id && st.tabOn]}>
            <Text style={[st.tabText, tab === id && st.tabTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={st.body}>
        {tab === "build" && (
          <View style={st.card}>
            <Text style={st.h2}>Describe your app</Text>
            <TextInput style={st.input} value={prompt} onChangeText={(t) => { setPrompt(t); setOverride(null); }} multiline placeholder="e.g. a split-bill tip calculator" placeholderTextColor={C.muted} />
            <View style={st.chips}>
              {catalog.examples.slice(0, 8).map((e) => (
                <TouchableOpacity key={e} style={st.chip} onPress={() => { setPrompt(e); setOverride(null); }}><Text style={st.chipText}>{e}</Text></TouchableOpacity>
              ))}
            </View>
            <Result spec={spec} />
            <TouchableOpacity style={st.btn} onPress={() => setTab("spec")}><Text style={st.btnText}>Inspect spec</Text></TouchableOpacity>
          </View>
        )}
        {tab === "archetypes" && catalog.archetypes.map((a) => {
          const locked = !unlocked && !FREE_ARCHETYPES.includes(a.id);
          return (
            <TouchableOpacity key={a.id} style={[st.card, st.rowCard]} onPress={() => pick(a.id)}>
              <Text style={st.icon}>{a.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={st.h3}>{a.name} {locked ? "🔒 Pro" : ""}</Text>
                <Text style={st.sub}>{a.tagline}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
        {tab === "spec" && (
          <View style={st.card}>
            <Result spec={spec} />
            <Field label="Matched keywords" items={spec.matchedKeywords.length ? spec.matchedKeywords : ["none · default"]} />
            <Field label="Widgets" items={spec.widgets} />
            <Field label="Data fields" items={spec.dataFields.map((f) => f.name + ": " + f.type)} />
            <Field label="Actions" items={spec.actions} />
            <Field label="Theme" items={[spec.theme.mode, spec.theme.palette, spec.theme.font, spec.theme.layout]} />
            <Text style={st.label}>STANDALONE HTML · {html.length.toLocaleString()} chars{unlocked ? "" : " · export on the web app with Pro"}</Text>
            <Text style={st.code} numberOfLines={14}>{html.slice(0, 900)}</Text>
          </View>
        )}
        {tab === "pro" && (
          <View style={st.card}>
            <Text style={st.h2}>Unlock Pro</Text>
            <Text style={st.sub}>Free: 3 starter archetypes and spec preview. Pro: all 14 archetypes, customizer, exports, saved projects, and AI mode on the web app.</Text>
            <TextInput style={st.input} value={key} onChangeText={setKey} autoCapitalize="characters" placeholder="CF-PFS-XXXX-XXXX-XXXX or All-Access key" placeholderTextColor={C.muted} />
            <View style={st.row}>
              <TouchableOpacity style={st.btn} onPress={activate}><Text style={st.btnText}>Activate</Text></TouchableOpacity>
              <TouchableOpacity style={[st.btn, st.ghost]} onPress={() => { ctl.lock(); setUnlocked(false); setMsg("Locked."); }}><Text style={st.btnText}>Clear / Lock</Text></TouchableOpacity>
            </View>
            {!!msg && <Text style={st.sub}>{msg}</Text>}
            <Text style={st.sub}>Get PromptForge Studio Pro ($4.99) at payhip.com/b/No3yT, Bundle 2 with 10 new apps ($24.99) at payhip.com/b/SZ2GI, or the $29.99 ClayFolks All-Access Pass at payhip.com/b/DQT94</Text>
          </View>
        )}
        <Text style={st.footer}>PromptForge Studio · ClayFolks</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Result({ spec }) {
  return (
    <View style={st.result}>
      <Text style={st.icon}>{spec.icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={st.h3}>{spec.archetypeName}</Text>
        <Text style={st.sub}>{spec.title} · {Math.round(spec.confidence * 100)}% match · {spec.theme.mode} mode</Text>
      </View>
    </View>
  );
}

function Field({ label, items }) {
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={st.label}>{label.toUpperCase()}</Text>
      <View style={st.chips}>{items.map((i, k) => <View key={k} style={st.chip}><Text style={st.chipText}>{i}</Text></View>)}</View>
    </View>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: { paddingHorizontal: 18, paddingTop: 12 },
  h1: { color: C.fg, fontSize: 24, fontWeight: "800" },
  h2: { color: C.fg, fontSize: 18, fontWeight: "700", marginBottom: 8 },
  h3: { color: C.fg, fontSize: 16, fontWeight: "700" },
  sub: { color: C.muted, fontSize: 13, marginTop: 2 },
  tabs: { flexDirection: "row", gap: 6, padding: 12 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 999, backgroundColor: C.panel, alignItems: "center" },
  tabOn: { backgroundColor: C.accent },
  tabText: { color: C.muted, fontWeight: "700" },
  tabTextOn: { color: "#fff" },
  body: { padding: 12, gap: 10 },
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.line, marginBottom: 10 },
  rowCard: { flexDirection: "row", alignItems: "center", gap: 12 },
  input: { backgroundColor: C.bg, color: C.fg, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 10, minHeight: 48, marginBottom: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "rgba(139,92,246,0.10)" },
  chipText: { color: C.fg, fontSize: 12 },
  result: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: C.panel2 },
  icon: { fontSize: 30 },
  btn: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16, alignItems: "center", marginTop: 10 },
  ghost: { backgroundColor: C.panel2 },
  btnText: { color: "#fff", fontWeight: "700" },
  row: { flexDirection: "row", gap: 8 },
  label: { color: C.muted, fontSize: 11, letterSpacing: 1, marginBottom: 4, marginTop: 6 },
  code: { color: "#c4b5fd", fontFamily: "monospace", fontSize: 11, backgroundColor: "#070617", padding: 8, borderRadius: 8 },
  footer: { color: C.muted, textAlign: "center", marginVertical: 16 },
});
