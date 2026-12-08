import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  RotateCcw,
  EyeOff,
  Eye,
  CheckCircle2,
  Calendar,
  Ruler,
  Cake,
  Building2,
  Users,
  Globe,
  Undo2,
  Wand2,
  Search,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Crosshair,
  ShieldAlert,
  Maximize2,
} from 'lucide-react';
import type { Character, RoomPhase, SchoolMeta } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';
import { ImageLightbox } from './ImageLightbox';
import {
  formatAgeLocalized,
  formatBirthdayLocalized,
  formatDateLocalized,
  formatMonthLocalized,
  formatWeaponTypeLocalized,
  getAgeMatches,
  getAltMatches,
  getAltTypeDisplayName,
  getAltTypeMatches,
  getCharDisplayName,
  getClubDisplayName,
  getClubMatches,
  getDateMatches,
  getHeightMatches,
  getNpcMatches,
  getSchoolDisplayName,
  getSchoolMatches,
  getWeaponMatches,
  parseAge,
  parseHeightCm,
  parseIsoDate,
} from '../utils/autoEliminate';

interface CharacterDetailSidebarProps {
  character: Character | null;
  mySecretChar: Character | null;
  isViewingOwnSecret: boolean;
  secretHidden: boolean;
  schaleLogo: string;
  activeCharacters: Character[];
  schools: SchoolMeta[];
  schoolLogoMap: Record<string, string>;
  eliminatedSet: Set<string>;
  phase: RoomPhase;
  includeNpc: boolean;
  includeAlts: boolean;
  secretConfirmed: boolean;
  undoCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCloseCharacter: () => void;
  onReturnToSecret: () => void;
  onToggleSecretHidden: () => void;
  onToggleSingle: (character: Character) => void;
  onPickSecret: (character: Character) => void;
  onEliminateBatch: (ids: string[]) => void;
  onUndo: () => void;
  onResetAll: () => void;
  onLightboxOpenChange?: (open: boolean) => void;
}

type AutoTab = 'school' | 'club' | 'weapon' | 'alts' | 'age' | 'height' | 'jp' | 'gl';

export const CharacterDetailSidebar: React.FC<CharacterDetailSidebarProps> = ({
  character,
  mySecretChar,
  isViewingOwnSecret,
  secretHidden,
  schaleLogo,
  activeCharacters,
  schools,
  schoolLogoMap,
  eliminatedSet,
  phase,
  includeNpc,
  includeAlts,
  secretConfirmed,
  undoCount,
  mobileOpen,
  onCloseMobile,
  onCloseCharacter,
  onReturnToSecret,
  onToggleSecretHidden,
  onToggleSingle,
  onPickSecret,
  onEliminateBatch,
  onUndo,
  onResetAll,
  onLightboxOpenChange,
}) => {
  const { lang, t } = useLanguage();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(true);
  const [autoTab, setAutoTab] = useState<AutoTab>('school');
  const [selectedSchool, setSelectedSchool] = useState<string>('');
  const [selectedClub, setSelectedClub] = useState<string>('');
  const [selectedWeapon, setSelectedWeapon] = useState<string>('');
  const [selectedAltType, setSelectedAltType] = useState<string>('');
  const [ageInput, setAgeInput] = useState<string>('16');
  const [heightInput, setHeightInput] = useState<string>('155');
  const [jpDateInput, setJpDateInput] = useState<string>('2023-01-01');
  const [glDateInput, setGlDateInput] = useState<string>('2023-06-01');

  const clubOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of activeCharacters) {
      if (c.club_name) {
        map.set(c.club_name, getClubDisplayName(c, lang) || c.club_name);
      }
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, lang === 'ja' ? 'ja' : 'en'));
  }, [activeCharacters, lang]);

  useEffect(() => {
    if (schools.length > 0 && !schools.some((s) => s.id === selectedSchool)) {
      setSelectedSchool(schools[0].id);
    }
  }, [schools, selectedSchool]);

  useEffect(() => {
    if (clubOptions.length > 0 && !clubOptions.some((c) => c.value === selectedClub)) {
      setSelectedClub(clubOptions[0].value);
    }
  }, [clubOptions, selectedClub]);

  const weaponOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCharacters) {
      if (c.weapon_type) set.add(c.weapon_type);
    }
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .map((value) => ({ value, label: formatWeaponTypeLocalized(value, lang) }));
  }, [activeCharacters, lang]);

  useEffect(() => {
    if (weaponOptions.length > 0 && !weaponOptions.some((w) => w.value === selectedWeapon)) {
      setSelectedWeapon(weaponOptions[0].value);
    }
  }, [weaponOptions, selectedWeapon]);

  const altTypeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of activeCharacters) {
      if (c.is_alt && c.alt_type) {
        map.set(c.alt_type, getAltTypeDisplayName(c, lang) || c.alt_type);
      }
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, lang === 'ja' ? 'ja' : 'en'));
  }, [activeCharacters, lang]);

  useEffect(() => {
    if (altTypeOptions.length > 0 && !altTypeOptions.some((a) => a.value === selectedAltType)) {
      setSelectedAltType(altTypeOptions[0].value);
    }
  }, [altTypeOptions, selectedAltType]);

  useEffect(() => {
    if (!includeAlts && autoTab === 'alts') {
      setAutoTab('school');
    }
  }, [includeAlts, autoTab]);

  const isPlaying = phase === 'playing';
  const charEliminated = character ? eliminatedSet.has(character.id) : false;

  const schoolLabelOf = (id: string) => {
    const found = schools.find((s) => s.id === id);
    if (found) return getSchoolDisplayName(found, lang);
    return getSchoolTheme(id).label;
  };

  const clubLabelOf = (clubKey: string) => {
    const found = clubOptions.find((c) => c.value === clubKey);
    return found ? found.label : clubKey;
  };

  const charQuickActions = useMemo(() => {
    if (!character || !isPlaying || isViewingOwnSecret) return null;
    const sameSchool = getSchoolMatches(activeCharacters, eliminatedSet, character.school, 'same');
    const otherSchools = getSchoolMatches(activeCharacters, eliminatedSet, character.school, 'other');
    const sameClub = getClubMatches(activeCharacters, eliminatedSet, character.club_name, 'same');
    const otherClubs = getClubMatches(activeCharacters, eliminatedSet, character.club_name, 'other');
    const sameWeapon = getWeaponMatches(activeCharacters, eliminatedSet, character.weapon_type, 'same');
    const otherWeapons = getWeaponMatches(activeCharacters, eliminatedSet, character.weapon_type, 'other');
    const allNpcs = getNpcMatches(activeCharacters, eliminatedSet, 'npcs');
    const nonNpcs = getNpcMatches(activeCharacters, eliminatedSet, 'non_npcs');
    const allAlts = getAltMatches(activeCharacters, eliminatedSet, 'alts');
    const nonAlts = getAltMatches(activeCharacters, eliminatedSet, 'non_alts');
    const sameAltType = getAltTypeMatches(activeCharacters, eliminatedSet, character.alt_type, 'same');
    const otherAltTypes = getAltTypeMatches(activeCharacters, eliminatedSet, character.alt_type, 'other');

    const parsedAge = parseAge(character.age);
    const ageLt = getAgeMatches(activeCharacters, eliminatedSet, parsedAge, 'lt');
    const ageEq = getAgeMatches(activeCharacters, eliminatedSet, parsedAge, 'eq');
    const ageGt = getAgeMatches(activeCharacters, eliminatedSet, parsedAge, 'gt');

    const parsedHeight = parseHeightCm(character.height);
    const heightLt = getHeightMatches(activeCharacters, eliminatedSet, parsedHeight, 'lt');
    const heightEq = getHeightMatches(activeCharacters, eliminatedSet, parsedHeight, 'eq');
    const heightGt = getHeightMatches(activeCharacters, eliminatedSet, parsedHeight, 'gt');

    const jpIso = parseIsoDate(character.release_date_jp);
    const jpLt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'lt');
    const jpEq = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'eq');
    const jpMonth = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'same_month');
    const jpGt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'gt');

    const glIso = parseIsoDate(character.release_date_global);
    const glLt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'lt');
    const glEq = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'eq');
    const glMonth = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'same_month');
    const glGt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'gt');

    return {
      schoolLabel: lang === 'ja' ? character.school_jp : getSchoolTheme(character.school).label,
      clubLabel: getClubDisplayName(character, lang),
      weaponLabel: formatWeaponTypeLocalized(character.weapon_type, lang),
      altTypeLabel: getAltTypeDisplayName(character, lang),
      sameSchool,
      otherSchools,
      sameClub,
      otherClubs,
      sameWeapon,
      otherWeapons,
      allNpcs,
      nonNpcs,
      allAlts,
      nonAlts,
      sameAltType,
      otherAltTypes,
      parsedAge,
      ageLt,
      ageEq,
      ageGt,
      parsedHeight,
      heightLt,
      heightEq,
      heightGt,
      jpIso,
      jpLt,
      jpEq,
      jpMonth,
      jpGt,
      glIso,
      glLt,
      glEq,
      glMonth,
      glGt,
    };
  }, [activeCharacters, character, eliminatedSet, isPlaying, isViewingOwnSecret, lang]);

  const freeMatches = useMemo(() => {
    if (!isPlaying) return null;
    const ageNum = ageInput.trim() === '' ? null : Number(ageInput);
    const heightNum = heightInput.trim() === '' ? null : Number(heightInput);

    return {
      schoolSame: getSchoolMatches(activeCharacters, eliminatedSet, selectedSchool, 'same'),
      schoolOther: getSchoolMatches(activeCharacters, eliminatedSet, selectedSchool, 'other'),
      clubSame: getClubMatches(activeCharacters, eliminatedSet, selectedClub || null, 'same'),
      clubOther: getClubMatches(activeCharacters, eliminatedSet, selectedClub || null, 'other'),
      weaponSame: getWeaponMatches(activeCharacters, eliminatedSet, selectedWeapon || null, 'same'),
      weaponOther: getWeaponMatches(activeCharacters, eliminatedSet, selectedWeapon || null, 'other'),
      allNpcs: getNpcMatches(activeCharacters, eliminatedSet, 'npcs'),
      nonNpcs: getNpcMatches(activeCharacters, eliminatedSet, 'non_npcs'),
      allAlts: getAltMatches(activeCharacters, eliminatedSet, 'alts'),
      nonAlts: getAltMatches(activeCharacters, eliminatedSet, 'non_alts'),
      altTypeSame: getAltTypeMatches(activeCharacters, eliminatedSet, selectedAltType || null, 'same'),
      altTypeOther: getAltTypeMatches(activeCharacters, eliminatedSet, selectedAltType || null, 'other'),
      ageLt: getAgeMatches(activeCharacters, eliminatedSet, ageNum, 'lt'),
      ageEq: getAgeMatches(activeCharacters, eliminatedSet, ageNum, 'eq'),
      ageGt: getAgeMatches(activeCharacters, eliminatedSet, ageNum, 'gt'),
      heightLt: getHeightMatches(activeCharacters, eliminatedSet, heightNum, 'lt'),
      heightEq: getHeightMatches(activeCharacters, eliminatedSet, heightNum, 'eq'),
      heightGt: getHeightMatches(activeCharacters, eliminatedSet, heightNum, 'gt'),
      jpLt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'lt'),
      jpEq: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'eq'),
      jpMonth: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'same_month'),
      jpYear: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'same_year'),
      jpGt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'gt'),
      glLt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'lt'),
      glEq: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'eq'),
      glMonth: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'same_month'),
      glYear: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'same_year'),
      glGt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'gt'),
    };
  }, [
    activeCharacters,
    ageInput,
    eliminatedSet,
    glDateInput,
    heightInput,
    isPlaying,
    jpDateInput,
    selectedAltType,
    selectedClub,
    selectedSchool,
    selectedWeapon,
  ]);

  const showMaskedSecret = isViewingOwnSecret && secretHidden;

  useEffect(() => {
    if (showMaskedSecret || !character) {
      setLightboxOpen(false);
    }
  }, [character, showMaskedSecret]);

  useEffect(() => {
    onLightboxOpenChange?.(lightboxOpen);
  }, [lightboxOpen, onLightboxOpenChange]);

  return (
    <>
      {mobileOpen && <div className="sidebar-mobile-backdrop" onClick={onCloseMobile} />}
      <aside className={`detail-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`}>
        <div className="sidebar-mobile-header">
          <strong>{t('sidebarMobileTitle')}</strong>
          <button
            type="button"
            className="btn-cartoon-close"
            onClick={onCloseMobile}
            aria-label={t('close')}
          >
            <X size={16} />
          </button>
        </div>

        {/* UNDO / RESET TOOLBAR */}
        {isPlaying && (
          <div className="sidebar-undo-bar">
            <button
              type="button"
              className="btn-game btn-game-white btn-sm"
              disabled={undoCount === 0}
              onClick={onUndo}
              title={t('undoTooltip')}
            >
              <Undo2 size={14} />
              <span>{t('undoBtn')}</span>
              {undoCount > 0 && <span className="undo-badge tabular">{undoCount}</span>}
              <kbd className="kbd-hint">Ctrl+Z</kbd>
            </button>

            {eliminatedSet.size > 0 && (
              <button
                type="button"
                className="btn-game btn-game-soft btn-sm"
                onClick={onResetAll}
              >
                <RotateCcw size={13} />
                <span>{t('resetAllBtn')}</span>
              </button>
            )}
          </div>
        )}

        {/* SCROLLABLE BODY (prevents clipping bottom buttons on small viewports) */}
        <div className="sidebar-scroll-content">
          {/* DOSSIER CARD */}
          <section className="sidebar-card">
            {!character ? (
              <div className="sidebar-empty-inspect">
                <div className="empty-inspect-icon">
                  <Search size={22} />
                </div>
                <h3>{t('emptyInspectTitle')}</h3>
                <p>{t('emptyInspectDesc')}</p>
              </div>
            ) : showMaskedSecret ? (
              <div className="sidebar-dossier">
                <div className="secret-owner-banner">
                  <Sparkles size={15} />
                  <span>{t('yourSecretBanner')}</span>
                </div>

                <div className="sidebar-masked-secret">
                  <div className="masked-emblem-ring">
                    <img src={assetUrl(schaleLogo)} alt="SCHALE" />
                  </div>
                  <h3>{t('secretMaskedTitle')}</h3>
                  <p>{t('secretMaskedDesc')}</p>
                </div>

                <button
                  type="button"
                  className="btn-game btn-game-yellow btn-block"
                  onClick={onToggleSecretHidden}
                >
                  <Eye size={16} />
                  <span>{t('show')}</span>
                </button>
              </div>
            ) : (
              <div className="sidebar-dossier">
                {isViewingOwnSecret ? (
                  <div className="secret-owner-banner">
                    <Sparkles size={15} />
                    <span>{t('yourSecretBanner')}</span>
                  </div>
                ) : (
                  <div className="dossier-mini-head">
                    <span>{t('dossierHeader')}</span>
                    <div className="dossier-head-actions">
                      {mySecretChar && (
                        <button
                          type="button"
                          className="btn-secret-pill"
                          onClick={onReturnToSecret}
                        >
                          <Sparkles size={12} />
                          <span>{t('backToMySecret')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-cartoon-close"
                        onClick={onCloseCharacter}
                        aria-label={t('close')}
                        title={t('close')}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                )}

                {(() => {
                  const theme = getSchoolTheme(character.school);
                  const schoolLogo = schoolLogoMap[character.school] || 'assets/logos/NPC.svg';
                  const displayName = getCharDisplayName(character, lang);
                  const schoolName = lang === 'ja' ? character.school_jp : theme.label;
                  const clubName = getClubDisplayName(character, lang);
                  const altTypeLabel = getAltTypeDisplayName(character, lang);
                  const outfitDisplay = character.is_npc
                    ? t('outfitNpc')
                    : character.is_alt && altTypeLabel
                      ? altTypeLabel
                      : t('outfitBase');
                  const statusLabel = character.is_npc
                    ? t('tagNpc')
                    : character.source === 'jp'
                      ? t('tagJpOnly')
                      : t('tagGlobal');
                  const globalDateDisplay = character.is_npc
                    ? t('unknown')
                    : character.source === 'jp' && !character.release_date_global
                      ? t('unreleased')
                      : formatDateLocalized(character.release_date_global, lang);
                  const jpDateDisplay = character.is_npc
                    ? t('unknown')
                    : formatDateLocalized(character.release_date_jp, lang);

                  return (
                    <>
                      <div
                        className="sidebar-portrait-stage is-zoomable"
                        style={{ background: theme.gradient }}
                        role="button"
                        tabIndex={0}
                        title={t('enlargeBtn')}
                        aria-label={`${t('enlargeBtn')} — ${displayName}`}
                        onClick={() => setLightboxOpen(true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setLightboxOpen(true);
                          }
                        }}
                      >
                        <div className="ba-card-pattern" style={{ backgroundImage: theme.pattern }} />
                        <img
                          src={assetUrl(schoolLogo)}
                          alt=""
                          aria-hidden="true"
                          className="sidebar-school-watermark"
                        />
                        <img
                          src={assetUrl(character.sprite)}
                          alt={displayName}
                          className="sidebar-full-sprite"
                          draggable={false}
                        />
                        <button
                          type="button"
                          className="btn-enlarge-portrait"
                          title={t('enlargeBtn')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setLightboxOpen(true);
                          }}
                        >
                          <Maximize2 size={12} />
                          <span>{t('enlargeBtn')}</span>
                        </button>
                      </div>

                      <div className="sidebar-identity">
                        <div className="preview-badges">
                          <span
                            className={`status-badge ${
                              character.is_npc
                                ? 'badge-npc'
                                : character.source === 'jp'
                                  ? 'badge-jp'
                                  : 'badge-global'
                            }`}
                          >
                            {statusLabel}
                          </span>
                          {character.is_alt && (
                            <span className="status-badge badge-alt">
                              {altTypeLabel || t('tagAlt')}
                            </span>
                          )}
                          {isPlaying && !isViewingOwnSecret && charEliminated && (
                            <span className="status-badge badge-eliminated">
                              {t('tagEliminated')}
                            </span>
                          )}
                        </div>

                        <h3 className="sidebar-char-name">{displayName}</h3>

                        <span className="preview-school-pill" style={{ background: theme.badgeBg }}>
                          <img src={assetUrl(schoolLogo)} alt="" className="preview-pill-logo" />
                          {schoolName}
                        </span>
                      </div>

                      <div className="sidebar-specs-grid">
                        <div className="spec-item is-wide">
                          <span className="spec-label">
                            <Building2 size={12} /> {t('specSchool')}
                          </span>
                          <strong className="spec-val">{schoolName}</strong>
                        </div>

                        <div className="spec-item is-wide">
                          <span className="spec-label">
                            <Users size={12} /> {t('specClub')}
                          </span>
                          <strong className="spec-val">{clubName || t('unknown')}</strong>
                        </div>

                        <div className="spec-item is-wide">
                          <span className="spec-label">
                            <Sparkles size={12} /> {t('specOutfit')}
                          </span>
                          <strong className="spec-val">{outfitDisplay}</strong>
                        </div>

                        <div className="spec-item is-wide">
                          <span className="spec-label">
                            <Crosshair size={12} /> {t('specWeapon')}
                          </span>
                          <strong className="spec-val">
                            {formatWeaponTypeLocalized(character.weapon_type, lang)}
                          </strong>
                        </div>

                        <div className="spec-item">
                          <span className="spec-label">
                            <Calendar size={12} /> {t('specAge')}
                          </span>
                          <strong className="spec-val">
                            {formatAgeLocalized(character.age, lang)}
                          </strong>
                        </div>

                        <div className="spec-item">
                          <span className="spec-label">
                            <Ruler size={12} /> {t('specHeight')}
                          </span>
                          <strong className="spec-val">{character.height || t('unknown')}</strong>
                        </div>

                        <div className="spec-item is-wide">
                          <span className="spec-label">
                            <Cake size={12} /> {t('specBirthday')}
                          </span>
                          <strong className="spec-val">
                            {formatBirthdayLocalized(character.birthday, lang)}
                          </strong>
                        </div>

                        <div className="spec-item">
                          <span className="spec-label">
                            <Globe size={12} /> {t('specReleaseJp')}
                          </span>
                          <strong className="spec-val tabular">{jpDateDisplay}</strong>
                        </div>

                        <div className="spec-item">
                          <span className="spec-label">
                            <Globe size={12} /> {t('specReleaseGl')}
                          </span>
                          <strong
                            className={`spec-val tabular ${
                              globalDateDisplay === t('unreleased') ? 'is-unreleased' : ''
                            }`}
                          >
                            {globalDateDisplay}
                          </strong>
                        </div>
                      </div>

                      {isViewingOwnSecret ? (
                        <button
                          type="button"
                          className="btn-game btn-game-dark btn-block"
                          onClick={onToggleSecretHidden}
                        >
                          <EyeOff size={15} />
                          <span>{t('hide')}</span>
                        </button>
                      ) : isPlaying ? (
                        <button
                          type="button"
                          className={`btn-game btn-block ${
                            charEliminated ? 'btn-game-cyan' : 'btn-game-yellow'
                          }`}
                          onClick={() => onToggleSingle(character)}
                        >
                          {charEliminated ? <RotateCcw size={15} /> : <EyeOff size={15} />}
                          <span>
                            {charEliminated ? t('restoreCardBtn') : t('eliminateCardBtn')}
                          </span>
                        </button>
                      ) : phase === 'choosing' && !secretConfirmed ? (
                        <button
                          type="button"
                          className="btn-game btn-game-yellow btn-block"
                          onClick={() => onPickSecret(character)}
                        >
                          <CheckCircle2 size={15} />
                          <span>{t('pickAsSecretBtn')}</span>
                        </button>
                      ) : null}

                      {/* 1-CLICK QUICK ELIMINATE FROM DOSSIER (only for non-secret inspected cards) */}
                      {isPlaying && charQuickActions && (
                        <div className="quick-char-actions">
                          <div className="quick-char-title">
                            <Wand2 size={13} />
                            <span>{t('quickElimTitle')}</span>
                          </div>

                          <div className="quick-group">
                            <span className="quick-group-label">
                              {t('quickSchoolLabel', { school: charQuickActions.schoolLabel })}
                            </span>
                            <div className="quick-btn-row">
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.sameSchool.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.sameSchool)}
                              >
                                {t('elimSchoolBtn', { school: charQuickActions.schoolLabel })}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.sameSchool.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto is-keep"
                                disabled={charQuickActions.otherSchools.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.otherSchools)}
                              >
                                {t('keepOnlySchoolBtn')}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.otherSchools.length})
                                </span>
                              </button>
                            </div>
                          </div>

                          {character.club_name && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickClubLabel', {
                                  club: charQuickActions.clubLabel || character.club_name,
                                })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.sameClub.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.sameClub)}
                                >
                                  {t('elimClubBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.sameClub.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto is-keep"
                                  disabled={charQuickActions.otherClubs.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.otherClubs)}
                                >
                                  {t('keepOnlyClubBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.otherClubs.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {character.is_npc && includeNpc && (
                            <div className="quick-group">
                              <span className="quick-group-label">{t('quickNpcLabel')}</span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.allNpcs.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.allNpcs)}
                                >
                                  {t('elimAllNpcsBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.allNpcs.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto is-keep"
                                  disabled={charQuickActions.nonNpcs.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.nonNpcs)}
                                >
                                  {t('keepOnlyNpcsBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.nonNpcs.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {character.weapon_type && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickWeaponLabel', {
                                  weapon: charQuickActions.weaponLabel,
                                })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.sameWeapon.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.sameWeapon)}
                                >
                                  {t('elimWeaponBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.sameWeapon.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto is-keep"
                                  disabled={charQuickActions.otherWeapons.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.otherWeapons)}
                                >
                                  {t('keepOnlyWeaponBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.otherWeapons.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {includeAlts && character.is_alt && character.alt_type && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickAltTypeLabel', {
                                  altType: charQuickActions.altTypeLabel || character.alt_type,
                                })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.sameAltType.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.sameAltType)}
                                >
                                  {t('elimSameAltTypeBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.sameAltType.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto is-keep"
                                  disabled={charQuickActions.otherAltTypes.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.otherAltTypes)}
                                >
                                  {t('keepOnlyAltTypeBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.otherAltTypes.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {includeAlts && (
                            <div className="quick-group">
                              <span className="quick-group-label">{t('quickAltsLabel')}</span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.allAlts.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.allAlts)}
                                >
                                  {t('elimAllAltsBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.allAlts.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto is-keep"
                                  disabled={charQuickActions.nonAlts.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.nonAlts)}
                                >
                                  {t('elimNonAltsBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.nonAlts.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {charQuickActions.parsedAge !== null && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickAgeLabel', {
                                  age: formatAgeLocalized(character.age, lang),
                                })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.ageLt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.ageLt)}
                                >
                                  &lt; {charQuickActions.parsedAge}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.ageLt.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.ageEq.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.ageEq)}
                                >
                                  = {charQuickActions.parsedAge}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.ageEq.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.ageGt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.ageGt)}
                                >
                                  &gt; {charQuickActions.parsedAge}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.ageGt.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {charQuickActions.parsedHeight !== null && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickHeightLabel', { height: character.height || '' })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.heightLt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.heightLt)}
                                >
                                  &lt; {charQuickActions.parsedHeight}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.heightLt.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.heightEq.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.heightEq)}
                                >
                                  = {charQuickActions.parsedHeight}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.heightEq.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.heightGt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.heightGt)}
                                >
                                  &gt; {charQuickActions.parsedHeight}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.heightGt.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {charQuickActions.jpIso && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickReleaseJpLabel', {
                                  date: formatDateLocalized(charQuickActions.jpIso, lang),
                                })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.jpLt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.jpLt)}
                                >
                                  {t('beforeBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.jpLt.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.jpEq.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.jpEq)}
                                >
                                  {t('sameDateBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.jpEq.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.jpMonth.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.jpMonth)}
                                >
                                  {formatMonthLocalized(charQuickActions.jpIso, lang)}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.jpMonth.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.jpGt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.jpGt)}
                                >
                                  {t('afterBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.jpGt.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {charQuickActions.glIso && (
                            <div className="quick-group">
                              <span className="quick-group-label">
                                {t('quickReleaseGlLabel', {
                                  date: formatDateLocalized(charQuickActions.glIso, lang),
                                })}
                              </span>
                              <div className="quick-btn-row">
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.glLt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.glLt)}
                                >
                                  {t('beforeBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.glLt.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.glEq.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.glEq)}
                                >
                                  {t('sameDateBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.glEq.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.glMonth.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.glMonth)}
                                >
                                  {formatMonthLocalized(charQuickActions.glIso, lang)}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.glMonth.length})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-auto"
                                  disabled={charQuickActions.glGt.length === 0}
                                  onClick={() => onEliminateBatch(charQuickActions.glGt)}
                                >
                                  {t('afterBtn')}{' '}
                                  <span className="neg-count tabular">
                                    (-{charQuickActions.glGt.length})
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </section>

          {/* STANDALONE AUTO-ELIMINATE TOOLBOX */}
          {isPlaying && freeMatches && (
            <section className="sidebar-card auto-elim-card">
              <button
                type="button"
                className="auto-elim-header"
                onClick={() => setAutoOpen((v) => !v)}
              >
                <span className="auto-elim-title">
                  <Wand2 size={15} />
                  <span>{t('autoElimHeader')}</span>
                </span>
                {autoOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {autoOpen && (
                <div className="auto-elim-body">
                  {includeNpc && (
                    <div className="auto-npc-box">
                      <span className="auto-npc-title">
                        <ShieldAlert size={13} />
                        <span>{t('autoNpcTitle')}</span>
                      </span>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.allNpcs.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.allNpcs)}
                        >
                          {t('elimAllNpcsBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.allNpcs.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto is-keep"
                          disabled={freeMatches.nonNpcs.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.nonNpcs)}
                        >
                          {t('keepOnlyNpcsBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.nonNpcs.length})</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="auto-tabs">
                    {(
                      [
                        ['school', t('tabSchool')],
                        ['club', t('tabClub')],
                        ['weapon', t('tabWeapon')],
                        ...(includeAlts ? ([['alts', t('tabAlts')]] as Array<[AutoTab, string]>) : []),
                        ['age', t('tabAge')],
                        ['height', t('tabHeight')],
                        ['jp', t('tabJp')],
                        ['gl', t('tabGl')],
                      ] as Array<[AutoTab, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`auto-tab ${autoTab === id ? 'is-active' : ''}`}
                        onClick={() => setAutoTab(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {autoTab === 'school' && (
                    <div className="auto-controls">
                      <select
                        className="select-control"
                        value={selectedSchool}
                        onChange={(e) => setSelectedSchool(e.target.value)}
                      >
                        {schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {getSchoolDisplayName(s, lang)}
                          </option>
                        ))}
                      </select>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.schoolSame.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.schoolSame)}
                        >
                          {t('elimSchoolBtn', { school: schoolLabelOf(selectedSchool) })}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.schoolSame.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto is-keep"
                          disabled={freeMatches.schoolOther.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.schoolOther)}
                        >
                          {t('keepOnlySchoolBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.schoolOther.length})
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'club' && (
                    <div className="auto-controls">
                      <select
                        className="select-control"
                        value={selectedClub}
                        onChange={(e) => setSelectedClub(e.target.value)}
                      >
                        {clubOptions.map((cl) => (
                          <option key={cl.value} value={cl.value}>
                            {cl.label}
                          </option>
                        ))}
                      </select>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.clubSame.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.clubSame)}
                          title={clubLabelOf(selectedClub)}
                        >
                          {t('elimClubBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.clubSame.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto is-keep"
                          disabled={freeMatches.clubOther.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.clubOther)}
                          title={clubLabelOf(selectedClub)}
                        >
                          {t('keepOnlyClubBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.clubOther.length})
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'weapon' && (
                    <div className="auto-controls">
                      <select
                        className="select-control"
                        value={selectedWeapon}
                        onChange={(e) => setSelectedWeapon(e.target.value)}
                      >
                        {weaponOptions.map((wp) => (
                          <option key={wp.value} value={wp.value}>
                            {wp.label}
                          </option>
                        ))}
                      </select>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.weaponSame.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.weaponSame)}
                        >
                          {t('elimThisWeaponBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.weaponSame.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto is-keep"
                          disabled={freeMatches.weaponOther.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.weaponOther)}
                        >
                          {t('keepOnlyWeaponBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.weaponOther.length})
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'alts' && includeAlts && (
                    <div className="auto-controls">
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.allAlts.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.allAlts)}
                        >
                          {t('elimAllAltsBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.allAlts.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto is-keep"
                          disabled={freeMatches.nonAlts.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.nonAlts)}
                        >
                          {t('elimNonAltsBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.nonAlts.length})</span>
                        </button>
                      </div>

                      <hr className="auto-divider" />

                      <select
                        className="select-control"
                        value={selectedAltType}
                        onChange={(e) => setSelectedAltType(e.target.value)}
                      >
                        {altTypeOptions.map((at) => (
                          <option key={at.value} value={at.value}>
                            {at.label}
                          </option>
                        ))}
                      </select>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.altTypeSame.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.altTypeSame)}
                        >
                          {t('elimThisAltTypeBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.altTypeSame.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto is-keep"
                          disabled={freeMatches.altTypeOther.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.altTypeOther)}
                        >
                          {t('keepOnlyAltTypeBtn')}{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.altTypeOther.length})
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'age' && (
                    <div className="auto-controls">
                      <div className="auto-input-row">
                        <label htmlFor="auto-age-input">{t('ageInputLabel')}</label>
                        <input
                          id="auto-age-input"
                          type="number"
                          min={10}
                          max={30}
                          value={ageInput}
                          onChange={(e) => setAgeInput(e.target.value)}
                        />
                      </div>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.ageLt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.ageLt)}
                        >
                          &lt; {ageInput || '?'}{' '}
                          <span className="neg-count tabular">(-{freeMatches.ageLt.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.ageEq.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.ageEq)}
                        >
                          = {ageInput || '?'}{' '}
                          <span className="neg-count tabular">(-{freeMatches.ageEq.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.ageGt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.ageGt)}
                        >
                          &gt; {ageInput || '?'}{' '}
                          <span className="neg-count tabular">(-{freeMatches.ageGt.length})</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'height' && (
                    <div className="auto-controls">
                      <div className="auto-input-row">
                        <label htmlFor="auto-height-input">{t('heightInputLabel')}</label>
                        <input
                          id="auto-height-input"
                          type="number"
                          min={110}
                          max={200}
                          value={heightInput}
                          onChange={(e) => setHeightInput(e.target.value)}
                        />
                      </div>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.heightLt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.heightLt)}
                        >
                          &lt; {heightInput || '?'} cm{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.heightLt.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.heightEq.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.heightEq)}
                        >
                          = {heightInput || '?'} cm{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.heightEq.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.heightGt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.heightGt)}
                        >
                          &gt; {heightInput || '?'} cm{' '}
                          <span className="neg-count tabular">
                            (-{freeMatches.heightGt.length})
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'jp' && (
                    <div className="auto-controls">
                      <div className="auto-input-row">
                        <label htmlFor="auto-jp-date">{t('jpDateLabel')}</label>
                        <input
                          id="auto-jp-date"
                          type="date"
                          value={jpDateInput}
                          onChange={(e) => setJpDateInput(e.target.value)}
                        />
                      </div>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.jpLt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.jpLt)}
                        >
                          {t('beforeBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.jpLt.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.jpEq.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.jpEq)}
                        >
                          {t('sameDateBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.jpEq.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.jpMonth.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.jpMonth)}
                        >
                          {t('sameMonthBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.jpMonth.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.jpYear.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.jpYear)}
                        >
                          {t('sameYearBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.jpYear.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.jpGt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.jpGt)}
                        >
                          {t('afterBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.jpGt.length})</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {autoTab === 'gl' && (
                    <div className="auto-controls">
                      <div className="auto-input-row">
                        <label htmlFor="auto-gl-date">{t('glDateLabel')}</label>
                        <input
                          id="auto-gl-date"
                          type="date"
                          value={glDateInput}
                          onChange={(e) => setGlDateInput(e.target.value)}
                        />
                      </div>
                      <div className="quick-btn-row">
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.glLt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.glLt)}
                        >
                          {t('beforeBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.glLt.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.glEq.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.glEq)}
                        >
                          {t('sameDateBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.glEq.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.glMonth.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.glMonth)}
                        >
                          {t('sameMonthBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.glMonth.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.glYear.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.glYear)}
                        >
                          {t('sameYearBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.glYear.length})</span>
                        </button>
                        <button
                          type="button"
                          className="btn-auto"
                          disabled={freeMatches.glGt.length === 0}
                          onClick={() => onEliminateBatch(freeMatches.glGt)}
                        >
                          {t('afterBtn')}{' '}
                          <span className="neg-count tabular">(-{freeMatches.glGt.length})</span>
                        </button>
                      </div>
                      <p className="auto-gl-note">{t('glDateJpOnlyNote')}</p>
                    </div>
                  )}

                  <p className="auto-safeguard-note">{t('autoSafeguardNote')}</p>
                </div>
              )}
            </section>
          )}
        </div>
      </aside>

      <ImageLightbox
        open={lightboxOpen && !showMaskedSecret && character !== null}
        character={character}
        schoolLogo={character ? schoolLogoMap[character.school] || 'assets/logos/NPC.svg' : ''}
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
};
