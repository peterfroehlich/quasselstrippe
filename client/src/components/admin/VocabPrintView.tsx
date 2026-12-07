import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Info, Scissors, FoldHorizontal } from 'lucide-react';
import { PART_OF_SPEECH_LABELS } from '../../types/vocabulary';
import type { Language, WordItem } from '../../types/vocabulary';
import './VocabPrintView.css';

interface VocabPrintViewProps {
  isOpen: boolean;
  onClose: () => void;
  filteredWords: WordItem[];
  allLanguageWords: WordItem[];
  language: Language;
  lessons: string[];
  initialLesson: string;
  hasActiveFilters: boolean;
}

type DensityPreset = 'compact' | 'standard' | 'large';
type SortOption = 'default' | 'alpha' | 'lesson';
type CenterLineStyle = 'fold' | 'cut';

const DENSITY_CONFIG: Record<DensityPreset, { label: string; rowsPerCol: number }> = {
  compact: { label: 'Kompakt (56 / Seite)', rowsPerCol: 28 },
  standard: { label: 'Standard (48 / Seite)', rowsPerCol: 24 },
  large: { label: 'Groß (36 / Seite)', rowsPerCol: 18 },
};

export const VocabPrintView: React.FC<VocabPrintViewProps> = ({
  isOpen,
  onClose,
  filteredWords,
  allLanguageWords,
  language,
  lessons,
  initialLesson,
  hasActiveFilters,
}) => {
  const [scope, setScope] = useState<string>('current');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [density, setDensity] = useState<DensityPreset>('standard');
  const [showPartOfSpeech, setShowPartOfSpeech] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [centerLineStyle, setCenterLineStyle] = useState<CenterLineStyle>('fold');

  useEffect(() => {
    if (!isOpen) return;

    document.body.classList.add('vocab-print-active');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('vocab-print-active');
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const foreignLangLabel = language === 'en' ? 'Englisch' : 'Latein';

  const selectedWords = useMemo(() => {
    let base: WordItem[];
    if (scope === 'current') {
      base = filteredWords;
    } else if (scope === 'all') {
      base = allLanguageWords;
    } else if (scope.startsWith('lesson:')) {
      const lessonName = scope.slice('lesson:'.length);
      base = allLanguageWords.filter((w) => w.lesson === lessonName);
    } else {
      base = filteredWords;
    }

    const list = [...base];
    if (sortBy === 'alpha') {
      list.sort((a, b) => a.word.localeCompare(b.word, language === 'en' ? 'en' : 'de', { sensitivity: 'base' }));
    } else if (sortBy === 'lesson') {
      list.sort((a, b) => {
        const lessonCmp = (a.lesson || '').localeCompare(b.lesson || '', 'de', { numeric: true });
        if (lessonCmp !== 0) return lessonCmp;
        return a.word.localeCompare(b.word, language === 'en' ? 'en' : 'de', { sensitivity: 'base' });
      });
    }
    return list;
  }, [scope, filteredWords, allLanguageWords, sortBy, language]);

  const headerTitle = useMemo(() => {
    if (scope === 'all') {
      return `Vokabelübersicht – ${foreignLangLabel} (Alle Lektionen)`;
    }
    if (scope.startsWith('lesson:')) {
      return scope.slice('lesson:'.length);
    }
    if (initialLesson !== 'all') {
      return initialLesson;
    }
    return `Vokabelübersicht – ${foreignLangLabel}`;
  }, [scope, initialLesson, foreignLangLabel]);

  const rowsPerCol = DENSITY_CONFIG[density].rowsPerCol;
  const wordsPerPage = rowsPerCol * 2;

  const pages = useMemo(() => {
    const result: Array<{ left: WordItem[]; right: WordItem[] }> = [];
    for (let i = 0; i < selectedWords.length; i += wordsPerPage) {
      const slice = selectedWords.slice(i, i + wordsPerPage);
      result.push({
        left: slice.slice(0, rowsPerCol),
        right: slice.slice(rowsPerCol, wordsPerPage),
      });
    }
    return result;
  }, [selectedWords, wordsPerPage, rowsPerCol]);

  const totalDuplexSheets = Math.ceil(pages.length / 2);

  if (!isOpen) return null;

  const renderWordCell = (item: WordItem | undefined) => {
    if (!item) return null;
    const noteParts: string[] = [];
    if (showNotes) {
      if (item.phonetic) noteParts.push(item.phonetic);
      if (item.notes) noteParts.push(item.notes);
    }
    const posBadge = PART_OF_SPEECH_LABELS[item.partOfSpeech]?.badge;

    return (
      <>
        <div className="vocab-print-word-line">
          <span className="vocab-print-word">{item.word}</span>
          {showPartOfSpeech && posBadge && (
            <span className="vocab-print-pos-badge">{posBadge}</span>
          )}
        </div>
        {noteParts.length > 0 && (
          <div className="vocab-print-note">{noteParts.join(' · ')}</div>
        )}
      </>
    );
  };

  const renderTranslationCell = (item: WordItem | undefined) => {
    if (!item) return null;
    return <span className="vocab-print-translation">{item.translation}</span>;
  };

  const content = (
    <div className="vocab-print-portal" role="dialog" aria-modal="true" aria-label="Vokabelübersicht drucken">
      {/* Screen-only Toolbar */}
      <div className="vocab-print-toolbar vocab-print-no-print">
        <div className="vocab-print-toolbar-top">
          <div>
            <h2 style={{ fontSize: '1.15rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Printer size={18} />
              <span>Druckansicht – Zweireihiges Faltblatt (Duplex)</span>
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
              {selectedWords.length} Vokabeln · {pages.length} {pages.length === 1 ? 'Seite' : 'Seiten'} ({totalDuplexSheets} {totalDuplexSheets === 1 ? 'Duplex-Blatt' : 'Duplex-Blätter'} A4)
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={selectedWords.length === 0}
              className="btn btn-primary btn-sm"
            >
              <Printer size={15} />
              <span>Drucken / Als PDF speichern</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              title="Schließen (Esc)"
            >
              <X size={16} />
              <span>Schließen</span>
            </button>
          </div>
        </div>

        <div className="vocab-print-toolbar-controls">
          <label className="vocab-print-control-group">
            <span>Auswahl:</span>
            <select value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="current">
                {hasActiveFilters
                  ? `Aktuelle Filterung (${filteredWords.length})`
                  : `Aktuelle Auswahl (${filteredWords.length})`}
              </option>
              <option value="all">Alle Vokabeln – {foreignLangLabel} ({allLanguageWords.length})</option>
              {lessons.map((lesson) => (
                <option key={lesson} value={`lesson:${lesson}`}>
                  {lesson} ({allLanguageWords.filter((w) => w.lesson === lesson).length})
                </option>
              ))}
            </select>
          </label>

          <label className="vocab-print-control-group">
            <span>Sortierung:</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)}>
              <option value="default">Wie in Liste</option>
              <option value="alpha">Alphabetisch (A–Z)</option>
              <option value="lesson">Nach Lektion</option>
            </select>
          </label>

          <label className="vocab-print-control-group">
            <span>Dichte:</span>
            <select value={density} onChange={(e) => setDensity(e.target.value as DensityPreset)}>
              {Object.entries(DENSITY_CONFIG).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>

          <label className="vocab-print-control-group">
            <span>Mittellinie:</span>
            <select
              value={centerLineStyle}
              onChange={(e) => setCenterLineStyle(e.target.value as CenterLineStyle)}
            >
              <option value="fold">Faltlinie (durchgezogen)</option>
              <option value="cut">Schnittlinie (gestrichelt)</option>
            </select>
          </label>

          <label className="vocab-print-checkbox">
            <input
              type="checkbox"
              checked={showPartOfSpeech}
              onChange={(e) => setShowPartOfSpeech(e.target.checked)}
            />
            <span>Wortart</span>
          </label>

          <label className="vocab-print-checkbox">
            <input
              type="checkbox"
              checked={showNotes}
              onChange={(e) => setShowNotes(e.target.checked)}
            />
            <span>Notizen / Lautschrift</span>
          </label>
        </div>

        <div className="vocab-print-duplex-hint">
          <Info size={15} style={{ flexShrink: 0, color: '#818cf8' }} />
          <span>
            <strong>Duplex-Ausrichtung:</strong> Alle 4 Spalten sind exakt gleich breit (je 25 %) bei symmetrischen 10 mm Seitenrändern.
            Im Druckdialog <strong>„Beidseitig – Lange Kante“</strong> und Skalierung <strong>„100 % / Tatsächliche Größe“</strong> wählen,
            dann liegen die Faltlinien bei 25 %, 50 % und 75 % auf Vorder- und Rückseite exakt übereinander.
          </span>
        </div>
      </div>

      {/* Preview & Printable Pages */}
      <div className="vocab-print-preview-area">
        {pages.length === 0 ? (
          <div className="vocab-print-empty">
            <p style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Keine Vokabeln für die aktuelle Auswahl gefunden.</p>
            <p style={{ fontSize: '0.85rem' }}>Wähle oben eine andere Lektion oder „Alle Vokabeln“ aus.</p>
          </div>
        ) : (
          pages.map((page, pageIndex) => {
            const pageNumber = pageIndex + 1;
            const sheetNumber = Math.floor(pageIndex / 2) + 1;
            const isFront = pageIndex % 2 === 0;
            const sideLabel = isFront ? 'Vorderseite' : 'Rückseite';

            return (
              <div key={pageIndex} className="vocab-print-sheet-wrapper">
                <div className="vocab-print-sheet-label vocab-print-no-print">
                  <span>Blatt {sheetNumber}</span>
                  <span className={`vocab-print-side-badge ${isFront ? 'front' : 'back'}`}>
                    {sideLabel}
                  </span>
                  <span>· Seite {pageNumber} von {pages.length}</span>
                </div>

                <section className={`vocab-print-sheet density-${density}`}>
                  <div className="vocab-print-page-inner">
                    {/* Uniform Page Header */}
                    <header className="vocab-print-page-header">
                      <div>
                        <div className="vocab-print-page-title">{headerTitle}</div>
                        <div className="vocab-print-page-subtitle">
                          {foreignLangLabel} ↔ Deutsch · {selectedWords.length} Vokabeln · Zweireihiges Faltblatt
                        </div>
                      </div>
                      <div className="vocab-print-page-meta">
                        <div>
                          <strong>Seite {pageNumber} / {pages.length}</strong>
                        </div>
                        <div>
                          Blatt {sheetNumber} · {sideLabel}
                        </div>
                      </div>
                    </header>

                    {/* Top Fold Markers at exact 25% / 50% / 75% */}
                    <div className="vocab-print-fold-bar" aria-hidden="true">
                      <span className="vocab-print-fold-tag pos-25">┆ Falten</span>
                      <span className="vocab-print-fold-tag pos-50">
                        {centerLineStyle === 'cut' ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6mm' }}>
                            <Scissors size={7} /> Trennen
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6mm' }}>
                            <FoldHorizontal size={7} /> Mitte
                          </span>
                        )}
                      </span>
                      <span className="vocab-print-fold-tag pos-75">┆ Falten</span>
                    </div>

                    {/* Exact 4x25% Table Frame */}
                    <div className="vocab-print-table-frame">
                      {/* Mathematically centered guide lines for exact duplex overlay */}
                      <div className="vocab-print-guide-line fold-25" aria-hidden="true" />
                      <div
                        className={`vocab-print-guide-line center-50 ${centerLineStyle === 'cut' ? 'is-cut' : ''}`}
                        aria-hidden="true"
                      />
                      <div className="vocab-print-guide-line fold-75" aria-hidden="true" />

                      {/* Column Header Row */}
                      <div className="vocab-print-col-header">
                        <div className="vocab-print-col-header-cell">{foreignLangLabel}</div>
                        <div className="vocab-print-col-header-cell">Deutsch</div>
                        <div className="vocab-print-col-header-cell">{foreignLangLabel}</div>
                        <div className="vocab-print-col-header-cell">Deutsch</div>
                      </div>

                      {/* Fixed-count Rows */}
                      <div className="vocab-print-rows">
                        {Array.from({ length: rowsPerCol }).map((_, rowIdx) => {
                          const leftItem = page.left[rowIdx];
                          const rightItem = page.right[rowIdx];
                          return (
                            <div key={rowIdx} className="vocab-print-row">
                              <div className="vocab-print-cell">{renderWordCell(leftItem)}</div>
                              <div className="vocab-print-cell">{renderTranslationCell(leftItem)}</div>
                              <div className="vocab-print-cell">{renderWordCell(rightItem)}</div>
                              <div className="vocab-print-cell">{renderTranslationCell(rightItem)}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bottom Fold Markers at exact 25% / 50% / 75% */}
                    <div className="vocab-print-fold-bar" aria-hidden="true">
                      <span className="vocab-print-fold-tag pos-25">┆ Faltlinie</span>
                      <span className="vocab-print-fold-tag pos-50">
                        {centerLineStyle === 'cut' ? '✂ Schnittlinie' : '│ Mittellinie'}
                      </span>
                      <span className="vocab-print-fold-tag pos-75">┆ Faltlinie</span>
                    </div>
                  </div>
                </section>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return createPortal(content, document.body);
};
