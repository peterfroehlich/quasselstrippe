import React, { useState, useMemo, useRef } from 'react';
import { 
  Search, 
  Plus, 
  Trash2, 
  Edit3, 
  Download, 
  Upload, 
  RefreshCw, 
  Check, 
  X,
  Layers,
  Filter,
  User,
  Sparkles,
  Printer
} from 'lucide-react';
import { PART_OF_SPEECH_LABELS } from '../../types/vocabulary';
import type { WordItem, Language, PartOfSpeech, UserProfile, AiClientConfig } from '../../types/vocabulary';
import { AudioButton } from '../common/AudioButton';
import { exportWordsToJson } from '../../services/storage';
import { LessonOrganizerModal } from './LessonOrganizerModal';
import { VocabPrintView } from './VocabPrintView';

interface WordManagerProps {
  words: WordItem[];
  language: Language;
  profiles?: UserProfile[];
  activeProfile?: UserProfile | null;
  geminiApiKey?: string;
  aiConfig?: AiClientConfig;
  aiAvailable?: boolean;
  onUpdateWord: (word: WordItem) => Promise<void>;
  onBatchUpdateWords: (words: WordItem[]) => Promise<void>;
  onDeleteWord: (id: string) => Promise<void>;
  onDeleteLesson: (lesson: string, scope?: string) => Promise<void>;
  onRenameLesson: (fromLesson: string, toLesson: string, scope?: 'shared' | 'visible' | 'profile') => Promise<void>;
  onAddWord: (word: WordItem) => Promise<void>;
  onImportWords: (words: WordItem[]) => Promise<void>;
  onResetProgress: () => Promise<void>;
  onOpenSettings?: () => void;
}

export const WordManager: React.FC<WordManagerProps> = ({
  words,
  language,
  profiles = [],
  activeProfile,
  geminiApiKey,
  aiConfig,
  aiAvailable,
  onUpdateWord,
  onBatchUpdateWords,
  onDeleteWord,
  onDeleteLesson,
  onRenameLesson,
  onAddWord,
  onImportWords,
  onResetProgress,
  onOpenSettings,
}) => {
  const savingRef = useRef(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<string>('all');
  const [selectedProfileScope, setSelectedProfileScope] = useState<string>('all');
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<WordItem>>({});
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [lessonToDelete, setLessonToDelete] = useState<string | null>(null);
  const [lessonToRename, setLessonToRename] = useState<string | null>(null);
  const [targetLessonName, setTargetLessonName] = useState('');
  const [isRenamingLesson, setIsRenamingLesson] = useState(false);
  const [isLessonModalOpen, setIsLessonModalOpen] = useState(false);
  const [isOrganizerOpen, setIsOrganizerOpen] = useState(false);
  const [isPrintViewOpen, setIsPrintViewOpen] = useState(false);
  const [newWordData, setNewWordData] = useState<Partial<WordItem>>({
    word: '',
    translation: '',
    language,
    lesson: language === 'en' ? 'Unit 1: Back to School' : 'Lektion 1: Amici et Schola',
    partOfSpeech: 'noun',
    exampleSentence: '',
    exampleTranslation: '',
    notes: '',
    profileId: activeProfile?.id || null,
  });

  const languageWords = useMemo(() => {
    return words.filter(w => w.language === language);
  }, [words, language]);

  const lessons = useMemo(() => {
    return Array.from(new Set(languageWords.map(w => w.lesson))).filter(Boolean).sort();
  }, [languageWords]);

  const deletionScope = (lesson: string) => {
    const collection = languageWords.filter(w => w.lesson === lesson);
    return selectedProfileScope === 'shared' || (selectedProfileScope === 'all' && collection.length > 0 && collection.every(w => !w.profileId))
      ? 'shared' : selectedProfileScope === 'all' ? activeProfile?.id : selectedProfileScope;
  };
  const lessonToDeleteWordCount = lessonToDelete ? languageWords.filter(w => w.lesson === lessonToDelete &&
    (deletionScope(lessonToDelete) === 'shared' ? !w.profileId : w.profileId === deletionScope(lessonToDelete))).length : 0;
  const handleExecuteDeleteLesson = async (lesson: string) => {
    const scope = deletionScope(lesson);
    if (scope === 'shared' && !confirm('Gemeinsame Vokabeln dieser Lektion für ALLE Profile löschen?')) return;
    try { await onDeleteLesson(lesson, scope); }
    catch (error) { alert((error as Error).message); return; }
    if (selectedLesson === lesson) setSelectedLesson('all');
    setLessonToDelete(null);
  };

  const renameScope = (): 'shared' | 'visible' | 'profile' =>
    selectedProfileScope === 'shared' ? 'shared' : selectedProfileScope === 'all' ? 'visible' : 'profile';

  const openRenameLesson = (lesson: string) => {
    setLessonToRename(lesson);
    setTargetLessonName(lesson);
  };

  const lessonToRenameWordCount = lessonToRename
    ? languageWords.filter((w) => {
        if (w.lesson !== lessonToRename) return false;
        const scope = renameScope();
        if (scope === 'shared') return !w.profileId;
        if (scope === 'profile') return w.profileId === selectedProfileScope;
        return true;
      }).length
    : 0;

  const trimmedTargetLesson = targetLessonName.trim();
  const isMergingLesson = Boolean(
    lessonToRename &&
      trimmedTargetLesson &&
      trimmedTargetLesson !== lessonToRename &&
      lessons.includes(trimmedTargetLesson)
  );

  const handleExecuteRenameLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonToRename || !trimmedTargetLesson || trimmedTargetLesson === lessonToRename || isRenamingLesson) return;
    setIsRenamingLesson(true);
    try {
      await onRenameLesson(lessonToRename, trimmedTargetLesson, renameScope());
      if (selectedLesson === lessonToRename) setSelectedLesson(trimmedTargetLesson);
      setLessonToRename(null);
      setTargetLessonName('');
    } catch (error) {
      alert((error as Error).message);
    } finally {
      setIsRenamingLesson(false);
    }
  };

  const filteredWords = useMemo(() => {
    return languageWords.filter(w => {
      const matchLesson = selectedLesson === 'all' || w.lesson === selectedLesson;
      const matchProfile =
        selectedProfileScope === 'all'
          ? true
          : selectedProfileScope === 'shared'
          ? !w.profileId
          : w.profileId === selectedProfileScope;
      const term = searchTerm.toLowerCase().trim();
      const matchSearch =
        !term ||
        w.word.toLowerCase().includes(term) ||
        w.translation.toLowerCase().includes(term) ||
        w.notes?.toLowerCase().includes(term) ||
        w.lesson.toLowerCase().includes(term);
      return matchLesson && matchProfile && matchSearch;
    });
  }, [languageWords, selectedLesson, selectedProfileScope, searchTerm]);

  const handleStartEdit = (word: WordItem) => {
    setEditingWordId(word.id);
    setEditFormData({ ...word });
  };

  const handleSaveEdit = async () => {
    if (!editingWordId || !editFormData.word || !editFormData.translation) return;

    const original = words.find(w => w.id === editingWordId);
    if (!original || savingRef.current) return;
    savingRef.current = true;
    try { await onUpdateWord({
      ...original,
      word: editFormData.word.trim(),
      translation: editFormData.translation.trim(),
      lesson: editFormData.lesson?.trim() || original.lesson,
      partOfSpeech: editFormData.partOfSpeech || original.partOfSpeech,
      exampleSentence: editFormData.exampleSentence?.trim(),
      exampleTranslation: editFormData.exampleTranslation?.trim(),
      notes: editFormData.notes?.trim(),
      phonetic: editFormData.phonetic?.trim(),
      profileId: editFormData.profileId === 'shared' || !editFormData.profileId ? null : editFormData.profileId,
    }).finally(() => { savingRef.current = false; });

    } catch (error) { alert((error as Error).message); return; }
    setEditingWordId(null);
    setEditFormData({});
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWordData.word?.trim() || !newWordData.translation?.trim()) return;

    const assignedProfileId =
      newWordData.profileId === 'shared' || !newWordData.profileId ? null : newWordData.profileId;

    const newItem: WordItem = {
      id: `${language}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      word: newWordData.word.trim(),
      translation: newWordData.translation.trim(),
      language,
      lesson: newWordData.lesson?.trim() || (language === 'en' ? 'Unit 1: Back to School' : 'Lektion 1'),
      partOfSpeech: newWordData.partOfSpeech || 'noun',
      exampleSentence: newWordData.exampleSentence?.trim(),
      exampleTranslation: newWordData.exampleTranslation?.trim(),
      notes: newWordData.notes?.trim(),
      phonetic: newWordData.phonetic?.trim(),
      box: 1,
      correctCount: 0,
      incorrectCount: 0,
      createdAt: Date.now(),
      profileId: assignedProfileId,
    };

    if (savingRef.current) return;
    savingRef.current = true;
    try { await onAddWord(newItem).finally(() => { savingRef.current = false; }); } catch (error) { alert((error as Error).message); return; }
    setIsAddingNew(false);
    setNewWordData({
      word: '',
      translation: '',
      language,
      lesson: newWordData.lesson,
      partOfSpeech: 'noun',
      exampleSentence: '',
      exampleTranslation: '',
      notes: '',
      profileId: null,
    });
  };

  const handleExport = () => {
    const jsonStr = exportWordsToJson(languageWords);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quasselstrippe_${language}_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      if (savingRef.current) return;
      savingRef.current = true;
      try {
        const parsed = JSON.parse(event.target?.result as string);
        const importedList = parsed.words || parsed;
        if (Array.isArray(importedList)) {
          await onImportWords(importedList);
          alert(`Erfolgreich ${importedList.length} Vokabeln importiert!`);
        }
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Ungültige JSON-Datei.');
      } finally { savingRef.current = false; }
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.75rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '0.2rem' }}>
            Vokabelsammlung verwalten ({languageWords.length} Wörter)
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Vokabeln manuell anlegen, bearbeiten, Lektionen strukturieren oder als Backup exportieren.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
          <button
            type="button"
            onClick={() => setIsAddingNew(true)}
            className="btn btn-primary btn-sm"
          >
            <Plus size={16} />
            <span>Vokabel hinzufügen</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="btn btn-secondary btn-sm"
            title="Alle Vokabeln dieser Sprache als JSON exportieren"
          >
            <Download size={15} />
            <span>Exportieren</span>
          </button>

          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
            <Upload size={15} />
            <span>Importieren</span>
            <input
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </label>

          <button
            type="button"
            onClick={() => setIsLessonModalOpen(true)}
            className="btn btn-secondary btn-sm"
            title="Lektionen anzeigen und verwalten"
          >
            <Layers size={15} />
            <span>Lektionen ({lessons.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPrintViewOpen(true)}
            className="btn btn-secondary btn-sm"
            disabled={languageWords.length === 0}
            title="Zweireihige Vokabelübersicht mit Duplex-Faltlinien drucken"
          >
            <Printer size={15} />
            <span>Drucken</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (confirm('Möchtest du wirklich den Lernfortschritt dieses Profils auf Kasten 1 zurücksetzen?')) {
                onResetProgress().catch(error => alert(error.message));
              }
            }}
            className="btn btn-ghost btn-sm"
            style={{ color: 'var(--text-muted)' }}
            title="Alle Vokabeln wieder in Kasten 1 legen"
          >
            <RefreshCw size={14} />
            <span>Fortschritt zurücksetzen</span>
          </button>
        </div>
      </div>

      {isAddingNew && (
        <div className="glass-panel animate-fade-in" style={{ padding: '1.75rem', marginBottom: '2rem', border: '1px solid var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <h3 style={{ fontSize: '1.2rem', color: '#fff' }}>Neue Vokabel manuell eintragen</h3>
            <button
              type="button"
              onClick={() => setIsAddingNew(false)}
              className="btn btn-ghost btn-sm"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleCreateNew}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Fremdwort ({language === 'en' ? 'Englisch' : 'Latein'}) *
                </label>
                <input
                  type="text"
                  required
                  value={newWordData.word || ''}
                  onChange={(e) => setNewWordData({ ...newWordData, word: e.target.value })}
                  placeholder="z.B. challenge"
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Deutsche Bedeutung *
                </label>
                <input
                  type="text"
                  required
                  value={newWordData.translation || ''}
                  onChange={(e) => setNewWordData({ ...newWordData, translation: e.target.value })}
                  placeholder="z.B. die Herausforderung"
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Lektion / Schul-Einheit
                </label>
                <input
                  type="text"
                  value={newWordData.lesson || ''}
                  onChange={(e) => setNewWordData({ ...newWordData, lesson: e.target.value })}
                  placeholder="z.B. Unit 1: Back to School"
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Wortart
                </label>
                <select
                  value={newWordData.partOfSpeech || 'noun'}
                  onChange={(e) => setNewWordData({ ...newWordData, partOfSpeech: e.target.value as PartOfSpeech })}
                  className="input-field"
                >
                  {Object.entries(PART_OF_SPEECH_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.badge} - {v.de}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Zuweisung / Sichtbarkeit
                </label>
                <select
                  value={newWordData.profileId || 'shared'}
                  onChange={(e) => setNewWordData({ ...newWordData, profileId: e.target.value === 'shared' ? null : e.target.value })}
                  className="input-field"
                >
                  <option value="shared">🌐 Gemeinsam (für alle Schüler)</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      👤 {p.avatar} {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Beispielsatz (Fremdsprache)
                </label>
                <input
                  type="text"
                  value={newWordData.exampleSentence || ''}
                  onChange={(e) => setNewWordData({ ...newWordData, exampleSentence: e.target.value })}
                  placeholder="z.B. This test is a big challenge."
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Deutsche Übersetzung des Beispielsatzes
                </label>
                <input
                  type="text"
                  value={newWordData.exampleTranslation || ''}
                  onChange={(e) => setNewWordData({ ...newWordData, exampleTranslation: e.target.value })}
                  placeholder="z.B. Dieser Test ist eine große Herausforderung."
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  Zusatzhinweis / Grammatik
                </label>
                <input
                  type="text"
                  value={newWordData.notes || ''}
                  onChange={(e) => setNewWordData({ ...newWordData, notes: e.target.value })}
                  placeholder="z.B. Plural: challenges"
                  className="input-field"
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setIsAddingNew(false)}
                className="btn btn-secondary"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="btn btn-primary"
              >
                <Plus size={16} />
                <span>Vokabel speichern</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 260px', width: '100%' }}>
          <Search
            size={17}
            color="var(--text-muted)"
            style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Nach Vokabel, Übersetzung oder Notiz suchen..."
            className="input-field"
            style={{ paddingLeft: '2.5rem', width: '100%' }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            flexWrap: 'wrap',
            flex: '1 1 300px',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 150px', minWidth: '0' }}>
            <Filter size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            <select
              value={selectedLesson}
              onChange={(e) => setSelectedLesson(e.target.value)}
              className="input-field"
              style={{ width: '100%' }}
            >
              <option value="all">Alle Lektionen ({languageWords.length})</option>
              {lessons.map(l => (
                <option key={l} value={l}>
                  {l} ({languageWords.filter(w => w.lesson === l).length})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 140px', minWidth: '0' }}>
            <User size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            <select
              value={selectedProfileScope}
              onChange={(e) => setSelectedProfileScope(e.target.value)}
              className="input-field"
              style={{ width: '100%' }}
              title="Nach Zuweisung filtern"
            >
              <option value="all">Alle Vokabeln</option>
              <option value="shared">🌐 Nur Gemeinsame</option>
              {profiles.map(p => (
                <option key={p.id} value={p.id}>
                  👤 {p.avatar} {p.name}
                </option>
              ))}
            </select>
          </div>

          {selectedLesson !== 'all' && (
            <>
              <button
                type="button"
                onClick={() => openRenameLesson(selectedLesson)}
                className="btn btn-secondary btn-sm"
                style={{
                  padding: '0.55rem 0.85rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  whiteSpace: 'nowrap',
                  fontSize: '0.85rem',
                  flexShrink: 0,
                }}
                title={`Lektion "${selectedLesson}" umbenennen oder mit einer anderen Lektion zusammenführen`}
              >
                <Edit3 size={15} />
                <span>Umbenennen / Zusammenführen</span>
              </button>

              <button
                type="button"
                onClick={() => setLessonToDelete(selectedLesson)}
                className="btn btn-sm"
                style={{
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: '#ef4444',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  padding: '0.55rem 0.85rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  fontWeight: 500,
                  fontSize: '0.85rem',
                  borderRadius: 'var(--radius-md)',
                  flexShrink: 0,
                }}
                title={`Lektion "${selectedLesson}" mit allen Vokabeln löschen`}
              >
                <Trash2 size={15} />
                <span>Lektion löschen</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Desktop Table View (>= 768px) */}
      <div className="word-manager-desktop-table glass-panel" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.85rem 1rem', width: '50px' }}>Audio</th>
                <th style={{ padding: '0.85rem 1rem' }}>Fremdwort</th>
                <th style={{ padding: '0.85rem 1rem' }}>Bedeutung (Deutsch)</th>
                <th style={{ padding: '0.85rem 1rem' }}>Wortart & Lektion</th>
                <th style={{ padding: '0.85rem 1rem' }}>Kasten</th>
                <th style={{ padding: '0.85rem 1rem', width: '90px', textAlign: 'right' }}>Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {filteredWords.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Keine Vokabeln für diesen Filter gefunden.
                  </td>
                </tr>
              ) : (
                filteredWords.map((item) => {
                  const isEditing = editingWordId === item.id;
                  const pos = PART_OF_SPEECH_LABELS[item.partOfSpeech] || PART_OF_SPEECH_LABELS.other;

                  if (isEditing) {
                    return (
                      <tr key={item.id} style={{ background: 'rgba(99, 102, 241, 0.08)', borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <AudioButton text={editFormData.word || item.word} language={language} size="sm" />
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <input
                            type="text"
                            value={editFormData.word || ''}
                            onChange={(e) => setEditFormData({ ...editFormData, word: e.target.value })}
                            className="input-field"
                            style={{ padding: '0.35rem 0.6rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <input
                            type="text"
                            value={editFormData.translation || ''}
                            onChange={(e) => setEditFormData({ ...editFormData, translation: e.target.value })}
                            className="input-field"
                            style={{ padding: '0.35rem 0.6rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <input
                            type="text"
                            value={editFormData.lesson || ''}
                            onChange={(e) => setEditFormData({ ...editFormData, lesson: e.target.value })}
                            className="input-field"
                            style={{ padding: '0.35rem 0.6rem', marginBottom: '0.3rem' }}
                          />
                          <select
                            value={editFormData.partOfSpeech || 'noun'}
                            onChange={(e) => setEditFormData({ ...editFormData, partOfSpeech: e.target.value as PartOfSpeech })}
                            className="input-field"
                            style={{ padding: '0.35rem 0.6rem', marginBottom: '0.3rem' }}
                          >
                            {Object.entries(PART_OF_SPEECH_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>{v.badge} - {v.de}</option>
                            ))}
                          </select>
                          <select
                            value={editFormData.profileId || 'shared'}
                            onChange={(e) => setEditFormData({ ...editFormData, profileId: e.target.value === 'shared' ? null : e.target.value })}
                            className="input-field"
                            style={{ padding: '0.35rem 0.6rem' }}
                            title="Zuweisung"
                          >
                            <option value="shared">🌐 Gemeinsam</option>
                            {profiles.map((p) => (
                              <option key={p.id} value={p.id}>
                                👤 {p.avatar} {p.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          Kasten {item.box}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="btn btn-success btn-sm"
                              style={{
                                minWidth: '44px',
                                minHeight: '44px',
                                padding: 0,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                              title="Speichern"
                              aria-label="Speichern"
                            >
                              <Check size={18} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingWordId(null)}
                              className="btn btn-secondary btn-sm"
                              style={{
                                minWidth: '44px',
                                minHeight: '44px',
                                padding: 0,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                              title="Abbrechen"
                              aria-label="Abbrechen"
                            >
                              <X size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <AudioButton text={item.word} language={language} size="sm" />
                      </td>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#fff' }}>
                        <div>{item.word}</div>
                        {item.phonetic && (
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            {item.phonetic}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div>{item.translation}</div>
                        {item.notes && (
                          <span style={{ fontSize: '0.78rem', color: 'var(--primary-light)' }}>
                            💡 {item.notes}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', alignItems: 'flex-start' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span
                              className="badge"
                              style={{
                                background: `${pos.color}20`,
                                color: pos.color,
                                fontSize: '0.7rem',
                              }}
                            >
                              {pos.badge}
                            </span>
                            {!item.profileId ? (
                              <span
                                className="badge"
                                style={{
                                  background: 'rgba(59, 130, 246, 0.15)',
                                  color: '#60a5fa',
                                  fontSize: '0.68rem',
                                  textTransform: 'none',
                                }}
                                title="Gemeinsame Vokabel (für alle Schüler sichtbar)"
                              >
                                🌐 Gemeinsam
                              </span>
                            ) : (
                              <span
                                className="badge"
                                style={{
                                  background: 'rgba(99, 102, 241, 0.2)',
                                  color: '#a5b4fc',
                                  fontSize: '0.68rem',
                                  textTransform: 'none',
                                }}
                                title={`Individuell zugewiesen an Schüler: ${profiles.find(p => p.id === item.profileId)?.name || 'Profil'}`}
                              >
                                👤 {profiles.find(p => p.id === item.profileId)?.name || 'Individuell'}
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {item.lesson}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Layers size={13} color="var(--text-muted)" />
                          <span style={{ fontWeight: 600, color: item.box >= 4 ? 'var(--success)' : item.box <= 2 ? 'var(--warning)' : '#fff' }}>
                            {item.box}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            className="btn btn-ghost btn-sm"
                            style={{
                              minWidth: '44px',
                              minHeight: '44px',
                              padding: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--text-secondary)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                            title="Bearbeiten"
                            aria-label="Bearbeiten"
                          >
                            <Edit3 size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Vokabel "${item.word}" ${!item.profileId ? "für ALLE Profile " : ""}wirklich löschen?`)) {
                                onDeleteWord(item.id).catch(error => alert(error.message));
                              }
                            }}
                            className="btn btn-ghost btn-sm"
                            style={{
                              minWidth: '44px',
                              minHeight: '44px',
                              padding: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--danger)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                            title="Löschen"
                            aria-label="Löschen"
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List View (< 768px) */}
      <div className="word-manager-mobile-list">
        {filteredWords.length === 0 ? (
          <div className="glass-panel" style={{ padding: '2.5rem 1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Keine Vokabeln für diesen Filter gefunden.
          </div>
        ) : (
          filteredWords.map((item) => {
            const isEditing = editingWordId === item.id;
            const pos = PART_OF_SPEECH_LABELS[item.partOfSpeech] || PART_OF_SPEECH_LABELS.other;

            if (isEditing) {
              return (
                <div
                  key={item.id}
                  className="glass-panel animate-scale-up"
                  style={{
                    padding: '1.1rem',
                    border: '1px solid var(--primary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                    background: 'rgba(99, 102, 241, 0.08)',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--primary-light)' }}>
                    Vokabel bearbeiten
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                      Fremdwort ({language === 'en' ? 'Englisch' : 'Latein'})
                    </label>
                    <input
                      type="text"
                      value={editFormData.word || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, word: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                      Deutsche Bedeutung
                    </label>
                    <input
                      type="text"
                      value={editFormData.translation || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, translation: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                        Lektion
                      </label>
                      <input
                        type="text"
                        value={editFormData.lesson || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, lesson: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                        Wortart
                      </label>
                      <select
                        value={editFormData.partOfSpeech || 'noun'}
                        onChange={(e) => setEditFormData({ ...editFormData, partOfSpeech: e.target.value as PartOfSpeech })}
                        className="input-field"
                      >
                        {Object.entries(PART_OF_SPEECH_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v.badge} - {v.de}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="btn btn-success"
                      style={{ flex: 1, minHeight: '44px' }}
                    >
                      <Check size={16} />
                      <span>Speichern</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingWordId(null)}
                      className="btn btn-secondary"
                      style={{ flex: 1, minHeight: '44px' }}
                    >
                      <X size={16} />
                      <span>Abbrechen</span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className="glass-panel"
                style={{
                  padding: '0.9rem 1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {/* Card Top: Word, Speaker, Badges */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                    <AudioButton text={item.word} language={language} size="sm" />
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontWeight: 700, fontSize: '1.05rem', color: '#fff', wordBreak: 'break-word' }}>
                        {item.word}
                      </span>
                      {item.phonetic && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace', marginLeft: '0.35rem' }}>
                          {item.phonetic}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                    <span
                      className="badge"
                      style={{
                        background: `${pos.color}20`,
                        color: pos.color,
                        fontSize: '0.7rem',
                      }}
                    >
                      {pos.badge}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', background: 'rgba(255,255,255,0.06)', padding: '0.15rem 0.45rem', borderRadius: 'var(--radius-sm)' }}>
                      <Layers size={11} color="var(--text-muted)" />
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: item.box >= 4 ? 'var(--success)' : item.box <= 2 ? 'var(--warning)' : '#fff' }}>
                        K{item.box}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Middle: Translation & Note */}
                <div style={{ fontSize: '0.92rem', color: 'var(--text-primary)', wordBreak: 'break-word', paddingLeft: '2.4rem' }}>
                  {item.translation}
                  {item.notes && (
                    <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--primary-light)', marginTop: '2px' }}>
                      💡 {item.notes}
                    </span>
                  )}
                </div>

                {/* Card Bottom: Lesson & Actions */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.4rem', borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', minWidth: 0 }}>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '170px' }}>
                      📚 {item.lesson}
                    </span>
                    {item.profileId && (
                      <span style={{ color: '#a5b4fc' }}>
                        👤 {profiles.find(p => p.id === item.profileId)?.name || 'Individuell'}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(item)}
                      className="btn btn-ghost btn-sm"
                      style={{
                        minWidth: '40px',
                        minHeight: '40px',
                        padding: 0,
                        color: 'var(--text-secondary)',
                      }}
                      title="Bearbeiten"
                      aria-label="Bearbeiten"
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Vokabel "${item.word}" ${!item.profileId ? "für ALLE Profile " : ""}wirklich löschen?`)) {
                          onDeleteWord(item.id).catch(error => alert(error.message));
                        }
                      }}
                      className="btn btn-ghost btn-sm"
                      style={{
                        minWidth: '40px',
                        minHeight: '40px',
                        padding: 0,
                        color: 'var(--danger)',
                      }}
                      title="Löschen"
                      aria-label="Löschen"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: Lektionen Übersicht & Verwaltung */}
      {isLessonModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 15, 29, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
            padding: '1rem',
          }}
          onClick={() => setIsLessonModalOpen(false)}
        >
          <div
            className="glass-panel animate-scale-up"
            style={{
              maxWidth: '560px',
              width: '100%',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              padding: '1.75rem',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Layers size={20} color="var(--primary)" />
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#fff' }}>
                  Lektionen verwalten ({lessons.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLessonModalOpen(false)}
                className="btn btn-ghost btn-sm"
                style={{
                  minWidth: '44px',
                  minHeight: '44px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="Schließen"
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Hier siehst du alle angelegten Lektionen für {language === 'en' ? 'Englisch' : 'Latein'}. Du kannst Lektionen herausfiltern, umbenennen, zusammenführen oder komplett löschen.
            </p>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.6rem', paddingRight: '0.35rem', marginBottom: '1.25rem' }}>
              {lessons.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Keine Lektionen vorhanden.
                </div>
              ) : (
                lessons.map(lessonName => {
                  const count = languageWords.filter(w => w.lesson === lessonName).length;
                  const isCurrent = selectedLesson === lessonName;
                  return (
                    <div
                      key={lessonName}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        padding: '0.85rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        background: isCurrent ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-surface-elevated)',
                        border: isCurrent ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.95rem', color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          📁 {lessonName}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                          {count} {count === 1 ? 'Vokabel' : 'Vokabeln'}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLesson(lessonName);
                            setIsLessonModalOpen(false);
                          }}
                          className={`btn btn-sm ${isCurrent ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ fontSize: '0.8rem', padding: '0.35rem 0.7rem' }}
                        >
                          {isCurrent ? 'Ausgewählt' : 'Anzeigen'}
                        </button>

                        <button
                          type="button"
                          onClick={() => openRenameLesson(lessonName)}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem' }}
                          title={`Lektion "${lessonName}" umbenennen oder zusammenführen`}
                        >
                          <Edit3 size={14} />
                          <span>Umbenennen</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setLessonToDelete(lessonName);
                          }}
                          className="btn btn-ghost btn-sm"
                          style={{
                            color: '#ef4444',
                            padding: '0.35rem 0.6rem',
                            background: 'rgba(239, 68, 68, 0.1)',
                          }}
                          title={`Lektion "${lessonName}" löschen`}
                        >
                          <Trash2 size={15} />
                          <span style={{ fontSize: '0.8rem' }}>Löschen</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setIsLessonModalOpen(false);
                  setIsOrganizerOpen(true);
                }}
                disabled={languageWords.length === 0}
                className="btn btn-primary btn-sm"
                title="Wörter per KI mit Vorschau in neue Lektionen umsortieren"
              >
                <Sparkles size={15} />
                <span>Mit KI umsortieren (Vorschau)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLessonModalOpen(false)}
                className="btn btn-secondary"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}

      {isOrganizerOpen && (
        <LessonOrganizerModal
          isOpen={isOrganizerOpen}
          onClose={() => setIsOrganizerOpen(false)}
          words={languageWords}
          lessons={lessons}
          language={language}
          geminiApiKey={geminiApiKey}
          aiConfig={aiConfig}
          aiAvailable={aiAvailable}
          onApplyWords={onBatchUpdateWords}
          onOpenSettings={onOpenSettings}
        />
      )}

      {/* Modal: Lektion umbenennen / zusammenführen */}
      {lessonToRename && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 15, 29, 0.8)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1001,
            padding: '1rem',
          }}
          onClick={() => setLessonToRename(null)}
        >
          <form
            onSubmit={handleExecuteRenameLesson}
            className="glass-panel animate-scale-up"
            style={{
              maxWidth: '500px',
              width: '100%',
              padding: '1.75rem',
              border: '1px solid var(--border-medium)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6)',
              background: 'var(--bg-surface)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Edit3 size={20} color="var(--primary-light)" />
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#fff' }}>
                  Lektion umbenennen / zusammenführen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLessonToRename(null)}
                className="btn btn-ghost btn-sm"
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                borderRadius: 'var(--radius-md)',
                padding: '0.85rem 1rem',
                marginBottom: '1rem',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                Aktuelle Lektion ({lessonToRenameWordCount} {lessonToRenameWordCount === 1 ? 'Vokabel' : 'Vokabeln'}):
              </div>
              <div style={{ fontWeight: 600, fontSize: '1rem', color: '#fff' }}>
                📁 {lessonToRename}
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="rename-lesson-input" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Neuer Lektionsname
              </label>
              <input
                id="rename-lesson-input"
                type="text"
                required
                maxLength={200}
                value={targetLessonName}
                onChange={(e) => setTargetLessonName(e.target.value)}
                placeholder="z.B. Unit 1: It's fun at home"
                className="input-field"
                style={{ width: '100%' }}
                autoFocus
              />
            </div>

            {lessons.filter((l) => l !== lessonToRename).length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                <label htmlFor="merge-lesson-select" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  Oder direkt mit bestehender Lektion zusammenführen
                </label>
                <select
                  id="merge-lesson-select"
                  value={lessons.includes(trimmedTargetLesson) && trimmedTargetLesson !== lessonToRename ? trimmedTargetLesson : ''}
                  onChange={(e) => {
                    if (e.target.value) setTargetLessonName(e.target.value);
                  }}
                  className="input-field"
                  style={{ width: '100%' }}
                >
                  <option value="">Bestehende Ziel-Lektion wählen…</option>
                  {lessons
                    .filter((l) => l !== lessonToRename)
                    .map((l) => (
                      <option key={l} value={l}>
                        {l} ({languageWords.filter((w) => w.lesson === l).length} Wörter)
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div
              style={{
                fontSize: '0.82rem',
                padding: '0.6rem 0.8rem',
                borderRadius: 'var(--radius-sm)',
                background: isMergingLesson ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-surface-elevated)',
                color: isMergingLesson ? 'var(--primary-light)' : 'var(--text-secondary)',
                border: isMergingLesson ? '1px solid rgba(99, 102, 241, 0.35)' : '1px solid var(--border-subtle)',
                marginBottom: '1.25rem',
              }}
            >
              {isMergingLesson ? (
                <span>
                  ℹ️ Alle <strong>{lessonToRenameWordCount} Vokabeln</strong> werden mit <strong>„{trimmedTargetLesson}“</strong> zusammengeführt. Lernfortschritte bleiben vollständig erhalten.
                </span>
              ) : (
                <span>
                  Alle <strong>{lessonToRenameWordCount} Vokabeln</strong> erhalten den neuen Lektionsnamen. Lernfortschritte bleiben erhalten.
                </span>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setLessonToRename(null)}
                className="btn btn-secondary"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={isRenamingLesson || !trimmedTargetLesson || trimmedTargetLesson === lessonToRename}
                className="btn btn-primary"
              >
                <Check size={16} />
                <span>{isMergingLesson ? 'Zusammenführen' : 'Umbenennen'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal: Gesamte Lektion löschen */}
      {lessonToDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 15, 29, 0.8)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1001,
            padding: '1rem',
          }}
          onClick={() => setLessonToDelete(null)}
        >
          <div
            className="glass-panel animate-scale-up"
            style={{
              maxWidth: '480px',
              width: '100%',
              padding: '2rem',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 25px rgba(239, 68, 68, 0.2)',
              background: 'var(--bg-surface)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.25rem' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ef4444',
                  flexShrink: 0,
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                }}
              >
                <Trash2 size={24} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#fff' }}>Gesamte Lektion löschen?</h3>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Unwiderrufliche Aktion
                </p>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                borderRadius: 'var(--radius-md)',
                padding: '1rem 1.15rem',
                marginBottom: '1.5rem',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Lektion:
              </div>
              <div style={{ fontWeight: 600, fontSize: '1.1rem', color: '#fff', marginBottom: '0.5rem' }}>
                📁 {lessonToDelete}
              </div>
              <div
                style={{
                  fontSize: '0.86rem',
                  color: '#f87171',
                  background: 'rgba(239, 68, 68, 0.1)',
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                }}
              >
                <span>⚠️</span>
                <span>
                  Alle <strong>{lessonToDeleteWordCount} Vokabeln</strong> dieser Lektion werden dauerhaft gelöscht.
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setLessonToDelete(null)}
                className="btn btn-secondary"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => handleExecuteDeleteLesson(lessonToDelete)}
                className="btn"
                style={{
                  background: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontWeight: 600,
                  padding: '0.65rem 1.25rem',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: '0 4px 14px rgba(220, 38, 38, 0.4)',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={16} />
                <span>Lektion & alle Wörter löschen</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isPrintViewOpen && (
        <VocabPrintView
          isOpen={isPrintViewOpen}
          onClose={() => setIsPrintViewOpen(false)}
          filteredWords={filteredWords}
          allLanguageWords={languageWords}
          language={language}
          lessons={lessons}
          initialLesson={selectedLesson}
          hasActiveFilters={
            selectedLesson !== 'all' ||
            selectedProfileScope !== 'all' ||
            searchTerm.trim().length > 0
          }
        />
      )}
    </div>
  );
};
