import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ComponentRef, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Alert, Image, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { NoteChange, TrackNote } from './noteAnalytics';
import { colors } from './colors';
import { dayTitle, newNoteId, noteForDay, parseNotes, removeLastCharacter, uniqueTitle, type Note } from './notes';

const storageKey = 'proboxer:practice-notes';
const deleteWidth = 84;

function Action({ label, icon, primary = false, onPress }: {
  label: string; icon?: 'close' | 'add' | 'back'; primary?: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [s.action, icon && s.circle, icon === 'add' && s.add,
        primary && s.primary, pressed && s.pressed]}>
      {icon === 'back' ? (
        <Image accessible={false} source={require('../assets/icons/back.png')} style={s.back} />
      ) : icon ? (
        <View style={icon === 'close' && s.cross}>
          <View style={[s.stroke, icon === 'add' && s.dark]} />
          <View style={[s.stroke, s.vertical, icon === 'add' && s.dark]} />
        </View>
      ) : <Text style={[s.link, primary && s.primaryLabel]}>{label}</Text>}
    </Pressable>
  );
}

function NoteRow({ title, body, onOpen, onDelete }: {
  title: string; body: string; onOpen: () => void; onDelete: () => void;
}) {
  const [width, setWidth] = useState(0);
  const swipe = useRef<ScrollViewInstance>(null);
  const revealed = useRef(false);

  return (
    <View style={s.row} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <ScrollView ref={swipe} horizontal showsHorizontalScrollIndicator={false} bounces={false}
        directionalLockEnabled snapToOffsets={[0, deleteWidth]} decelerationRate="fast"
        scrollEventThrottle={16} onScroll={event => { revealed.current = event.nativeEvent.contentOffset.x > 1; }}>
        <Pressable accessibilityRole="button" accessibilityActions={[{ name: 'delete', label: '削除' }]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === 'delete') onDelete();
          }}
          onPress={() => {
            if (revealed.current) swipe.current?.scrollTo({ x: 0 });
            else onOpen();
          }} style={[s.preview, { width }]}>
          <Text numberOfLines={1} style={s.label}>{title}</Text>
          {!!body && <Text numberOfLines={1} style={s.caption}>{body}</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={title + 'を削除'}
          style={({ pressed }) => [s.remove, pressed && s.pressed]} onPress={onDelete}>
          <Text style={s.removeLabel}>削除</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

export function PracticeNotes({ onClose, trackNote }: { onClose: () => void; trackNote: TrackNote }) {
  const [notes, setNotes] = useState<Record<string, Note> | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Note | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
  const [focusBody, setFocusBody] = useState(false);
  const bodyInput = useRef<ComponentRef<typeof TextInput>>(null);

  async function load() {
    setLoadFailed(false);
    try {
      setNotes(parseNotes(await AsyncStorage.getItem(storageKey)));
    } catch {
      setLoadFailed(true);
    }
  }

  useEffect(() => { void load(); }, []);

  async function persist(next: Record<string, Note>, event: NoteChange) {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setNotes(next);
      trackNote(event);
      setDraft(null);
    } catch {
      Alert.alert('変更を保存できませんでした', 'もう一度お試しください。');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  const original = notes && id ? noteForDay(notes, id) : null;
  const note = draft ?? original;

  function back() {
    if (writing.current) return;
    if (!id) return onClose();
    function showList() {
      setDraft(null);
      setId(null);
    }
    if (draft && (draft.title !== original?.title || draft.body !== original?.body)) {
      Alert.alert('変更を破棄しますか？', '保存していない内容が失われます。', [
        { text: '編集を続ける', style: 'cancel' },
        { text: '破棄', style: 'destructive', onPress: showList },
      ]);
    } else {
      showList();
    }
  }

  function remove(key: string) {
    if (!notes) return;
    const next = { ...notes };
    delete next[key];
    void persist(next, 'note_delete');
  }

  function startEditing(note: Note, field: 'title' | 'body') {
    setFocusBody(field === 'body');
    setDraft(note);
  }

  function save() {
    if (!notes || !id || !draft) return;
    const entered = draft.title.trim() || dayTitle(id);
    const title = uniqueTitle(notes, id, entered);
    const commit = () => void persist({ ...notes, [id]: { ...draft, title } },
      notes[id] ? 'note_update' : 'note_create');
    if (title !== entered) {
      Alert.alert('同じタイトルがあります', '「' + title + '」で保存しますか？', [
        { text: '編集を続ける', style: 'cancel' },
        { text: '保存', onPress: commit },
      ]);
      return;
    }
    commit();
  }

  const handleBack = useEffectEvent(back);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => listener.remove();
  }, []);

  return (
    <View style={s.page} onAccessibilityEscape={back}>
      <KeyboardAvoidingView behavior="padding" style={s.content}>
        <View style={s.bar} pointerEvents={saving ? 'none' : 'auto'}>
          {id ? <Action label="戻る" icon="back" onPress={back} />
            : <Action label="閉じる" icon="close" onPress={back} />}
          <Text style={s.heading}>{saving ? '保存中…' : '練習ノート'}</Text>
          {notes && (id ? (
            draft ? <Action label="保存" primary onPress={save} />
              : <Action label="編集" onPress={() => original && startEditing(original, 'body')} />
          ) : (
            <Action label="新規追加" icon="add" onPress={() => {
              const key = newNoteId(notes, new Date());
              trackNote('note_new');
              setId(key);
              startEditing(noteForDay(notes, key), 'title');
            }} />
          ))}
        </View>
        {!notes ? (
          loadFailed ? <Action label="読み込めませんでした。再試行" onPress={load} />
            : <Text style={s.caption}>読み込み中…</Text>
        ) : id && note ? (
          draft ? (
            <>
              <View style={s.titleRow}>
                <TextInput style={[s.title, s.titleField]} accessibilityLabel="タイトル" editable={!saving}
                  autoFocus={!focusBody} clearButtonMode="while-editing" returnKeyType="next"
                  onSubmitEditing={() => bodyInput.current?.focus()} submitBehavior="submit"
                  placeholder="タイトル" placeholderTextColor={colors.muted}
                  value={draft.title} onChangeText={title => setDraft(current => current && { ...current, title })} />
                <Pressable accessibilityRole="button" accessibilityLabel="タイトルの末尾を一文字削除"
                  disabled={saving || !draft.title}
                  style={({ pressed }) => [s.action, pressed && s.pressed]}
                  onPress={() => setDraft(current => current && { ...current, title: removeLastCharacter(current.title) })}>
                  <Text style={s.erase}>⌫</Text>
                </Pressable>
              </View>
              <TextInput ref={bodyInput} style={s.body} accessibilityLabel="練習メモ" multiline
                autoFocus={focusBody} editable={!saving}
                textAlignVertical="top" placeholder="練習で指摘されたことを書き留める"
                placeholderTextColor={colors.muted} value={draft.body}
                onChangeText={body => setDraft(current => current && { ...current, body })} />
            </>
          ) : (
            <ScrollView>
              <Pressable accessibilityRole="button" accessibilityLabel="タイトルを編集"
                onPress={() => startEditing(note, 'title')}>
                <Text style={s.title}>{note.title.trim() || dayTitle(id)}</Text>
              </Pressable>
              <Text selectable style={s.body}>{note.body}</Text>
            </ScrollView>
          )
        ) : (
          <ScrollView pointerEvents={saving ? 'none' : 'auto'} directionalLockEnabled>
            {Object.keys(notes).length === 0 && (
              <Text style={s.caption}>右上の＋から練習メモを書けます。</Text>
            )}
            {Object.keys(notes).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map(key => (
              <NoteRow key={key} title={notes[key].title.trim() || dayTitle(key)} body={notes[key].body}
                onOpen={() => {
                  setId(key);
                  trackNote('note_open');
                }} onDelete={() => remove(key)} />
            ))}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, paddingHorizontal: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  heading: { fontSize: 17, fontWeight: '600', color: colors.white },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.panel },
  add: { backgroundColor: colors.amber },
  primary: { backgroundColor: colors.amber, borderRadius: 14, paddingHorizontal: 16 },
  primaryLabel: { color: colors.background, fontWeight: '700' },
  back: { width: 22, height: 22, tintColor: colors.white },
  stroke: { width: 20, height: 2.5, backgroundColor: colors.white, borderRadius: 2 },
  vertical: { position: 'absolute', transform: [{ rotate: '90deg' }] },
  cross: { transform: [{ rotate: '45deg' }] },
  dark: { backgroundColor: colors.background },
  pressed: { opacity: 0.6 },
  link: { color: colors.amber, fontSize: 16, fontWeight: '600' },
  caption: { color: colors.muted, fontSize: 14 },
  label: { color: colors.white, fontSize: 18, fontWeight: '600' },
  row: { borderBottomWidth: 1, borderColor: colors.border },
  preview: { paddingVertical: 12, paddingRight: 8, minHeight: 56, justifyContent: 'center', gap: 4 },
  remove: { width: deleteWidth, backgroundColor: '#BC302A', alignItems: 'center', justifyContent: 'center' },
  removeLabel: { color: colors.white, fontWeight: '600', fontSize: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.border },
  titleField: { flex: 1, borderBottomWidth: 0 },
  erase: { color: colors.amber, fontSize: 22 },
  title: { minHeight: 48, fontSize: 21, fontWeight: '700', color: colors.white, paddingVertical: 8,
    borderBottomWidth: 1, borderColor: colors.border },
  body: { flex: 1, fontSize: 17, lineHeight: 25, color: colors.white, paddingVertical: 10 },
});
